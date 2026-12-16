package com.assetmanager.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class InstallmentDtos {

    private InstallmentDtos() {
    }

    public record PeriodView(
            Long id,
            Long planId,
            int seq,
            LocalDate dueDate,
            BigDecimal amount,
            String status,
            String coverage,
            Long accountId,
            String accountName,
            LocalDate paidOn,
            boolean overdue
    ) {
    }

    public record PlanView(
            Long id,
            String name,
            BigDecimal totalAmount,
            int periods,
            BigDecimal periodAmount,
            BigDecimal paidAmount,
            BigDecimal remainingAmount,
            BigDecimal feeAmount,
            String feeMode,
            int dueDay,
            LocalDate firstDueDate,
            LocalDate nextDueDate,
            BigDecimal nextAmount,
            String coverage,
            Long accountId,
            String accountName,
            String status,
            String remark,
            int paidCount,
            int pendingCount
    ) {
    }

    public record PlanDetailView(
            PlanView plan,
            List<PeriodView> periods,
            ProjectionDtos.ProjectionView projection
    ) {
    }

    public record CreateRequest(
            String name,
            BigDecimal totalAmount,
            Integer periods,
            LocalDate firstDueDate,
            Integer dueDay,
            Long accountId,
            BigDecimal feeAmount,
            String feeMode,
            String remark
    ) {
    }

    public record UpdateRequest(
            String name,
            Long accountId,
            String remark
    ) {
    }

    public record PayRequest(
            LocalDate paidOn
    ) {
    }

    public record UpcomingView(
            int days,
            BigDecimal totalAmount,
            List<PeriodView> items
    ) {
    }
}
