package com.assetmanager.controller;

import com.assetmanager.common.ApiResponse;
import com.assetmanager.dto.AccountDtos;
import com.assetmanager.dto.ReconDtos;
import com.assetmanager.service.AccountService;
import com.assetmanager.service.ReconciliationService;
import com.assetmanager.service.SnapshotService;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 账户、余额快照、区间对账入口（设计书 8.2.1、8.2.2、8.2.4）。
 */
@RestController
@RequestMapping("/api/v1")
public class AccountController {

    private final AccountService accountService;
    private final SnapshotService snapshotService;
    private final ReconciliationService reconciliationService;

    public AccountController(AccountService accountService, SnapshotService snapshotService,
                             ReconciliationService reconciliationService) {
        this.accountService = accountService;
        this.snapshotService = snapshotService;
        this.reconciliationService = reconciliationService;
    }

    @GetMapping("/accounts")
    public ApiResponse<List<AccountDtos.AccountView>> list(@RequestParam(required = false) String status) {
        return ApiResponse.ok(accountService.list(status));
    }

    @PostMapping("/accounts")
    public ApiResponse<AccountDtos.AccountDetailView> create(@RequestBody AccountDtos.AccountCreateRequest request) {
        return ApiResponse.ok(accountService.create(request));
    }

    @GetMapping("/accounts/summary")
    public ApiResponse<Map<String, Object>> summary() {
        AccountService.NetWorthSummary summary = accountService.netWorth();
        return ApiResponse.ok(Map.of(
                "netWorth", summary.netWorth(),
                "totalAssets", summary.totalAssets(),
                "totalLiabilities", summary.totalLiabilities(),
                "accountCount", summary.accountCount()));
    }

    @GetMapping("/accounts/{id}")
    public ApiResponse<AccountDtos.AccountDetailView> detail(@PathVariable Long id) {
        return ApiResponse.ok(accountService.detail(id));
    }

    @PatchMapping("/accounts/{id}")
    public ApiResponse<AccountDtos.AccountView> update(@PathVariable Long id,
                                                       @RequestBody AccountDtos.AccountUpdateRequest request) {
        return ApiResponse.ok(accountService.update(id, request));
    }

    @DeleteMapping("/accounts/{id}")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        accountService.delete(id);
        return ApiResponse.ok(null);
    }

    @PostMapping("/accounts/{id}:archive")
    public ApiResponse<AccountDtos.AccountView> archive(@PathVariable Long id) {
        return ApiResponse.ok(accountService.archive(id));
    }

    @PostMapping("/accounts/{id}:restore")
    public ApiResponse<AccountDtos.AccountView> restore(@PathVariable Long id) {
        return ApiResponse.ok(accountService.restore(id));
    }

    @PutMapping("/accounts/order")
    public ApiResponse<Void> order(@RequestBody List<Long> orderedIds) {
        accountService.updateOrder(List.of(), orderedIds);
        return ApiResponse.ok(null);
    }

    @GetMapping("/accounts/{id}/snapshots")
    public ApiResponse<List<AccountDtos.SnapshotView>> snapshots(@PathVariable Long id) {
        return ApiResponse.ok(snapshotService.list(id));
    }

    @PostMapping("/accounts/{id}/snapshots")
    public ApiResponse<AccountDtos.SnapshotResult> createSnapshot(
            @PathVariable Long id, @RequestBody AccountDtos.SnapshotCreateRequest request) {
        return ApiResponse.ok(snapshotService.create(id, request));
    }

    @PostMapping("/accounts/{id}/snapshots:preview")
    public ApiResponse<AccountDtos.SnapshotPreview> previewSnapshot(
            @PathVariable Long id, @RequestBody AccountDtos.SnapshotPreviewRequest request) {
        return ApiResponse.ok(snapshotService.preview(id, request));
    }

    @PatchMapping("/snapshots/{id}")
    public ApiResponse<AccountDtos.SnapshotResult> updateSnapshot(
            @PathVariable Long id, @RequestBody AccountDtos.SnapshotUpdateRequest request) {
        return ApiResponse.ok(snapshotService.update(id, request));
    }

    @DeleteMapping("/snapshots/{id}")
    public ApiResponse<Void> deleteSnapshot(@PathVariable Long id) {
        snapshotService.delete(id);
        return ApiResponse.ok(null);
    }

    @GetMapping("/accounts/{id}/reconciliations")
    public ApiResponse<List<ReconDtos.IntervalView>> reconciliations(
            @PathVariable Long id, @RequestParam(required = false) String status) {
        return ApiResponse.ok(reconciliationService.listByAccount(id, status));
    }
}
