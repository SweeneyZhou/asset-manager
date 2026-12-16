package com.assetmanager.service;

import com.assetmanager.common.MoneyTime;
import com.assetmanager.domain.AccountStatus;
import com.assetmanager.domain.AccountTransaction;
import com.assetmanager.domain.AssetAccount;
import com.assetmanager.domain.BalanceSnapshot;
import com.assetmanager.domain.Direction;
import com.assetmanager.domain.IncomePeriodStatus;
import com.assetmanager.domain.IncomePlan;
import com.assetmanager.domain.IncomePlanPeriod;
import com.assetmanager.domain.IncomeRecord;
import com.assetmanager.domain.InstallmentPeriod;
import com.assetmanager.domain.InstallmentPlan;
import com.assetmanager.domain.InstallmentStatus;
import com.assetmanager.domain.Reconciliation;
import com.assetmanager.dto.ReconDtos;
import com.assetmanager.dto.TimelineDtos;
import com.assetmanager.repository.AssetAccountRepository;
import com.assetmanager.repository.BalanceSnapshotRepository;
import com.assetmanager.repository.IncomePlanPeriodRepository;
import com.assetmanager.repository.IncomeRecordRepository;
import com.assetmanager.repository.IncomePlanRepository;
import com.assetmanager.repository.InstallmentPeriodRepository;
import com.assetmanager.repository.InstallmentPlanRepository;
import com.assetmanager.repository.ReconciliationRepository;
import com.assetmanager.repository.TransactionRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.function.Predicate;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * 时间轴（设计书第 4 章）：过去条目 + 未来待扣/收入，按日期与权重排序。
 *
 * <p>窗口只影响展示范围，不改变任何金额与区间；粒度由前端聚合。</p>
 */
@Service
public class TimelineService {

    private final AssetAccountRepository accountRepository;
    private final BalanceSnapshotRepository snapshotRepository;
    private final TransactionRepository transactionRepository;
    private final ReconciliationRepository reconciliationRepository;
    private final InstallmentPlanRepository installmentPlanRepository;
    private final InstallmentPeriodRepository installmentPeriodRepository;
    private final IncomePlanRepository incomePlanRepository;
    private final IncomePlanPeriodRepository incomePeriodRepository;
    private final IncomeRecordRepository incomeRecordRepository;
    private final ReconciliationService reconciliationService;
    private final ProjectionService projectionService;
    private final TransactionService transactionService;

    public TimelineService(AssetAccountRepository accountRepository,
                           BalanceSnapshotRepository snapshotRepository,
                           TransactionRepository transactionRepository,
                           ReconciliationRepository reconciliationRepository,
                           InstallmentPlanRepository installmentPlanRepository,
                           InstallmentPeriodRepository installmentPeriodRepository,
                           IncomePlanRepository incomePlanRepository,
                           IncomePlanPeriodRepository incomePeriodRepository,
                           IncomeRecordRepository incomeRecordRepository,
                           ReconciliationService reconciliationService,
                           ProjectionService projectionService,
                           TransactionService transactionService) {
        this.accountRepository = accountRepository;
        this.snapshotRepository = snapshotRepository;
        this.transactionRepository = transactionRepository;
        this.reconciliationRepository = reconciliationRepository;
        this.installmentPlanRepository = installmentPlanRepository;
        this.installmentPeriodRepository = installmentPeriodRepository;
        this.incomePlanRepository = incomePlanRepository;
        this.incomePeriodRepository = incomePeriodRepository;
        this.incomeRecordRepository = incomeRecordRepository;
        this.reconciliationService = reconciliationService;
        this.projectionService = projectionService;
        this.transactionService = transactionService;
    }

