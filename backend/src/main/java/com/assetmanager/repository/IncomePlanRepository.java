package com.assetmanager.repository;

import com.assetmanager.domain.IncomePlan;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface IncomePlanRepository extends JpaRepository<IncomePlan, Long> {

    List<IncomePlan> findAllByOrderByCreatedAtDesc();

    List<IncomePlan> findByStatusOrderByCreatedAtDesc(String status);
}
