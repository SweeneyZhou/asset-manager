package com.assetmanager.controller;

import com.assetmanager.common.ApiResponse;
import com.assetmanager.config.AppAuthProperties;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 登录态探测（设计书 B.3，单用户简单密码）：前端据此决定是否显示登录页。
 *
 * <p>返回 authRequired 表示服务端是否开启了鉴权；未开启时前端直接进入应用。</p>
 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AppAuthProperties authProperties;

    public AuthController(AppAuthProperties authProperties) {
        this.authProperties = authProperties;
    }

    @GetMapping("/session")
    public ApiResponse<Map<String, Object>> session(Authentication authentication) {
        boolean anonymous = authentication == null
                || authentication instanceof AnonymousAuthenticationToken
                || !authentication.isAuthenticated();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("authRequired", authProperties.enabled());
        body.put("authenticated", !anonymous);
        body.put("username", anonymous ? null : authentication.getName());
        return ApiResponse.ok(body);
    }
}
