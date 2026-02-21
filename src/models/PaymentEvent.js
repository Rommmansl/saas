const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class PaymentEvent extends Model {
    static associate(models) {
      PaymentEvent.belongsTo(models.Payment, {
        foreignKey: 'payment_id',
        as: 'payment'
      });
    }

    getDescription() {
      const eventMap = {
        'payment_created': 'Создан платеж',
        'status_changed': 'Изменен статус платежа',
        'refund_processed': 'Выполнен возврат средств',
        'webhook_received': 'Получен вебхук от провайдера',
        'manual_intervention': 'Ручное вмешательство'
      };
      
      return eventMap[this.event_type] || this.event_type;
    }
  }

  PaymentEvent.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    payment_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'payments',
        key: 'id'
      }
    },
    event_type: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: {
        notEmpty: true
      }
    },
    old_status: {
      type: DataTypes.STRING(50),
      comment: 'Предыдущий статус платежа'
    },
    new_status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      comment: 'Новый статус платежа'
    },
    metadata: {
      type: DataTypes.JSONB,
      defaultValue: {},
      comment: 'Дополнительные метаданные события'
    }
  }, {
    sequelize,
    modelName: 'PaymentEvent',
    tableName: 'payment_events',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['payment_id']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['event_type']
      }
    ]
  });

  return PaymentEvent;
};