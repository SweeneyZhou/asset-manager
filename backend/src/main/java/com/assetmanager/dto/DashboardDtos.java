package com.assetmanager.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public final class DashboardDtos {

    private DashboardDtos() {
    }

    public record UpcomingItem(
            Long periodId,
            Long planId,
            String planName,
            int seq,
            int periods,
            LocalDate dueDate,
            BigDecimal amount,
            Long accountId,
            String accountName,
            String coverage
    ) {
    }

    public record UpcomingView(
            int days,
            BigDecimal totalAmount,
            List<UpcomingItem> items
    ) {
    }

    public record OverviewView(
            BigDecimal netWorth,
            BigDecimal totalAssets,
            BigDecimal totalLiabilities,
            long accountCount,
            OffsetDateTime oldestSnapshotAt,
            String oldestSnapshotAccount,
            ReconDtos.PendingGapView pendingGap,
            List<AccountDtos.AccountView> accounts,
            InstallmentDtos.UpcomingView upcoming,
            List<TimelineDtos.TimelineEntry> recent,
            boolean overdraftRisk,
            BigDecimal overdraftAmount,
            LocalDate overdraftDate
    ) {
    }
}
