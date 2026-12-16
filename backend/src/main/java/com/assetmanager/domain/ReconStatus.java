package com.assetmanager.domain;

/**
 * 区间对账状态（由归因金额推导，前端不得回传）。
 */
public enum ReconStatus {
    OPEN,
    PARTIAL,
    EXPLAINED,
    IGNORED,
    ARCHIVED
}
