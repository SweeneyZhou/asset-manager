package com.assetmanager.repository;

import com.assetmanager.domain.IncomePeriodStatus;
import com.assetmanager.domain.IncomePlanPeriod;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface IncomePlanPeriodRepository extends JpaRepository<IncomePlanPeriod, Long> {

    List<IncomePlanPeriod> findByPlanIdOrderByPeriodDateAsc(Long planId);

    List<IncomePlanPeriod> findByPlanIdInAndStatus(List<Long> planIds, IncomePeriodStatus status);

    List<IncomePlanPeriod> findByStatusAndPeriodDateBetweenOrderByPeriodDateAsc(
            IncomePeriodStatus status, LocalDate from, LocalDate to);

    List<IncomePlanPeriod> findByPlanIdAndStatusAndPeriodDateLessThanEqual(
            Long planId, IncomePeriodStatus status, LocalDate date);

    @Query("""
            select coalesce(sum(p.plannedAmount), 0) from IncomePlanPeriod p
            where p.status = 'PLANNED' and p.periodDate <= :date
            """)
    java.math.BigDecimal sumPlannedUpTo(@Param("date") LocalDate date);

    @Query("""
            select coalesce(sum(p.plannedAmount), 0) from IncomePlanPeriod p
            join IncomePlan ip on ip.id = p.planId
            where p.status = 'PLANNED' and p.periodDate <= :date and ip.accountId = :accountId
            """)
    java.math.BigDecimal sumPlannedUpToForAccount(@Param("accountId") Long accountId,
                                                  @Param("date") LocalDate date);
}
