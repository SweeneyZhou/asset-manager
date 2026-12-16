package com.assetmanager.service;

import com.assetmanager.dto.AppInfoResponse;
import com.assetmanager.repository.AppMetadataRepository;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service 层示例：组装应用基础信息。
 *
 * <p>业务逻辑请按设计书 V1.1 新建到本包下，Controller 不直接访问 Repository。</p>
 */
@Service
public class SystemService {

    private final AppMetadataRepository appMetadataRepository;
    private final Environment environment;

    public SystemService(AppMetadataRepository appMetadataRepository, Environment environment) {
        this.appMetadataRepository = appMetadataRepository;
        this.environment = environment;
    }

    @Transactional(readOnly = true)
    public AppInfoResponse getAppInfo() {
        Map<String, String> metadata = new LinkedHashMap<>();
        appMetadataRepository.findAll().forEach(item ->
                metadata.put(item.getMetaKey(), item.getMetaValue()));

        return new AppInfoResponse(
                environment.getProperty("spring.application.name", "asset-manager-backend"),
                environment.getProperty("app.version", "0.1.0"),
                environment.getActiveProfiles().length == 0
                        ? "default"
                        : String.join(",", environment.getActiveProfiles()),
                Runtime.version().toString(),
                metadata,
                OffsetDateTime.now()
        );
    }
}
