package com.assetmanager.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class IncomeDtos {

    private IncomeDtos() {
    }

    public record PeriodView(
            Long id,
            Long planId,
            LocalDate periodDate,
            BigDecimal plannedAmount,
            BigDecimal actualAmount,
            LocalDate actualDate,
            String status,
            String planName,
            String accountName,
            Long accountId,
            boolean confirmable
    ) {
    }

    public record PlanView(
            Long id,
            String name,
            BigDecimal amount,
            int periodDay,
            Long accountId,
            String accountName,
            Long categoryId,
            String categoryName,
            LocalDate startMonth,
            LocalDate endMonth,
            String status,
            LocalDate nextDate,
            BigDecimal nextAmount,
            int receivedCount,
            int totalCount,
            LocalDate lastPeriodDate,
            String remark
    ) {
    }

    public record PlanDetailView(
            PlanView plan,
            List<PeriodView> periods
    ) {
    }

    /** 单笔收入（非工资）：未来为预计，确认后为已到账。 */
    public record RecordView(
            Long id,
            LocalDate expectedDate,
            LocalDate actualDate,
            BigDecimal amount,
            Long accountId,
            String accountName,
            Long categoryId,
            String categoryName,
            String status,
            String remark
    ) {
    }

    public record CreateRequest(
            String name,
            BigDecimal amount,
            Integer periodDay,
            Long accountId,
            Long categoryId,
            LocalDate startMonth,
            LocalDate endMonth,
            String remark,
            Integer months
    ) {
    }

    public record UpdateRequest(
            String name,
            BigDecimal amount,
            Integer periodDay,
            Long accountId,
            Long categoryId,
            LocalDate endMonth,
            String remark
    ) {
    }

    public record ConfirmRequest(
            LocalDate actualDate,
            BigDecimal actualAmount
    ) {
    }

    /** 单笔收入录入：日期在过去/今天直接入账，在未来只记预计到账日。 */
    public record RecordCreateRequest(
            BigDecimal amount,
            LocalDate date,
            Long accountId,
            Long categoryId,
            String remark
    ) {
    }

    public record RecordConfirmRequest(
            LocalDate actualDate,
            BigDecimal actualAmount
    ) {
    }

    public record ExtendRequest(
            Integer months
    ) {
    }

    public record SummaryView(
            int activeCount,
            BigDecimal monthlyTotal,
            LocalDate nextDate,
            String nextName,
            BigDecimal nextAmount
    ) {
    }
}
