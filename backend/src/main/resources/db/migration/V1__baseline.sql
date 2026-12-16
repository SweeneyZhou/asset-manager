-- V1: 骨架基础表
-- 说明：业务表结构等待设计书 V1.1 确认后再新增迁移脚本（V2__xxx.sql）。
--       此处只建立与技术骨架相关的最小表，用于验证连接、迁移与 JPA 校验链路。

CREATE TABLE IF NOT EXISTS app_metadata (
    meta_key   VARCHAR(100) PRIMARY KEY,
    meta_value VARCHAR(500) NOT NULL,
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE app_metadata IS '应用技术元数据（非业务数据）';

INSERT INTO app_metadata (meta_key, meta_value, updated_at)
VALUES ('schema_version', '1', NOW())
ON CONFLICT (meta_key) DO NOTHING;
