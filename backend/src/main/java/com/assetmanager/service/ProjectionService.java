package com.assetmanager.service;

import com.assetmanager.common.MoneyTime;
import com.assetmanager.domain.AssetAccount;
import com.assetmanager.domain.BalanceSnapshot;
import com.assetmanager.domain.IncomePeriodStatus;
import com.assetmanager.domain.IncomePlan;
import com.assetmanager.domain.IncomePlanPeriod;
import com.assetmanager.domain.IncomeRecord;
import com.assetmanager.domain.InstallmentPeriod;
import com.assetmanager.domain.InstallmentStatus;
import com.assetmanager.dto.ProjectionDtos;
import com.assetmanager.repository.BalanceSnapshotRepository;
import com.assetmanager.repository.IncomePlanPeriodRepository;
import com.assetmanager.repository.IncomePlanRepository;
import com.assetmanager.repository.IncomeRecordRepository;
import com.assetmanager.repository.InstallmentPeriodRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

/**
 * 余额推演（设计书 4.8）：从账户最新快照出发，叠加未来收入（计划）与待扣期次。
 * 只读，不写入快照/流水，不参与净资产（INV-11）。
 */
@Service
public class ProjectionService {

    private final BalanceSnapshotRepository snapshotRepository;
    private final InstallmentPeriodRepository installmentPeriodRepository;
    private final IncomePlanPeriodRepository incomePeriodRepository;
    private final IncomePlanRepository incomePlanRepository;
    private final IncomeRecordRepository incomeRecordRepository;

    public ProjectionService(BalanceSnapshotRepository snapshotRepository,
                             InstallmentPeriodRepository installmentPeriodRepository,
                             IncomePlanPeriodRepository incomePeriodRepository,
                             IncomePlanRepository incomePlanRepository,
                             IncomeRecordRepository incomeRecordRepository) {
        this.snapshotRepository = snapshotRepository;
        this.installmentPeriodRepository = installmentPeriodRepository;
        this.incomePeriodRepository = incomePeriodRepository;
        this.incomePlanRepository = incomePlanRepository;
        this.incomeRecordRepository = incomeRecordRepository;
    }

