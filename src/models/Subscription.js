const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class Subscription extends Model {
    static associate(models) {
      Subscription.belongsTo(models.User, {
        foreignKey: 'user_id',
        as: 'user'
      });
      Subscription.belongsTo(models.SubscriptionPlan, {
        foreignKey: 'plan_id',
        as: 'plan'
      });
      Subscription.hasMany(models.Payment, {
        foreignKey: 'subscription_id',
        as: 'payments'
      });
      Subscription.hasMany(models.Invoice, {
        foreignKey: 'subscription_id',
        as: 'invoices'
      });
    }

    // Проверка активна ли подписка
    isActive() {
      return this.status === 'active' && 
             new Date(this.end_date) > new Date();
    }

    // Проверка необходимости продления
    needsRenewal() {
      const renewalDate = new Date(this.end_date);
      renewalDate.setDate(renewalDate.getDate() - 3); // За 3 дня до окончания
      return this.auto_renew && 
             this.status === 'active' && 
             new Date() >= renewalDate;
    }

    // Получение оставшихся дней
    getRemainingDays() {
      if (!this.end_date) return 0;
      const end = new Date(this.end_date);
      const now = new Date();
      const diffTime = end - now;
      return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    }
  }

  Subscription.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    plan_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'subscription_plans',
        key: 'id'
      }
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'pending',
      validate: {
        isIn: [['pending', 'active', 'canceled', 'expired', 'suspended']]
      }
    },
    start_date: {
      type: DataTypes.DATEONLY,
      comment: 'Дата начала подписки'
    },
    end_date: {
      type: DataTypes.DATEONLY,
      comment: 'Дата окончания подписки'
    },
    auto_renew: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      comment: 'Автоматическое продление подписки'
    }
  }, {
    sequelize,
    modelName: 'Subscription',
    tableName: 'subscriptions',
    timestamps: true,
    underscored: true,
    hooks: {
      beforeUpdate: async (subscription) => {
        if (subscription.end_date && new Date(subscription.end_date) < new Date()) {
          subscription.status = 'expired';
        }
      }
    }
  });

  return Subscription;
};