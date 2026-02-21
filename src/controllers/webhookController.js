const PaymentService = require('../services/paymentService');
const { AppError, PaymentError } = require('../middleware/errorHandler');
const crypto = require('crypto');

class WebhookController {
  constructor(models) {
    this.paymentService = new PaymentService(models);
  }

  /**
   * Обработка вебхука от ЮKassa
   * @route POST /api/webhooks/yookassa
   */
  async handleYookassaWebhook(req, res, next) {
    try {
      const isValid = this.verifyYookassaSignature(req);
      if (!isValid) {
        throw new PaymentError('Неверная подпись вебхука', 'INVALID_SIGNATURE', 401);
      }

      const webhookData = req.body;
      
      // Проверка типа события
      if (!['payment.succeeded', 'payment.waiting_for_capture', 'payment.canceled'].includes(webhookData.event)) {
        return res.status(200).json({ success: true, message: 'Событие не требует обработки' });
      }

      // Обработка вебхука
      const result = await this.paymentService.handleWebhook(webhookData, 'yookassa');

      if (result.success) {
        res.status(200).json({ success: true, message: 'Webhook processed' });
      } else {
        console.error('Ошибка обработки вебхука:', result.error);
        res.status(200).json({ 
          success: false, 
          message: 'Webhook processed with errors',
          error: result.error 
        });
      }

    } catch (error) {
      console.error('Critical webhook error:', error);
      res.status(200).json({ 
        success: false, 
        message: 'Webhook processing failed',
        error: error.message 
      });
    }
  }

  /**
   * Верификация подписи ЮKassa
   * @private
   */
  verifyYookassaSignature(req) {
    const signature = req.headers['authorization'];
    if (!signature) return false;

    const body = JSON.stringify(req.body);
    const secret = process.env.YOOKASSA_WEBHOOK_SECRET;
    
    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(body);
    const calculatedSignature = hmac.digest('base64');

    return signature === `sha256=${calculatedSignature}`;
  }

  /**
   * Повторный вебхуков (для повторной обработки неудачных)
   * @route POST /api/webhooks/retry/:paymentId
   */
  async retryWebhookProcessing(req, res, next) {
    try {
      const { paymentId } = req.params;
      const { provider } = req.body;

      if (!req.user.is_admin) {
        throw new AppError('Недостаточно прав', 'FORBIDDEN', 403);
      }

      const payment = await req.app.locals.models.Payment.findByPk(paymentId, {
        include: [
          {
            model: req.app.locals.models.PaymentEvent,
            as: 'events',
            where: { event_type: 'webhook_received' },
            required: false
          }
        ]
      });

      if (!payment) {
        throw new AppError('Платеж не найден', 'PAYMENT_NOT_FOUND', 404);
      }

      const lastWebhook = payment.events?.[0];
      if (!lastWebhook || !lastWebhook.metadata?.webhook_data) {
        throw new AppError('Нет данных вебхука для повторной обработки', 'NO_WEBHOOK_DATA', 400);
      }

      const result = await this.paymentService.handleWebhook(
        lastWebhook.metadata.webhook_data,
        provider || payment.provider
      );

      res.json({
        success: true,
        data: {
          payment_id: paymentId,
          reprocessed: result.success,
          new_status: payment.status
        }
      });

    } catch (error) {
      next(error);
    }
  }
}

module.exports = WebhookController;