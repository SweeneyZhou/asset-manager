package com.assetmanager.controller;

import com.assetmanager.common.ApiResponse;
import com.assetmanager.dto.TransactionDtos;
import com.assetmanager.service.TransactionService;
import java.time.LocalDate;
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
 * 流水、转账、分类（设计书 8.2.3）。
 */
@RestController
@RequestMapping("/api/v1")
public class TransactionController {

    private final TransactionService transactionService;

    public TransactionController(TransactionService transactionService) {
        this.transactionService = transactionService;
    }

    @GetMapping("/transactions")
    public ApiResponse<List<TransactionDtos.TransactionView>> list(
            @RequestParam(required = false) List<Long> accountIds,
            @RequestParam(required = false) String direction,
            @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to,
            @RequestParam(defaultValue = "200") int limit) {
        return ApiResponse.ok(transactionService.list(accountIds, direction, from, to, Math.min(limit, 500)));
    }

    @PostMapping("/transactions")
    public ApiResponse<TransactionDtos.TransactionView> create(
            @RequestBody TransactionDtos.CreateRequest request) {
        return ApiResponse.ok(transactionService.create(request));
    }

    @PatchMapping("/transactions/{id}")
    public ApiResponse<TransactionDtos.TransactionView> update(
            @PathVariable Long id, @RequestBody TransactionDtos.UpdateRequest request) {
        return ApiResponse.ok(transactionService.update(id, request));
    }

    @DeleteMapping("/transactions/{id}")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        transactionService.delete(id);
        return ApiResponse.ok(null);
    }

    @PostMapping("/transfers")
    public ApiResponse<TransactionDtos.TransferView> transfer(
            @RequestBody TransactionDtos.TransferRequest request) {
        return ApiResponse.ok(transactionService.transfer(request));
    }

    @DeleteMapping("/transfers/{groupId}")
    public ApiResponse<Void> deleteTransfer(@PathVariable Long groupId) {
        transactionService.deleteTransfer(groupId);
        return ApiResponse.ok(null);
    }

    @GetMapping("/categories")
    public ApiResponse<List<TransactionDtos.CategoryView>> categories() {
        return ApiResponse.ok(transactionService.categories());
    }
}
