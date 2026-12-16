package com.assetmanager.repository;

import com.assetmanager.domain.InstallmentPlan;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InstallmentPlanRepository extends JpaRepository<InstallmentPlan, Long> {

    List<InstallmentPlan> findAllByOrderByCreatedAtDesc();

    List<InstallmentPlan> findByStatusOrderByCreatedAtDesc(String status);

    List<InstallmentPlan> findByAccountIdAndStatusOrderByCreatedAtDesc(Long accountId, String status);
}
