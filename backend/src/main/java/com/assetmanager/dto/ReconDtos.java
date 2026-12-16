package com.assetmanager.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 区间对账与差额归因 DTO。
 */
public final class ReconDtos {

    private ReconDtos() {
    }

    public record AttributionView(
            Long id,
            Long categoryId,
            String categoryName,
            BigDecimal amount,
            String note,
            OffsetDateTime createdAt
    ) {
    }

    public record AttributionItem(
            Long categoryId,
            BigDecimal amount,
            String note
    ) {
    }

    public record AttributionRequest(
            List<AttributionItem> items
    ) {
    }

    public record IntervalView(
            Long id,
            Long accountId,
            String accountName,
            OffsetDateTime startAt,
            OffsetDateTime endAt,
            BigDecimal openingBalance,
            BigDecimal flowIn,
            BigDecimal flowOut,
            BigDecimal expectedBalance,
            BigDecimal closingBalance,
            BigDecimal gapAmount,
            String gapType,
            String status,
            boolean ignored,
            BigDecimal attributedAmount,
            BigDecimal remainingAmount,
            long transactionCount,
            List<AttributionView> attributions,
            OffsetDateTime computedAt
    ) {
    }

    public record PendingGapView(
            long count,
            BigDecimal totalAmount
    ) {
    }
}
