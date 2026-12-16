-- 收入新规则：
-- 1) 工资计划只负责起始月份之后的未来期次自动生成与到期确认；
--    起始月份之前的历史收入不走补录入口，统一用「记一笔收入」录入（分类：工资收入）。
-- 2) 单笔非工资收入支持过去 / 今天 / 未来：过去与今天直接入账，未来只记预计到账日。

CREATE TABLE income_records (
    id             BIGSERIAL PRIMARY KEY,
    expected_date  DATE         NOT NULL,
    actual_date    DATE,
    amount         NUMERIC(18, 2) NOT NULL,
    account_id     BIGINT       NOT NULL REFERENCES asset_accounts (id),
    category_id    BIGINT       NOT NULL REFERENCES categories (id),
    status         VARCHAR(12)  NOT NULL,
    transaction_id BIGINT REFERENCES transactions (id),
    remark         VARCHAR(100),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE income_records IS '单笔收入：未来为预计收入（status=PLANNED），到期确认后生成流水（status=RECEIVED）';

CREATE INDEX idx_income_records_status_date ON income_records (status, expected_date);
