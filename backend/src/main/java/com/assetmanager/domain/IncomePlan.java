package com.assetmanager.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
 * 未来收入计划（设计书 4.8）：不是流水，只用于时间轴预告与余额推演（INV-11）。
 */
@Entity
@Table(name = "income_plans")
@Getter
@Setter
@NoArgsConstructor
public class IncomePlan {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 30)
    private String name;

    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal amount;

    @Column(name = "period_day", nullable = false)
    private int periodDay;

    @Column(name = "account_id", nullable = false)
    private Long accountId;

    @Column(name = "category_id")
    private Long categoryId;

    @Column(name = "start_month", nullable = false)
    private LocalDate startMonth;

    @Column(name = "end_month")
    private LocalDate endMonth;

    /** ACTIVE / FINISHED */
    @Column(nullable = false, length = 12)
    private String status = "ACTIVE";

    @Column(length = 100)
    private String remark;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;
}
