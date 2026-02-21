const jwt = require('jsonwebtoken');
const { AuthenticationError, AuthorizationError } = require('./errorHandler');
const logger = require('../utils/logger');

/**
 * Middleware для проверки JWT токена
 */
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      throw new AuthenticationError('Токен доступа отсутствует');
    }

    // Верификация токена
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Поиск пользователя в базе данных
    const user = await req.app.locals.models.User.findByPk(decoded.userId, {
      attributes: { exclude: ['password_hash'] }
    });

    if (!user || !user.is_active) {
      throw new AuthenticationError('Пользователь не найден или заблокирован');
    }

    // Добавляем пользователя в запрос
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      is_admin: user.is_admin || false
    };

    // Логирование успешной аутентификации
    logger.debug('Пользователь аутентифицирован', { userId: user.id });

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      next(new AuthenticationError('Неверный токен'));
    } else if (error.name === 'TokenExpiredError') {
      next(new AuthenticationError('Срок действия токена истек'));
    } else {
      next(error);
    }
  }
};

/**
 * Middleware для проверки прав администратора
 */
const requireAdmin = (req, res, next) => {
  if (!req.user || !req.user.is_admin) {
    throw new AuthorizationError('Требуются права администратора');
  }
  next();
};

/**
 * Middleware для проверки прав на доступ к платежу
 */
const checkPaymentOwnership = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const payment = await req.app.locals.models.Payment.findByPk(id);

    if (!payment) {
      throw new AuthorizationError('Платеж не найден');
    }

    // Разрешаем доступ если:
    // 1. Пользователь - владелец платежа
    // 2. Пользователь - администратор
    if (payment.user_id !== userId && !req.user.is_admin) {
      throw new AuthorizationError('Нет доступа к этому платежу');
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Middleware для проверки вебхук секрета
 */
const verifyWebhookSecret = (provider) => (req, res, next) => {
  try {
    const secret = req.headers['x-webhook-secret'] || req.headers['authorization'];
    const expectedSecret = process.env[`${provider.toUpperCase()}_WEBHOOK_SECRET`];

    if (!secret || secret !== expectedSecret) {
      throw new AuthenticationError('Неверный секрет вебхука');
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Генерация JWT токена
 */
const generateToken = (user) => {
  return jwt.sign(
    {
      userId: user.id,
      email: user.email,
      isAdmin: user.is_admin || false
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

module.exports = {
  authenticateToken,
  requireAdmin,
  checkPaymentOwnership,
  verifyWebhookSecret,
  generateToken
};