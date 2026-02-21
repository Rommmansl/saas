-- Пользователи системы
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    -- Храним хеш пароля, не сам пароль
    password_hash VARCHAR(255) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Тарифы/планы подписки
CREATE TABLE IF NOT EXISTS subscription_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    -- Стоимость в копейках (для избежания ошибок с плавающей точкой)
    price_per_month INTEGER NOT NULL,
    features JSONB,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Подписки пользователей
CREATE TABLE IF NOT EXISTS subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES subscription_plans(id),
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    -- Типы статусов: pending, active, canceled, expired, suspended
    -- Дата начала и окончания подписки
    start_date DATE,
    end_date DATE,
    -- Автопродление
    auto_renew BOOLEAN DEFAULT true,
    -- Для отслеживания изменений
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);


-- Индекс для частых запросов по пользователю
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);

-- Индекс для фильтрации по статусу
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);

-- Платежи
CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    external_id VARCHAR(255), -- ID платежа во внешней системе (ЮKassa и т.д.)
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES subscriptions(id),
    -- Информация о платеже
    amount INTEGER NOT NULL, -- Сумма в копейках
    currency VARCHAR(3) DEFAULT 'RUB',
    description VARCHAR(500),
    -- Статус платежа
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    -- Возможные статусы: pending, waiting_for_capture, succeeded, canceled, failed
    -- Провайдер платежей
    provider VARCHAR(50) NOT NULL, -- 'yookassa', 'tbank', 'sberbank'
    provider_data JSONB, -- Дополнительные данные от провайдера
    -- Метод оплаты
    payment_method VARCHAR(50), -- 'bank_card', 'apple_pay', 'google_pay', 'sbp'
    -- Для возвратов
    is_refunded BOOLEAN DEFAULT false,
    refund_amount INTEGER DEFAULT 0,
    refund_reason TEXT,
    -- Конфиденциальные данные (храним замаскированными)
    card_last4 VARCHAR(4),
    card_brand VARCHAR(20),
    -- Временные метки
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    paid_at TIMESTAMP WITH TIME ZONE
    
);

-- Индексы для оптимизации запросов
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);

CREATE INDEX IF NOT EXISTS idx_payments_external_id ON payments(external_id);

CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

CREATE INDEX IF NOT EXISTS idx_payments_created_at ON payments(created_at);

-- Счета/инвойсы
CREATE TABLE IF NOT EXISTS invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID REFERENCES payments(id),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES subscriptions(id),
    -- Номер счета (уникальный для системы)
    invoice_number VARCHAR(50) UNIQUE NOT NULL,
    -- Данные счета
    amount INTEGER NOT NULL,
    currency VARCHAR(3) DEFAULT 'RUB',
    due_date DATE NOT NULL,
    -- Статус
    status VARCHAR(50) DEFAULT 'pending', -- pending, paid, overdue, canceled
    -- PDF или HTML счета
    pdf_url VARCHAR(500),
    html_content TEXT,
    -- Для уведомлений
    sent_at TIMESTAMP WITH TIME ZONE,
    reminder_sent_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    
);

CREATE INDEX IF NOT EXISTS idx_invoices_user_id ON invoices(user_id);

CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);

CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date);

-- История изменений платежей (для аудита)
CREATE TABLE IF NOT EXISTS payment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
    event_type VARCHAR(100) NOT NULL,
    old_status VARCHAR(50),
    new_status VARCHAR(50) NOT NULL,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    
);

CREATE INDEX IF NOT EXISTS idx_invoicidx_payment_events_payment_ides_due_date ON payment_events(payment_id);  

CREATE INDEX IF NOT EXISTS idx_payment_events_created_at ON payment_events(created_at);

-- Предотвращение дублирования платежей
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_external_id_provider ON payments(external_id, provider) 
WHERE external_id IS NOT NULL;

-- Создаем триггер для обновления updated_at
-- CREATE OR REPLACE FUNCTION update_updated_at_column()
-- RETURNS TRIGGER AS 
-- $$
-- BEGIN
--     NEW.updated_at = CURRENT_TIMESTAMP;
--     RETURN NEW;
-- END;
-- $$ 
-- language 'plpgsql';

CREATE OR REPLACE FUNCTION update_updated_at_column() 
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Применяем триггеры к таблицам
CREATE TRIGGER update_users_updated_at 
    BEFORE UPDATE ON users 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_subscriptions_updated_at 
    BEFORE UPDATE ON subscriptions 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_payments_updated_at 
    BEFORE UPDATE ON payments 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_invoices_updated_at 
    BEFORE UPDATE ON invoices 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();