    public TimelineDtos.TimelineView load(List<Long> accountIds, List<String> types, LocalDate from, LocalDate to,
                                          String granularity, boolean pendingOnly) {
        LocalDate today = MoneyTime.today();
        LocalDate start = from == null ? today.minusDays(30) : from;
        LocalDate end = to == null ? today.plusDays(30) : to;
        if (end.isBefore(start)) {
            LocalDate swap = start;
            start = end;
            end = swap;
        }

        List<AssetAccount> accounts = accountRepository.findByDeletedAtIsNullAndStatusOrderBySortOrderAscIdAsc(AccountStatus.ACTIVE).stream()
                .filter(a -> accountIds == null || accountIds.isEmpty() || accountIds.contains(a.getId()))
                .toList();
        List<Long> ids = accounts.stream().map(AssetAccount::getId).toList();
        Map<Long, String> accountNames = accounts.stream()
                .collect(Collectors.toMap(AssetAccount::getId, AssetAccount::getName));

        Map<Long, InstallmentPlan> plans = installmentPlanRepository.findAll().stream()
                .collect(Collectors.toMap(InstallmentPlan::getId, p -> p));
        Map<Long, IncomePlan> incomePlans = incomePlanRepository.findAll().stream()
                .collect(Collectors.toMap(IncomePlan::getId, p -> p));

        List<TimelineDtos.TimelineEntry> entries = new ArrayList<>();
        OffsetDateTime fromAt = MoneyTime.startOfDay(start);
        OffsetDateTime toAt = MoneyTime.endOfDay(end);

        if (!pendingOnly) {
            entries.addAll(snapshotEntries(ids, fromAt, toAt, accountNames));
            entries.addAll(transactionEntries(ids, fromAt, toAt, accountNames));
        }
        entries.addAll(gapEntries(ids, start, end, accountNames, types));
        if (!pendingOnly) {
            entries.addAll(installmentEntries(ids, start, end, accountNames, plans, today));
            entries.addAll(incomeEntries(ids, start, end, accountNames, incomePlans, today));
            entries.addAll(oneOffIncomeEntries(ids, start, end, accountNames, today));
        }

        List<TimelineDtos.TimelineEntry> filtered = entries.stream()
                .filter(e -> matchesTypes(e, types))
                .sorted(Comparator.comparing(TimelineDtos.TimelineEntry::date)
                        .thenComparing(TimelineDtos.TimelineEntry::sortWeight))
                .toList();

        // 未来 = 尚未发生的排期（待扣期次 / 计划收入）或时刻晚于当前；当天已发生的流水属于过去
        OffsetDateTime now = OffsetDateTime.now(MoneyTime.ZONE);
        Predicate<TimelineDtos.TimelineEntry> isUpcoming = e -> {
            if ("INSTALLMENT_DUE".equals(e.type()) || "INCOME_PLANNED".equals(e.type())
                    || "INCOME_ONEOFF".equals(e.type())) {
                return !e.date().isBefore(today);
            }
            return e.at() != null && e.at().isAfter(now);
        };

        List<TimelineDtos.TimelineEntry> future = filtered.stream()
                .filter(isUpcoming)
                .sorted(Comparator.comparing(TimelineDtos.TimelineEntry::date)
                        .thenComparing(TimelineDtos.TimelineEntry::sortWeight))
                .toList();
        List<TimelineDtos.TimelineEntry> past = filtered.stream()
                .filter(e -> !isUpcoming.test(e))
                .sorted(Comparator.comparing(TimelineDtos.TimelineEntry::date).reversed()
                        .thenComparing(TimelineDtos.TimelineEntry::sortWeight))
                .toList();

        BigDecimal futureDue = MoneyTime.zero();
        BigDecimal futureIncome = MoneyTime.zero();
        for (TimelineDtos.TimelineEntry entry : future) {
            if (entry.amount() == null) {
                continue;
            }
            if ("INSTALLMENT_DUE".equals(entry.type())) {
                futureDue = futureDue.add(entry.amount().abs());
            }
            if ("INCOME_PLANNED".equals(entry.type()) || "INCOME_ONEOFF".equals(entry.type())) {
                futureIncome = futureIncome.add(entry.amount());
            }
        }
        BigDecimal pastIn = MoneyTime.zero();
        BigDecimal pastOut = MoneyTime.zero();
        for (TimelineDtos.TimelineEntry entry : past) {
            if (entry.amount() == null) {
                continue;
            }
            if ("IN".equals(entry.type())) {
                pastIn = pastIn.add(entry.amount());
            }
            if ("OUT".equals(entry.type()) || "TRANSFER".equals(entry.type())) {
                if ("OUT".equals(entry.direction())) {
                    pastOut = pastOut.add(entry.amount().abs());
                }
            }
        }

        return new TimelineDtos.TimelineView(today, granularity == null ? "DAY" : granularity.toUpperCase(),
                start, end, future, past, reconciliationService.pendingSummary(),
                MoneyTime.scale(futureDue), MoneyTime.scale(futureIncome),
                MoneyTime.scale(pastIn), MoneyTime.scale(pastOut), projectionSummary(accounts, end));
    }

