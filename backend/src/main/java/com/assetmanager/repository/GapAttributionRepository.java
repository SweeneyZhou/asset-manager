package com.assetmanager.repository;

import com.assetmanager.domain.GapAttribution;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GapAttributionRepository extends JpaRepository<GapAttribution, Long> {

    List<GapAttribution> findByReconciliationIdOrderByIdAsc(Long reconciliationId);

    List<GapAttribution> findByReconciliationIdAndRevokedAtIsNullOrderByIdAsc(Long reconciliationId);

    List<GapAttribution> findByReconciliationIdInAndRevokedAtIsNull(List<Long> reconciliationIds);

    @Query("""
            select a.reconciliationId, coalesce(sum(a.amount), 0)
            from GapAttribution a
            where a.reconciliationId in :ids and a.revokedAt is null
            group by a.reconciliationId
            """)
    List<Object[]> sumByReconciliationIds(@Param("ids") List<Long> ids);
}
