package com.assetmanager.service;

import com.assetmanager.common.BusinessException;
import com.assetmanager.common.MoneyTime;
import com.assetmanager.common.Validation;
import com.assetmanager.domain.AccountTransaction;
import com.assetmanager.domain.AssetAccount;
import com.assetmanager.domain.Category;
import com.assetmanager.domain.Direction;
import com.assetmanager.domain.FeeMode;
import com.assetmanager.domain.InstallmentPeriod;
import com.assetmanager.domain.InstallmentPlan;
import com.assetmanager.domain.InstallmentStatus;
import com.assetmanager.domain.TxSource;
import com.assetmanager.dto.InstallmentDtos;
import com.assetmanager.dto.ProjectionDtos;
import com.assetmanager.repository.AssetAccountRepository;
import com.assetmanager.repository.BalanceSnapshotRepository;
import com.assetmanager.repository.CategoryRepository;
import com.assetmanager.repository.InstallmentPeriodRepository;
import com.assetmanager.repository.InstallmentPlanRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 分期计划与期次（设计书 2.3.5、4.4、6.7）。
 */
@Service
public class InstallmentService {

    private final InstallmentPlanRepository planRepository;
    private final InstallmentPeriodRepository periodRepository;
    private final AssetAccountRepository accountRepository;
    private final BalanceSnapshotRepository snapshotRepository;
    private final CategoryRepository categoryRepository;
    private final AccountService accountService;
    private final TransactionService transactionService;
    private final ReconciliationService reconciliationService;
    private final ProjectionService projectionService;

    public InstallmentService(InstallmentPlanRepository planRepository,
                              InstallmentPeriodRepository periodRepository,
                              AssetAccountRepository accountRepository,
                              BalanceSnapshotRepository snapshotRepository,
                              CategoryRepository categoryRepository,
                              AccountService accountService,
                              TransactionService transactionService,
                              ReconciliationService reconciliationService,
                              ProjectionService projectionService) {
        this.planRepository = planRepository;
        this.periodRepository = periodRepository;
        this.accountRepository = accountRepository;
        this.snapshotRepository = snapshotRepository;
        this.categoryRepository = categoryRepository;
        this.accountService = accountService;
        this.transactionService = transactionService;
        this.reconciliationService = reconciliationService;
        this.projectionService = projectionService;
    }

    @Transactional
    public InstallmentDtos.PlanDetailView create(InstallmentDtos.CreateRequest request) {
        String name = Validation.requireText(request.name(), "计划名称", 30, true);
        BigDecimal total = Validation.requirePositiveAmount(request.totalAmount(), "总额");
        int periods = request.periods() == null ? 0 : request.periods();
        if (periods < 2 || periods > 60) {
            throw BusinessException.badRequest(40001, "期数需在 2~60 之间");
        }
        LocalDate firstDueDate = request.firstDueDate() == null ? MoneyTime.today() : request.firstDueDate();
        int dueDay = request.dueDay() == null ? firstDueDate.getDayOfMonth() : request.dueDay();
        if (dueDay < 1 || dueDay > 31) {
            throw BusinessException.badRequest(40001, "扣款日需在 1~31 之间");
        }
        AssetAccount account = accountService.requireActive(request.accountId());
        BigDecimal fee = request.feeAmount() == null ? MoneyTime.zero()
                : Validation.requireBalance(request.feeAmount(), "手续费");
        if (fee.compareTo(BigDecimal.ZERO) < 0) {
            throw BusinessException.badRequest(40003, "手续费不能为负数");
        }
        FeeMode feeMode = parseFeeMode(request.feeMode());

        List<BigDecimal> amounts = splitAmounts(total, fee, periods, feeMode);
        List<LocalDate> dates = dueDates(firstDueDate, dueDay, periods);

        InstallmentPlan plan = new InstallmentPlan();
        plan.setName(name);
        plan.setTotalAmount(total);
        plan.setPeriods(periods);
        plan.setPeriodAmount(amounts.get(0));
        plan.setFirstDueDate(firstDueDate);
        plan.setDueDay(dueDay);
        plan.setAccountId(account.getId());
        plan.setFeeAmount(MoneyTime.scale(fee));
        plan.setFeeMode(feeMode);
        plan.setStatus("ACTIVE");
        plan.setRemark(Validation.requireText(request.remark(), "备注", 100, false));
        plan.setCreatedAt(MoneyTime.now());
        plan = planRepository.save(plan);

        for (int i = 0; i < periods; i++) {
            InstallmentPeriod period = new InstallmentPeriod();
            period.setPlanId(plan.getId());
            period.setSeq(i + 1);
            period.setDueDate(dates.get(i));
            period.setAmount(amounts.get(i));
            period.setStatus(InstallmentStatus.PENDING);
            period.setAccountId(account.getId());
            periodRepository.save(period);
        }
        return detail(plan.getId());
    }

