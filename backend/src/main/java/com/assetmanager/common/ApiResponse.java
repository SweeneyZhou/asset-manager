package com.assetmanager.common;

/**
 * 统一响应包装（设计书 8.1）：{ code, message, data, requestId }。
 */
public record ApiResponse<T>(int code, String message, T data, String requestId) {

    public static <T> ApiResponse<T> ok(T data) {
        return new ApiResponse<>(0, "ok", data, RequestContext.requestId());
    }

    public static ApiResponse<Void> error(int code, String message) {
        return new ApiResponse<>(code, message, null, RequestContext.requestId());
    }
}
