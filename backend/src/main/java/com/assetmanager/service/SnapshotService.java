package com.assetmanager.service;

import com.assetmanager.common.BusinessException;
import com.assetmanager.common.MoneyTime;
import com.assetmanager.common.Validation;
import com.assetmanager.domain.AccountTransaction;
import com.assetmanager.domain.AssetAccount;
import com.assetmanager.domain.BalanceSnapshot;
import com.assetmanager.domain.Category;
import com.assetmanager.domain.Direction;
import com.assetmanager.domain.TxSource;
import com.assetmanager.dto.AccountDtos;
import com.assetmanager.dto.ReconDtos;
import com.assetmanager.repository.AuditLogRepository;
import com.assetmanager.repository.BalanceSnapshotRepository;
import com.assetmanager.repository.ReconciliationRepository;
import com.assetmanager.repository.TransactionRepository;
import com.assetmanager.domain.AuditLog;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 余额快照录入与修正（设计书 3.1、5.5、6.4）。
 *
 * <p>快照是实时余额 + 时间戳；同刻覆盖需确认，同日不同时刻可多条（Q-15）。</p>
 */
@Service
public class SnapshotService {

    private final BalanceSnapshotRepository snapshotRepository;
    private final TransactionRepository transactionRepository;
    private final ReconciliationRepository reconciliationRepository;
    private final AuditLogRepository auditLogRepository;
    private final AccountService accountService;
    private final TransactionService transactionService;
    private final ReconciliationService reconciliationService;

    public SnapshotService(BalanceSnapshotRepository snapshotRepository,
                           TransactionRepository transactionRepository,
                           ReconciliationRepository reconciliationRepository,
                           AuditLogRepository auditLogRepository,
                           AccountService accountService,
                           TransactionService transactionService,
                           ReconciliationService reconciliationService) {
        this.snapshotRepository = snapshotRepository;
        this.transactionRepository = transactionRepository;
        this.reconciliationRepository = reconciliationRepository;
        this.auditLogRepository = auditLogRepository;
        this.accountService = accountService;
        this.transactionService = transactionService;
        this.reconciliationService = reconciliationService;
    }

    @Transactional
    public AccountDtos.SnapshotResult create(Long accountId, AccountDtos.SnapshotCreateRequest request) {
        AssetAccount account = accountService.requireActive(accountId);
        if (request.version() != null && request.version() != account.getVersion()) {
            throw BusinessException.conflict(40901, "数据已被其他设备更新，请刷新后重试");
        }

        OffsetDateTime at = normalize(request.snapshotAt());
        BigDecimal input = Validation.requireBalance(request.balance(), "新余额");
        BigDecimal stored = toStoredBalance(account, input);

        BalanceSnapshot snapshot = snapshotRepository
                .findByAccountIdAndSnapshotAt(account.getId(), at).orElse(null);
        if (snapshot != null) {
            if (!Boolean.TRUE.equals(request.overwrite())) {
                throw BusinessException.badRequest(40010, "该时刻已有余额快照，确认覆盖后才能保存");
            }
            String before = snapshot.getBalance().toPlainString();
            snapshot.setBalance(stored);
            snapshot.setRemark(Validation.requireText(request.remark(), "备注", 50, false));
            snapshot.setUpdatedAt(MoneyTime.now());
            snapshotRepository.save(snapshot);
            audit("snapshot", snapshot.getId(), "UPDATE", before, stored.toPlainString());
        } else {
            snapshot = new BalanceSnapshot();
            snapshot.setAccountId(account.getId());
            snapshot.setSnapshotAt(at);
            snapshot.setBalance(stored);
            snapshot.setSource(request.source() == null ? "MANUAL" : request.source().toUpperCase());
            snapshot.setRemark(Validation.requireText(request.remark(), "备注", 50, false));
            snapshot.setCreatedAt(MoneyTime.now());
            snapshot.setUpdatedAt(MoneyTime.now());
            snapshot = snapshotRepository.save(snapshot);
        }

        if (request.flows() != null) {
            for (AccountDtos.FlowInput flow : request.flows()) {
                createFlow(account, flow);
            }
        }

        reconciliationService.reconcile(account.getId());
        account.setVersion(account.getVersion() + 1);
        account.setUpdatedAt(MoneyTime.now());

        return buildResult(account, snapshot);
    }

