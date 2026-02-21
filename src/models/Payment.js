const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class Payment extends Model {
    static associate(models) {
      Payment.belongsTo(models.User, {
        foreignKey: 'user_id',
        as: 'user'
      });
      Payment.belongsTo(models.Subscription, {
        foreignKey: 'subscription_id',
        as: 'subscription'
      });
      Payment.hasOne(models.Invoice, {
        foreignKey: 'payment_id',
        as: 'invoice'
      });
      Payment.hasMany(models.PaymentEvent, {
        foreignKey: 'payment_id',
        as: 'events'
      });
    }

    isRefundable() {
      const refundableStatuses = ['succeeded'];
      const refundPeriod = 24 * 60 * 60 * 1000; // 24 часа
      
      return refundableStatuses.includes(this.status) && 
             !this.is_refunded &&
             Date.now() - new Date(this.paid_at).getTime() < refundPeriod;
    }

    // Маскирование данных карты для логирования
    getMaskedCardData() {
      return {
        last4: this.card_last4,
        brand: this.card_brand,
        masked: `**** **** **** ${this.card_last4}`
      };
    }
  }

  Payment.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    external_id: {
      type: DataTypes.STRING(255),
      unique: true,
      comment: 'Идентификатор платежа во внешней системе'
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    subscription_id: {
      type: DataTypes.UUID,
      references: {
        model: 'subscriptions',
        key: 'id'
      }
    },
    amount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        min: 1 // Минимальная сумма 1 копейка
      },
      comment: 'Сумма в копейках'
    },
    currency: {
      type: DataTypes.STRING(3),
      defaultValue: 'RUB',
      validate: {
        isIn: [['RUB', 'USD', 'EUR']]
      }
    },
    description: {
      type: DataTypes.STRING(500),
      comment: 'Описание платежа для пользователя'
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'pending',
      validate: {
        isIn: [['pending', 'waiting_for_capture', 'succeeded', 'canceled', 'failed']]
      }
    },
    provider: {
      type: DataTypes.STRING(50),
      allowNull: false,
      validate: {
        isIn: [['yookassa', 'tbank', 'sberbank']]
      }
    },
    provider_data: {
      type: DataTypes.JSONB,
      comment: 'Дополнительные данные от платежного провайдера'
    },
    payment_method: {
      type: DataTypes.STRING(50),
      validate: {
        isIn: [['bank_card', 'apple_pay', 'google_pay', 'sbp', 'yoomoney']]
      }
    },
    is_refunded: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    refund_amount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      validate: {
        min: 0
      }
    },
    refund_reason: {
      type: DataTypes.TEXT,
      comment: 'Причина возврата средств'
    },
    card_last4: {
      type: DataTypes.STRING(4),
      validate: {
        len: [4, 4]
      }
    },
    card_brand: {
      type: DataTypes.STRING(20)
    },
    paid_at: {
      type: DataTypes.DATE
    }
  }, {
    sequelize,
    modelName: 'Payment',
    tableName: 'payments',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ['external_id', 'provider']
      },
      {
        fields: ['user_id']
      },
      {
        fields: ['status']
      },
      {
        fields: ['created_at']
      }
    ]
  });

  return Payment;
};