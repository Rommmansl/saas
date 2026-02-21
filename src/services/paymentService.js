const { v4: uuidv4 } = require('uuid');
const axios = require('axios');
const logger = require('../utils/logger');
const { AppError, PaymentError } = require('../middleware/errorHandler');

class PaymentService {
  constructor(models) {
    this.models = models;
    this.providers = {
      yookassa: this.yookassaProvider.bind(this),
      tbank: this.tbankProvider.bind(this),
      sberbank: this.sberbankProvider.bind(this)
    };
  }
  async createPayment(paymentData, provider = 'yookassa') {
    const transaction = await this.models.sequelize.transaction();
    
    try {
      this.validatePaymentData(paymentData);
      
      await this.checkDuplicatePayment(paymentData, provider);
      
      const payment = await this.models.Payment.create({
        ...paymentData,
        provider,
        status: 'pending'
      }, { transaction });

      await this.models.PaymentEvent.create({
        payment_id: payment.id,
        event_type: 'payment_created',
        new_status: 'pending',
        metadata: { provider }
      }, { transaction });

      const providerMethod = this.providers[provider];
      if (!providerMethod) {
        throw new PaymentError(`Провайдер ${provider} не поддерживается`, 'UNSUPPORTED_PROVIDER');
      }

      const providerResult = await providerMethod(payment, transaction);
      
      await payment.update({
        external_id: providerResult.id,
        provider_data: providerResult,
        status: providerResult.status || 'pending'
      }, { transaction });

      const invoice = await this.createInvoice(payment, transaction);
      
      await transaction.commit();
      
      logger.info(`Платеж создан: ${payment.id}, провайдер: ${provider}`);
      
      return {
        success: true,
        payment_id: payment.id,
        payment_url: providerResult.confirmation_url,
        invoice_number: invoice.invoice_number
      };

    } catch (error) {
      await transaction.rollback();
      
      logger.error('Ошибка создания платежа:', {
        error: error.message,
        provider,
        paymentData: this.sanitizePaymentData(paymentData),
        stack: error.stack
      });
      
      if (error instanceof AppError) {
        throw error;
      }
      
      if (error.isAxiosError) {
        throw new PaymentError(
          'Ошибка соединения с платежным провайдером',
          'PROVIDER_NETWORK_ERROR',
          { originalError: error.message }
        );
      }
      
      throw new PaymentError(
        'Внутренняя ошибка при создании платежа',
        'PAYMENT_CREATION_FAILED',
        { originalError: error.message }
      );
    }
  }

  /**
   * Обработка вебхука от платежного провайдера
   * @param {Object} webhookData - Данные вебхука
   * @param {string} provider - Провайдер
   * @returns {Promise<Object>} - Результат обработки
   */
  async handleWebhook(webhookData, provider) {
    const transaction = await this.models.sequelize.transaction();
    
    try {
      const isValid = await this.verifyWebhookSignature(webhookData, provider);
      if (!isValid) {
        throw new PaymentError('Неверная подпись вебхука', 'INVALID_WEBHOOK_SIGNATURE');
      }

      const payment = await this.models.Payment.findOne({
        where: { 
          external_id: webhookData.object.id,
          provider: provider 
        },
        include: [{ model: this.models.User, as: 'user' }],
        transaction
      });

      if (!payment) {
        throw new PaymentError('Платеж не найден', 'PAYMENT_NOT_FOUND');
      }

      const oldStatus = payment.status;
      const newStatus = this.mapProviderStatus(webhookData.object.status, provider);
      
      if (oldStatus === newStatus) {
        logger.info(`Статус платежа ${payment.id} уже актуален: ${newStatus}`);
        await transaction.commit();
        return { success: true, status: 'no_change' };
      }

      await payment.update({
        status: newStatus,
        provider_data: { ...payment.provider_data, webhook: webhookData },
        paid_at: newStatus === 'succeeded' ? new Date() : payment.paid_at,
        is_refunded: newStatus === 'canceled' ? true : payment.is_refunded
      }, { transaction });

      await this.models.PaymentEvent.create({
        payment_id: payment.id,
        event_type: 'status_changed',
        old_status: oldStatus,
        new_status: newStatus,
        metadata: { 
          provider, 
          webhook_type: webhookData.event 
        }
      }, { transaction });

      if (newStatus === 'succeeded') {
        await this.handleSuccessfulPayment(payment, transaction);
      }

      if (newStatus === 'canceled' || newStatus === 'failed') {
        await this.handleFailedPayment(payment, transaction);
      }

      await transaction.commit();
      
      logger.info(`Статус платежа обновлен: ${payment.id}, ${oldStatus} -> ${newStatus}`);
      
      return { success: true, payment_id: payment.id, new_status: newStatus };

    } catch (error) {
      await transaction.rollback();
      
      logger.error('Ошибка обработки вебхука:', {
        error: error.message,
        provider,
        webhookData: this.sanitizeWebhookData(webhookData),
        stack: error.stack
      });
      
      return {
        success: false,
        error: error.message,
        error_code: error.code || 'WEBHOOK_PROCESSING_ERROR'
      };
    }
  }

