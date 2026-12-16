-- V2: V1.1 第一轮范围（核心对账闭环 + 未来视图）
-- 依据《个人资产管理系统_软件开发设计书_V1.1》第 7 章数据模型。
-- 约定：金额 NUMERIC(18,2)；时间戳 TIMESTAMPTZ；单用户部署（不建 users 表，user_id 由部署唯一使用者隐含）。

-- 账户 ------------------------------------------------------------------
CREATE TABLE asset_accounts (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(20)  NOT NULL,
    type            VARCHAR(16)  NOT NULL,
    nature          VARCHAR(10)  NOT NULL DEFAULT 'ASSET',
    institution     VARCHAR(20),
    account_no_tail VARCHAR(8),
    start_date      DATE         NOT NULL,
    status          VARCHAR(10)  NOT NULL DEFAULT 'ACTIVE',
    sort_order      INT          NOT NULL DEFAULT 0,
    remark          VARCHAR(50),
    version         INT          NOT NULL DEFAULT 1,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

COMMENT ON TABLE asset_accounts IS '资产账户（含负债账户，负债以负数余额存储）';

CREATE UNIQUE INDEX uidx_asset_accounts_name
    ON asset_accounts (LOWER(BTRIM(name)))
    WHERE deleted_at IS NULL;

CREATE INDEX idx_asset_accounts_status ON asset_accounts (status, sort_order);

-- 余额快照 --------------------------------------------------------------
CREATE TABLE balance_snapshots (
    id          BIGSERIAL PRIMARY KEY,
    account_id  BIGINT       NOT NULL REFERENCES asset_accounts (id),
    snapshot_at TIMESTAMPTZ  NOT NULL,
    balance     NUMERIC(18, 2) NOT NULL,
    source      VARCHAR(10)  NOT NULL DEFAULT 'MANUAL',
    remark      VARCHAR(50),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uidx_snapshot_account_at UNIQUE (account_id, snapshot_at)
);

COMMENT ON TABLE balance_snapshots IS '余额快照：某时刻的实时余额，是账户余额的唯一来源';

CREATE INDEX idx_snapshots_account_at_desc ON balance_snapshots (account_id, snapshot_at DESC);

-- 分类 ------------------------------------------------------------------
CREATE TABLE categories (
    id         BIGSERIAL PRIMARY KEY,
    name       VARCHAR(30) NOT NULL,
    direction  VARCHAR(3)  NOT NULL,
    is_system  BOOLEAN     NOT NULL DEFAULT FALSE,
    sort_order INT         NOT NULL DEFAULT 0,
    status     VARCHAR(10) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX uidx_categories_direction_name ON categories (direction, name);

-- 已知流水 --------------------------------------------------------------
CREATE TABLE transactions (
    id                    BIGSERIAL PRIMARY KEY,
    account_id            BIGINT        NOT NULL REFERENCES asset_accounts (id),
    occurred_at           TIMESTAMPTZ   NOT NULL,
    direction             VARCHAR(3)    NOT NULL,
    amount                NUMERIC(18, 2) NOT NULL,
    category_id           BIGINT        REFERENCES categories (id),
    source                VARCHAR(16)   NOT NULL DEFAULT 'MANUAL',
    transfer_group_id     BIGINT,
    installment_period_id BIGINT,
    remark                VARCHAR(100),
    created_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    deleted_at            TIMESTAMPTZ,
    CONSTRAINT chk_transactions_amount CHECK (amount > 0)
);

CREATE INDEX idx_transactions_account_at ON transactions (account_id, occurred_at DESC);
CREATE INDEX idx_transactions_group ON transactions (transfer_group_id);

-- 区间对账 --------------------------------------------------------------
CREATE TABLE reconciliations (
    id                BIGSERIAL PRIMARY KEY,
    account_id        BIGINT         NOT NULL REFERENCES asset_accounts (id),
    start_snapshot_id BIGINT         NOT NULL REFERENCES balance_snapshots (id),
    end_snapshot_id   BIGINT         NOT NULL REFERENCES balance_snapshots (id),
    flow_in           NUMERIC(18, 2) NOT NULL DEFAULT 0,
    flow_out          NUMERIC(18, 2) NOT NULL DEFAULT 0,
    expected_balance  NUMERIC(18, 2) NOT NULL DEFAULT 0,
    gap_amount        NUMERIC(18, 2) NOT NULL DEFAULT 0,
    status            VARCHAR(16)    NOT NULL DEFAULT 'OPEN',
    ignored           BOOLEAN        NOT NULL DEFAULT FALSE,
    computed_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uidx_reconciliation_interval UNIQUE (account_id, start_snapshot_id, end_snapshot_id)
);

CREATE INDEX idx_reconciliations_account_status ON reconciliations (account_id, status);

-- 差额归因 --------------------------------------------------------------
CREATE TABLE gap_attributions (
    id                BIGSERIAL PRIMARY KEY,
    reconciliation_id BIGINT         NOT NULL REFERENCES reconciliations (id),
    category_id       BIGINT         NOT NULL REFERENCES categories (id),
    amount            NUMERIC(18, 2) NOT NULL,
    note              VARCHAR(100),
    created_at        TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    revoked_at        TIMESTAMPTZ,
    CONSTRAINT chk_attribution_amount CHECK (amount > 0)
);

CREATE INDEX idx_attributions_reconciliation ON gap_attributions (reconciliation_id);

-- 分期 ------------------------------------------------------------------
CREATE TABLE installment_plans (
    id             BIGSERIAL PRIMARY KEY,
    name           VARCHAR(30)    NOT NULL,
    total_amount   NUMERIC(18, 2) NOT NULL,
    periods        INT            NOT NULL,
    period_amount  NUMERIC(18, 2) NOT NULL,
    first_due_date DATE           NOT NULL,
    due_day        INT            NOT NULL,
    account_id     BIGINT         NOT NULL REFERENCES asset_accounts (id),
    fee_amount     NUMERIC(18, 2) NOT NULL DEFAULT 0,
    fee_mode       VARCHAR(10)    NOT NULL DEFAULT 'SHARE',
    status         VARCHAR(12)    NOT NULL DEFAULT 'ACTIVE',
    remark         VARCHAR(100),
    created_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_installment_periods CHECK (periods BETWEEN 2 AND 60),
    CONSTRAINT chk_installment_due_day CHECK (due_day BETWEEN 1 AND 31)
);

CREATE INDEX idx_installment_plans_account ON installment_plans (account_id, status);

CREATE TABLE installment_periods (
    id                  BIGSERIAL PRIMARY KEY,
    plan_id             BIGINT         NOT NULL REFERENCES installment_plans (id),
    seq                 INT            NOT NULL,
    due_date            DATE           NOT NULL,
    amount              NUMERIC(18, 2) NOT NULL,
    status              VARCHAR(12)    NOT NULL DEFAULT 'PENDING',
    account_id          BIGINT         NOT NULL REFERENCES asset_accounts (id),
    paid_transaction_id BIGINT         REFERENCES transactions (id),
    paid_on             DATE,
    CONSTRAINT uidx_installment_period_seq UNIQUE (plan_id, seq)
);

CREATE INDEX idx_installment_periods_due ON installment_periods (due_date, status);

-- 未来收入计划 ----------------------------------------------------------
CREATE TABLE income_plans (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(30)    NOT NULL,
    amount      NUMERIC(18, 2) NOT NULL,
    period_day  INT            NOT NULL,
    account_id  BIGINT         NOT NULL REFERENCES asset_accounts (id),
    category_id BIGINT         REFERENCES categories (id),
    start_month DATE           NOT NULL,
    end_month   DATE,
    status      VARCHAR(12)    NOT NULL DEFAULT 'ACTIVE',
    remark      VARCHAR(100),
    created_at  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_income_plan_period_day CHECK (period_day BETWEEN 1 AND 31)
);

CREATE TABLE income_plan_periods (
    id             BIGSERIAL PRIMARY KEY,
    plan_id        BIGINT         NOT NULL REFERENCES income_plans (id),
    period_date    DATE           NOT NULL,
    planned_amount NUMERIC(18, 2) NOT NULL,
    actual_amount  NUMERIC(18, 2),
    actual_date    DATE,
    status         VARCHAR(12)    NOT NULL DEFAULT 'PLANNED',
    transaction_id BIGINT         REFERENCES transactions (id),
    CONSTRAINT uidx_income_plan_period UNIQUE (plan_id, period_date)
);

CREATE INDEX idx_income_plan_periods_date ON income_plan_periods (period_date, status);

-- 审计日志 --------------------------------------------------------------
CREATE TABLE audit_logs (
    id          BIGSERIAL PRIMARY KEY,
    entity      VARCHAR(32) NOT NULL,
    entity_id   BIGINT,
    action      VARCHAR(16) NOT NULL,
    before_json TEXT,
    after_json  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
