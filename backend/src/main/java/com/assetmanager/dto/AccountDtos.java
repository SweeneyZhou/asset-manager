package com.assetmanager.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 账户与快照相关 DTO。金额以字符串序列化（保留两位小数）。
 */
public final class AccountDtos {

    private AccountDtos() {
    }

    public record AccountView(
            Long id,
            String name,
            String type,
            String typeLabel,
            String nature,
            BigDecimal balance,
            OffsetDateTime lastSnapshotAt,
            long pendingGapCount,
            int sortOrder,
            String institution,
            String accountNoTail,
            LocalDate startDate,
            String status,
            int version,
            String remark
    ) {
    }

    public record AccountDetailView(
            AccountView account,
            BigDecimal monthIn,
            BigDecimal monthOut
    ) {
    }

    public record AccountCreateRequest(
            String name,
            String type,
            String nature,
            BigDecimal balance,
            LocalDate startDate,
            String institution,
            String accountNoTail,
            String remark
    ) {
    }

    public record AccountUpdateRequest(
            String name,
            String type,
            String institution,
            String accountNoTail,
            String remark,
            Integer sortOrder
    ) {
    }

    public record SnapshotView(
            Long id,
            OffsetDateTime snapshotAt,
            BigDecimal balance,
            String source,
            String remark,
            OffsetDateTime createdAt,
            boolean initial
    ) {
    }

    public record FlowInput(
            LocalDate occurredOn,
            String direction,
            BigDecimal amount,
            Long categoryId,
            String remark,
            OffsetDateTime occurredAt
    ) {
    }

    public record SnapshotCreateRequest(
            OffsetDateTime snapshotAt,
            BigDecimal balance,
            String remark,
            String source,
            Boolean overwrite,
            Integer version,
            List<FlowInput> flows
    ) {
    }

    public record SnapshotUpdateRequest(
            BigDecimal balance,
            OffsetDateTime snapshotAt,
            String remark
    ) {
    }

    public record SnapshotPreviewRequest(
            OffsetDateTime snapshotAt,
            BigDecimal balance,
            List<FlowInput> flows
    ) {
    }

    public record SnapshotPreview(
            BigDecimal previousBalance,
            OffsetDateTime previousAt,
            BigDecimal flowIn,
            BigDecimal flowOut,
            BigDecimal expectedBalance,
            BigDecimal gapAmount,
            String gapType,
            String scope
    ) {
    }

    public record SnapshotResult(
            SnapshotView snapshot,
            BigDecimal accountBalance,
            ReconDtos.IntervalView reconciliation,
            List<ReconDtos.IntervalView> affectedIntervals
    ) {
    }
}
