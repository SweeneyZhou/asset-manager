package com.assetmanager.service;

import com.assetmanager.common.BusinessException;
import com.assetmanager.common.MoneyTime;
import com.assetmanager.common.Validation;
import com.assetmanager.domain.AccountTransaction;
import com.assetmanager.domain.AssetAccount;
import com.assetmanager.domain.Category;
import com.assetmanager.domain.Direction;
import com.assetmanager.domain.IncomePeriodStatus;
import com.assetmanager.domain.IncomePlan;
import com.assetmanager.domain.IncomePlanPeriod;
import com.assetmanager.domain.TxSource;
import com.assetmanager.dto.IncomeDtos;
import com.assetmanager.repository.AssetAccountRepository;
import com.assetmanager.repository.CategoryRepository;
import com.assetmanager.repository.IncomePlanPeriodRepository;
import com.assetmanager.repository.IncomePlanRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 工资收入计划（设计书 4.8、5.12 与收入新规则）：
 * <ul>
 *   <li>从起始月份起，每个工资日自动生成一笔预计收入，至少覆盖未来 12 个月，可继续往后滚动；</li>
 *   <li>起始月份之前的历史期次不自动生成，也不提供补录入口，统一用「记一笔收入」（分类：工资收入）录入；</li>
 *   <li>工资日当天及之后才可确认到账：金额可改，到账日可提前但不能晚于今天。</li>
 * </ul>
 */
@Service
public class IncomePlanService {

    /** 滚动窗口：当前月份往后 12 个月（含未来 12 个月的工资日）。 */
    static final int FUTURE_MONTHS = 12;
    private static final int MAX_GENERATED_MONTHS = 240;

    private final IncomePlanRepository planRepository;
    private final IncomePlanPeriodRepository periodRepository;
    private final AssetAccountRepository accountRepository;
    private final CategoryRepository categoryRepository;
    private final AccountService accountService;
    private final TransactionService transactionService;
    private final ReconciliationService reconciliationService;

    public IncomePlanService(IncomePlanRepository planRepository,
                             IncomePlanPeriodRepository periodRepository,
                             AssetAccountRepository accountRepository,
                             CategoryRepository categoryRepository,
                             AccountService accountService,
                             TransactionService transactionService,
                             ReconciliationService reconciliationService) {
        this.planRepository = planRepository;
        this.periodRepository = periodRepository;
        this.accountRepository = accountRepository;
        this.categoryRepository = categoryRepository;
        this.accountService = accountService;
        this.transactionService = transactionService;
        this.reconciliationService = reconciliationService;
    }

    /** 从起始月份到 until（含）每个月的工资日；29~31 号遇小月顺延到月末。 */
    static List<LocalDate> periodDates(LocalDate startMonth, int periodDay, YearMonth until) {
        List<LocalDate> dates = new ArrayList<>();
        YearMonth month = YearMonth.from(startMonth);
        int guard = 0;
        while (!month.isAfter(until) && guard++ < MAX_GENERATED_MONTHS) {
            int day = Math.min(periodDay, month.lengthOfMonth());
            dates.add(month.atDay(day));
            month = month.plusMonths(1);
        }
        return dates;
    }

    /** 从起始月份到「今天所在月 + futureMonths」需要覆盖的月份数（含首尾）。 */
    static int coveredMonths(LocalDate startMonth, LocalDate today, int futureMonths) {
        YearMonth start = YearMonth.from(startMonth);
        YearMonth until = YearMonth.from(today).plusMonths(futureMonths);
        if (until.isBefore(start)) {
            return 1;
        }
        return (until.getYear() - start.getYear()) * 12 + until.getMonthValue() - start.getMonthValue() + 1;
    }

    @Transactional
    public List<IncomeDtos.PlanView> list() {
        Map<Long, String> accountNames = accountNames();
        Map<Long, String> categoryNames = categoryNames();
        List<IncomeDtos.PlanView> views = new ArrayList<>();
        for (IncomePlan plan : planRepository.findAllByOrderByCreatedAtDesc()) {
            ensureCoverage(plan);
            views.add(toView(plan, accountNames, categoryNames));
        }
        return views;
    }

    @Transactional
    public IncomeDtos.PlanDetailView detail(Long id) {
        IncomePlan plan = requirePlan(id);
        ensureCoverage(plan);
        return buildDetail(plan);
    }