    private List<TimelineDtos.TimelineEntry> snapshotEntries(List<Long> ids, OffsetDateTime fromAt,
                                                             OffsetDateTime toAt, Map<Long, String> names) {
        List<TimelineDtos.TimelineEntry> entries = new ArrayList<>();
        for (Long id : ids) {
            for (BalanceSnapshot snapshot : snapshotRepository
                    .findByAccountIdAndSnapshotAtBetweenOrderBySnapshotAtAsc(id, fromAt, toAt)) {
                entries.add(new TimelineDtos.TimelineEntry("SNAPSHOT", MoneyTime.toLocalDate(snapshot.getSnapshotAt()),
                        snapshot.getSnapshotAt(), "余额更新", "快照", null,
                        MoneyTime.scale(snapshot.getBalance()), null, id, names.get(id), null, null, null, null,
                        null, false, null, null, null, null, 1));
            }
        }
        return entries;
    }

    private List<TimelineDtos.TimelineEntry> transactionEntries(List<Long> ids, OffsetDateTime fromAt,
                                                                OffsetDateTime toAt, Map<Long, String> names) {
        List<TimelineDtos.TimelineEntry> entries = new ArrayList<>();
        var categoryNames = transactionService.categories().stream()
                .collect(Collectors.toMap(c -> c.id(), c -> c.name()));
        for (Long id : ids) {
            for (AccountTransaction tx : transactionRepository
                    .findByAccountIdAndDeletedAtIsNullAndOccurredAtBetweenOrderByOccurredAtAsc(id, fromAt, toAt)) {
                boolean transfer = tx.getTransferGroupId() != null;
                String type = transfer ? "TRANSFER" : tx.getDirection().name();
                String title = transfer ? "转账"
                        : categoryNames.getOrDefault(tx.getCategoryId(), tx.getDirection() == Direction.IN ? "进项" : "出项");
                BigDecimal signed = tx.getDirection() == Direction.IN ? tx.getAmount() : tx.getAmount().negate();
                int weight = tx.getDirection() == Direction.IN ? 2 : 3;
                if (transfer) {
                    weight = 4;
                }
                String subtitle = tx.getRemark();
                entries.add(new TimelineDtos.TimelineEntry(type, MoneyTime.toLocalDate(tx.getOccurredAt()),
                        tx.getOccurredAt(), title, subtitle, MoneyTime.scale(signed), null,
                        tx.getDirection().name(), id, names.get(id), title, null, null, null, null, false,
                        null, null, null, null, weight));
            }
        }
        return entries;
    }

