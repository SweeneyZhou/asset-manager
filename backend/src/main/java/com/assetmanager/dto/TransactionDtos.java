package com.assetmanager.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public final class TransactionDtos {

    private TransactionDtos() {
    }

    public record TransactionView(
            Long id,
            Long accountId,
            String accountName,
            OffsetDateTime occurredAt,
            String direction,
            BigDecimal amount,
            Long categoryId,
            String categoryName,
            String source,
            Long transferGroupId,
            String transferPeer,
            Long installmentPeriodId,
            String remark,
            boolean editable,
            boolean deletable,
            String installmentLabel
    ) {
    }

    public record CreateRequest(
            Long accountId,
            OffsetDateTime occurredAt,
            String direction,
            BigDecimal amount,
            Long categoryId,
            String remark
    ) {
    }

    public record UpdateRequest(
            OffsetDateTime occurredAt,
            BigDecimal amount,
            Long categoryId,
            String remark
    ) {
    }

    public record TransferRequest(
            Long fromAccountId,
            Long toAccountId,
            BigDecimal amount,
            OffsetDateTime occurredAt,
            String remark
    ) {
    }

    public record TransferView(
            Long transferGroupId,
            TransactionView from,
            TransactionView to
    ) {
    }

    public record CategoryView(
            Long id,
            String name,
            String direction,
            boolean system,
            int sortOrder
    ) {
    }
}