    @Transactional
    public IncomeDtos.PlanDetailView create(IncomeDtos.CreateRequest request) {
        String name = Validation.requireText(request.name(), "计划名称", 30, true);
        BigDecimal amount = Validation.requirePositiveAmount(request.amount(), "金额");
        int periodDay = request.periodDay() == null ? 1 : request.periodDay();
        if (periodDay < 1 || periodDay > 31) {
            throw BusinessException.badRequest(40001, "到账日需在 1~31 之间");
        }
        AssetAccount account = accountService.requireActive(request.accountId());
        Category category = resolveCategory(request.categoryId());
        LocalDate startMonth = request.startMonth() == null
                ? YearMonth.from(MoneyTime.today()).atDay(1)
                : YearMonth.from(request.startMonth()).atDay(1);
        LocalDate endMonth = request.endMonth() == null ? null : YearMonth.from(request.endMonth()).atEndOfMonth();

        IncomePlan plan = new IncomePlan();
        plan.setName(name);
        plan.setAmount(amount);
        plan.setPeriodDay(periodDay);
        plan.setAccountId(account.getId());
        plan.setCategoryId(category == null ? null : category.getId());
        plan.setStartMonth(startMonth);
        plan.setEndMonth(endMonth);
        plan.setStatus("ACTIVE");
        plan.setRemark(Validation.requireText(request.remark(), "备注", 100, false));
        plan.setCreatedAt(MoneyTime.now());
        plan = planRepository.save(plan);

        // 至少覆盖未来 12 个月；用户要求更长时按其要求生成
        int months = request.months() == null
                ? coveredMonths(startMonth, MoneyTime.today(), FUTURE_MONTHS)
                : Math.max(request.months(), coveredMonths(startMonth, MoneyTime.today(), FUTURE_MONTHS));
        YearMonth until = YearMonth.from(startMonth).plusMonths(Math.max(months, 1) - 1L);
        if (endMonth != null) {
            YearMonth end = YearMonth.from(endMonth);
            until = until.isAfter(end) ? end : until;
        }
        generatePeriods(plan, until);
        return buildDetail(plan);
    }

    @Transactional
    public IncomeDtos.PlanDetailView update(Long id, IncomeDtos.UpdateRequest request) {
        IncomePlan plan = requirePlan(id);
        if (request.name() != null) {
            plan.setName(Validation.requireText(request.name(), "计划名称", 30, true));
        }
        if (request.amount() != null) {
            plan.setAmount(Validation.requirePositiveAmount(request.amount(), "金额"));
        }
        if (request.periodDay() != null) {
            if (request.periodDay() < 1 || request.periodDay() > 31) {
                throw BusinessException.badRequest(40001, "到账日需在 1~31 之间");
            }
            plan.setPeriodDay(request.periodDay());
        }
        if (request.accountId() != null) {
            plan.setAccountId(accountService.requireActive(request.accountId()).getId());
        }
        if (request.categoryId() != null) {
            Category category = resolveCategory(request.categoryId());
            plan.setCategoryId(category == null ? null : category.getId());
        }
        if (request.endMonth() != null) {
            plan.setEndMonth(YearMonth.from(request.endMonth()).atEndOfMonth());
        }
        if (request.remark() != null) {
            plan.setRemark(Validation.requireText(request.remark(), "备注", 100, false));
        }
        planRepository.save(plan);

        // 未到账期次按新规则重排；已到账期次保留流水与历史
        List<IncomePlanPeriod> planned = periodRepository.findByPlanIdOrderByPeriodDateAsc(id).stream()
                .filter(p -> p.getStatus() == IncomePeriodStatus.PLANNED).toList();
        periodRepository.deleteAll(planned);
        ensureCoverage(plan);
        return buildDetail(plan);
    }

    @Transactional
    public void delete(Long id) {
        IncomePlan plan = requirePlan(id);
        List<IncomePlanPeriod> periods = periodRepository.findByPlanIdOrderByPeriodDateAsc(id);
        if (periods.stream().anyMatch(p -> p.getStatus() == IncomePeriodStatus.RECEIVED)) {
            throw BusinessException.badRequest(40036, "计划已有到账记录，不可删除");
        }
        periodRepository.deleteAll(periods);
        planRepository.delete(plan);
    }

