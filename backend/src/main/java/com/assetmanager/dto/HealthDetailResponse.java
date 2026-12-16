package com.assetmanager.dto;

import java.time.OffsetDateTime;

/**
 * 开发环境健康检查详情，仅在 app.health.detailed=true 时返回。
 * 不包含任何连接串、用户名、密码等敏感信息。
 */
public record HealthDetailResponse(
        String status,
        String statusText,
        String serviceName,
        String version,
        String profile,
        String profileText,
        OffsetDateTime timestamp,
        String uptime,
        Database database,
        Jvm jvm
) {

    public record Database(
            String status,
            String statusText,
            String product,
            long responseTimeMs
    ) {
    }

    public record Jvm(
            String usedMemory,
            String maxMemory
    ) {
    }
}
