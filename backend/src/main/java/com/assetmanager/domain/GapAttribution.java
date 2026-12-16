package com.assetmanager.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 差额归因：给差额贴分类标签，不改变任何金额（设计书 2.3.4、3.7）。
 */
@Entity
@Table(name = "gap_attributions")
@Getter
@Setter
@NoArgsConstructor
public class GapAttribution {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "reconciliation_id", nullable = false)
    private Long reconciliationId;

    @Column(name = "category_id", nullable = false)
    private Long categoryId;

    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal amount;

    @Column(length = 100)
    private String note;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    /** 非空表示已撤销/已归档，不再参与金额与提醒。 */
    @Column(name = "revoked_at")
    private OffsetDateTime revokedAt;
}
