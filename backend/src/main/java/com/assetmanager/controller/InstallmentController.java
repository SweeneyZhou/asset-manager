package com.assetmanager.controller;

import com.assetmanager.common.ApiResponse;
import com.assetmanager.dto.InstallmentDtos;
import com.assetmanager.service.InstallmentService;
import java.util.List;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 分期计划与期次（设计书 8.2.5、5.9）。
 */
@RestController
@RequestMapping("/api/v1")
public class InstallmentController {

    private final InstallmentService installmentService;

    public InstallmentController(InstallmentService installmentService) {
        this.installmentService = installmentService;
    }

    @GetMapping("/installments")
    public ApiResponse<List<InstallmentDtos.PlanView>> list(@RequestParam(required = false) String status) {
        return ApiResponse.ok(installmentService.list(status));
    }

    @PostMapping("/installments")
    public ApiResponse<InstallmentDtos.PlanDetailView> create(
            @RequestBody InstallmentDtos.CreateRequest request) {
        return ApiResponse.ok(installmentService.create(request));
    }

    @GetMapping("/installments/upcoming")
    public ApiResponse<InstallmentDtos.UpcomingView> upcoming(@RequestParam(defaultValue = "7") int days) {
        return ApiResponse.ok(installmentService.upcoming(Math.min(Math.max(days, 1), 365)));
    }

    @GetMapping("/installments/{id}")
    public ApiResponse<InstallmentDtos.PlanDetailView> detail(@PathVariable Long id) {
        return ApiResponse.ok(installmentService.detail(id));
    }

    @PatchMapping("/installments/{id}")
    public ApiResponse<InstallmentDtos.PlanView> update(@PathVariable Long id,
                                                        @RequestBody InstallmentDtos.UpdateRequest request) {
        return ApiResponse.ok(installmentService.update(id, request));
    }

    @DeleteMapping("/installments/{id}")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        installmentService.delete(id);
        return ApiResponse.ok(null);
    }

    @PostMapping("/installments/{id}:settle")
    public ApiResponse<InstallmentDtos.PlanDetailView> settle(@PathVariable Long id) {
        return ApiResponse.ok(installmentService.settle(id));
    }

    @PostMapping("/installment-periods/{id}:pay")
    public ApiResponse<InstallmentDtos.PlanDetailView> pay(@PathVariable Long id,
                                                           @RequestBody(required = false) InstallmentDtos.PayRequest request) {
        return ApiResponse.ok(installmentService.pay(id, request));
    }

    @PostMapping("/installment-periods/{id}:skip")
    public ApiResponse<InstallmentDtos.PlanDetailView> skip(@PathVariable Long id) {
        return ApiResponse.ok(installmentService.skip(id));
    }
}