    /**
     * 确认到账：必须在工资日当天或之后；金额可改；到账日可提前但不能晚于今天。
     */
    @Transactional
    public IncomeDtos.PlanDetailView confirm(Long periodId, IncomeDtos.ConfirmRequest request) {
        IncomePlanPeriod period = periodRepository.findById(periodId)
                .orElseThrow(() -> BusinessException.notFound("收入期次不存在"));
        if (period.getStatus() != IncomePeriodStatus.PLANNED) {
            throw BusinessException.badRequest(40036, "该期次已确认到账");
        }
        LocalDate today = MoneyTime.today();
        if (period.getPeriodDate().isAfter(today)) {
            throw BusinessException.badRequest(40037,
                    "工资日（" + period.getPeriodDate() + "）还没到，暂不能确认到账");
        }
        IncomePlan plan = requirePlan(period.getPlanId());
        AssetAccount account = accountService.requireActive(plan.getAccountId());

        LocalDate actualDate = request == null || request.actualDate() == null ? today : request.actualDate();
        if (actualDate.isAfter(today)) {
            throw BusinessException.badRequest(40004, "实际到账日不能晚于今天");
        }
        BigDecimal actualAmount = request == null || request.actualAmount() == null
                ? period.getPlannedAmount() : Validation.requirePositiveAmount(request.actualAmount(), "实际金额");

        OffsetDateTime at = actualDate.equals(today) ? MoneyTime.now() : MoneyTime.noonOf(actualDate);
        try {
            transactionService.validateOccurrence(account, at);
        } catch (BusinessException ex) {
            throw BusinessException.badRequest(ex.code(), "实际到账日早于账户首个余额快照，请改用更晚日期");
        }

        Category category = resolveCategory(plan.getCategoryId());
        AccountTransaction tx = transactionService.persist(account, at, Direction.IN, actualAmount, category,
                TxSource.INCOME, plan.getName() + " 到账", null);

        period.setStatus(IncomePeriodStatus.RECEIVED);
        period.setActualDate(actualDate);
        period.setActualAmount(actualAmount);
        period.setTransactionId(tx.getId());
        periodRepository.save(period);

        reconciliationService.reconcile(account.getId());
        return buildDetail(plan);
    }

    /** 继续往后滚动生成期次（默认再生成 12 个月）。 */
    @Transactional
    public IncomeDtos.PlanDetailView extend(Long id, IncomeDtos.ExtendRequest request) {
        IncomePlan plan = requirePlan(id);
        int months = request == null || request.months() == null ? FUTURE_MONTHS : request.months();
        if (months < 1 || months > 60) {
            throw BusinessException.badRequest(40001, "滚动月数需在 1~60 之间");
        }
        List<IncomePlanPeriod> periods = periodRepository.findByPlanIdOrderByPeriodDateAsc(id);
        YearMonth base = periods.isEmpty()
                ? YearMonth.from(MoneyTime.today())
                : YearMonth.from(periods.get(periods.size() - 1).getPeriodDate());
        YearMonth until = base.plusMonths(months);
        if (plan.getEndMonth() != null) {
            YearMonth end = YearMonth.from(plan.getEndMonth());
            until = until.isAfter(end) ? end : until;
        }
        generatePeriods(plan, until);
        return buildDetail(plan);
    }

