package com.assetmanager.service;

import com.assetmanager.common.BusinessException;
import com.assetmanager.common.MoneyTime;
import com.assetmanager.common.Validation;
import com.assetmanager.domain.AccountTransaction;
import com.assetmanager.domain.AssetAccount;
import com.assetmanager.domain.BalanceSnapshot;
import com.assetmanager.domain.Category;
import com.assetmanager.domain.Direction;
import com.assetmanager.domain.GapAttribution;
import com.assetmanager.domain.ReconStatus;
import com.assetmanager.domain.Reconciliation;
import com.assetmanager.dto.ReconDtos;
import com.assetmanager.recon.ReconciliationEngine;
import com.assetmanager.repository.AssetAccountRepository;
import com.assetmanager.repository.BalanceSnapshotRepository;
import com.assetmanager.repository.CategoryRepository;
import com.assetmanager.repository.GapAttributionRepository;
import com.assetmanager.repository.ReconciliationRepository;
import com.assetmanager.repository.TransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 区间对账与归因（设计书第 3 章）。
 *
 * <p>每次账户数据变化后在同一事务内重算该账户的全部区间：区间以
 * (account_id, start_snapshot_id, end_snapshot_id) 幂等 upsert，消失的区间归档。</p>
 */
@Service
public class ReconciliationService {

    public static final List<ReconStatus> PENDING_STATUSES = List.of(ReconStatus.OPEN, ReconStatus.PARTIAL);

    private final ReconciliationRepository reconciliationRepository;
    private final BalanceSnapshotRepository snapshotRepository;
    private final TransactionRepository transactionRepository;
    private final GapAttributionRepository attributionRepository;
    private final CategoryRepository categoryRepository;
    private final AssetAccountRepository accountRepository;

    public ReconciliationService(ReconciliationRepository reconciliationRepository,
                                 BalanceSnapshotRepository snapshotRepository,
                                 TransactionRepository transactionRepository,
                                 GapAttributionRepository attributionRepository,
                                 CategoryRepository categoryRepository,
                                 AssetAccountRepository accountRepository) {
        this.reconciliationRepository = reconciliationRepository;
        this.snapshotRepository = snapshotRepository;
        this.transactionRepository = transactionRepository;
        this.attributionRepository = attributionRepository;
        this.categoryRepository = categoryRepository;
        this.accountRepository = accountRepository;
    }

    /** 重算单个账户的全部区间。 */
    @Transactional
    public void reconcile(Long accountId) {
        List<BalanceSnapshot> snapshots = snapshotRepository.findByAccountIdOrderBySnapshotAtAsc(accountId);
        List<AccountTransaction> transactions =
                transactionRepository.findByAccountIdAndDeletedAtIsNullOrderByOccurredAtAsc(accountId);

        List<ReconciliationEngine.SnapshotPoint> points = snapshots.stream()
                .map(s -> new ReconciliationEngine.SnapshotPoint(s.getId(), s.getSnapshotAt(), s.getBalance()))
                .toList();
        List<ReconciliationEngine.FlowPoint> flows = transactions.stream()
                .map(t -> new ReconciliationEngine.FlowPoint(t.getId(), t.getOccurredAt(), t.getDirection(), t.getAmount()))
                .toList();

        List<ReconciliationEngine.IntervalResult> results = ReconciliationEngine.compute(points, flows);

        Map<String, Reconciliation> existing = new HashMap<>();
        for (Reconciliation r : reconciliationRepository.findByAccountIdOrderByEndSnapshotIdAsc(accountId)) {
            existing.put(key(r.getStartSnapshotId(), r.getEndSnapshotId()), r);
        }

        Set<Long> keptIds = new HashSet<>();
        OffsetDateTime now = MoneyTime.now();

        for (ReconciliationEngine.IntervalResult result : results) {
            Reconciliation r = existing.get(key(result.startSnapshotId(), result.endSnapshotId()));
            boolean gapChanged = r != null && r.getStatus() != ReconStatus.ARCHIVED
                    && r.getGapAmount().setScale(2, RoundingMode.HALF_UP)
                    .compareTo(result.gapAmount()) != 0;

            if (r == null) {
                r = new Reconciliation();
                r.setAccountId(accountId);
                r.setStartSnapshotId(result.startSnapshotId());
                r.setEndSnapshotId(result.endSnapshotId());
                r.setStatus(ReconStatus.OPEN);
            } else if (gapChanged) {
                // 差额变化：原归因转为已归档（3.7 状态机），状态回到未归因
                revokeActiveAttributions(r.getId(), now);
                r.setIgnored(false);
            }

            r.setFlowIn(result.flowIn());
            r.setFlowOut(result.flowOut());
            r.setExpectedBalance(result.expectedBalance());
            r.setGapAmount(result.gapAmount());
            r.setComputedAt(now);
            r.setStatus(deriveStatus(r.getGapAmount(), r.isIgnored(), activeAttributed(r.getId())));
            reconciliationRepository.save(r);
            keptIds.add(r.getId());
        }

        for (Reconciliation r : existing.values()) {
            if (!keptIds.contains(r.getId()) && r.getStatus() != ReconStatus.ARCHIVED) {
                r.setStatus(ReconStatus.ARCHIVED);
                r.setComputedAt(now);
                reconciliationRepository.save(r);
            }
        }
    }

