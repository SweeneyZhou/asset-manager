package com.assetmanager.common;

import org.springframework.http.HttpStatus;

/**
 * 业务异常：携带设计书 8.4 的错误码，由 {@link GlobalExceptionHandler} 统一输出。
 */
public class BusinessException extends RuntimeException {

    private final int code;
    private final HttpStatus status;

    public BusinessException(int code, HttpStatus status, String message) {
        super(message);
        this.code = code;
        this.status = status;
    }

    public int code() {
        return code;
    }

    public HttpStatus status() {
        return status;
    }

    public static BusinessException badRequest(int code, String message) {
        return new BusinessException(code, HttpStatus.BAD_REQUEST, message);
    }

    public static BusinessException notFound(String message) {
        return new BusinessException(40401, HttpStatus.NOT_FOUND, message);
    }

    public static BusinessException conflict(int code, String message) {
        return new BusinessException(code, HttpStatus.CONFLICT, message);
    }
}
