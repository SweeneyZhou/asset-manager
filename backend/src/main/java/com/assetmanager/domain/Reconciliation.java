package com.assetmanager.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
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
 * 区间对账：相邻两条快照之间的差额（设计书 2.3.4）。
 * 差额由快照与流水决定，不可直接编辑；status 由归因推导。
 */
@Entity
@Table(name = "reconciliations")
@Getter
@Setter
@NoArgsConstructor
public class Reconciliation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "account_id", nullable = false)
    private Long accountId;

    @Column(name = "start_snapshot_id", nullable = false)
    private Long startSnapshotId;

    @Column(name = "end_snapshot_id", nullable = false)
    private Long endSnapshotId;

    @Column(name = "flow_in", nullable = false, precision = 18, scale = 2)
    private BigDecimal flowIn = BigDecimal.ZERO;

    @Column(name = "flow_out", nullable = false, precision = 18, scale = 2)
    private BigDecimal flowOut = BigDecimal.ZERO;

    @Column(name = "expected_balance", nullable = false, precision = 18, scale = 2)
    private BigDecimal expectedBalance = BigDecimal.ZERO;

    @Column(name = "gap_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal gapAmount = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ReconStatus status = ReconStatus.OPEN;

    @Column(nullable = false)
    private boolean ignored;

    @Column(name = "computed_at", nullable = false)
    private OffsetDateTime computedAt;
}