    @Transactional
    public int rebuildAll() {
        int count = 0;
        for (AssetAccount account : accountRepository.findByDeletedAtIsNullOrderBySortOrderAscIdAsc()) {
            reconcile(account.getId());
            count++;
        }
        return count;
    }

    public List<ReconDtos.IntervalView> listByAccount(Long accountId, String statusFilter) {
        List<Reconciliation> list = reconciliationRepository.findByAccountIdOrderByEndSnapshotIdAsc(accountId);
        if (statusFilter != null && !statusFilter.isBlank() && !"all".equalsIgnoreCase(statusFilter)) {
            List<ReconStatus> statuses = switch (statusFilter.toLowerCase()) {
                case "pending", "open" -> PENDING_STATUSES;
                case "explained" -> List.of(ReconStatus.EXPLAINED);
                case "ignored" -> List.of(ReconStatus.IGNORED);
                case "archived" -> List.of(ReconStatus.ARCHIVED);
                default -> List.of();
            };
            list = list.stream().filter(r -> statuses.contains(r.getStatus())).toList();
        }
        return toViews(accountId, list);
    }

    public ReconDtos.IntervalView getView(Long reconciliationId) {
        Reconciliation r = reconciliationRepository.findById(reconciliationId)
                .orElseThrow(() -> BusinessException.notFound("区间不存在"));
        return toViews(r.getAccountId(), List.of(r)).get(0);
    }

    public ReconDtos.PendingGapView pendingSummary() {
        BigDecimal total = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        long count = 0;
        for (Reconciliation r : reconciliationRepository.findByStatusIn(PENDING_STATUSES)) {
            BigDecimal remaining = remaining(r);
            if (remaining.compareTo(BigDecimal.ZERO) > 0) {
                count++;
                total = total.add(remaining);
            }
        }
        return new ReconDtos.PendingGapView(count, MoneyTime.scale(total));
    }

    public long pendingCountByAccount(Long accountId) {
        return reconciliationRepository.findByAccountIdAndStatusIn(accountId, PENDING_STATUSES).stream()
                .filter(r -> remaining(r).compareTo(BigDecimal.ZERO) > 0)
                .count();
    }

    @Transactional
    public ReconDtos.IntervalView addAttributions(Long reconciliationId, ReconDtos.AttributionRequest request) {
        Reconciliation r = reconciliationRepository.findById(reconciliationId)
                .orElseThrow(() -> BusinessException.notFound("区间不存在"));
        if (r.getStatus() == ReconStatus.ARCHIVED) {
            throw BusinessException.badRequest(40020, "该区间已归档，不能归因");
        }
        if (r.getGapAmount().compareTo(BigDecimal.ZERO) == 0) {
            throw BusinessException.badRequest(40020, "该区间已平，无需归因");
        }
        if (request == null || request.items() == null || request.items().isEmpty()) {
            throw BusinessException.badRequest(40001, "请至少选择一条归因");
        }

        Direction required = r.getGapAmount().compareTo(BigDecimal.ZERO) < 0 ? Direction.OUT : Direction.IN;
        BigDecimal attributed = activeAttributed(r.getId());
        BigDecimal limit = r.getGapAmount().abs();
        BigDecimal addTotal = BigDecimal.ZERO;

        Map<Long, Category> categories = categoryRepository.findAll().stream()
                .collect(Collectors.toMap(Category::getId, c -> c));

        List<GapAttribution> toSave = new ArrayList<>();
        Map<Long, GapAttribution> activeByCategory = attributionRepository
                .findByReconciliationIdAndRevokedAtIsNullOrderByIdAsc(reconciliationId).stream()
                .collect(Collectors.toMap(GapAttribution::getCategoryId, a -> a, (a, b) -> a));

        for (ReconDtos.AttributionItem item : request.items()) {
            Category category = categories.get(item.categoryId());
            if (category == null) {
                throw BusinessException.badRequest(40001, "分类不存在");
            }
            if (category.getDirection() != required) {
                throw BusinessException.badRequest(40021, "归因分类方向与差额方向不一致");
            }
            BigDecimal amount = Validation.requirePositiveAmount(item.amount(), "归因金额");
            addTotal = addTotal.add(amount);

            GapAttribution existing = activeByCategory.get(category.getId());
            if (existing != null) {
                existing.setAmount(MoneyTime.scale(existing.getAmount().add(amount)));
                toSave.add(existing);
            } else {
                GapAttribution attribution = new GapAttribution();
                attribution.setReconciliationId(reconciliationId);
                attribution.setCategoryId(category.getId());
                attribution.setAmount(amount);
                attribution.setNote(Validation.requireText(item.note(), "备注", 100, false));
                attribution.setCreatedAt(MoneyTime.now());
                toSave.add(attribution);
            }
        }

        if (attributed.add(addTotal).compareTo(limit) > 0) {
            BigDecimal remaining = limit.subtract(attributed).max(BigDecimal.ZERO);
            throw BusinessException.badRequest(40020, "归因金额超出差额，剩余可归因 " + MoneyTime.scale(remaining));
        }

        attributionRepository.saveAll(toSave);
        r.setIgnored(false);
        r.setStatus(deriveStatus(r.getGapAmount(), false, attributed.add(addTotal)));
        reconciliationRepository.save(r);
        return toViews(r.getAccountId(), List.of(r)).get(0);
    }

