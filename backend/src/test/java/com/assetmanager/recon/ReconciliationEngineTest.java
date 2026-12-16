package com.assetmanager.recon;

import static org.assertj.core.api.Assertions.assertThat;

import com.assetmanager.domain.Direction;
import com.assetmanager.recon.ReconciliationEngine.FlowPoint;
import com.assetmanager.recon.ReconciliationEngine.GapType;
import com.assetmanager.recon.ReconciliationEngine.IntervalResult;
import com.assetmanager.recon.ReconciliationEngine.SnapshotPoint;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 对账回归集（设计书 9.3）：AC-02 / AC-05 / AC-06 / AC-07 与 INV-02。
 */
class ReconciliationEngineTest {

    private static final OffsetDateTime T1 = OffsetDateTime.parse("2026-03-01T21:00:00+08:00");
    private static final OffsetDateTime T2 = OffsetDateTime.parse("2026-03-02T21:30:00+08:00");
    private static final OffsetDateTime T3 = OffsetDateTime.parse("2026-03-05T21:00:00+08:00");
    private static final OffsetDateTime T_NEW = OffsetDateTime.parse("2026-03-03T21:00:00+08:00");
    private static final OffsetDateTime NOON = OffsetDateTime.parse("2026-03-02T12:00:00+08:00");

    private static BigDecimal money(String value) {
        return new BigDecimal(value);
    }

    @Test
    @DisplayName("AC-02：2,000 + 9,000 - 200 = 10,800，差额 -1,800（未知出项）")
    void userExample() {
        List<IntervalResult> intervals = ReconciliationEngine.compute(
                List.of(new SnapshotPoint(1, T1, money("2000.00")),
                        new SnapshotPoint(2, T2, money("9000.00"))),
                List.of(new FlowPoint(10, NOON, Direction.IN, money("9000.00")),
                        new FlowPoint(11, NOON, Direction.OUT, money("200.00"))));

        assertThat(intervals).hasSize(1);
        IntervalResult i = intervals.get(0);
        assertThat(i.flowIn()).isEqualByComparingTo("9000.00");
        assertThat(i.flowOut()).isEqualByComparingTo("200.00");
        assertThat(i.expectedBalance()).isEqualByComparingTo("10800.00");
        assertThat(i.gapAmount()).isEqualByComparingTo("-1800.00");
        assertThat(i.gapType()).isEqualTo(GapType.UNKNOWN_OUT);
        assertThat(i.invariantHolds()).isTrue();
    }

    @Test
    @DisplayName("AC-05：修改期初快照金额只影响相邻区间，差额变为 -2,300")
    void modifyOpeningSnapshot() {
        List<IntervalResult> intervals = ReconciliationEngine.compute(
                List.of(new SnapshotPoint(1, T1, money("2500.00")),
                        new SnapshotPoint(2, T2, money("9000.00"))),
                List.of(new FlowPoint(10, NOON, Direction.IN, money("9000.00")),
                        new FlowPoint(11, NOON, Direction.OUT, money("200.00"))));

        assertThat(intervals.get(0).expectedBalance()).isEqualByComparingTo("11300.00");
        assertThat(intervals.get(0).gapAmount()).isEqualByComparingTo("-2300.00");
        assertThat(intervals.get(0).invariantHolds()).isTrue();
    }

    @Test
    @DisplayName("AC-06：插入中间快照拆分为 -5,000 与 +3,200，原 -1,800 消失")
    void insertMiddleSnapshot() {
        // AC-06 示例中 200 元餐饮落在插入点之后（区间2），故用 03-04 的时刻
        OffsetDateTime dining = OffsetDateTime.parse("2026-03-04T12:00:00+08:00");
        List<IntervalResult> intervals = ReconciliationEngine.compute(
                List.of(new SnapshotPoint(1, T1, money("2000.00")),
                        new SnapshotPoint(3, T_NEW, money("6000.00")),
                        new SnapshotPoint(2, T3, money("9000.00"))),
                List.of(new FlowPoint(10, NOON, Direction.IN, money("9000.00")),
                        new FlowPoint(11, dining, Direction.OUT, money("200.00"))));

        assertThat(intervals).hasSize(2);
        assertThat(intervals.get(0).gapAmount()).isEqualByComparingTo("-5000.00");
        assertThat(intervals.get(1).gapAmount()).isEqualByComparingTo("3200.00");
        assertThat(intervals.get(1).gapType()).isEqualTo(GapType.UNKNOWN_IN);
        assertThat(intervals).allMatch(IntervalResult::invariantHolds);
    }

