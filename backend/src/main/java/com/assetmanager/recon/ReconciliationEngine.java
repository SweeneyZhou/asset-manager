package com.assetmanager.recon;

import com.assetmanager.domain.Direction;
import com.assetmanager.domain.InstallmentStatus;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * 对账引擎（设计书 3.2、3.9）。纯函数，不依赖数据库，便于对拍与单测。
 *
 * <pre>
 * 区间 I(i) = ( t(i) , t(i+1) ]     流水时刻 s 满足 t(i) &lt; s &lt;= t(i+1)
 * Expected(i) = B(i) + In(i) - Out(i)
 * Gap(i)      = B(i+1) - Expected(i)
 * </pre>
 */
public final class ReconciliationEngine {

    private ReconciliationEngine() {
    }

    public record SnapshotPoint(long id, OffsetDateTime at, BigDecimal balance) {
    }

    public record FlowPoint(long id, OffsetDateTime at, Direction direction, BigDecimal amount) {
    }

    public enum GapType {
        UNKNOWN_IN,
        UNKNOWN_OUT,
        FLAT
    }

    public record IntervalResult(
            long startSnapshotId,
            OffsetDateTime startAt,
            BigDecimal openingBalance,
            long endSnapshotId,
            OffsetDateTime endAt,
            BigDecimal closingBalance,
            BigDecimal flowIn,
            BigDecimal flowOut,
            BigDecimal expectedBalance,
            BigDecimal gapAmount
    ) {
        public GapType gapType() {
            if (gapAmount.compareTo(BigDecimal.ZERO) < 0) {
                return GapType.UNKNOWN_OUT;
            }
            if (gapAmount.compareTo(BigDecimal.ZERO) > 0) {
                return GapType.UNKNOWN_IN;
            }
            return GapType.FLAT;
        }

        /** Invariant INV-02: 期初 + 进项 - 出项 + 差额 = 期末。 */
        public boolean invariantHolds() {
            BigDecimal end = openingBalance.add(flowIn).subtract(flowOut).add(gapAmount);
            return end.setScale(2, RoundingMode.HALF_UP).compareTo(closingBalance.setScale(2, RoundingMode.HALF_UP)) == 0;
        }
    }

    public static List<IntervalResult> compute(List<SnapshotPoint> snapshots, List<FlowPoint> flows) {
        List<SnapshotPoint> ordered = new ArrayList<>(snapshots);
        ordered.sort(Comparator.comparing(SnapshotPoint::at).thenComparingLong(SnapshotPoint::id));

        List<FlowPoint> flowList = new ArrayList<>(flows);
        flowList.sort(Comparator.comparing(FlowPoint::at).thenComparingLong(FlowPoint::id));

        List<IntervalResult> results = new ArrayList<>();
        for (int i = 0; i + 1 < ordered.size(); i++) {
            SnapshotPoint start = ordered.get(i);
            SnapshotPoint end = ordered.get(i + 1);

            BigDecimal in = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            BigDecimal out = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            for (FlowPoint flow : flowList) {
                if (flow.at().isAfter(start.at()) && !flow.at().isAfter(end.at())) {
                    if (flow.direction() == Direction.IN) {
                        in = in.add(flow.amount());
                    } else {
                        out = out.add(flow.amount());
                    }
                }
            }

            BigDecimal opening = scale(start.balance());
            BigDecimal closing = scale(end.balance());
            BigDecimal expected = opening.add(in).subtract(out).setScale(2, RoundingMode.HALF_UP);
            BigDecimal gap = closing.subtract(expected).setScale(2, RoundingMode.HALF_UP);

            results.add(new IntervalResult(start.id(), start.at(), opening,
                    end.id(), end.at(), closing, scale(in), scale(out), expected, gap));
        }
        return results;
    }

    private static BigDecimal scale(BigDecimal value) {
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    /**
     * 充足性判定（设计书 4.4.1）：
     * projected = balance + income(<=t) - pending(<=t)。
     * projected < 0 → 不足；projected < 下一期待扣金额 → 临界；否则充足。
     */
    public static String coverage(BigDecimal balance, BigDecimal pendingUpTo, BigDecimal incomeUpTo,
                                  BigDecimal nextPendingAfter) {
        BigDecimal projected = balance.add(incomeUpTo).subtract(pendingUpTo).setScale(2, RoundingMode.HALF_UP);
        if (projected.compareTo(BigDecimal.ZERO) < 0) {
            return "SHORT";
        }
        if (nextPendingAfter != null && nextPendingAfter.compareTo(BigDecimal.ZERO) > 0
                && projected.compareTo(nextPendingAfter) < 0) {
            return "TIGHT";
        }
        return "OK";
    }

    /** 期次是否已到期未确认（R-64）。 */
    public static boolean isOverdue(java.time.LocalDate dueDate, java.time.LocalDate today,
                                    InstallmentStatus status) {
        return status == InstallmentStatus.PENDING && dueDate.isBefore(today);
    }
}