  /**
   * Возврат платежа
   * @param {string} paymentId - ID платежа
   * @param {Object} refundData - Данные для возврата
   * @returns {Promise<Object>} - Результат возврата
   */
  async refundPayment(paymentId, refundData) {
    const transaction = await this.models.sequelize.transaction();
    
    try {
      const payment = await this.models.Payment.findByPk(paymentId, {
        include: [{ model: this.models.User, as: 'user' }],
        transaction
      });

      if (!payment) {
        throw new PaymentError('Платеж не найден', 'PAYMENT_NOT_FOUND');
      }

      if (!payment.isRefundable()) {
        throw new PaymentError('Возврат невозможен', 'REFUND_NOT_ALLOWED', {
          status: payment.status,
          is_refunded: payment.is_refunded,
          paid_at: payment.paid_at
        });
      }

      const refundResult = await this.callProviderRefund(payment, refundData);
      
      await payment.update({
        is_refunded: true,
        refund_amount: refundData.amount || payment.amount,
        refund_reason: refundData.reason,
        status: 'canceled'
      }, { transaction });

      await this.models.PaymentEvent.create({
        payment_id: payment.id,
        event_type: 'refund_processed',
        old_status: payment.status,
        new_status: 'canceled',
        metadata: { 
          refund_amount: refundData.amount,
          reason: refundData.reason,
          provider_refund_id: refundResult.id 
        }
      }, { transaction });

      await transaction.commit();
      
      logger.info(`Возврат выполнен: ${payment.id}, сумма: ${refundData.amount}`);
      
      return { success: true, refund_id: refundResult.id };

    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * Валидация данных платежа
   * @private
   */
  validatePaymentData(paymentData) {
    const { amount, user_id, currency } = paymentData;
    
    if (!amount || amount < 100) { // Минимум 1 рубль
      throw new PaymentError('Неверная сумма платежа', 'INVALID_AMOUNT');
    }
    
    if (!user_id) {
      throw new PaymentError('Не указан пользователь', 'INVALID_USER');
    }
    
    if (currency && !['RUB'].includes(currency)) {
      throw new PaymentError('Неподдерживаемая валюта', 'UNSUPPORTED_CURRENCY');
    }
  }

  /**
   * Проверка дублирования платежа
   * @private
   */
  async checkDuplicatePayment(paymentData, provider) {
    const recentPayment = await this.models.Payment.findOne({
      where: {
        user_id: paymentData.user_id,
        amount: paymentData.amount,
        status: ['pending', 'waiting_for_capture', 'succeeded'],
        created_at: {
          [this.models.Sequelize.Op.gt]: new Date(Date.now() - 5 * 60 * 1000) // Последние 5 минут
        }
      }
    });

    if (recentPayment) {
      throw new PaymentError('Дублирующий платеж обнаружен', 'DUPLICATE_PAYMENT', {
        existing_payment_id: recentPayment.id
      });
    }
  }

  /**
   * Пример реализации для ЮKassa
   * @private
   */
  async yookassaProvider(payment, transaction) {
    try {
      const yookassa = require('yookassa');
      const yooKassa = yookassa({
        shopId: process.env.YOOKASSA_SHOP_ID,
        secretKey: process.env.YOOKASSA_SECRET_KEY
      });

      const paymentData = {
        amount: {
          value: (payment.amount / 100).toFixed(2), // Конвертируем в рубли
          currency: payment.currency
        },
        payment_method_data: {
          type: 'bank_card'
        },
        confirmation: {
          type: 'redirect',
          return_url: `${process.env.FRONTEND_URL}/payment/success`
        },
        description: payment.description || `Оплата подписки #${payment.id}`,
        metadata: {
          payment_id: payment.id,
          user_id: payment.user_id
        },
        capture: true, // Автоматическое списание
        save_payment_method: false // Не сохраняем карту по умолчанию
      };

      const response = await yooKassa.createPayment(paymentData, uuidv4());
      
      return {
        id: response.id,
        status: response.status,
        confirmation_url: response.confirmation.confirmation_url,
        created_at: response.created_at
      };

    } catch (error) {
      logger.error('Ошибка YooKassa:', error);
      
      if (error.type === 'error' && error.code) {
        switch (error.code) {
          case 'invalid_request':
            throw new PaymentError('Неверный запрос к платежному провайдеру', 'PROVIDER_INVALID_REQUEST');
          case 'insufficient_funds':
            throw new PaymentError('Недостаточно средств на карте', 'INSUFFICIENT_FUNDS');
          case 'payment_method_limit_exceeded':
            throw new PaymentError('Лимит платежного метода превышен', 'PAYMENT_METHOD_LIMIT');
          default:
            throw new PaymentError(`Ошибка платежного провайдера: ${error.description}`, 'PROVIDER_ERROR');
        }
      }
      
      throw error;
    }
  }

  /**
   * Маскирование конфиденциальных данных для логирования
   * @private
   */
  sanitizePaymentData(paymentData) {
    const sanitized = { ...paymentData };
    
    delete sanitized.card_number;
    delete sanitized.card_cvc;
    delete sanitized.card_expiry;
    
    if (sanitized.email) {
      const [local, domain] = sanitized.email.split('@');
      sanitized.email = `${local[0]}***@${domain}`;
    }
    
    return sanitized;
  }

  /**
   * Маскирование данных вебхука
   * @private
   */
  sanitizeWebhookData(webhookData) {
    const sanitized = JSON.parse(JSON.stringify(webhookData));
    
    if (sanitized.object && sanitized.object.payment_method) {
      delete sanitized.object.payment_method.card;
      delete sanitized.object.payment_method.account_number;
    }
    
    return sanitized;
  }

  async createInvoice(payment, transaction) {
    const invoiceNumber = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    return await this.models.Invoice.create({
      payment_id: payment.id,
      user_id: payment.user_id,
      subscription_id: payment.subscription_id,
      invoice_number: invoiceNumber,
      amount: payment.amount,
      currency: payment.currency,
      due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Через 7 дней
      status: 'pending'
    }, { transaction });
  }
}

module.exports = PaymentService;