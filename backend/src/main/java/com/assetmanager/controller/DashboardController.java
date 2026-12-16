package com.assetmanager.controller;

import com.assetmanager.common.ApiResponse;
import com.assetmanager.dto.DashboardDtos;
import com.assetmanager.dto.ProjectionDtos;
import com.assetmanager.domain.AssetAccount;
import com.assetmanager.common.BusinessException;
import com.assetmanager.service.AccountService;
import com.assetmanager.service.DashboardService;
import com.assetmanager.service.ProjectionService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 总览与余额推演（设计书 8.2.5）。
 */
@RestController
@RequestMapping("/api/v1/dashboard")
public class DashboardController {

    private final DashboardService dashboardService;
    private final ProjectionService projectionService;
    private final AccountService accountService;

    public DashboardController(DashboardService dashboardService, ProjectionService projectionService,
                               AccountService accountService) {
        this.dashboardService = dashboardService;
        this.projectionService = projectionService;
        this.accountService = accountService;
    }

    @GetMapping("/overview")
    public ApiResponse<DashboardDtos.OverviewView> overview() {
        return ApiResponse.ok(dashboardService.overview());
    }

    @GetMapping("/projection")
    public ApiResponse<ProjectionDtos.ProjectionView> projection(@RequestParam Long accountId,
                                                                 @RequestParam(defaultValue = "90") int horizonDays) {
        AssetAccount account = accountService.require(accountId);
        if (account.getId() == null) {
            throw BusinessException.notFound("账户不存在");
        }
        return ApiResponse.ok(projectionService.project(account, Math.min(Math.max(horizonDays, 1), 730)));
    }
}
