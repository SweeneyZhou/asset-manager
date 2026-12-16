package com.assetmanager.controller;

import com.assetmanager.common.ApiResponse;
import com.assetmanager.dto.IncomeDtos;
import com.assetmanager.service.IncomeRecordService;
import java.util.List;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 单笔收入（非工资）：过去 / 今天 / 未来都可录入，未来只填预计到账日。
 */
@RestController
@RequestMapping("/api/v1/income-records")
public class IncomeRecordController {

    private final IncomeRecordService incomeRecordService;

    public IncomeRecordController(IncomeRecordService incomeRecordService) {
        this.incomeRecordService = incomeRecordService;
    }

    @GetMapping
    public ApiResponse<List<IncomeDtos.RecordView>> list() {
        return ApiResponse.ok(incomeRecordService.list());
    }

    @PostMapping
    public ApiResponse<IncomeDtos.RecordView> create(@RequestBody IncomeDtos.RecordCreateRequest request) {
        return ApiResponse.ok(incomeRecordService.create(request));
    }

    @PostMapping("/{id}:confirm")
    public ApiResponse<IncomeDtos.RecordView> confirm(@PathVariable Long id,
                                                      @RequestBody(required = false) IncomeDtos.RecordConfirmRequest request) {
        return ApiResponse.ok(incomeRecordService.confirm(id, request));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        incomeRecordService.delete(id);
        return ApiResponse.ok(null);
    }
}
