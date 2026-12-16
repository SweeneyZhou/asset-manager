package com.assetmanager.repository;

import com.assetmanager.domain.ReconStatus;
import com.assetmanager.domain.Reconciliation;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReconciliationRepository extends JpaRepository<Reconciliation, Long> {

    List<Reconciliation> findByAccountIdOrderByEndSnapshotIdAsc(Long accountId);

    Optional<Reconciliation> findByAccountIdAndStartSnapshotIdAndEndSnapshotId(
            Long accountId, Long startSnapshotId, Long endSnapshotId);

    List<Reconciliation> findByAccountIdAndStatusIn(Long accountId, List<ReconStatus> statuses);

    List<Reconciliation> findByStatusIn(List<ReconStatus> statuses);

    List<Reconciliation> findByAccountIdAndEndSnapshotId(Long accountId, Long endSnapshotId);

    List<Reconciliation> findByAccountIdAndComputedAtAfter(Long accountId, OffsetDateTime after);
}
