package com.assetmanager.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * 余额推演 DTO（设计书 4.8）：从最新快照出发，叠加未来收入与待扣期次，只读不写库。
 */
public final class ProjectionDtos {

    private ProjectionDtos() {
    }

    public record ProjectionPoint(
            LocalDate date,
            BigDecimal balance,
            BigDecimal income,
            BigDecimal expense,
            boolean risk
    ) {
    }

    public record ProjectionView(
            Long accountId,
            String accountName,
            BigDecimal startBalance,
            String asOf,
            LocalDate from,
            LocalDate to,
            BigDecimal minBalance,
            LocalDate minDate,
            boolean overdraftRisk,
            BigDecimal maxShortfall,
            LocalDate riskDate,
            String note,
            List<ProjectionPoint> points,
            List<ProjectionPoint> riskPoints
    ) {
    }
}
