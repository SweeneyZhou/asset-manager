package com.assetmanager.common;

import java.util.UUID;

/**
 * requestId 透传（NFR-13）：由过滤器写入，异常与响应体带上同一个 id。
 */
public final class RequestContext {

    private static final ThreadLocal<String> REQUEST_ID = new ThreadLocal<>();

    private RequestContext() {
    }

    public static void set(String requestId) {
        REQUEST_ID.set(requestId);
    }

    public static String requestId() {
        String id = REQUEST_ID.get();
        return id == null ? UUID.randomUUID().toString() : id;
    }

    public static void clear() {
        REQUEST_ID.remove();
    }
}
