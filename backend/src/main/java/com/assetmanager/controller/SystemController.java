package com.assetmanager.controller;

import com.assetmanager.dto.AppInfoResponse;
import com.assetmanager.service.SystemService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Controller 层示例：只做参数接收与响应编排，业务逻辑放在 Service。
 *
 * <p>业务接口（总览 / 时间轴 / 账户 / 分期 / 我的）待设计书 V1.1 确认后在本包内新增。</p>
 */
@RestController
@RequestMapping("/api")
public class SystemController {

    private final SystemService systemService;

    public SystemController(SystemService systemService) {
        this.systemService = systemService;
    }

    @GetMapping("/system/info")
    public AppInfoResponse info() {
        return systemService.getAppInfo();
    }
}
