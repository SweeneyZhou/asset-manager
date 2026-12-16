package com.assetmanager.service;

import com.assetmanager.common.BusinessException;
import com.assetmanager.common.MoneyTime;
import com.assetmanager.common.Validation;
import com.assetmanager.domain.AccountTransaction;
import com.assetmanager.domain.AssetAccount;
import com.assetmanager.domain.BalanceSnapshot;
import com.assetmanager.domain.Category;
import com.assetmanager.domain.Direction;
import com.assetmanager.domain.InstallmentPeriod;
import com.assetmanager.domain.TxSource;
import com.assetmanager.dto.ReconDtos;
import com.assetmanager.dto.TransactionDtos;
import com.assetmanager.repository.AssetAccountRepository;
import com.assetmanager.repository.BalanceSnapshotRepository;
import com.assetmanager.repository.CategoryRepository;
import com.assetmanager.repository.InstallmentPeriodRepository;
import com.assetmanager.repository.TransactionRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 已知流水与转账（设计书 3.5、5.6）。每条流水必须落在某个区间内（R-25）。
 */
@Service
public class TransactionService {

    private final TransactionRepository transactionRepository;
    private final AssetAccountRepository accountRepository;
    private final BalanceSnapshotRepository snapshotRepository;
    private final CategoryRepository categoryRepository;
    private final InstallmentPeriodRepository installmentPeriodRepository;
    private final ReconciliationService reconciliationService;
    private final AccountService accountService;

    public TransactionService(TransactionRepository transactionRepository,
                              AssetAccountRepository accountRepository,
                              BalanceSnapshotRepository snapshotRepository,
                              CategoryRepository categoryRepository,
                              InstallmentPeriodRepository installmentPeriodRepository,
                              ReconciliationService reconciliationService,
                              AccountService accountService) {
        this.transactionRepository = transactionRepository;
        this.accountRepository = accountRepository;
        this.snapshotRepository = snapshotRepository;
        this.categoryRepository = categoryRepository;
        this.installmentPeriodRepository = installmentPeriodRepository;
        this.reconciliationService = reconciliationService;
        this.accountService = accountService;
    }

    @Transactional
    public TransactionDtos.TransactionView create(TransactionDtos.CreateRequest request) {
        AssetAccount account = accountService.requireActive(request.accountId());
        OffsetDateTime occurredAt = normalizeTime(request.occurredAt());
        Direction direction = parseDirection(request.direction());
        BigDecimal amount = Validation.requirePositiveAmount(request.amount(), "金额");
        Category category = requireCategory(request.categoryId(), direction);

        validateOccurrence(account, occurredAt);

        AccountTransaction tx = persist(account, occurredAt, direction, amount, category, TxSource.MANUAL,
                request.remark(), null);
        reconciliationService.reconcile(account.getId());
        return toView(tx);
    }

    /** 供其他服务（分期/收入计划/转账）复用的写入方法，不触发重算。 */
    public AccountTransaction persist(AssetAccount account, OffsetDateTime occurredAt, Direction direction,
                                      BigDecimal amount, Category category, TxSource source, String remark,
                                      Long installmentPeriodId) {
        AccountTransaction tx = new AccountTransaction();
        tx.setAccountId(account.getId());
        tx.setOccurredAt(occurredAt);
        tx.setDirection(direction);
        tx.setAmount(MoneyTime.scale(amount));
        tx.setCategoryId(category == null ? null : category.getId());
        tx.setSource(source);
        tx.setRemark(Validation.requireText(remark, "备注", 100, false));
        tx.setInstallmentPeriodId(installmentPeriodId);
        tx.setCreatedAt(MoneyTime.now());
        tx.setUpdatedAt(MoneyTime.now());
        return transactionRepository.save(tx);
    }

