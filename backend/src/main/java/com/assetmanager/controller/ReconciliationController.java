package com.assetmanager.controller;

import com.assetmanager.common.ApiResponse;
import com.assetmanager.dto.ReconDtos;
import com.assetmanager.service.ReconciliationService;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 区间对账与归因（设计书 8.2.4）。
 */
@RestController
@RequestMapping("/api/v1")
public class ReconciliationController {

    private final ReconciliationService reconciliationService;

    public ReconciliationController(ReconciliationService reconciliationService) {
        this.reconciliationService = reconciliationService;
    }

    @GetMapping("/reconciliations/{id}")
    public ApiResponse<ReconDtos.IntervalView> detail(@PathVariable Long id) {
        return ApiResponse.ok(reconciliationService.getView(id));
    }

    @PostMapping("/reconciliations/{id}/attributions")
    public ApiResponse<ReconDtos.IntervalView> attribute(@PathVariable Long id,
                                                         @RequestBody ReconDtos.AttributionRequest request) {
        return ApiResponse.ok(reconciliationService.addAttributions(id, request));
    }

    @DeleteMapping("/attributions/{id}")
    public ApiResponse<ReconDtos.IntervalView> revokeAttribution(@PathVariable Long id) {
        return ApiResponse.ok(reconciliationService.revokeAttribution(id));
    }

    @PostMapping("/reconciliations/{id}:ignore")
    public ApiResponse<ReconDtos.IntervalView> ignore(@PathVariable Long id) {
        return ApiResponse.ok(reconciliationService.setIgnored(id, true));
    }

    @PostMapping("/reconciliations/{id}:restore")
    public ApiResponse<ReconDtos.IntervalView> restore(@PathVariable Long id) {
        return ApiResponse.ok(reconciliationService.setIgnored(id, false));
    }

    @PostMapping("/reconciliations:rebuild")
    public ApiResponse<Map<String, Object>> rebuild(@RequestParam(required = false) Long accountId) {
        if (accountId != null) {
            reconciliationService.reconcile(accountId);
            return ApiResponse.ok(Map.of("rebuiltAccounts", 1));
        }
        return ApiResponse.ok(Map.of("rebuiltAccounts", reconciliationService.rebuildAll()));
    }
}