    @Transactional
    public AccountDtos.SnapshotResult update(Long snapshotId, AccountDtos.SnapshotUpdateRequest request) {
        BalanceSnapshot snapshot = snapshotRepository.findById(snapshotId)
                .orElseThrow(() -> BusinessException.notFound("快照不存在"));
        AssetAccount account = accountService.requireActive(snapshot.getAccountId());

        OffsetDateTime at = request.snapshotAt() == null ? snapshot.getSnapshotAt() : normalize(request.snapshotAt());
        if (!at.equals(snapshot.getSnapshotAt())) {
            snapshotRepository.findByAccountIdAndSnapshotAt(account.getId(), at).ifPresent(other -> {
                throw BusinessException.badRequest(40010, "目标时刻已有余额快照，请先删除或改用覆盖");
            });
            if (at.toLocalDate().isBefore(account.getStartDate())) {
                throw BusinessException.badRequest(40012, "日期早于账户起用日 " + account.getStartDate());
            }
        }

        String before = snapshot.getBalance().toPlainString();
        if (request.balance() != null) {
            BigDecimal input = Validation.requireBalance(request.balance(), "余额");
            snapshot.setBalance(toStoredBalance(account, input));
        }
        if (request.remark() != null) {
            snapshot.setRemark(Validation.requireText(request.remark(), "备注", 50, false));
        }
        snapshot.setSnapshotAt(at);
        snapshot.setUpdatedAt(MoneyTime.now());
        snapshotRepository.save(snapshot);
        audit("snapshot", snapshot.getId(), "UPDATE", before, snapshot.getBalance().toPlainString());

        reconciliationService.reconcile(account.getId());
        return buildResult(account, snapshot);
    }

    @Transactional
    public void delete(Long snapshotId) {
        BalanceSnapshot snapshot = snapshotRepository.findById(snapshotId)
                .orElseThrow(() -> BusinessException.notFound("快照不存在"));
        long count = snapshotRepository.countByAccountId(snapshot.getAccountId());
        if (count <= 1) {
            throw BusinessException.badRequest(40032, "账户至少需要保留一条余额快照");
        }
        audit("snapshot", snapshot.getId(), "DELETE", snapshot.getBalance().toPlainString(), null);
        snapshotRepository.delete(snapshot);
        reconciliationService.reconcile(snapshot.getAccountId());
    }

    public List<AccountDtos.SnapshotView> list(Long accountId) {
        accountService.require(accountId);
        List<BalanceSnapshot> snapshots = snapshotRepository.findByAccountIdOrderBySnapshotAtDesc(accountId);
        BalanceSnapshot first = snapshots.isEmpty() ? null : snapshots.get(snapshots.size() - 1);
        List<AccountDtos.SnapshotView> views = new ArrayList<>();
        for (BalanceSnapshot snapshot : snapshots) {
            views.add(new AccountDtos.SnapshotView(snapshot.getId(), snapshot.getSnapshotAt(),
                    MoneyTime.scale(snapshot.getBalance()), snapshot.getSource(), snapshot.getRemark(),
                    snapshot.getCreatedAt(), first != null && first.getId().equals(snapshot.getId())));
        }
        return views;
    }

    public AccountDtos.SnapshotPreview preview(Long accountId, AccountDtos.SnapshotPreviewRequest request) {
        AssetAccount account = accountService.requireActive(accountId);
        OffsetDateTime at = normalize(request.snapshotAt());
        BigDecimal stored = toStoredBalance(account, Validation.requireBalance(request.balance(), "新余额"));

        List<BalanceSnapshot> snapshots = snapshotRepository.findByAccountIdOrderBySnapshotAtAsc(accountId);
        BalanceSnapshot previous = snapshots.stream()
                .filter(s -> s.getSnapshotAt().isBefore(at))
                .max(Comparator.comparing(BalanceSnapshot::getSnapshotAt))
                .orElse(null);
        if (previous == null) {
            return new AccountDtos.SnapshotPreview(null, null, MoneyTime.zero(), MoneyTime.zero(),
                    null, null, null, "NO_ANCHOR");
        }

        BigDecimal in = MoneyTime.zero();
        BigDecimal out = MoneyTime.zero();
        List<AccountTransaction> flows = transactionRepository
                .findByAccountIdAndDeletedAtIsNullOrderByOccurredAtAsc(accountId);
        for (AccountTransaction tx : flows) {
            if (tx.getOccurredAt().isAfter(previous.getSnapshotAt()) && !tx.getOccurredAt().isAfter(at)) {
                if (tx.getDirection() == Direction.IN) {
                    in = in.add(tx.getAmount());
                } else {
                    out = out.add(tx.getAmount());
                }
            }
        }
        if (request.flows() != null) {
            for (AccountDtos.FlowInput flow : request.flows()) {
                OffsetDateTime flowAt = flow.occurredAt() != null ? flow.occurredAt()
                        : MoneyTime.noonOf(flow.occurredOn() == null ? MoneyTime.today() : flow.occurredOn());
                if (flowAt.isAfter(previous.getSnapshotAt()) && !flowAt.isAfter(at)) {
                    BigDecimal amount = Validation.requirePositiveAmount(flow.amount(), "金额");
                    if ("IN".equalsIgnoreCase(flow.direction())) {
                        in = in.add(amount);
                    } else if ("OUT".equalsIgnoreCase(flow.direction())) {
                        out = out.add(amount);
                    }
                }
            }
        }

        BigDecimal expected = MoneyTime.scale(previous.getBalance().add(in).subtract(out));
        BigDecimal gap = MoneyTime.scale(stored.subtract(expected));
        return new AccountDtos.SnapshotPreview(MoneyTime.scale(previous.getBalance()), previous.getSnapshotAt(),
                MoneyTime.scale(in), MoneyTime.scale(out), expected, gap,
                ReconciliationService.gapType(gap), "INTERVAL");
    }

