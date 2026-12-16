package com.assetmanager.service;

import com.assetmanager.common.MoneyTime;
import com.assetmanager.domain.AccountStatus;
import com.assetmanager.domain.AssetAccount;
import com.assetmanager.dto.AccountDtos;
import com.assetmanager.dto.DashboardDtos;
import com.assetmanager.dto.TimelineDtos;
import com.assetmanager.repository.AssetAccountRepository;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Service;

/**
 * 总览聚合（设计书 5.2）：净资产、待归因、未来 7 天待扣、最近动态、透支风险。
 */
@Service
public class DashboardService {

    private final AccountService accountService;
    private final ReconciliationService reconciliationService;
    private final InstallmentService installmentService;
    private final TimelineService timelineService;
    private final ProjectionService projectionService;
    private final AssetAccountRepository accountRepository;

    public DashboardService(AccountService accountService,
                            ReconciliationService reconciliationService,
                            InstallmentService installmentService,
                            TimelineService timelineService,
                            ProjectionService projectionService,
                            AssetAccountRepository accountRepository) {
        this.accountService = accountService;
        this.reconciliationService = reconciliationService;
        this.installmentService = installmentService;
        this.timelineService = timelineService;
        this.projectionService = projectionService;
        this.accountRepository = accountRepository;
    }

    public DashboardDtos.OverviewView overview() {
        AccountService.NetWorthSummary netWorth = accountService.netWorth();
        List<AccountDtos.AccountView> accounts = accountService.activeAccountViews();
        com.assetmanager.dto.InstallmentDtos.UpcomingView upcoming = installmentService.upcoming(7);

        LocalDate today = MoneyTime.today();
        TimelineDtos.TimelineView timeline = timelineService.load(null, null, today.minusDays(30), today, "DAY", false);
        List<TimelineDtos.TimelineEntry> recent = timeline.past().stream().limit(5).toList();

        boolean overdraft = false;
        java.math.BigDecimal shortfall = java.math.BigDecimal.ZERO;
        LocalDate riskDate = null;
        for (AssetAccount account : accountRepository.findByDeletedAtIsNullAndStatusOrderBySortOrderAscIdAsc(AccountStatus.ACTIVE)) {
            var projection = projectionService.project(account, 90);
            if (projection.overdraftRisk()) {
                overdraft = true;
                if (projection.maxShortfall().compareTo(shortfall) > 0) {
                    shortfall = projection.maxShortfall();
                    riskDate = projection.riskDate();
                }
            }
        }

        return new DashboardDtos.OverviewView(netWorth.netWorth(), netWorth.totalAssets(),
                netWorth.totalLiabilities(), netWorth.accountCount(), netWorth.oldestSnapshotAt(),
                netWorth.oldestSnapshotAccount(), reconciliationService.pendingSummary(), accounts, upcoming,
                recent, overdraft, MoneyTime.scale(shortfall), riskDate);
    }
}
