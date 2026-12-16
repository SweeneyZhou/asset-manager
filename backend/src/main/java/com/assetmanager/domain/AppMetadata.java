package com.assetmanager.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;

/**
 * 技术性元数据表（非业务实体）：记录库结构版本等运行时信息，用于演示 Domain 层约定。
 *
 * <p>业务实体请按设计书 V1.1 新建到本包下，并保持：主键、审计时间字段、不使用 Hibernate 自动建表。</p>
 */
@Entity
@Table(name = "app_metadata")
public class AppMetadata {

    @Id
    @Column(name = "meta_key", nullable = false, length = 100)
    private String metaKey;

    @Column(name = "meta_value", nullable = false, length = 500)
    private String metaValue;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    protected AppMetadata() {
        // for JPA
    }

    public AppMetadata(String metaKey, String metaValue, OffsetDateTime updatedAt) {
        this.metaKey = metaKey;
        this.metaValue = metaValue;
        this.updatedAt = updatedAt;
    }

    public String getMetaKey() {
        return metaKey;
    }

    public String getMetaValue() {
        return metaValue;
    }

    public void setMetaValue(String metaValue) {
        this.metaValue = metaValue;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(OffsetDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}