    /**
     * 每期金额拆分（R-08、R-61）：均摊模式把手续费并入每期；一次性模式手续费计入首期。
     * 舍入差全部由末期吸收，保证各期合计 = 总额 + 手续费。
     */
    public static List<BigDecimal> splitAmounts(BigDecimal total, BigDecimal fee, int periods, FeeMode mode) {
        BigDecimal feeValue = fee == null ? BigDecimal.ZERO : fee;
        BigDecimal distributable = mode == FeeMode.FIRST ? MoneyTime.scale(total) : MoneyTime.scale(total.add(feeValue));
        BigDecimal base = distributable.divide(BigDecimal.valueOf(periods), 2, RoundingMode.HALF_UP);

        List<BigDecimal> amounts = new ArrayList<>();
        BigDecimal sum = BigDecimal.ZERO;
        for (int i = 0; i < periods - 1; i++) {
            amounts.add(base);
            sum = sum.add(base);
        }
        amounts.add(distributable.subtract(sum).setScale(2, RoundingMode.HALF_UP));
        if (mode == FeeMode.FIRST) {
            amounts.set(0, MoneyTime.scale(amounts.get(0).add(feeValue)));
        }
        return amounts;
    }

    /** 应扣日：首期用 firstDueDate，之后按 dueDay 逐月，29~31 遇小月顺延到月末（R-62）。 */
    public static List<LocalDate> dueDates(LocalDate firstDueDate, int dueDay, int periods) {
        List<LocalDate> dates = new ArrayList<>();
        dates.add(firstDueDate);
        YearMonth base = YearMonth.from(firstDueDate);
        for (int i = 1; i < periods; i++) {
            YearMonth month = base.plusMonths(i);
            int day = Math.min(dueDay, month.lengthOfMonth());
            dates.add(month.atDay(day));
        }
        return dates;
    }

    public List<InstallmentDtos.PlanView> list(String status) {
        List<InstallmentPlan> plans = status == null || status.isBlank()
                ? planRepository.findAllByOrderByCreatedAtDesc()
                : planRepository.findByStatusOrderByCreatedAtDesc(status.toUpperCase());
        Map<Long, String> accountNames = accountRepository.findAll().stream()
                .collect(Collectors.toMap(AssetAccount::getId, AssetAccount::getName));
        Map<Long, List<InstallmentPeriod>> periods = plans.isEmpty() ? Map.of()
                : periodRepository.findByPlanIdInAndStatus(plans.stream().map(InstallmentPlan::getId).toList(),
                        InstallmentStatus.PENDING).stream()
                .collect(Collectors.groupingBy(InstallmentPeriod::getPlanId));
        List<InstallmentDtos.PlanView> views = new ArrayList<>();
        for (InstallmentPlan plan : plans) {
            List<InstallmentPeriod> pending = periods.getOrDefault(plan.getId(), List.of());
            Map<Long, String> coverage = coverageOf(plan.getAccountId(), pending);
            views.add(toPlanView(plan, accountNames.getOrDefault(plan.getAccountId(), ""), pending, coverage));
        }
        return views;
    }

