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
 * 收入计划期次：预计到账日与实际到账（可改日期与金额，Q-16）。
 */
@Entity
@Table(name = "income_plan_periods")
@Getter
@Setter
@NoArgsConstructor
public class IncomePlanPeriod {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "plan_id", nullable = false)
    private Long planId;

    @Column(name = "period_date", nullable = false)
    private LocalDate periodDate;

    @Column(name = "planned_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal plannedAmount;

    @Column(name = "actual_amount", precision = 18, scale = 2)
    private BigDecimal actualAmount;

    @Column(name = "actual_date")
    private LocalDate actualDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private IncomePeriodStatus status = IncomePeriodStatus.PLANNED;

    @Column(name = "transaction_id")
    private Long transactionId;
}