    private List<TimelineDtos.TimelineEntry> gapEntries(List<Long> ids, LocalDate start, LocalDate end,
                                                        Map<Long, String> names, List<String> types) {
        if (types != null && !types.isEmpty() && types.stream().noneMatch(t -> t.equalsIgnoreCase("GAP"))) {
            return List.of();
        }
        List<TimelineDtos.TimelineEntry> entries = new ArrayList<>();
        Map<Long, BalanceSnapshot> snapshots = new HashMap<>();
        for (Long id : ids) {
            snapshotRepository.findByAccountIdOrderBySnapshotAtAsc(id)
                    .forEach(s -> snapshots.put(s.getId(), s));
        }
        for (Long id : ids) {
            List<Reconciliation> reconciliations = reconciliationRepository
                    .findByAccountIdOrderByEndSnapshotIdAsc(id).stream()
                    .filter(r -> r.getStatus() != com.assetmanager.domain.ReconStatus.ARCHIVED)
                    .filter(r -> r.getGapAmount().compareTo(BigDecimal.ZERO) != 0)
                    .toList();
            if (reconciliations.isEmpty()) {
                continue;
            }
            Map<Long, ReconDtos.IntervalView> views = reconciliationService.toViews(id, reconciliations).stream()
                    .collect(Collectors.toMap(ReconDtos.IntervalView::id, v -> v));
            for (Reconciliation r : reconciliations) {
                BalanceSnapshot endSnapshot = snapshots.get(r.getEndSnapshotId());
                if (endSnapshot == null) {
                    continue;
                }
                LocalDate date = MoneyTime.toLocalDate(endSnapshot.getSnapshotAt());
                if (date.isBefore(start) || date.isAfter(end)) {
                    continue;
                }
                ReconDtos.IntervalView view = views.get(r.getId());
                if (view == null) {
                    continue;
                }
                String gapType = view.gapType();
                String title = "UNKNOWN_OUT".equals(gapType) ? "未知出项" : "未知进项";
                String defaultCategory = "UNKNOWN_OUT".equals(gapType) ? "杂项支出" : "其他收入";
                String categoryLabel = view.attributions().isEmpty()
                        ? "默认" + (("UNKNOWN_OUT".equals(gapType)) ? "杂项支出" : "其他收入")
                        : view.attributions().stream().map(ReconDtos.AttributionView::categoryName)
                        .collect(Collectors.joining(" / "));
                String status = switch (view.status()) {
                    case "PARTIAL" -> "部分归因";
                    case "EXPLAINED" -> "已归因";
                    case "IGNORED" -> "已忽略";
                    default -> "待归因";
                };
                entries.add(new TimelineDtos.TimelineEntry("GAP", date, endSnapshot.getSnapshotAt(),
                        title, "区间 " + MoneyTime.toLocalDate(view.startAt()) + " ~ " + date,
                        MoneyTime.scale(r.getGapAmount()), null,
                        "UNKNOWN_OUT".equals(gapType) ? "OUT" : "IN", id, names.get(id), categoryLabel,
                        status, gapType, r.getId(), null, "OPEN".equals(view.status()), null, null, null, null, 5));
            }
        }
        return entries;
    }

    private List<TimelineDtos.TimelineEntry> installmentEntries(List<Long> ids, LocalDate start, LocalDate end,
                                                                Map<Long, String> names,
                                                                Map<Long, InstallmentPlan> plans, LocalDate today) {
        List<TimelineDtos.TimelineEntry> entries = new ArrayList<>();
        for (Long id : ids) {
            List<InstallmentPeriod> pending = installmentPeriodRepository
                    .findByAccountIdAndStatusOrderByDueDateAsc(id, InstallmentStatus.PENDING);
            if (pending.isEmpty()) {
                continue;
            }
            AssetAccount account = accountRepository.findById(id).orElse(null);
            Map<Long, String> coverage = account == null ? Map.of() : projectionService.coverage(account, pending);
            for (InstallmentPeriod period : pending) {
                if (period.getDueDate().isBefore(start) || period.getDueDate().isAfter(end)) {
                    continue;
                }
                InstallmentPlan plan = plans.get(period.getPlanId());
                if (plan == null) {
                    continue;
                }
                boolean overdue = period.getDueDate().isBefore(today);
                String type = overdue ? "INSTALLMENT_OVERDUE" : "INSTALLMENT_DUE";
                entries.add(new TimelineDtos.TimelineEntry(type, period.getDueDate(),
                        MoneyTime.noonOf(period.getDueDate()),
                        plan.getName() + " 第 " + period.getSeq() + "/" + plan.getPeriods() + " 期",
                        overdue ? "已到期，待确认" : "待扣",
                        MoneyTime.scale(period.getAmount().negate()), null, "OUT", id, names.get(id), null,
                        period.getStatus().name(), null, null, coverage.getOrDefault(period.getId(), "OK"),
                        overdue, period.getSeq(), plan.getPeriods(), period.getId(), null, 6));
            }
        }
        return entries;
    }

