const logger = require('../utils/logger');

class NotificationService {
  constructor(models) {
    this.models = models;
  }

  
  async sendPaymentCreatedNotification(payment, user) {
    try {
      const emailData = {
        to: user.email,
        subject: 'Создан новый платеж',
        template: 'payment_created',
        context: {
          user_name: user.name,
          payment_id: payment.id,
          amount: (payment.amount / 100).toFixed(2),
          currency: payment.currency,
          description: payment.description,
          payment_url: payment.provider_data?.confirmation_url
        }
      };

      await this.sendEmail(emailData);
      

      logger.info(`Уведомление о создании платежа отправлено: ${payment.id}`);

    } catch (error) {
      logger.error('Ошибка отправки уведомления о создании платежа:', error);
    }
  }

  async sendPaymentSuccessNotification(payment, user) {
    try {
      const emailData = {
        to: user.email,
        subject: 'Платеж успешно завершен',
        template: 'payment_success',
        context: {
          user_name: user.name,
          payment_id: payment.id,
          amount: (payment.amount / 100).toFixed(2),
          currency: payment.currency,
          paid_at: payment.paid_at,
          invoice_number: payment.invoice?.invoice_number
        }
      };

      await this.sendEmail(emailData);
      
      if (payment.subscription_id) {
        await this.sendSubscriptionUpdatedNotification(payment.subscription, user);
      }

      logger.info(`Уведомление об успешном платеже отправлено: ${payment.id}`);

    } catch (error) {
      logger.error('Ошибка отправки уведомления об успешном платеже:', error);
    }
  }

  async sendPaymentFailedNotification(payment, user, reason) {
    try {
      const emailData = {
        to: user.email,
        subject: 'Платеж не прошел',
        template: 'payment_failed',
        context: {
          user_name: user.name,
          payment_id: payment.id,
          amount: (payment.amount / 100).toFixed(2),
          currency: payment.currency,
          reason: reason || 'Неизвестная ошибка',
          retry_url: `${process.env.FRONTEND_URL}/payment/retry/${payment.id}`
        }
      };

      await this.sendEmail(emailData);
      

      logger.info(`Уведомление о неудачном платеже отправлено: ${payment.id}`);

    } catch (error) {
      logger.error('Ошибка отправки уведомления о неудачном платеже:', error);
    }
  }

  async sendRefundNotification(payment, user, refundAmount, reason) {
    try {
      const emailData = {
        to: user.email,
        subject: 'Возврат средств',
        template: 'refund_processed',
        context: {
          user_name: user.name,
          payment_id: payment.id,
          original_amount: (payment.amount / 100).toFixed(2),
          refund_amount: (refundAmount / 100).toFixed(2),
          currency: payment.currency,
          reason: reason,
          estimated_arrival: '3-10 рабочих дней'
        }
      };

      await this.sendEmail(emailData);

      logger.info(`Уведомление о возврате отправлено: ${payment.id}`);

    } catch (error) {
      logger.error('Ошибка отправки уведомления о возврате:', error);
    }
  }

  
  async sendInvoiceReminder(invoice, user) {
    try {
      const daysOverdue = Math.floor((new Date() - new Date(invoice.due_date)) / (1000 * 60 * 60 * 24));
      
      const emailData = {
        to: user.email,
        subject: `Напоминание: счет ${invoice.invoice_number} просрочен на ${daysOverdue} дней`,
        template: 'invoice_reminder',
        context: {
          user_name: user.name,
          invoice_number: invoice.invoice_number,
          amount: invoice.getAmountInRubles(),
          currency: invoice.currency,
          due_date: invoice.due_date,
          days_overdue: daysOverdue,
          payment_url: `${process.env.FRONTEND_URL}/invoices/${invoice.id}/pay`
        }
      };

      await this.sendEmail(emailData);
      
      
      await invoice.update({ reminder_sent_at: new Date() });

      logger.info(`Напоминание о счете отправлено: ${invoice.id}`);

    } catch (error) {
      logger.error('Ошибка отправки напоминания о счете:', error);
    }
  }

  /**
   * Отправка email
   * @private
   */
  async sendEmail(emailData) {
    logger.info('Отправка email:', {
      to: emailData.to,
      subject: emailData.subject,
      template: emailData.template
    });
    
    // Реализация с использованием nodemailer и прописыванием почты
  }
}

module.exports = NotificationService;