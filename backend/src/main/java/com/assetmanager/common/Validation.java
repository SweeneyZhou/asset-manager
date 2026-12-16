package com.assetmanager.common;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * 通用校验：金额精度与范围（R-02、R-03、R-04）。
 */
public final class Validation {

    private Validation() {
    }

    /** 流水/归因金额：必须 &gt; 0，最多两位小数。 */
    public static BigDecimal requirePositiveAmount(BigDecimal amount, String field) {
        if (amount == null) {
            throw BusinessException.badRequest(40001, field + " 不能为空");
        }
        if (amount.scale() > 2) {
            throw BusinessException.badRequest(40002, field + " 最多两位小数");
        }
        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw BusinessException.badRequest(40003, field + " 必须大于 0");
        }
        if (amount.compareTo(MoneyTime.MAX_AMOUNT) > 0) {
            throw BusinessException.badRequest(40003, field + " 超出允许范围");
        }
        return MoneyTime.scale(amount);
    }

    /** 快照余额：允许 0 与负数（透支/负债），最多两位小数。 */
    public static BigDecimal requireBalance(BigDecimal balance, String field) {
        if (balance == null) {
            throw BusinessException.badRequest(40001, field + " 不能为空");
        }
        if (balance.scale() > 2) {
            throw BusinessException.badRequest(40002, field + " 最多两位小数");
        }
        if (balance.abs().compareTo(MoneyTime.MAX_AMOUNT) > 0) {
            throw BusinessException.badRequest(40003, field + " 超出允许范围");
        }
        return MoneyTime.scale(balance);
    }

    public static String requireText(String value, String field, int maxLength, boolean required) {
        String trimmed = value == null ? null : value.trim();
        if (required && (trimmed == null || trimmed.isEmpty())) {
            throw BusinessException.badRequest(40001, field + " 不能为空");
        }
        if (trimmed != null && trimmed.length() > maxLength) {
            throw BusinessException.badRequest(40001, field + " 长度不能超过 " + maxLength + " 个字");
        }
        return trimmed == null || trimmed.isEmpty() ? null : trimmed;
    }

    /** 业务“今天”不得早于该日期；未填时取今天。 */
    public static LocalDate requireNotFuture(LocalDate date, String field) {
        LocalDate value = date == null ? MoneyTime.today() : date;
        if (value.isAfter(MoneyTime.today())) {
            throw BusinessException.badRequest(40004, field + " 不能晚于今天");
        }
        return value;
    }
}
