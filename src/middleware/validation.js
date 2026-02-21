const Joi = require('joi');
const { ValidationError } = require('./errorHandler');

const paymentSchemas = {
  createPayment: Joi.object({
    amount: Joi.number().integer().min(100).max(10000000).required()
      .messages({
        'number.min': 'Минимальная сумма платежа - 1 рубль',
        'number.max': 'Максимальная сумма платежа - 100,000 рублей'
      }),
    subscription_id: Joi.string().uuid().optional(),
    payment_method: Joi.string().valid('bank_card', 'apple_pay', 'google_pay', 'sbp', 'yoomoney')
      .default('bank_card'),
    provider: Joi.string().valid('yookassa', 'tbank', 'sberbank').default('yookassa'),
    description: Joi.string().max(500).optional(),
    save_card: Joi.boolean().default(false)
  }),

  refundPayment: Joi.object({
    reason: Joi.string().max(500).required()
      .messages({
        'any.required': 'Причина возврата обязательна'
      }),
    amount: Joi.number().integer().min(1).optional(),
    notify_user: Joi.boolean().default(true)
  }),

  updatePayment: Joi.object({
    status: Joi.string().valid('pending', 'succeeded', 'canceled', 'failed').optional(),
    description: Joi.string().max(500).optional()
  })
};

const userSchemas = {
  createUser: Joi.object({
    email: Joi.string().email().required(),
    name: Joi.string().min(2).max(255).required(),
    password: Joi.string().min(8).max(100).required()
      .messages({
        'string.min': 'Пароль должен содержать минимум 8 символов'
      })
  }),

  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
  })
};

const validateRequest = (schema, property = 'body') => {
  return (req, res, next) => {
    try {
      const { error, value } = schema.validate(req[property], {
        abortEarly: false,
        stripUnknown: true
      });

      if (error) {
        const details = error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message
        }));
        
        throw new ValidationError('Ошибка валидации данных', details);
      }

      req[property] = value;
      next();
    } catch (error) {
      next(error);
    }
  };
};

const validatePaymentAmount = (minAmount = 100, maxAmount = 10000000) => {
  return (req, res, next) => {
    const { amount } = req.body;
    
    if (amount < minAmount) {
      throw new ValidationError(`Минимальная сумма платежа: ${minAmount/100} руб.`);
    }
    
    if (amount > maxAmount) {
      throw new ValidationError(`Максимальная сумма платежа: ${maxAmount/100} руб.`);
    }
    
    next();
  };
};

const validateCurrency = (allowedCurrencies = ['RUB']) => {
  return (req, res, next) => {
    const { currency } = req.body;
    
    if (currency && !allowedCurrencies.includes(currency)) {
      throw new ValidationError(
        `Неподдерживаемая валюта. Доступные: ${allowedCurrencies.join(', ')}`
      );
    }
    
    next();
  };
};

const validateDateRange = (startField = 'start_date', endField = 'end_date') => {
  return (req, res, next) => {
    const startDate = req.body[startField];
    const endDate = req.body[endField];
    
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      throw new ValidationError('Дата начала не может быть позже даты окончания');
    }
    
    next();
  };
};

module.exports = {
  paymentSchemas,
  userSchemas,
  validateRequest,
  validatePaymentAmount,
  validateCurrency,
  validateDateRange
};