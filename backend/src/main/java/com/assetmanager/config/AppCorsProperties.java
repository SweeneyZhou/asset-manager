package com.assetmanager.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/**
 * 跨域配置：本地开发时前端跑在 Vite 端口上，需要单独放行。
 *
 * @param allowedOrigins 允许的来源列表（逗号分隔，从环境变量注入）
 */
@ConfigurationProperties(prefix = "app.cors")
public record AppCorsProperties(List<String> allowedOrigins) {
}
