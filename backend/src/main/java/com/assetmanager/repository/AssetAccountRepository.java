package com.assetmanager.repository;

import com.assetmanager.domain.AccountStatus;
import com.assetmanager.domain.AssetAccount;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AssetAccountRepository extends JpaRepository<AssetAccount, Long> {

    Optional<AssetAccount> findByIdAndDeletedAtIsNull(Long id);

    List<AssetAccount> findByDeletedAtIsNullOrderBySortOrderAscIdAsc();

    List<AssetAccount> findByDeletedAtIsNullAndStatusOrderBySortOrderAscIdAsc(AccountStatus status);

    @Query("select count(a) from AssetAccount a where a.deletedAt is null and lower(trim(a.name)) = lower(trim(:name))")
    long countBySameName(@Param("name") String name);

    @Query("select count(a) from AssetAccount a where a.deletedAt is null")
    long countActiveAccounts();
}
