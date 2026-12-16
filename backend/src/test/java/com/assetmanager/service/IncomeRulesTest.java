package com.assetmanager.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 工资计划的期次生成新规则：起始月份之后自动生成、至少覆盖未来 12 个月、小月顺延。
 */
class IncomeRulesTest {

    @Test
    @DisplayName("每月 28 日：从起始月份起生成到目标月份，含首尾共 13 期")
    void generatesMonthlySalaryDates() {
        List<LocalDate> dates = IncomePlanService.periodDates(
                LocalDate.of(2026, 12, 1), 28, YearMonth.of(2027, 12));

        assertThat(dates).hasSize(13);
        assertThat(dates.get(0)).isEqualTo(LocalDate.of(2026, 12, 28));
        assertThat(dates.get(dates.size() - 1)).isEqualTo(LocalDate.of(2027, 12, 28));
    }

    @Test
    @DisplayName("工资日 31 号遇小月顺延到月末")
    void salaryDayFallsBackToMonthEnd() {
        List<LocalDate> dates = IncomePlanService.periodDates(
                LocalDate.of(2026, 1, 1), 31, YearMonth.of(2026, 3));

        assertThat(dates).containsExactly(
                LocalDate.of(2026, 1, 31),
                LocalDate.of(2026, 2, 28),
                LocalDate.of(2026, 3, 31));
    }

    @Test
    @DisplayName("起始月份是本月时，覆盖到本月 + 12 个月，至少 13 期")
    void coverageStartsFromCurrentMonth() {
        assertThat(IncomePlanService.coveredMonths(
                LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 15), 12)).isEqualTo(13);
    }

    @Test
    @DisplayName("起始月份在一年前时，覆盖期数把历史月份一起算入")
    void coverageIncludesPastMonthsSinceStart() {
        assertThat(IncomePlanService.coveredMonths(
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 15), 12)).isEqualTo(24);
    }

    @Test
    @DisplayName("起始月份在未来时，从起始月算到「本月 + 12 个月」")
    void coverageForFutureStartMonth() {
        assertThat(IncomePlanService.coveredMonths(
                LocalDate.of(2027, 3, 1), LocalDate.of(2026, 12, 15), 12)).isEqualTo(10);
    }
}