    public InstallmentDtos.PlanDetailView detail(Long id) {
        InstallmentPlan plan = planRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("分期计划不存在"));
        List<InstallmentPeriod> periods = periodRepository.findByPlanIdOrderBySeqAsc(id);
        AssetAccount account = accountRepository.findById(plan.getAccountId()).orElse(null);
        List<InstallmentPeriod> pending = periods.stream()
                .filter(p -> p.getStatus() == InstallmentStatus.PENDING).toList();
        Map<Long, String> coverage = coverageOf(plan.getAccountId(), pending);

        List<InstallmentDtos.PeriodView> periodViews = periods.stream()
                .map(p -> toPeriodView(p, account == null ? "" : account.getName(),
                        p.getStatus() == InstallmentStatus.PENDING
                                ? coverage.getOrDefault(p.getId(), "OK") : null))
                .toList();

        ProjectionDtos.ProjectionView projection = account == null ? null
                : projectionService.project(account, 90);
        return new InstallmentDtos.PlanDetailView(
                toPlanView(plan, account == null ? "" : account.getName(), pending, coverage), periodViews, projection);
    }

    @Transactional
    public InstallmentDtos.PlanView update(Long id, InstallmentDtos.UpdateRequest request) {
        InstallmentPlan plan = planRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("分期计划不存在"));
        if (request.name() != null) {
            plan.setName(Validation.requireText(request.name(), "计划名称", 30, true));
        }
        if (request.remark() != null) {
            plan.setRemark(Validation.requireText(request.remark(), "备注", 100, false));
        }
        if (request.accountId() != null && !request.accountId().equals(plan.getAccountId())) {
            AssetAccount account = accountService.requireActive(request.accountId());
            plan.setAccountId(account.getId());
            // 只影响未扣期次（R-63）
            for (InstallmentPeriod period : periodRepository.findByPlanIdOrderBySeqAsc(id)) {
                if (period.getStatus() == InstallmentStatus.PENDING) {
                    period.setAccountId(account.getId());
                    periodRepository.save(period);
                }
            }
        }
        planRepository.save(plan);
        return detail(plan.getId()).plan();
    }

    @Transactional
    public InstallmentDtos.PlanDetailView pay(Long periodId, InstallmentDtos.PayRequest request) {
        InstallmentPeriod period = periodRepository.findById(periodId)
                .orElseThrow(() -> BusinessException.notFound("期次不存在"));
        if (period.getStatus() != InstallmentStatus.PENDING) {
            throw BusinessException.badRequest(40001, "该期次已处理");
        }
        InstallmentPlan plan = planRepository.findById(period.getPlanId())
                .orElseThrow(() -> BusinessException.notFound("分期计划不存在"));
        AssetAccount account = accountService.requireActive(period.getAccountId());

        LocalDate paidOn = request == null || request.paidOn() == null ? MoneyTime.today() : request.paidOn();
        if (paidOn.isAfter(MoneyTime.today())) {
            throw BusinessException.badRequest(40004, "实际还款日不能晚于今天");
        }
        OffsetDateTime at = paidOn.equals(MoneyTime.today()) ? MoneyTime.now() : MoneyTime.noonOf(paidOn);

        Category category = categoryRepository.findByDirectionAndName(Direction.OUT, "还款与手续费")
                .orElseGet(() -> categoryRepository.findByDirectionAndName(Direction.OUT, "杂项支出").orElse(null));
        String remark = plan.getName() + " 第 " + period.getSeq() + "/" + plan.getPeriods() + " 期";

        try {
            transactionService.validateOccurrence(account, at);
        } catch (BusinessException ex) {
            throw BusinessException.badRequest(ex.code(), "实际还款日早于账户首个余额快照，请改用更晚日期");
        }

        AccountTransaction tx = transactionService.persist(account, at, Direction.OUT, period.getAmount(),
                category, TxSource.INSTALLMENT, remark, period.getId());
        period.setStatus(InstallmentStatus.PAID);
        period.setPaidOn(paidOn);
        period.setPaidTransactionId(tx.getId());
        periodRepository.save(period);

        reconciliationService.reconcile(account.getId());
        refreshPlanStatus(plan);
        return detail(plan.getId());
    }

    @Transactional
    public InstallmentDtos.PlanDetailView skip(Long periodId) {
        InstallmentPeriod period = periodRepository.findById(periodId)
                .orElseThrow(() -> BusinessException.notFound("期次不存在"));
        if (period.getStatus() != InstallmentStatus.PENDING) {
            throw BusinessException.badRequest(40001, "该期次已处理");
        }
        period.setStatus(InstallmentStatus.SKIPPED);
        periodRepository.save(period);
        InstallmentPlan plan = planRepository.findById(period.getPlanId())
                .orElseThrow(() -> BusinessException.notFound("分期计划不存在"));
        refreshPlanStatus(plan);
        return detail(plan.getId());
    }

    @Transactional
    public InstallmentDtos.PlanDetailView settle(Long id) {
        InstallmentPlan plan = planRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("分期计划不存在"));
        for (InstallmentPeriod period : periodRepository.findByPlanIdOrderBySeqAsc(id)) {
            if (period.getStatus() == InstallmentStatus.PENDING) {
                period.setStatus(InstallmentStatus.CANCELLED);
                periodRepository.save(period);
            }
        }
        plan.setStatus("FINISHED");
        planRepository.save(plan);
        return detail(id);
    }

    @Transactional
    public void delete(Long id) {
        InstallmentPlan plan = planRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("分期计划不存在"));
        List<InstallmentPeriod> periods = periodRepository.findByPlanIdOrderBySeqAsc(id);
        if (periods.stream().anyMatch(p -> p.getStatus() == InstallmentStatus.PAID)) {
            throw BusinessException.badRequest(40035, "分期存在已扣期次，请改用提前结清");
        }
        periodRepository.deleteAll(periods);
        planRepository.delete(plan);
    }

    public InstallmentDtos.UpcomingView upcoming(int days) {
        LocalDate today = MoneyTime.today();
        LocalDate to = today.plusDays(Math.max(1, days));
        List<InstallmentPeriod> periods = periodRepository.findByStatusOrderByDueDateAsc(InstallmentStatus.PENDING);
        Map<Long, String> accountNames = accountRepository.findAll().stream()
                .collect(Collectors.toMap(AssetAccount::getId, AssetAccount::getName));
        Map<Long, InstallmentPlan> plans = planRepository.findAll().stream()
                .collect(Collectors.toMap(InstallmentPlan::getId, p -> p));

        List<InstallmentDtos.PeriodView> items = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        Map<Long, List<InstallmentPeriod>> byAccount = periods.stream()
                .filter(p -> !p.getDueDate().isBefore(today) && !p.getDueDate().isAfter(to))
                .collect(Collectors.groupingBy(InstallmentPeriod::getAccountId));
        Map<Long, Map<Long, String>> coverageByAccount = new HashMap<>();
        byAccount.forEach((accountId, list) ->
                coverageByAccount.put(accountId, coverageOf(accountId, periods.stream()
                        .filter(p -> p.getAccountId().equals(accountId)).toList())));

        for (InstallmentPeriod period : periods) {
            if (period.getDueDate().isBefore(today) || period.getDueDate().isAfter(to)) {
                continue;
            }
            total = total.add(period.getAmount());
            InstallmentPlan plan = plans.get(period.getPlanId());
            items.add(new InstallmentDtos.PeriodView(period.getId(), period.getPlanId(), period.getSeq(),
                    period.getDueDate(), MoneyTime.scale(period.getAmount()), period.getStatus().name(),
                    coverageByAccount.getOrDefault(period.getAccountId(), Map.of()).getOrDefault(period.getId(), "OK"),
                    period.getAccountId(), accountNames.getOrDefault(period.getAccountId(), ""),
                    period.getPaidOn(), false));
        }
        items.sort(Comparator.comparing(InstallmentDtos.PeriodView::dueDate));
        return new InstallmentDtos.UpcomingView(days, MoneyTime.scale(total), items);
    }

    public List<InstallmentDtos.PeriodView> periodsOfPlan(Long planId) {
        InstallmentPlan plan = planRepository.findById(planId)
                .orElseThrow(() -> BusinessException.notFound("分期计划不存在"));
        AssetAccount account = accountRepository.findById(plan.getAccountId()).orElse(null);
        return periodRepository.findByPlanIdOrderBySeqAsc(planId).stream()
                .map(p -> toPeriodView(p, account == null ? "" : account.getName(), null))
                .toList();
    }

    private Map<Long, String> coverageOf(Long accountId, List<InstallmentPeriod> pending) {
        if (accountId == null || pending.isEmpty()) {
            return Map.of();
        }
        AssetAccount account = accountRepository.findById(accountId).orElse(null);
        if (account == null) {
            return Map.of();
        }
        return projectionService.coverage(account, pending);
    }

    private InstallmentDtos.PlanView toPlanView(InstallmentPlan plan, String accountName,
                                                List<InstallmentPeriod> pending, Map<Long, String> coverage) {
        List<InstallmentPeriod> all = periodRepository.findByPlanIdOrderBySeqAsc(plan.getId());
        BigDecimal paid = all.stream().filter(p -> p.getStatus() == InstallmentStatus.PAID)
                .map(InstallmentPeriod::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal remaining = all.stream().filter(p -> p.getStatus() == InstallmentStatus.PENDING)
                .map(InstallmentPeriod::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        InstallmentPeriod next = pending.stream()
                .min(Comparator.comparing(InstallmentPeriod::getDueDate)).orElse(null);

        return new InstallmentDtos.PlanView(plan.getId(), plan.getName(), MoneyTime.scale(plan.getTotalAmount()),
                plan.getPeriods(), MoneyTime.scale(plan.getPeriodAmount()), MoneyTime.scale(paid),
                MoneyTime.scale(remaining), MoneyTime.scale(plan.getFeeAmount()), plan.getFeeMode().name(),
                plan.getDueDay(), plan.getFirstDueDate(),
                next == null ? null : next.getDueDate(), next == null ? null : MoneyTime.scale(next.getAmount()),
                next == null ? null : coverage.getOrDefault(next.getId(), "OK"),
                plan.getAccountId(), accountName, plan.getStatus(), plan.getRemark(),
                (int) all.stream().filter(p -> p.getStatus() == InstallmentStatus.PAID).count(),
                pending.size());
    }

    private InstallmentDtos.PeriodView toPeriodView(InstallmentPeriod period, String accountName, String coverage) {
        boolean overdue = period.getStatus() == InstallmentStatus.PENDING
                && period.getDueDate().isBefore(MoneyTime.today());
        return new InstallmentDtos.PeriodView(period.getId(), period.getPlanId(), period.getSeq(),
                period.getDueDate(), MoneyTime.scale(period.getAmount()), period.getStatus().name(), coverage,
                period.getAccountId(), accountName, period.getPaidOn(), overdue);
    }

    private void refreshPlanStatus(InstallmentPlan plan) {
        boolean allClosed = periodRepository.findByPlanIdOrderBySeqAsc(plan.getId()).stream()
                .noneMatch(p -> p.getStatus() == InstallmentStatus.PENDING);
        if (allClosed && !"FINISHED".equals(plan.getStatus())) {
            plan.setStatus("FINISHED");
            planRepository.save(plan);
        }
    }

    private FeeMode parseFeeMode(String mode) {
        if (mode == null || mode.isBlank()) {
            return FeeMode.SHARE;
        }
        try {
            return FeeMode.valueOf(mode.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw BusinessException.badRequest(40001, "手续费方式不合法");
        }
    }
}
