package com.assetmanager.domain;

/**
 * 账户类型枚举（设计书 2.3.1）。类型只影响图标与分组，不改变对账逻辑。
 */
public enum AccountType {
    BANK_CARD("银行卡"),
    PAYMENT("支付账户"),
    MONEY_FUND("货币基金"),
    CASH("现金"),
    PREPAID("储值账户"),
    CREDIT_CARD("信用卡"),
    LOAN("消费贷"),
    OTHER("其他");

    private final String label;

    AccountType(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }
}