    private List<TimelineDtos.TimelineEntry> incomeEntries(List<Long> ids, LocalDate start, LocalDate end,
                                                           Map<Long, String> names,
                                                           Map<Long, IncomePlan> plans, LocalDate today) {
        List<TimelineDtos.TimelineEntry> entries = new ArrayList<>();
        List<IncomePlanPeriod> planned = incomePeriodRepository.findAll().stream()
                .filter(p -> p.getStatus() == IncomePeriodStatus.PLANNED)
                .filter(p -> !p.getPeriodDate().isBefore(start) && !p.getPeriodDate().isAfter(end))
                .toList();
        for (IncomePlanPeriod period : planned) {
            IncomePlan plan = plans.get(period.getPlanId());
            if (plan == null || !ids.contains(plan.getAccountId())) {
                continue;
            }
            boolean overdue = period.getPeriodDate().isBefore(today);
            // 工资日当天也可以确认到账
            boolean confirmable = !period.getPeriodDate().isAfter(today);
            String type = overdue ? "INCOME_PENDING" : "INCOME_PLANNED";
            entries.add(new TimelineDtos.TimelineEntry(type, period.getPeriodDate(),
                    MoneyTime.noonOf(period.getPeriodDate()), plan.getName(),
                    overdue ? "已到期，待确认到账" : "预计到账",
                    MoneyTime.scale(period.getPlannedAmount()), null, "IN", plan.getAccountId(),
                    names.get(plan.getAccountId()), null, overdue ? "待确认" : "预计", null, null, null,
                    confirmable, null, null, null, period.getId(), 7));
        }
        return entries;
    }

    /** 单笔收入（非工资）的预计到账，未到账前不作为流水。 */
    private List<TimelineDtos.TimelineEntry> oneOffIncomeEntries(List<Long> ids, LocalDate start, LocalDate end,
                                                                 Map<Long, String> names, LocalDate today) {
        List<TimelineDtos.TimelineEntry> entries = new ArrayList<>();
        for (IncomeRecord record : incomeRecordRepository.findPlannedBetween(start, end)) {
            if (!ids.contains(record.getAccountId())) {
                continue;
            }
            boolean overdue = record.getExpectedDate().isBefore(today);
            boolean confirmable = !record.getExpectedDate().isAfter(today);
            String title = record.getRemark() == null || record.getRemark().isBlank()
                    ? "单笔收入" : "单笔收入 · " + record.getRemark();
            entries.add(new TimelineDtos.TimelineEntry("INCOME_ONEOFF", record.getExpectedDate(),
                    MoneyTime.noonOf(record.getExpectedDate()), title,
                    overdue ? "已到期，待确认到账" : "预计到账",
                    MoneyTime.scale(record.getAmount()), null, "IN", record.getAccountId(),
                    names.get(record.getAccountId()), null, overdue ? "待确认" : "预计", null, null, null,
                    confirmable, null, null, null, record.getId(), 7));
        }
        return entries;
    }

    private boolean matchesTypes(TimelineDtos.TimelineEntry entry, List<String> types) {
        if (types == null || types.isEmpty()) {
            return true;
        }
        return types.stream().anyMatch(t -> t.equalsIgnoreCase(entry.type()));
    }

    private TimelineDtos.ProjectionSummary projectionSummary(List<AssetAccount> accounts, LocalDate end) {
        LocalDate today = MoneyTime.today();
        int horizon = Math.max(30, (int) (end.toEpochDay() - today.toEpochDay()));
        LocalDate riskDate = null;
        BigDecimal maxShortfall = BigDecimal.ZERO;
        String accountName = null;
        boolean risk = false;
        for (AssetAccount account : accounts) {
            var projection = projectionService.project(account, Math.min(horizon, 730));
            if (projection.overdraftRisk()) {
                risk = true;
                if (projection.maxShortfall().compareTo(maxShortfall) > 0) {
                    maxShortfall = projection.maxShortfall();
                    riskDate = projection.riskDate();
                    accountName = account.getName();
                }
                if (riskDate == null) {
                    riskDate = projection.riskDate();
                    accountName = account.getName();
                }
            }
        }
        return new TimelineDtos.ProjectionSummary(risk, MoneyTime.scale(maxShortfall), riskDate, accountName,
                "推演基于各账户最新余额与已登记的收入计划、分期待扣，不含未登记的日常消费");
    }
}
