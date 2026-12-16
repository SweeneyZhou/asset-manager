package com.assetmanager.controller;

import com.assetmanager.common.ApiResponse;
import com.assetmanager.dto.IncomeDtos;
import com.assetmanager.service.IncomePlanService;
import java.util.List;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 未来收入计划（设计书 8.2.5、5.12）。
 */
@RestController
@RequestMapping("/api/v1")
public class IncomePlanController {

    private final IncomePlanService incomePlanService;

    public IncomePlanController(IncomePlanService incomePlanService) {
        this.incomePlanService = incomePlanService;
    }

    @GetMapping("/income-plans")
    public ApiResponse<List<IncomeDtos.PlanView>> list() {
        return ApiResponse.ok(incomePlanService.list());
    }

    @GetMapping("/income-plans/summary")
    public ApiResponse<IncomeDtos.SummaryView> summary() {
        return ApiResponse.ok(incomePlanService.summary());
    }

    @PostMapping("/income-plans")
    public ApiResponse<IncomeDtos.PlanDetailView> create(@RequestBody IncomeDtos.CreateRequest request) {
        return ApiResponse.ok(incomePlanService.create(request));
    }

    @GetMapping("/income-plans/{id}")
    public ApiResponse<IncomeDtos.PlanDetailView> detail(@PathVariable Long id) {
        return ApiResponse.ok(incomePlanService.detail(id));
    }

    @PatchMapping("/income-plans/{id}")
    public ApiResponse<IncomeDtos.PlanDetailView> update(@PathVariable Long id,
                                                         @RequestBody IncomeDtos.UpdateRequest request) {
        return ApiResponse.ok(incomePlanService.update(id, request));
    }

    @DeleteMapping("/income-plans/{id}")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        incomePlanService.delete(id);
        return ApiResponse.ok(null);
    }

    /** 继续往后滚动生成期次（默认再生成未来 12 个月）。 */
    @PostMapping("/income-plans/{id}:extend")
    public ApiResponse<IncomeDtos.PlanDetailView> extend(@PathVariable Long id,
                                                         @RequestBody(required = false) IncomeDtos.ExtendRequest request) {
        return ApiResponse.ok(incomePlanService.extend(id, request));
    }

    /** 工资日当天及之后，把该期改成实际到账（金额可改、到账日可提前）。 */
    @PostMapping("/income-plan-periods/{id}:confirm")
    public ApiResponse<IncomeDtos.PlanDetailView> confirm(@PathVariable Long id,
                                                          @RequestBody(required = false) IncomeDtos.ConfirmRequest request) {
        return ApiResponse.ok(incomePlanService.confirm(id, request));
    }
}
