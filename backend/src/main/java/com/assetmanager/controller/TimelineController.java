package com.assetmanager.controller;

import com.assetmanager.common.ApiResponse;
import com.assetmanager.dto.ReconDtos;
import com.assetmanager.dto.TimelineDtos;
import com.assetmanager.service.ReconciliationService;
import com.assetmanager.service.TimelineService;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 时间轴（设计书 8.2.5、第 4 章）。
 */
@RestController
@RequestMapping("/api/v1")
public class TimelineController {

    private final TimelineService timelineService;
    private final ReconciliationService reconciliationService;

    public TimelineController(TimelineService timelineService, ReconciliationService reconciliationService) {
        this.timelineService = timelineService;
        this.reconciliationService = reconciliationService;
    }

    @GetMapping("/timeline")
    public ApiResponse<TimelineDtos.TimelineView> timeline(
            @RequestParam(required = false) List<Long> accountIds,
            @RequestParam(required = false) List<String> types,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String granularity,
            @RequestParam(defaultValue = "false") boolean pendingOnly) {
        return ApiResponse.ok(timelineService.load(accountIds, types, from, to, granularity, pendingOnly));
    }

    @GetMapping("/timeline/pending-gaps")
    public ApiResponse<ReconDtos.PendingGapView> pendingGaps() {
        return ApiResponse.ok(reconciliationService.pendingSummary());
    }
}
