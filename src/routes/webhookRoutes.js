const express = require('express');
const router = express.Router();
const WebhookController = require('../controllers/webhookController');
const { verifyWebhookSecret } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const bodyParser = require('body-parser');

const rawBodyParser = bodyParser.json({
  verify: (req, res, buf, encoding) => {
    if (buf && buf.length) {
      req.rawBody = buf.toString(encoding || 'utf8');
    }
  }
});

let webhookController;

const initWebhookController = (req, res, next) => {
  if (!webhookController && req.app.locals.models) {
    webhookController = new WebhookController(req.app.locals.models);
  }
  next();
};

const ensureWebhookController = (req, res, next) => {
  if (!webhookController) {
    console.error('Webhook controller not initialized');
    return res.status(500).json({ 
      success: false, 
      message: 'Webhook service unavailable' 
    });
  }
  next();
};

router.use(initWebhookController);


router.post(
  '/yookassa',
  rawBodyParser,
  verifyWebhookSecret('yookassa'),
  ensureWebhookController,
  asyncHandler(async (req, res) => {
    await webhookController.handleYookassaWebhook(req, res);
  })
);


if (process.env.NODE_ENV === 'development') {
  router.post('/test/:provider', rawBodyParser, asyncHandler(async (req, res) => {
    const { provider } = req.params;
    const webhookData = req.body;
    
    if (!webhookData.object?.id) {
      const testPayment = await req.app.locals.models.Payment.create({
        user_id: '00000000-0000-0000-0000-000000000000',
        amount: 10000,
        currency: 'RUB',
        description: 'Test payment',
        provider: provider,
        status: 'pending'
      });
      
      webhookData.object = {
        id: `test_${testPayment.id}`,
        status: 'succeeded',
        amount: { value: '100.00', currency: 'RUB' }
      };
      webhookData.event = 'payment.succeeded';
    }
    
    const result = await webhookController.paymentService.handleWebhook(webhookData, provider);
    
    res.json({
      success: true,
      message: 'Test webhook processed',
      result
    });
  }));
}

router.post(
  '/retry/:paymentId',
  rawBodyParser,
  ensureWebhookController,
  asyncHandler(async (req, res) => {
    await webhookController.retryWebhookProcessing(req, res);
  })
);

module.exports = router;