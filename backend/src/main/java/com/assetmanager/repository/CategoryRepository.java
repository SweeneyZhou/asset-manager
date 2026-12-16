package com.assetmanager.repository;

import com.assetmanager.domain.Category;
import com.assetmanager.domain.Direction;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoryRepository extends JpaRepository<Category, Long> {

    List<Category> findAllByOrderByDirectionAscSortOrderAscIdAsc();

    List<Category> findByDirectionAndStatusOrderBySortOrderAscIdAsc(Direction direction, String status);

    Optional<Category> findByDirectionAndName(Direction direction, String name);
}
