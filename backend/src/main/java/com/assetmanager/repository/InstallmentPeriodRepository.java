package com.assetmanager.repository;

import com.assetmanager.domain.InstallmentPeriod;
import com.assetmanager.domain.InstallmentStatus;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InstallmentPeriodRepository extends JpaRepository<InstallmentPeriod, Long> {

    List<InstallmentPeriod> findByPlanIdOrderBySeqAsc(Long planId);

    List<InstallmentPeriod> findByPlanIdInAndStatus(List<Long> planIds, InstallmentStatus status);

    List<InstallmentPeriod> findByStatusOrderByDueDateAsc(InstallmentStatus status);

    List<InstallmentPeriod> findByAccountIdAndStatusOrderByDueDateAsc(Long accountId, InstallmentStatus status);

    List<InstallmentPeriod> findByDueDateBetweenAndStatusNotOrderByDueDateAsc(
            LocalDate from, LocalDate to, InstallmentStatus status);

    @Query("""
            select coalesce(sum(p.amount), 0) from InstallmentPeriod p
            where p.accountId = :accountId and p.status = 'PENDING' and p.dueDate <= :date
            """)
    java.math.BigDecimal sumPendingUpTo(@Param("accountId") Long accountId, @Param("date") LocalDate date);
}
