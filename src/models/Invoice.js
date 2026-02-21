const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class Invoice extends Model {
    static associate(models) {
      Invoice.belongsTo(models.Payment, {
        foreignKey: 'payment_id',
        as: 'payment'
      });
      Invoice.belongsTo(models.User, {
        foreignKey: 'user_id',
        as: 'user'
      });
      Invoice.belongsTo(models.Subscription, {
        foreignKey: 'subscription_id',
        as: 'subscription'
      });
    }

    // Проверка просрочен ли счет
    isOverdue() {
      return this.status === 'pending' && 
             new Date(this.due_date) < new Date();
    }

    // Получение суммы в рублях
    getAmountInRubles() {
      return (this.amount / 100).toFixed(2);
    }

    async updateStatus(newStatus) {
      const oldStatus = this.status;
      await this.update({ status: newStatus });
    }
  }

  Invoice.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    payment_id: {
      type: DataTypes.UUID,
      references: {
        model: 'payments',
        key: 'id'
      }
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
    invoice_number: {
      type: DataTypes.STRING(50),
      unique: true,
      allowNull: false,
      comment: 'Уникальный номер счета'
    },
    amount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        min: 1
      }
    },
    currency: {
      type: DataTypes.STRING(3),
      defaultValue: 'RUB',
      validate: {
        isIn: [['RUB', 'USD', 'EUR']]
      }
    },
    due_date: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },
    status: {
      type: DataTypes.STRING(50),
      defaultValue: 'pending',
      validate: {
        isIn: [['pending', 'paid', 'overdue', 'canceled']]
      }
    },
    pdf_url: {
      type: DataTypes.STRING(500),
      validate: {
        isUrl: true
      }
    },
    html_content: {
      type: DataTypes.TEXT,
      comment: 'HTML содержимое счета для отображения'
    },
    sent_at: {
      type: DataTypes.DATE,
      comment: 'Когда счет был отправлен пользователю'
    },
    reminder_sent_at: {
      type: DataTypes.DATE,
      comment: 'Когда было отправлено напоминание'
    }
  }, {
    sequelize,
    modelName: 'Invoice',
    tableName: 'invoices',
    timestamps: true,
    underscored: true,
    hooks: {
      beforeUpdate: async (invoice) => {
        if (invoice.status === 'pending' && 
            invoice.due_date && 
            new Date(invoice.due_date) < new Date()) {
          invoice.status = 'overdue';
        }
      }
    },
    indexes: [
      {
        fields: ['user_id', 'status']
      },
      {
        fields: ['due_date']
      }
    ]
  });

  return Invoice;
};