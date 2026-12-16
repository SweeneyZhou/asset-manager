package com.assetmanager.common;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;

/**
 * 金额与时间的统一口径：金额两位小数（HALF_UP），时区固定 Asia/Shanghai（R-01、R-13、R-16）。
 */
public final class MoneyTime {

    public static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    public static final BigDecimal MAX_AMOUNT = new BigDecimal("999999999.99");

    private MoneyTime() {
    }

    public static BigDecimal scale(BigDecimal value) {
        return value == null ? null : value.setScale(2, RoundingMode.HALF_UP);
    }

    public static BigDecimal zero() {
        return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    }

    public static OffsetDateTime now() {
        return OffsetDateTime.now(ZONE).withNano(0);
    }

    public static LocalDate today() {
        return LocalDate.now(ZONE);
    }

    public static OffsetDateTime startOfDay(LocalDate date) {
        return date.atStartOfDay(ZONE).toOffsetDateTime();
    }

    public static OffsetDateTime noonOf(LocalDate date) {
        return date.atTime(12, 0).atZone(ZONE).toOffsetDateTime();
    }

    public static OffsetDateTime endOfDay(LocalDate date) {
        return date.plusDays(1).atStartOfDay(ZONE).toOffsetDateTime().minusNanos(1);
    }

    public static LocalDate toLocalDate(OffsetDateTime time) {
        return time.atZoneSameInstant(ZONE).toLocalDate();
    }
}
