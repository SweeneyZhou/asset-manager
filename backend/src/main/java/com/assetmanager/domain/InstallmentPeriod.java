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
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 分期期次：未来条目的最小单位；到期确认后生成 OUT 流水（R-67）。
 */
@Entity
@Table(name = "installment_periods")
@Getter
@Setter
@NoArgsConstructor
public class InstallmentPeriod {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "plan_id", nullable = false)
    private Long planId;

    @Column(nullable = false)
    private int seq;

    @Column(name = "due_date", nullable = false)
    private LocalDate dueDate;

    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private InstallmentStatus status = InstallmentStatus.PENDING;

    @Column(name = "account_id", nullable = false)
    private Long accountId;

    @Column(name = "paid_transaction_id")
    private Long paidTransactionId;

    @Column(name = "paid_on")
    private LocalDate paidOn;
}