    public ProjectionDtos.ProjectionView project(AssetAccount account, int horizonDays) {
        LocalDate today = MoneyTime.today();
        LocalDate to = today.plusDays(Math.max(1, horizonDays));

        BalanceSnapshot latest = snapshotRepository.findFirstByAccountIdOrderBySnapshotAtDesc(account.getId())
                .orElse(null);
        BigDecimal start = latest == null ? MoneyTime.zero() : MoneyTime.scale(latest.getBalance());
        String asOf = latest == null ? null : latest.getSnapshotAt().toString();

        Map<LocalDate, BigDecimal> incomes = new HashMap<>();
        for (IncomePlanPeriod period : incomePeriodRepository.findByStatusAndPeriodDateBetweenOrderByPeriodDateAsc(
                IncomePeriodStatus.PLANNED, today, to)) {
            IncomePlan plan = incomePlanRepository.findById(period.getPlanId()).orElse(null);
            if (plan == null || !plan.getAccountId().equals(account.getId())) {
                continue;
            }
            incomes.merge(period.getPeriodDate(), period.getPlannedAmount(), BigDecimal::add);
        }
        // 单笔收入的预计到账同样计入推演
        for (IncomeRecord record : incomeRecordRepository.findPlannedBetween(today, to)) {
            if (!record.getAccountId().equals(account.getId())) {
                continue;
            }
            incomes.merge(record.getExpectedDate(), record.getAmount(), BigDecimal::add);
        }

        Map<LocalDate, BigDecimal> expenses = new HashMap<>();
        for (InstallmentPeriod period : installmentPeriodRepository
                .findByAccountIdAndStatusOrderByDueDateAsc(account.getId(), InstallmentStatus.PENDING)) {
            if (!period.getDueDate().isBefore(today) && !period.getDueDate().isAfter(to)) {
                expenses.merge(period.getDueDate(), period.getAmount(), BigDecimal::add);
            }
        }

        // 负债账户的负数余额是正常状态，不构成透支风险；只有资产账户才可能被透支
        boolean riskEnabled = account.getNature() == com.assetmanager.domain.AccountNature.ASSET;

        List<ProjectionDtos.ProjectionPoint> points = new ArrayList<>();
        List<ProjectionDtos.ProjectionPoint> risks = new ArrayList<>();
        BigDecimal balance = start;
        BigDecimal min = start;
        LocalDate minDate = today;
        BigDecimal maxShortfall = BigDecimal.ZERO;
        LocalDate riskDate = null;

        for (LocalDate date = today; !date.isAfter(to); date = date.plusDays(1)) {
            BigDecimal income = MoneyTime.scale(incomes.getOrDefault(date, BigDecimal.ZERO));
            BigDecimal expense = MoneyTime.scale(expenses.getOrDefault(date, BigDecimal.ZERO));
            balance = MoneyTime.scale(balance.add(income).subtract(expense));
            boolean risk = riskEnabled && balance.compareTo(BigDecimal.ZERO) < 0;
            ProjectionDtos.ProjectionPoint point =
                    new ProjectionDtos.ProjectionPoint(date, balance, income, expense, risk);
            points.add(point);
            if (risk) {
                risks.add(point);
                BigDecimal shortfall = balance.abs();
                if (shortfall.compareTo(maxShortfall) > 0) {
                    maxShortfall = shortfall;
                }
                if (riskDate == null) {
                    riskDate = date;
                }
            }
            if (balance.compareTo(min) < 0) {
                min = balance;
                minDate = date;
            }
        }

        return new ProjectionDtos.ProjectionView(account.getId(), account.getName(), start, asOf, today, to,
                MoneyTime.scale(min), minDate, riskDate != null, MoneyTime.scale(maxShortfall), riskDate,
                "推演基于 " + (latest == null ? "暂无余额" : latest.getSnapshotAt().atZoneSameInstant(MoneyTime.ZONE)
                        .toLocalDate() + " " + latest.getSnapshotAt().atZoneSameInstant(MoneyTime.ZONE).toLocalTime())
                        + " 的余额与已登记的收入计划、分期待扣，不含未登记的日常收支",
                points, risks);
    }

    /** 全部启用账户的合并推演（用于时间轴与总览的透支风险提示）。 */
    public List<ProjectionDtos.ProjectionView> projectAll(List<AssetAccount> accounts, int horizonDays) {
        return accounts.stream().map(account -> project(account, horizonDays)).toList();
    }

    /** 账户级充足性：按 4.4.1 口径计算每个待扣期次的徽标。 */
    public Map<Long, String> coverage(AssetAccount account, List<InstallmentPeriod> pendingPeriods) {
        Map<Long, String> result = new HashMap<>();
        if (pendingPeriods.isEmpty()) {
            return result;
        }
        BalanceSnapshot latest = snapshotRepository.findFirstByAccountIdOrderBySnapshotAtDesc(account.getId())
                .orElse(null);
        BigDecimal balance = latest == null ? MoneyTime.zero() : latest.getBalance();

        List<InstallmentPeriod> sorted = new ArrayList<>(pendingPeriods);
        sorted.sort((a, b) -> a.getDueDate().compareTo(b.getDueDate()));
        for (int i = 0; i < sorted.size(); i++) {
            InstallmentPeriod period = sorted.get(i);
            BigDecimal pendingUpTo = BigDecimal.ZERO;
            for (InstallmentPeriod p : sorted) {
                if (!p.getDueDate().isAfter(period.getDueDate())) {
                    pendingUpTo = pendingUpTo.add(p.getAmount());
                }
            }
            BigDecimal incomeUpTo = incomePeriodRepository.sumPlannedUpToForAccount(account.getId(), period.getDueDate())
                    .add(incomeRecordRepository.sumPlannedUpToForAccount(account.getId(), period.getDueDate()));
            BigDecimal next = i + 1 < sorted.size() ? sorted.get(i + 1).getAmount() : BigDecimal.ZERO;
            result.put(period.getId(),
                    com.assetmanager.recon.ReconciliationEngine.coverage(balance,
                            MoneyTime.scale(pendingUpTo), MoneyTime.scale(incomeUpTo), next));
        }
        return result;
    }
}
