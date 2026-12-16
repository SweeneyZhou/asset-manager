package com.assetmanager.dto;

import java.time.OffsetDateTime;
import java.util.Map;

/**
 * 应用基础信息响应体（骨架示例，不含业务字段）。
 */
public record AppInfoResponse(
        String name,
        String version,
        String profiles,
        String runtime,
        Map<String, String> metadata,
        OffsetDateTime serverTime
) {
}
