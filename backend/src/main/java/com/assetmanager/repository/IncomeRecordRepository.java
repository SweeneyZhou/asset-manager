package com.assetmanager.repository;

import com.assetmanager.domain.IncomePeriodStatus;
import com.assetmanager.domain.IncomeRecord;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface IncomeRecordRepository extends JpaRepository<IncomeRecord, Long> {

    List<IncomeRecord> findAllByOrderByExpectedDateDescIdDesc();

    @Query("""
            select r from IncomeRecord r
            where r.status = 'PLANNED' and r.expectedDate between :from and :to
            order by r.expectedDate asc
            """)
    List<IncomeRecord> findPlannedBetween(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query("""
            select coalesce(sum(r.amount), 0) from IncomeRecord r
            where r.status = 'PLANNED' and r.expectedDate <= :date and r.accountId = :accountId
            """)
    BigDecimal sumPlannedUpToForAccount(@Param("accountId") Long accountId, @Param("date") LocalDate date);

    List<IncomeRecord> findByStatusOrderByExpectedDateAsc(IncomePeriodStatus status);
}
