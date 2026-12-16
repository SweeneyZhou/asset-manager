package com.assetmanager.config;

import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * 安全配置：骨架阶段预留鉴权入口，不实现登录页面与业务级权限。
 *
 * <p>当前行为：{@code app.auth.enabled=false} 时全部放行；开启后除健康检查外的接口需要 HTTP Basic 认证，
 * 用于验证"单用户 + 简单密码"链路。正式登录方式（Session / Token）在实现需求时替换此处配置。</p>
 */
@Configuration
public class SecurityConfig {

    private static final String[] PUBLIC_PATHS = {
            "/api/health",
            "/api/v1/auth/session",
            "/actuator/health",
            "/actuator/health/**",
            "/actuator/info"
    };

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, AppAuthProperties authProperties) throws Exception {
        http
                .cors(Customizer.withDefaults())
                // 骨架阶段无状态接口 + Basic 鉴权，暂不启用 CSRF；接入表单登录时需重新评估
                .csrf(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(basic -> basic.authenticationEntryPoint(this::unauthorized))
                .exceptionHandling(handling -> handling.authenticationEntryPoint(this::unauthorized))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(registry -> {
                    registry.requestMatchers(PUBLIC_PATHS).permitAll();
                    if (authProperties.enabled()) {
                        registry.anyRequest().authenticated();
                    } else {
                        registry.anyRequest().permitAll();
                    }
                });
        return http.build();
    }

    /** 返回 JSON 401，且不带 WWW-Authenticate，避免浏览器弹出原生登录框。 */
    private void unauthorized(jakarta.servlet.http.HttpServletRequest request,
                              jakarta.servlet.http.HttpServletResponse response,
                              org.springframework.security.core.AuthenticationException ex) throws java.io.IOException {
        response.setStatus(401);
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"code\":40101,\"message\":\"未登录或密码错误\",\"data\":null}");
    }

    @Bean
    UserDetailsService userDetailsService(AppAuthProperties authProperties, PasswordEncoder passwordEncoder) {
        if (authProperties.enabled() && (authProperties.password() == null || authProperties.password().isBlank())) {
            throw new IllegalStateException("app.auth.enabled=true 时必须通过 APP_AUTH_PASSWORD 提供密码");
        }
        UserDetails user = User.withUsername(authProperties.username())
                .password(passwordEncoder.encode(authProperties.password() == null ? "" : authProperties.password()))
                .roles("USER")
                .build();
        return new InMemoryUserDetailsManager(user);
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(AppCorsProperties corsProperties) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(corsProperties.allowedOrigins());
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", configuration);
        source.registerCorsConfiguration("/actuator/**", configuration);
        return source;
    }
}