    @Transactional
    public TransactionDtos.TransactionView update(Long id, TransactionDtos.UpdateRequest request) {
        AccountTransaction tx = transactionRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> BusinessException.notFound("流水不存在"));
        if (tx.getSource() == TxSource.TRANSFER || tx.getSource() == TxSource.INSTALLMENT) {
            throw BusinessException.badRequest(40033, "该流水由转账/分期生成，请通过对应入口调整");
        }
        AssetAccount account = accountService.requireActive(tx.getAccountId());
        OffsetDateTime occurredAt = request.occurredAt() == null ? tx.getOccurredAt() : normalizeTime(request.occurredAt());
        validateOccurrence(account, occurredAt);
        if (request.amount() != null) {
            tx.setAmount(Validation.requirePositiveAmount(request.amount(), "金额"));
        }
        if (request.categoryId() != null) {
            Category category = requireCategory(request.categoryId(), tx.getDirection());
            tx.setCategoryId(category.getId());
        }
        if (request.remark() != null) {
            tx.setRemark(Validation.requireText(request.remark(), "备注", 100, false));
        }
        tx.setOccurredAt(occurredAt);
        tx.setUpdatedAt(MoneyTime.now());
        transactionRepository.save(tx);
        reconciliationService.reconcile(account.getId());
        return toView(tx);
    }

    @Transactional
    public void delete(Long id) {
        AccountTransaction tx = transactionRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> BusinessException.notFound("流水不存在"));
        if (tx.getSource() == TxSource.TRANSFER) {
            throw BusinessException.badRequest(40033, "转账流水需整组删除");
        }
        if (tx.getSource() == TxSource.INSTALLMENT) {
            throw BusinessException.badRequest(40033, "分期流水请通过“撤销扣款”处理");
        }
        tx.setDeletedAt(MoneyTime.now());
        tx.setUpdatedAt(MoneyTime.now());
        transactionRepository.save(tx);
        reconciliationService.reconcile(tx.getAccountId());
    }

    @Transactional
    public TransactionDtos.TransferView transfer(TransactionDtos.TransferRequest request) {
        if (Objects.equals(request.fromAccountId(), request.toAccountId())) {
            throw BusinessException.badRequest(40001, "转出与转入账户不能相同");
        }
        AssetAccount from = accountService.requireActive(request.fromAccountId());
        AssetAccount to = accountService.requireActive(request.toAccountId());
        BigDecimal amount = Validation.requirePositiveAmount(request.amount(), "转账金额");
        OffsetDateTime occurredAt = normalizeTime(request.occurredAt());

        validateOccurrence(from, occurredAt);
        validateOccurrence(to, occurredAt);

        String remark = Validation.requireText(request.remark(), "备注", 100, false);
        AccountTransaction out = persist(from, occurredAt, Direction.OUT, amount, null, TxSource.TRANSFER,
                remark == null ? "转账至 " + to.getName() : remark, null);
        AccountTransaction in = persist(to, occurredAt, Direction.IN, amount, null, TxSource.TRANSFER,
                remark == null ? "转账自 " + from.getName() : remark, null);

        Long groupId = out.getId();
        out.setTransferGroupId(groupId);
        in.setTransferGroupId(groupId);
        transactionRepository.save(out);
        transactionRepository.save(in);

        reconciliationService.reconcile(from.getId());
        reconciliationService.reconcile(to.getId());
        return new TransactionDtos.TransferView(groupId, toView(out), toView(in));
    }

    @Transactional
    public void deleteTransfer(Long transferGroupId) {
        List<AccountTransaction> group = transactionRepository.findByTransferGroupIdAndDeletedAtIsNull(transferGroupId);
        if (group.isEmpty()) {
            throw BusinessException.notFound("转账不存在");
        }
        for (AccountTransaction tx : group) {
            tx.setDeletedAt(MoneyTime.now());
            tx.setUpdatedAt(MoneyTime.now());
            transactionRepository.save(tx);
        }
        group.stream().map(AccountTransaction::getAccountId).distinct()
                .forEach(reconciliationService::reconcile);
    }

    public List<TransactionDtos.TransactionView> list(List<Long> accountIds, String direction, LocalDate from,
                                                     LocalDate to, int limit) {
        OffsetDateTime fromAt = from == null ? null : MoneyTime.startOfDay(from);
        OffsetDateTime toAt = to == null ? null : MoneyTime.startOfDay(to.plusDays(1));
        return transactionRepository.findByDeletedAtIsNullOrderByOccurredAtDescIdDesc().stream()
                .filter(t -> accountIds == null || accountIds.isEmpty() || accountIds.contains(t.getAccountId()))
                .filter(t -> direction == null || direction.isBlank()
                        || t.getDirection().name().equalsIgnoreCase(direction))
                .filter(t -> fromAt == null || !t.getOccurredAt().isBefore(fromAt))
                .filter(t -> toAt == null || t.getOccurredAt().isBefore(toAt))
                .limit(limit)
                .map(this::toView)
                .toList();
    }

    public TransactionDtos.TransactionView toView(AccountTransaction tx) {
        Map<Long, String> accountNames = accountRepository.findAll().stream()
                .collect(Collectors.toMap(AssetAccount::getId, AssetAccount::getName));
        Map<Long, String> categoryNames = categoryRepository.findAll().stream()
                .collect(Collectors.toMap(Category::getId, Category::getName));

        String peer = null;
        if (tx.getTransferGroupId() != null) {
            peer = transactionRepository.findByTransferGroupIdAndDeletedAtIsNull(tx.getTransferGroupId()).stream()
                    .filter(other -> !other.getId().equals(tx.getId()))
                    .map(other -> accountNames.getOrDefault(other.getAccountId(), ""))
                    .findFirst().orElse(null);
        }
        String installmentLabel = null;
        if (tx.getInstallmentPeriodId() != null) {
            InstallmentPeriod period = installmentPeriodRepository.findById(tx.getInstallmentPeriodId()).orElse(null);
            if (period != null) {
                installmentLabel = "第 " + period.getSeq() + " 期";
            }
        }
        return new TransactionDtos.TransactionView(
                tx.getId(), tx.getAccountId(), accountNames.getOrDefault(tx.getAccountId(), ""),
                tx.getOccurredAt(), tx.getDirection().name(), MoneyTime.scale(tx.getAmount()),
                tx.getCategoryId(), tx.getCategoryId() == null ? null : categoryNames.get(tx.getCategoryId()),
                tx.getSource().name(), tx.getTransferGroupId(), peer, tx.getInstallmentPeriodId(),
                tx.getRemark(), tx.getSource() == TxSource.MANUAL,
                tx.getSource() == TxSource.MANUAL || tx.getSource() == TxSource.INCOME,
                installmentLabel);
    }

    public OffsetDateTime normalizeTime(OffsetDateTime time) {
        OffsetDateTime now = MoneyTime.now();
        OffsetDateTime value = time == null ? now : time.withSecond(0).withNano(0);
        if (value.isAfter(now)) {
            throw BusinessException.badRequest(40004, "发生时刻不能晚于当前时刻");
        }
        return value;
    }

    public void validateOccurrence(AssetAccount account, OffsetDateTime occurredAt) {
        if (occurredAt.atZoneSameInstant(MoneyTime.ZONE).toLocalDate().isBefore(account.getStartDate())) {
            throw BusinessException.badRequest(40012, "日期早于账户起用日 " + account.getStartDate());
        }
        BalanceSnapshot first = snapshotRepository.findFirstByAccountIdOrderBySnapshotAtAsc(account.getId()).orElse(null);
        if (first != null && occurredAt.isBefore(first.getSnapshotAt())) {
            throw BusinessException.badRequest(40011, "该日期没有余额锚点，请先补录当日或更早的余额");
        }
    }

    public Category requireCategory(Long categoryId, Direction direction) {
        Category category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> BusinessException.badRequest(40001, "分类不存在"));
        if (category.getDirection() != direction) {
            throw BusinessException.badRequest(40021, "分类方向与流水方向不一致");
        }
        if (!"ACTIVE".equals(category.getStatus())) {
            throw BusinessException.badRequest(40001, "分类已停用");
        }
        return category;
    }

    public List<TransactionDtos.CategoryView> categories() {
        List<TransactionDtos.CategoryView> views = new ArrayList<>();
        categoryRepository.findAllByOrderByDirectionAscSortOrderAscIdAsc().stream()
                .filter(c -> "ACTIVE".equals(c.getStatus()))
                .forEach(c -> views.add(new TransactionDtos.CategoryView(c.getId(), c.getName(),
                        c.getDirection().name(), c.isSystem(), c.getSortOrder())));
        return views;
    }

    private Direction parseDirection(String direction) {
        try {
            return Direction.valueOf(direction == null ? "" : direction.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw BusinessException.badRequest(40001, "方向不合法");
        }
    }

    public ReconDtos.IntervalView affectedInterval(Long accountId, OffsetDateTime occurredAt) {
        var recon = reconciliationService.intervalAt(accountId, occurredAt);
        return recon == null ? null : reconciliationService.getView(recon.getId());
    }
}
