package com.assetmanager.dto;

import java.time.OffsetDateTime;

/**
 * 健康检查响应体，供前端探活与容器健康检查使用。
 */
public record HealthResponse(
        String status,
        String service,
        OffsetDateTime serverTime
) {
}
