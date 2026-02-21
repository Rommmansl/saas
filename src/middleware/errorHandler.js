const logger = require('../utils/logger');


class AppError extends Error {
  constructor(message, code = 'INTERNAL_ERROR', statusCode = 500, details = null) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

class PaymentError extends AppError {
  constructor(message, code, details = null) {
    super(message, code, 400, details);
  }
}

class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, 'VALIDATION_ERROR', 400, details);
  }
}

class NotFoundError extends AppError {
  constructor(message, details = null) {
    super(message, 'NOT_FOUND', 404, details);
  }
}

class AuthenticationError extends AppError {
  constructor(message, details = null) {
    super(message, 'AUTHENTICATION_ERROR', 401, details);
  }
}

class AuthorizationError extends AppError {
  constructor(message, details = null) {
    super(message, 'AUTHORIZATION_ERROR', 403, details);
  }
}

const errorHandler = (err, req, res, next) => {
  logger.error('Ошибка приложения:', {
    message: err.message,
    code: err.code,
    statusCode: err.statusCode,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    user: req.user ? req.user.id : 'anonymous',
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });

  const statusCode = err.statusCode || 500;
  
  const response = {
    success: false,
    error: {
      message: err.message,
      code: err.code || 'INTERNAL_ERROR'
    }
  };

  if (process.env.NODE_ENV === 'development' && err.details) {
    response.error.details = err.details;
  }

  if (err.name === 'SequelizeValidationError') {
    response.error.message = 'Ошибка валидации данных';
    response.error.details = err.errors.map(e => ({
      field: e.path,
      message: e.message
    }));
  }

  if (err.name === 'SequelizeUniqueConstraintError') {
    response.error.message = 'Нарушение уникальности данных';
    response.error.details = {
      field: err.errors[0].path,
      value: err.errors[0].value
    };
  }

  res.status(statusCode).json(response);
};

const notFoundHandler = (req, res, next) => {
  const error = new NotFoundError(`Ресурс не найден: ${req.originalUrl}`);
  next(error);
};


const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = {
  AppError,
  PaymentError,
  ValidationError,
  NotFoundError,
  AuthenticationError,
  AuthorizationError,
  errorHandler,
  notFoundHandler,
  asyncHandler
};