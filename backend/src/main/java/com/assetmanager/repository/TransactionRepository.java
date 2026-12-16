package com.assetmanager.repository;

import com.assetmanager.domain.AccountTransaction;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TransactionRepository extends JpaRepository<AccountTransaction, Long> {

    List<AccountTransaction> findByAccountIdAndDeletedAtIsNullOrderByOccurredAtAsc(Long accountId);

    Optional<AccountTransaction> findByIdAndDeletedAtIsNull(Long id);

    List<AccountTransaction> findByTransferGroupIdAndDeletedAtIsNull(Long transferGroupId);

    List<AccountTransaction> findByDeletedAtIsNullOrderByOccurredAtDescIdDesc();

    List<AccountTransaction> findByAccountIdAndDeletedAtIsNullAndOccurredAtBetweenOrderByOccurredAtAsc(
            Long accountId, OffsetDateTime from, OffsetDateTime to);

    List<AccountTransaction> findTop20ByDeletedAtIsNullOrderByOccurredAtDescIdDesc();

    @Query("""
            select t.direction, coalesce(sum(t.amount), 0)
            from AccountTransaction t
            where t.accountId = :accountId and t.deletedAt is null
              and t.occurredAt >= :from and t.occurredAt < :to
            group by t.direction
            """)
    List<Object[]> sumByDirection(@Param("accountId") Long accountId,
                                  @Param("from") OffsetDateTime from,
                                  @Param("to") OffsetDateTime to);

    @Query("""
            select coalesce(sum(t.amount), 0) from AccountTransaction t
            where t.accountId = :accountId and t.deletedAt is null
            """)
    java.math.BigDecimal totalByAccount(@Param("accountId") Long accountId);

    long countByAccountIdAndDeletedAtIsNull(Long accountId);
}
