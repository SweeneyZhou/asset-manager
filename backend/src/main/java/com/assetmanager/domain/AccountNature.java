package com.assetmanager.domain;

/**
 * 账户性质：资产 / 负债。负债账户以负数余额存储，界面按“欠款”正数展示（Q-05、R-09）。
 */
public enum AccountNature {
    ASSET,
    LIABILITY
}
