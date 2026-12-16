package com.assetmanager.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.assetmanager.domain.FeeMode;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 分期拆分与扣款日规则（R-08、R-61、R-62）。
 */
class InstallmentRulesTest {

    @Test
    @DisplayName("手续费均摊：6,000 + 120 / 12 期 = 每期 510，合计等于总额")
    void feeSharedAcrossPeriods() {
        List<BigDecimal> amounts = InstallmentService.splitAmounts(
                new BigDecimal("6000.00"), new BigDecimal("120.00"), 12, FeeMode.SHARE);

        assertThat(amounts).hasSize(12);
        assertThat(amounts.get(0)).isEqualByComparingTo("510.00");
        assertThat(amounts.stream().reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo("6120.00");
    }

    @Test
    @DisplayName("手续费一次性计入首期：首期 620，其余 500")
    void feeOnFirstPeriod() {
        List<BigDecimal> amounts = InstallmentService.splitAmounts(
                new BigDecimal("6000.00"), new BigDecimal("120.00"), 12, FeeMode.FIRST);

        assertThat(amounts.get(0)).isEqualByComparingTo("620.00");
        assertThat(amounts.get(1)).isEqualByComparingTo("500.00");
        assertThat(amounts.stream().reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo("6120.00");
    }

    @Test
    @DisplayName("除不尽的舍入差由末期吸收：1000 / 3 期 = 333.33 ×2 + 333.34")
    void roundingGapGoesToLastPeriod() {
        List<BigDecimal> amounts = InstallmentService.splitAmounts(
                new BigDecimal("1000.00"), BigDecimal.ZERO, 3, FeeMode.SHARE);

        assertThat(amounts.get(0)).isEqualByComparingTo("333.33");
        assertThat(amounts.get(2)).isEqualByComparingTo("333.34");
        assertThat(amounts.stream().reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo("1000.00");
    }

    @Test
    @DisplayName("扣款日 31 号遇小月顺延到月末（2 月 28 日）")
    void dueDayFallsBackToMonthEnd() {
        List<LocalDate> dates = InstallmentService.dueDates(LocalDate.of(2026, 1, 31), 31, 3);

        assertThat(dates).containsExactly(
                LocalDate.of(2026, 1, 31),
                LocalDate.of(2026, 2, 28),
                LocalDate.of(2026, 3, 31));
    }

    @Test
    @DisplayName("扣款日 30 号遇 2 月顺延到 28 日")
    void dueDay30InFebruary() {
        List<LocalDate> dates = InstallmentService.dueDates(LocalDate.of(2026, 1, 30), 30, 2);

        assertThat(dates.get(1)).isEqualTo(LocalDate.of(2026, 2, 28));
    }
}