    @Transactional
    public ReconDtos.IntervalView revokeAttribution(Long attributionId) {
        GapAttribution attribution = attributionRepository.findById(attributionId)
                .orElseThrow(() -> BusinessException.notFound("归因记录不存在"));
        if (attribution.getRevokedAt() == null) {
            attribution.setRevokedAt(MoneyTime.now());
            attributionRepository.save(attribution);
        }
        Reconciliation r = reconciliationRepository.findById(attribution.getReconciliationId())
                .orElseThrow(() -> BusinessException.notFound("区间不存在"));
        r.setStatus(deriveStatus(r.getGapAmount(), r.isIgnored(), activeAttributed(r.getId())));
        reconciliationRepository.save(r);
        return toViews(r.getAccountId(), List.of(r)).get(0);
    }

    @Transactional
    public ReconDtos.IntervalView setIgnored(Long reconciliationId, boolean ignored) {
        Reconciliation r = reconciliationRepository.findById(reconciliationId)
                .orElseThrow(() -> BusinessException.notFound("区间不存在"));
        r.setIgnored(ignored);
        r.setStatus(deriveStatus(r.getGapAmount(), ignored, activeAttributed(r.getId())));
        reconciliationRepository.save(r);
        return toViews(r.getAccountId(), List.of(r)).get(0);
    }