    @Test
    @DisplayName("AC-07：删除中间快照后两区间合并回 -1,800")
    void deleteMiddleSnapshotMerges() {
        List<IntervalResult> intervals = ReconciliationEngine.compute(
                List.of(new SnapshotPoint(1, T1, money("2000.00")),
                        new SnapshotPoint(2, T3, money("9000.00"))),
                List.of(new FlowPoint(10, NOON, Direction.IN, money("9000.00")),
                        new FlowPoint(11, NOON, Direction.OUT, money("200.00"))));

        assertThat(intervals).hasSize(1);
        assertThat(intervals.get(0).gapAmount()).isEqualByComparingTo("-1800.00");
        assertThat(intervals.get(0).invariantHolds()).isTrue();
    }

    @Test
    @DisplayName("边界：区间左开右闭，端点时刻的流水归入前一区间")
    void intervalBoundaryIsLeftOpenRightClosed() {
        List<IntervalResult> intervals = ReconciliationEngine.compute(
                List.of(new SnapshotPoint(1, T1, money("2000.00")),
                        new SnapshotPoint(2, T2, money("11000.00"))),
                List.of(new FlowPoint(10, T1, Direction.IN, money("999.00")),
                        new FlowPoint(11, T2, Direction.IN, money("9000.00"))));

        assertThat(intervals.get(0).flowIn()).isEqualByComparingTo("9000.00");
        assertThat(intervals.get(0).gapAmount()).isEqualByComparingTo("0.00");
        assertThat(intervals.get(0).gapType()).isEqualTo(GapType.FLAT);
    }

    @Test
    @DisplayName("只有一条快照时不存在区间（历史盲区）")
    void singleSnapshotHasNoInterval() {
        assertThat(ReconciliationEngine.compute(
                List.of(new SnapshotPoint(1, T1, money("2000.00"))), List.of())).isEmpty();
    }

    @Test
    @DisplayName("充足性：1,200 余额 + 无收入，500/期 → 充足 / 临界 / 不足")
    void coverageFollowsProjection() {
        BigDecimal balance = money("1200.00");
        assertThat(ReconciliationEngine.coverage(balance, money("500.00"), money("0.00"), money("500.00")))
                .isEqualTo("OK");
        assertThat(ReconciliationEngine.coverage(balance, money("1000.00"), money("0.00"), money("500.00")))
                .isEqualTo("TIGHT");
        assertThat(ReconciliationEngine.coverage(balance, money("1500.00"), money("0.00"), money("500.00")))
                .isEqualTo("SHORT");
        assertThat(ReconciliationEngine.coverage(balance, money("1500.00"), money("2800.00"), money("500.00")))
                .isEqualTo("OK");
    }

    @Test
    @DisplayName("INV-02：随机快照与流水组合下公式恒成立")
    void invariantAlwaysHolds() {
        List<OffsetDateTime> times = List.of(T1, T2, T3, T_NEW);
        for (int round = 0; round < 200; round++) {
            int count = 2 + round % 3;
            List<SnapshotPoint> snapshots = new java.util.ArrayList<>();
            for (int i = 0; i < count; i++) {
                snapshots.add(new SnapshotPoint(i + 1, times.get(i),
                        money(String.valueOf((i + 1) * 1000 + round % 97))));
            }
            List<FlowPoint> flows = new java.util.ArrayList<>();
            for (int i = 0; i < 5; i++) {
                flows.add(new FlowPoint(i + 1, times.get(i % times.size()),
                        i % 2 == 0 ? Direction.IN : Direction.OUT,
                        money(String.valueOf(100 + (round + i * 37) % 900))));
            }
            ReconciliationEngine.compute(snapshots, flows)
                    .forEach(interval -> assertThat(interval.invariantHolds()).isTrue());
        }
    }
}
