package com.assetmanager.domain;

/**
 * 流水来源（设计书 2.3.3）：决定能否单独编辑/删除。
 */
public enum TxSource {
    MANUAL,
    INSTALLMENT,
    TRANSFER,
    ATTRIBUTION,
    INCOME
}
