package com.assetmanager.repository;

import com.assetmanager.domain.AppMetadata;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/**
 * Repository 层示例：仅提供技术元数据的读取能力。
 *
 * <p>数据访问统一走 Spring Data JPA，复杂查询可用 {@code @Query} 或 Specification。</p>
 */
@Repository
public interface AppMetadataRepository extends JpaRepository<AppMetadata, String> {

    Optional<AppMetadata> findByMetaKey(String metaKey);

    boolean existsByMetaKey(String metaKey);
}
