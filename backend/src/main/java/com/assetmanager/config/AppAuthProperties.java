package com.assetmanager.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 鉴权配置占位：当前只支撑"单用户 + 简单密码"的最小形态。
 *
 * <p>后续实现登录时（会话或 Token）替换 {@link SecurityConfig} 中的 httpBasic 即可，接口路径与配置项保持一致。</p>
 *
 * @param enabled  是否开启鉴权；骨架默认关闭，便于本地联调
 * @param username 登录用户名
 * @param password 登录密码，仅在 enabled=true 时必填
 */
@ConfigurationProperties(prefix = "app.auth")
public record AppAuthProperties(
        boolean enabled,
        String username,
        String password
) {
}
