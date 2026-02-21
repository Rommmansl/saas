const PaymentService = require('../services/paymentService');
const { AppError, PaymentError } = require('../middleware/errorHandler');

class PaymentController {
  constructor(models) {
    this.paymentService = new PaymentService(models);
  }

  /**
   * Создание нового платежа
   * @route POST /api/payments/create
   */
  async createPayment(req, res, next) {
    try {
      const { amount, subscription_id, payment_method, provider = 'yookassa' } = req.body;
      const userId = req.user.id;

      if (!amount || amount < 100) {
        throw new AppError('Минимальная сумма платежа - 1 рубль', 'VALIDATION_ERROR', 400);
      }

      // Подготовка данных платежа
      const paymentData = {
        user_id: userId,
        amount: parseInt(amount),
        currency: 'RUB',
        description: `Оплата подписки ${subscription_id || 'без подписки'}`,
        subscription_id,
        payment_method
      };

      // Создание платежа
      const result = await this.paymentService.createPayment(paymentData, provider);

      res.status(201).json({
        success: true,
        data: {
          payment_id: result.payment_id,
          payment_url: result.payment_url,
          invoice_number: result.invoice_number,
          message: 'Платеж успешно создан'
        }
      });

    } catch (error) {
      next(error);
    }
  }

  /**
   * Получение статуса платежа
   * @route GET /api/payments/:id/status
   */
  async getPaymentStatus(req, res, next) {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      const payment = await req.app.locals.models.Payment.findOne({
        where: { id, user_id: userId },
        attributes: { 
          exclude: ['provider_data', 'card_last4', 'card_brand'] 
        },
        include: [
          {
            model: req.app.locals.models.Invoice,
            as: 'invoice',
            attributes: ['invoice_number', 'status', 'due_date']
          }
        ]
      });

      if (!payment) {
        throw new AppError('Платеж не найден', 'PAYMENT_NOT_FOUND', 404);
      }

      // Провверка статуса у провайдера
      if (['pending', 'waiting_for_capture'].includes(payment.status)) {
        await this.paymentService.syncPaymentStatus(payment);
      }

      res.json({
        success: true,
        data: {
          payment: {
            id: payment.id,
            amount: payment.amount,
            currency: payment.currency,
            status: payment.status,
            created_at: payment.created_at,
            paid_at: payment.paid_at
          },
          invoice: payment.invoice
        }
      });

    } catch (error) {
      next(error);
    }
  }

  /**
   * Инициирование возврата платежа
   * @route POST /api/payments/:id/refund
   */
  async initiateRefund(req, res, next) {
    try {
      const { id } = req.params;
      const { reason, amount } = req.body;
      const userId = req.user.id;

      // Проверка прав доступа (только администратор или владелец)
      const payment = await req.app.locals.models.Payment.findByPk(id);
      
      if (!payment) {
        throw new AppError('Платеж не найден', 'PAYMENT_NOT_FOUND', 404);
      }

      if (payment.user_id !== userId && !req.user.is_admin) {
        throw new AppError('Недостаточно прав', 'FORBIDDEN', 403);
      }

      // Выполнение возврата
      const result = await this.paymentService.refundPayment(id, {
        reason: reason || 'Возврат по запросу клиента',
        amount: amount || payment.amount
      });

      res.json({
        success: true,
        data: {
          refund_id: result.refund_id,
          message: 'Возврат успешно инициирован'
        }
      });

    } catch (error) {
      next(error);
    }
  }

  /**
   * Получение истории платежей пользователя
   * @route GET /api/payments/history
   */
  async getPaymentHistory(req, res, next) {
    try {
      const { page = 1, limit = 20, status } = req.query;
      const userId = req.user.id;
      const offset = (page - 1) * limit;

      const where = { user_id: userId };
      if (status) where.status = status;

      const { count, rows: payments } = await req.app.locals.models.Payment.findAndCountAll({
        where,
        attributes: ['id', 'amount', 'currency', 'status', 'description', 'created_at', 'paid_at'],
        limit: parseInt(limit),
        offset: parseInt(offset),
        order: [['created_at', 'DESC']],
        include: [
          {
            model: req.app.locals.models.Subscription,
            as: 'subscription',
            attributes: ['id', 'status'],
            include: [{
              model: req.app.locals.models.SubscriptionPlan,
              as: 'plan',
              attributes: ['name']
            }]
          }
        ]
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

    } catch (error) {
      next(error);
    }
  }
}

module.exports = PaymentController;