    public IncomeDtos.SummaryView summary() {
        List<IncomePlan> active = planRepository.findByStatusOrderByCreatedAtDesc("ACTIVE");
        BigDecimal monthly = active.stream().map(IncomePlan::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        IncomePlanPeriod next = periodRepository.findAll().stream()
                .filter(p -> p.getStatus() == IncomePeriodStatus.PLANNED
                        && !p.getPeriodDate().isBefore(MoneyTime.today()))
                .min(Comparator.comparing(IncomePlanPeriod::getPeriodDate)).orElse(null);
        IncomePlan nextPlan = next == null ? null : planRepository.findById(next.getPlanId()).orElse(null);
        return new IncomeDtos.SummaryView(active.size(), MoneyTime.scale(monthly),
                next == null ? null : next.getPeriodDate(),
                nextPlan == null ? null : nextPlan.getName(),
                next == null ? null : MoneyTime.scale(next.getPlannedAmount()));
    }

    // ------------------------------------------------------------------ 内部

    private void generatePeriods(IncomePlan plan, YearMonth until) {
        Set<LocalDate> existing = periodRepository.findByPlanIdOrderByPeriodDateAsc(plan.getId()).stream()
                .map(IncomePlanPeriod::getPeriodDate)
                .collect(Collectors.toCollection(HashSet::new));
        List<IncomePlanPeriod> created = new ArrayList<>();
        for (LocalDate date : periodDates(plan.getStartMonth(), plan.getPeriodDay(), until)) {
            if (plan.getEndMonth() != null && date.isAfter(plan.getEndMonth())) {
                break;
            }
            if (existing.contains(date)) {
                continue;
            }
            IncomePlanPeriod period = new IncomePlanPeriod();
            period.setPlanId(plan.getId());
            period.setPeriodDate(date);
            period.setPlannedAmount(plan.getAmount());
            period.setStatus(IncomePeriodStatus.PLANNED);
            created.add(period);
        }
        if (!created.isEmpty()) {
            periodRepository.saveAll(created);
        }
    }

    private void ensureCoverage(IncomePlan plan) {
        YearMonth until = YearMonth.from(MoneyTime.today()).plusMonths(FUTURE_MONTHS);
        if (plan.getEndMonth() != null) {
            YearMonth end = YearMonth.from(plan.getEndMonth());
            until = until.isAfter(end) ? end : until;
        }
        generatePeriods(plan, until);
    }

    private IncomeDtos.PlanDetailView buildDetail(IncomePlan plan) {
        Map<Long, String> accountNames = accountNames();
        Map<Long, String> categoryNames = categoryNames();
        LocalDate today = MoneyTime.today();
        List<IncomeDtos.PeriodView> periods = periodRepository.findByPlanIdOrderByPeriodDateAsc(plan.getId()).stream()
                .map(p -> new IncomeDtos.PeriodView(p.getId(), p.getPlanId(), p.getPeriodDate(),
                        MoneyTime.scale(p.getPlannedAmount()),
                        p.getActualAmount() == null ? null : MoneyTime.scale(p.getActualAmount()),
                        p.getActualDate(), p.getStatus().name(), plan.getName(),
                        accountNames.getOrDefault(plan.getAccountId(), ""), plan.getAccountId(),
                        p.getStatus() == IncomePeriodStatus.PLANNED && !p.getPeriodDate().isAfter(today)))
                .toList();
        return new IncomeDtos.PlanDetailView(toView(plan, accountNames, categoryNames), periods);
    }

    private IncomeDtos.PlanView toView(IncomePlan plan, Map<Long, String> accountNames,
                                       Map<Long, String> categoryNames) {
        List<IncomePlanPeriod> periods = periodRepository.findByPlanIdOrderByPeriodDateAsc(plan.getId());
        IncomePlanPeriod next = periods.stream()
                .filter(p -> p.getStatus() == IncomePeriodStatus.PLANNED
                        && !p.getPeriodDate().isBefore(MoneyTime.today()))
                .min(Comparator.comparing(IncomePlanPeriod::getPeriodDate)).orElse(null);
        int received = (int) periods.stream().filter(p -> p.getStatus() == IncomePeriodStatus.RECEIVED).count();
        LocalDate last = periods.isEmpty() ? null : periods.get(periods.size() - 1).getPeriodDate();
        return new IncomeDtos.PlanView(plan.getId(), plan.getName(), MoneyTime.scale(plan.getAmount()),
                plan.getPeriodDay(), plan.getAccountId(), accountNames.getOrDefault(plan.getAccountId(), ""),
                plan.getCategoryId(),
                plan.getCategoryId() == null ? null : categoryNames.get(plan.getCategoryId()),
                plan.getStartMonth(), plan.getEndMonth(), plan.getStatus(),
                next == null ? null : next.getPeriodDate(),
                next == null ? null : MoneyTime.scale(next.getPlannedAmount()),
                received, periods.size(), last, plan.getRemark());
    }

    private IncomePlan requirePlan(Long id) {
        return planRepository.findById(id).orElseThrow(() -> BusinessException.notFound("收入计划不存在"));
    }

    private Map<Long, String> accountNames() {
        return accountRepository.findAll().stream()
                .collect(Collectors.toMap(AssetAccount::getId, AssetAccount::getName));
    }

    private Map<Long, String> categoryNames() {
        return categoryRepository.findAll().stream()
                .collect(Collectors.toMap(Category::getId, Category::getName));
    }

    private Category resolveCategory(Long categoryId) {
        if (categoryId != null) {
            Category category = categoryRepository.findById(categoryId)
                    .orElseThrow(() -> BusinessException.badRequest(40001, "分类不存在"));
            if (category.getDirection() != Direction.IN) {
                throw BusinessException.badRequest(40021, "收入计划只能选择进项分类");
            }
            return category;
        }
        return defaultSalaryCategory();
    }

    private Category defaultSalaryCategory() {
        return categoryRepository.findByDirectionAndName(Direction.IN, "工资收入")
                .or(() -> categoryRepository.findByDirectionAndName(Direction.IN, "其他收入"))
                .orElse(null);
    }
}