    private AccountDtos.SnapshotResult buildResult(AssetAccount account, BalanceSnapshot snapshot) {
        List<ReconDtos.IntervalView> views = reconciliationService
                .toViews(account.getId(), reconciliationRepository.findByAccountIdOrderByEndSnapshotIdAsc(account.getId()));
        List<ReconDtos.IntervalView> related = views.stream()
                .filter(v -> v.endAt().equals(snapshot.getSnapshotAt()) || v.startAt().equals(snapshot.getSnapshotAt()))
                .toList();
        ReconDtos.IntervalView ended = related.stream()
                .filter(v -> v.endAt().equals(snapshot.getSnapshotAt())).findFirst().orElse(null);
        return new AccountDtos.SnapshotResult(toView(snapshot), accountService.balanceOf(account), ended, related);
    }

    private void createFlow(AssetAccount account, AccountDtos.FlowInput flow) {
        if (flow == null || flow.amount() == null) {
            throw BusinessException.badRequest(40001, "流水金额不能为空");
        }
        Direction direction;
        try {
            direction = Direction.valueOf(flow.direction() == null ? "" : flow.direction().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw BusinessException.badRequest(40001, "方向不合法");
        }
        BigDecimal amount = Validation.requirePositiveAmount(flow.amount(), "金额");
        OffsetDateTime at = flow.occurredAt() != null ? transactionService.normalizeTime(flow.occurredAt())
                : MoneyTime.noonOf(flow.occurredOn() == null ? MoneyTime.today() : flow.occurredOn());
        Category category = transactionService.requireCategory(flow.categoryId(), direction);
        transactionService.validateOccurrence(account, at);
        transactionService.persist(account, at, direction, amount, category, TxSource.MANUAL, flow.remark(), null);
    }

    private BigDecimal toStoredBalance(AssetAccount account, BigDecimal input) {
        if (account.isLiability() && input.compareTo(BigDecimal.ZERO) > 0) {
            return MoneyTime.scale(input.negate());
        }
        return MoneyTime.scale(input);
    }

    private OffsetDateTime normalize(OffsetDateTime time) {
        OffsetDateTime now = MoneyTime.now();
        OffsetDateTime value = time == null ? now : time.withSecond(0).withNano(0);
        if (value.isAfter(now)) {
            throw BusinessException.badRequest(40004, "快照时刻不能晚于当前时刻");
        }
        return value;
    }

    private AccountDtos.SnapshotView toView(BalanceSnapshot snapshot) {
        return new AccountDtos.SnapshotView(snapshot.getId(), snapshot.getSnapshotAt(),
                MoneyTime.scale(snapshot.getBalance()), snapshot.getSource(), snapshot.getRemark(),
                snapshot.getCreatedAt(), "INITIAL".equals(snapshot.getSource()));
    }

    private void audit(String entity, Long id, String action, String before, String after) {
        AuditLog log = new AuditLog();
        log.setEntity(entity);
        log.setEntityId(id);
        log.setAction(action);
        log.setBeforeJson(before);
        log.setAfterJson(after);
        log.setCreatedAt(MoneyTime.now());
        auditLogRepository.save(log);
    }
}
