package com.assetmanager.repository;

import com.assetmanager.domain.BalanceSnapshot;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BalanceSnapshotRepository extends JpaRepository<BalanceSnapshot, Long> {

    List<BalanceSnapshot> findByAccountIdOrderBySnapshotAtAsc(Long accountId);

    List<BalanceSnapshot> findByAccountIdOrderBySnapshotAtDesc(Long accountId);

    Optional<BalanceSnapshot> findFirstByAccountIdOrderBySnapshotAtDesc(Long accountId);

    Optional<BalanceSnapshot> findFirstByAccountIdOrderBySnapshotAtAsc(Long accountId);

    Optional<BalanceSnapshot> findByAccountIdAndSnapshotAt(Long accountId, OffsetDateTime snapshotAt);

    long countByAccountId(Long accountId);

    List<BalanceSnapshot> findByAccountIdAndSnapshotAtBetweenOrderBySnapshotAtAsc(
            Long accountId, OffsetDateTime from, OffsetDateTime to);
}
