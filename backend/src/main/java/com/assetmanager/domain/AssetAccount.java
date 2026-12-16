package com.assetmanager.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 资产账户：对账的隔离边界（设计书 2.3.1）。负债账户以负数余额存储。
 */
@Entity
@Table(name = "asset_accounts")
@Getter
@Setter
@NoArgsConstructor
public class AssetAccount {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 20)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private AccountType type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private AccountNature nature = AccountNature.ASSET;

    @Column(length = 20)
    private String institution;

    @Column(name = "account_no_tail", length = 8)
    private String accountNoTail;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private AccountStatus status = AccountStatus.ACTIVE;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(length = 50)
    private String remark;

    /** 乐观锁版本号；写操作可携带 version 校验并发（R-71）。 */
    @Column(nullable = false)
    private int version = 1;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @Column(name = "deleted_at")
    private OffsetDateTime deletedAt;

    public boolean isLiability() {
        return nature == AccountNature.LIABILITY;
    }

    public boolean isArchived() {
        return status == AccountStatus.ARCHIVED;
    }
}