    /** 构造区间视图（含账户名、分类名、流水笔数）。 */
    public List<ReconDtos.IntervalView> toViews(Long accountId, List<Reconciliation> reconciliations) {
        if (reconciliations.isEmpty()) {
            return List.of();
        }
        AssetAccount account = accountRepository.findById(accountId).orElse(null);
        String accountName = account == null ? "" : account.getName();

        Map<Long, BalanceSnapshot> snapshots = snapshotRepository.findByAccountIdOrderBySnapshotAtAsc(accountId)
                .stream().collect(Collectors.toMap(BalanceSnapshot::getId, s -> s));
        List<AccountTransaction> transactions =
                transactionRepository.findByAccountIdAndDeletedAtIsNullOrderByOccurredAtAsc(accountId);
        Map<Long, Category> categories = categoryRepository.findAll().stream()
                .collect(Collectors.toMap(Category::getId, c -> c));
        Map<Long, List<GapAttribution>> attributions = attributionRepository
                .findByReconciliationIdInAndRevokedAtIsNull(reconciliations.stream().map(Reconciliation::getId).toList())
                .stream().collect(Collectors.groupingBy(GapAttribution::getReconciliationId));

        List<ReconDtos.IntervalView> views = new ArrayList<>();
        for (Reconciliation r : reconciliations) {
            BalanceSnapshot start = snapshots.get(r.getStartSnapshotId());
            BalanceSnapshot end = snapshots.get(r.getEndSnapshotId());
            if (start == null || end == null) {
                continue;
            }
            long txCount = transactions.stream()
                    .filter(t -> t.getOccurredAt().isAfter(start.getSnapshotAt())
                            && !t.getOccurredAt().isAfter(end.getSnapshotAt()))
                    .count();
            BigDecimal attributed = attributions.getOrDefault(r.getId(), List.of()).stream()
                    .map(GapAttribution::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            attributed = MoneyTime.scale(attributed);
            BigDecimal remaining = MoneyTime.scale(r.getGapAmount().abs().subtract(attributed).max(BigDecimal.ZERO));

            List<ReconDtos.AttributionView> attributionViews = attributions
                    .getOrDefault(r.getId(), List.of()).stream()
                    .map(a -> new ReconDtos.AttributionView(a.getId(), a.getCategoryId(),
                            categories.containsKey(a.getCategoryId()) ? categories.get(a.getCategoryId()).getName() : "",
                            MoneyTime.scale(a.getAmount()), a.getNote(), a.getCreatedAt()))
                    .toList();

            views.add(new ReconDtos.IntervalView(
                    r.getId(), r.getAccountId(), accountName,
                    start.getSnapshotAt(), end.getSnapshotAt(),
                    MoneyTime.scale(start.getBalance()), MoneyTime.scale(r.getFlowIn()), MoneyTime.scale(r.getFlowOut()),
                    MoneyTime.scale(r.getExpectedBalance()), MoneyTime.scale(end.getBalance()),
                    MoneyTime.scale(r.getGapAmount()), gapType(r.getGapAmount()), r.getStatus().name(), r.isIgnored(),
                    attributed, remaining, txCount, attributionViews, r.getComputedAt()));
        }
        return views;
    }

    public static String gapType(BigDecimal gap) {
        if (gap.compareTo(BigDecimal.ZERO) < 0) {
            return "UNKNOWN_OUT";
        }
        if (gap.compareTo(BigDecimal.ZERO) > 0) {
            return "UNKNOWN_IN";
        }
        return "FLAT";
    }

    private BigDecimal remaining(Reconciliation r) {
        BigDecimal attributed = activeAttributed(r.getId());
        return MoneyTime.scale(r.getGapAmount().abs().subtract(attributed).max(BigDecimal.ZERO));
    }

    private BigDecimal activeAttributed(Long reconciliationId) {
        if (reconciliationId == null) {
            return MoneyTime.zero();
        }
        return MoneyTime.scale(attributionRepository
                .findByReconciliationIdAndRevokedAtIsNullOrderByIdAsc(reconciliationId).stream()
                .map(GapAttribution::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add));
    }

    private void revokeActiveAttributions(Long reconciliationId, OffsetDateTime at) {
        List<GapAttribution> active = attributionRepository
                .findByReconciliationIdAndRevokedAtIsNullOrderByIdAsc(reconciliationId);
        for (GapAttribution a : active) {
            a.setRevokedAt(at);
        }
        attributionRepository.saveAll(active);
    }

    private ReconStatus deriveStatus(BigDecimal gap, boolean ignored, BigDecimal attributed) {
        if (gap == null || gap.compareTo(BigDecimal.ZERO) == 0) {
            return ReconStatus.OPEN;
        }
        if (ignored) {
            return ReconStatus.IGNORED;
        }
        if (attributed.compareTo(BigDecimal.ZERO) <= 0) {
            return ReconStatus.OPEN;
        }
        if (attributed.compareTo(gap.abs()) < 0) {
            return ReconStatus.PARTIAL;
        }
        return ReconStatus.EXPLAINED;
    }

    private String key(Long startId, Long endId) {
        return startId + ":" + endId;
    }

    /** 查找指定时刻所属区间（用于返回受影响的区间）。 */
    public Reconciliation intervalAt(Long accountId, OffsetDateTime time) {
        return reconciliationRepository.findByAccountIdOrderByEndSnapshotIdAsc(accountId).stream()
                .filter(r -> {
                    if (r.getStatus() == ReconStatus.ARCHIVED) {
                        return false;
                    }
                    BalanceSnapshot end = snapshotRepository.findById(r.getEndSnapshotId()).orElse(null);
                    BalanceSnapshot start = snapshotRepository.findById(r.getStartSnapshotId()).orElse(null);
                    return start != null && end != null
                            && time.isAfter(start.getSnapshotAt()) && !time.isAfter(end.getSnapshotAt());
                })
                .findFirst()
                .orElse(null);
    }

    public Map<Long, List<ReconDtos.IntervalView>> viewsByAccount(List<Long> accountIds,
                                                                List<Reconciliation> reconciliations) {
        Map<Long, List<Reconciliation>> grouped = reconciliations.stream()
                .collect(Collectors.groupingBy(Reconciliation::getAccountId, LinkedHashMap::new, Collectors.toList()));
        Map<Long, List<ReconDtos.IntervalView>> result = new LinkedHashMap<>();
        grouped.forEach((accountId, list) -> result.put(accountId, toViews(accountId, list)));
        return result;
    }

    public List<ReconDtos.IntervalView> viewsForReconciliations(List<Reconciliation> reconciliations) {
        return reconciliations.stream()
                .filter(Objects::nonNull)
                .collect(Collectors.groupingBy(Reconciliation::getAccountId))
                .entrySet().stream()
                .flatMap(e -> toViews(e.getKey(), e.getValue()).stream())
                .toList();
    }
}
