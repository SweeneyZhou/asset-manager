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
 * 余额快照：snapshot_at 这一时刻的可用余额，是账户余额的唯一来源（INV-01）。
 * 同一账户同一时刻唯一，同日不同时刻可多条（Q-15）。
 */
@Entity
@Table(name = "balance_snapshots")
@Getter
@Setter
@NoArgsConstructor
public class BalanceSnapshot {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "account_id", nullable = false)
    private Long accountId;

    @Column(name = "snapshot_at", nullable = false)
    private OffsetDateTime snapshotAt;

    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal balance;

    /** MANUAL / INITIAL */
    @Column(nullable = false, length = 10)
    private String source = "MANUAL";

    @Column(length = 50)
    private String remark;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;
}
