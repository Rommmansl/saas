const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class SubscriptionPlan extends Model {
    static associate(models) {
      SubscriptionPlan.hasMany(models.Subscription, {
        foreignKey: 'plan_id',
        as: 'subscriptions'
      });
    }

    getPriceInRubles() {
      return (this.price_per_month / 100).toFixed(2);
    }
  }

  SubscriptionPlan.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: {
        notEmpty: true
      }
    },
    description: {
      type: DataTypes.TEXT
    },
    price_per_month: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        min: 0
      },
      comment: 'Цена в копейках за месяц'
    },
    features: {
      type: DataTypes.JSONB,
      defaultValue: {},
      comment: 'Доступные функции тарифа в формате JSON'
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    }
  }, {
    sequelize,
    modelName: 'SubscriptionPlan',
    tableName: 'subscription_plans',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['is_active']
      }
    ]
  });

  return SubscriptionPlan;
};