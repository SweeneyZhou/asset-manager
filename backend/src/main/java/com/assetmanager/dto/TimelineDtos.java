package com.assetmanager.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 时间轴 DTO（设计书第 4 章）。
 */
public final class TimelineDtos {

    private TimelineDtos() {
    }

    /**
     * 时间轴条目。type 取值：SNAPSHOT / IN / OUT / TRANSFER / GAP / INSTALLMENT_DUE /
     * INSTALLMENT_OVERDUE / INSTALLMENT_PAID / INCOME_PLANNED / INCOME_PENDING。
     */
    public record TimelineEntry(
            String type,
            LocalDate date,
            OffsetDateTime at,
            String title,
            String subtitle,
            BigDecimal amount,
            BigDecimal balance,
            String direction,
            Long accountId,
            String accountName,
            String categoryName,
            String status,
            String gapType,
            Long reconciliationId,
            String coverage,
            boolean pendingConfirm,
            Integer seq,
            Integer periods,
            Long installmentPeriodId,
            Long incomePlanPeriodId,
            Integer sortWeight
    ) {
    }

    public record ProjectionSummary(
            boolean overdraftRisk,
            BigDecimal maxShortfall,
            LocalDate riskDate,
            String accountName,
            String note
    ) {
    }

    public record TimelineView(
            LocalDate today,
            String granularity,
            LocalDate from,
            LocalDate to,
            List<TimelineEntry> future,
            List<TimelineEntry> past,
            ReconDtos.PendingGapView pendingGap,
            BigDecimal futureDueTotal,
            BigDecimal futureIncomeTotal,
            BigDecimal pastInTotal,
            BigDecimal pastOutTotal,
            ProjectionSummary projection
    ) {
    }
}
