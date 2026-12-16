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
 * 分期计划（设计书 2.3.5）：一笔消费分 N 期偿还；扣款日按计划自定义。
 */
@Entity
@Table(name = "installment_plans")
@Getter
@Setter
@NoArgsConstructor
public class InstallmentPlan {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 30)
    private String name;

    @Column(name = "total_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal totalAmount;

    @Column(nullable = false)
    private int periods;

    @Column(name = "period_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal periodAmount;

    @Column(name = "first_due_date", nullable = false)
    private LocalDate firstDueDate;

    @Column(name = "due_day", nullable = false)
    private int dueDay;

    @Column(name = "account_id", nullable = false)
    private Long accountId;

    @Column(name = "fee_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal feeAmount = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "fee_mode", nullable = false, length = 10)
    private FeeMode feeMode = FeeMode.SHARE;

    /** ACTIVE / FINISHED / CANCELLED */
    @Column(nullable = false, length = 12)
    private String status = "ACTIVE";

    @Column(length = 100)
    private String remark;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;
}
