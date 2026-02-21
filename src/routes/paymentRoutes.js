const express = require('express');
const router = express.Router();
const PaymentController = require('../controllers/paymentController');
const { 
  authenticateToken, 
  requireAdmin, 
  checkPaymentOwnership 
} = require('../middleware/auth');
const { 
  validateRequest, 
  paymentSchemas,
  validatePaymentAmount,
  validateCurrency 
} = require('../middleware/validation');
const { asyncHandler } = require('../middleware/errorHandler');

let paymentController;

router.use((req, res, next) => {
  if (!paymentController) {
    paymentController = new PaymentController(req.app.locals.models);
  }
  next();
});


const ensureController = (req, res, next) => {
  if (!paymentController) {
    return res.status(500).json({
      success: false,
      error: {
        message: 'Контроллер платежей не инициализирован',
        code: 'CONTROLLER_NOT_INITIALIZED'
      }
    });
  }
  next();
};
// Маршруты для платежей
router.post(
  '/create',
  authenticateToken,
  ensureController,
  validateRequest(paymentSchemas.createPayment),
  validatePaymentAmount(),
  validateCurrency(['RUB']),
  asyncHandler(async (req, res, next) => {
    await paymentController.createPayment(req, res, next);
  })
);

router.get(
  '/:id/status',
  authenticateToken,
  ensureController,
  checkPaymentOwnership,
  asyncHandler(async (req, res, next) => {
    await paymentController.getPaymentStatus(req, res, next);
  })
);

router.post(
  '/:id/refund',
  authenticateToken,
  ensureController,
  checkPaymentOwnership,
  validateRequest(paymentSchemas.refundPayment),
  asyncHandler(async (req, res, next) => {
    await paymentController.initiateRefund(req, res, next);
  })
);

router.get(
  '/history',
  authenticateToken,
  ensureController,
  asyncHandler(async (req, res, next) => {
    await paymentController.getPaymentHistory(req, res, next);
  })
);

router.get(
  '/admin/all',
  authenticateToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 50, status, provider } = req.query;
    const offset = (page - 1) * limit;
    
    const where = {};
    if (status) where.status = status;
    if (provider) where.provider = provider;
    
    const { count, rows: payments } = await req.app.locals.models.Payment.findAndCountAll({
      where,
      include: [
        {
          model: req.app.locals.models.User,
          as: 'user',
          attributes: ['id', 'email', 'name']
        }
      ],
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [['created_at', 'DESC']]
    });
    
    res.json({
      success: true,
      data: {
        payments,
        pagination: {
          total: count,
          page: parseInt(page),
          pages: Math.ceil(count / limit),
          limit: parseInt(limit)
        }
      }
    });
  })
);

router.get(
  '/admin/statistics',
  authenticateToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { start_date, end_date } = req.query;
    
    const where = { status: 'succeeded' };
    
    if (start_date && end_date) {
      where.created_at = {
        [req.app.locals.models.Sequelize.Op.between]: [new Date(start_date), new Date(end_date)]
      };
    }
    
    const totalStats = await req.app.locals.models.Payment.findOne({
      where,
      attributes: [
        [req.app.locals.models.Sequelize.fn('COUNT', '*'), 'total_count'],
        [req.app.locals.models.Sequelize.fn('SUM', req.app.locals.models.Sequelize.col('amount')), 'total_amount'],
        [req.app.locals.models.Sequelize.fn('AVG', req.app.locals.models.Sequelize.col('amount')), 'avg_amount']
      ],
      raw: true
    });
    
    const providerStats = await req.app.locals.models.Payment.findAll({
      where,
      attributes: [
        'provider',
        [req.app.locals.models.Sequelize.fn('COUNT', '*'), 'count'],
        [req.app.locals.models.Sequelize.fn('SUM', req.app.locals.models.Sequelize.col('amount')), 'amount']
      ],
      group: ['provider'],
      raw: true
    });
    
    // Статистика по дням (последние 30 дней)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const dailyStats = await req.app.locals.models.Payment.findAll({
      where: {
        ...where,
        created_at: {
          [req.app.locals.models.Sequelize.Op.gte]: thirtyDaysAgo
        }
      },
      attributes: [
        [req.app.locals.models.Sequelize.fn('DATE', req.app.locals.models.Sequelize.col('created_at')), 'date'],
        [req.app.locals.models.Sequelize.fn('COUNT', '*'), 'count'],
        [req.app.locals.models.Sequelize.fn('SUM', req.app.locals.models.Sequelize.col('amount')), 'amount']
      ],
      group: [req.app.locals.models.Sequelize.fn('DATE', req.app.locals.models.Sequelize.col('created_at'))],
      order: [[req.app.locals.models.Sequelize.fn('DATE', req.app.locals.models.Sequelize.col('created_at')), 'ASC']],
      raw: true
    });
    
    res.json({
      success: true,
      data: {
        total: {
          count: parseInt(totalStats.total_count) || 0,
          amount: parseInt(totalStats.total_amount) || 0,
          avg_amount: Math.round(parseFloat(totalStats.avg_amount) || 0)
        },
        by_provider: providerStats.map(stat => ({
          provider: stat.provider,
          count: parseInt(stat.count),
          amount: parseInt(stat.amount)
        })),
        daily: dailyStats.map(stat => ({
          date: stat.date,
          count: parseInt(stat.count),
          amount: parseInt(stat.amount)
        }))
      }
    });
  })
);

module.exports = router;