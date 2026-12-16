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
import java.time.LocalDate;
import java.time.OffsetDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 单笔收入：非工资类收入，支持过去 / 今天 / 未来录入。
 *
 * <p>未来收入只有预计到账日（expected_date），确认到账后才生成 IN 流水并写 actual_date。</p>
 */
@Entity
@Table(name = "income_records")
@Getter
@Setter
@NoArgsConstructor
public class IncomeRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** 预计到账日；过去/今天录入时等于实际到账日 */
    @Column(name = "expected_date", nullable = false)
    private LocalDate expectedDate;

    @Column(name = "actual_date")
    private LocalDate actualDate;

    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal amount;

    @Column(name = "account_id", nullable = false)
    private Long accountId;

    @Column(name = "category_id", nullable = false)
    private Long categoryId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private IncomePeriodStatus status = IncomePeriodStatus.PLANNED;

    @Column(name = "transaction_id")
    private Long transactionId;

    @Column(length = 100)
    private String remark;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;
}
