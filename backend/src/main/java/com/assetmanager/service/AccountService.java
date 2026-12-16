package com.assetmanager.service;

import com.assetmanager.common.BusinessException;
import com.assetmanager.common.MoneyTime;
import com.assetmanager.common.Validation;
import com.assetmanager.domain.AccountNature;
import com.assetmanager.domain.AccountStatus;
import com.assetmanager.domain.AccountType;
import com.assetmanager.domain.AssetAccount;
import com.assetmanager.domain.BalanceSnapshot;
import com.assetmanager.dto.AccountDtos;
import com.assetmanager.repository.AssetAccountRepository;
import com.assetmanager.repository.BalanceSnapshotRepository;
import com.assetmanager.repository.TransactionRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 账户管理（设计书 5.2、5.3、6.3）。负债账户以负数余额存储。
 */
@Service
public class AccountService {

    private static final int MAX_ACCOUNTS = 50;

    private final AssetAccountRepository accountRepository;
    private final BalanceSnapshotRepository snapshotRepository;
    private final TransactionRepository transactionRepository;
    private final ReconciliationService reconciliationService;

    public AccountService(AssetAccountRepository accountRepository,
                          BalanceSnapshotRepository snapshotRepository,
                          TransactionRepository transactionRepository,
                          ReconciliationService reconciliationService) {
        this.accountRepository = accountRepository;
        this.snapshotRepository = snapshotRepository;
        this.transactionRepository = transactionRepository;
        this.reconciliationService = reconciliationService;
    }

    public List<AccountDtos.AccountView> list(String status) {
        List<AssetAccount> accounts;
        if (status == null || status.isBlank() || "active".equalsIgnoreCase(status)) {
            accounts = accountRepository.findByDeletedAtIsNullAndStatusOrderBySortOrderAscIdAsc(AccountStatus.ACTIVE);
        } else if ("archived".equalsIgnoreCase(status)) {
            accounts = accountRepository.findByDeletedAtIsNullAndStatusOrderBySortOrderAscIdAsc(AccountStatus.ARCHIVED);
        } else {
            accounts = accountRepository.findByDeletedAtIsNullOrderBySortOrderAscIdAsc();
        }
        return accounts.stream().map(this::toView).toList();
    }

    public AssetAccount requireActive(Long id) {
        AssetAccount account = require(id);
        if (account.isArchived()) {
            throw BusinessException.badRequest(40031, "账户已归档，请先恢复");
        }
        return account;
    }

    public AssetAccount require(Long id) {
        return accountRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> BusinessException.notFound("账户不存在"));
    }

    @Transactional
    public AccountDtos.AccountDetailView create(AccountDtos.AccountCreateRequest request) {
        String name = Validation.requireText(request.name(), "账户名称", 20, true);
        if (accountRepository.countBySameName(name) > 0) {
            throw BusinessException.badRequest(40001, "已有同名账户");
        }
        if (accountRepository.countActiveAccounts() >= MAX_ACCOUNTS) {
            throw BusinessException.badRequest(40001, "已达到第一版账户数量上限（50 个）");
        }

        AccountType type = parseType(request.type());
        AccountNature nature = parseNature(request.nature(), type);
        LocalDate startDate = Validation.requireNotFuture(request.startDate(), "起用日期");
        BigDecimal inputBalance = Validation.requireBalance(request.balance(), "当前余额");
        BigDecimal stored = toStoredBalance(nature, inputBalance);

        AssetAccount account = new AssetAccount();
        account.setName(name);
        account.setType(type);
        account.setNature(nature);
        account.setStartDate(startDate);
        account.setInstitution(Validation.requireText(request.institution(), "开户机构", 20, false));
        account.setAccountNoTail(Validation.requireText(request.accountNoTail(), "尾号", 8, false));
        account.setRemark(Validation.requireText(request.remark(), "备注", 50, false));
        account.setStatus(AccountStatus.ACTIVE);
        account.setSortOrder((int) accountRepository.count());
        account.setVersion(1);
        account.setCreatedAt(MoneyTime.now());
        account.setUpdatedAt(MoneyTime.now());
        account = accountRepository.save(account);

        BalanceSnapshot initial = new BalanceSnapshot();
        initial.setAccountId(account.getId());
        initial.setSnapshotAt(MoneyTime.startOfDay(startDate));
        initial.setBalance(stored);
        initial.setSource("INITIAL");
        initial.setRemark("期初余额");
        initial.setCreatedAt(MoneyTime.now());
        initial.setUpdatedAt(MoneyTime.now());
        snapshotRepository.save(initial);

        return detail(account.getId());
    }

    public AccountDtos.AccountDetailView detail(Long id) {
        AssetAccount account = require(id);
        YearMonth month = YearMonth.from(MoneyTime.today());
        OffsetDateTime from = MoneyTime.startOfDay(month.atDay(1));
        OffsetDateTime to = MoneyTime.startOfDay(month.plusMonths(1).atDay(1));
        BigDecimal in = MoneyTime.zero();
        BigDecimal out = MoneyTime.zero();
        for (Object[] row : transactionRepository.sumByDirection(account.getId(), from, to)) {
            if (row[0] == com.assetmanager.domain.Direction.IN) {
                in = MoneyTime.scale((BigDecimal) row[1]);
            } else {
                out = MoneyTime.scale((BigDecimal) row[1]);
            }
        }
        return new AccountDtos.AccountDetailView(toView(account), in, out);
    }

    @Transactional
    public AccountDtos.AccountView update(Long id, AccountDtos.AccountUpdateRequest request) {
        AssetAccount account = require(id);
        if (request.name() != null) {
            String name = Validation.requireText(request.name(), "账户名称", 20, true);
            if (!name.equals(account.getName()) && accountRepository.countBySameName(name) > 0) {
                throw BusinessException.badRequest(40001, "已有同名账户");
            }
            account.setName(name);
        }
        if (request.type() != null) {
            account.setType(parseType(request.type()));
        }
        if (request.institution() != null) {
            account.setInstitution(Validation.requireText(request.institution(), "开户机构", 20, false));
        }
        if (request.accountNoTail() != null) {
            account.setAccountNoTail(Validation.requireText(request.accountNoTail(), "尾号", 8, false));
        }
        if (request.remark() != null) {
            account.setRemark(Validation.requireText(request.remark(), "备注", 50, false));
        }
        if (request.sortOrder() != null) {
            account.setSortOrder(request.sortOrder());
        }
        account.setUpdatedAt(MoneyTime.now());
        return toView(accountRepository.save(account));
    }

    @Transactional
    public AccountDtos.AccountView archive(Long id) {
        AssetAccount account = require(id);
        account.setStatus(AccountStatus.ARCHIVED);
        account.setUpdatedAt(MoneyTime.now());
        return toView(accountRepository.save(account));
    }

    @Transactional
    public AccountDtos.AccountView restore(Long id) {
        AssetAccount account = require(id);
        account.setStatus(AccountStatus.ACTIVE);
        account.setUpdatedAt(MoneyTime.now());
        return toView(accountRepository.save(account));
    }

    @Transactional
    public void delete(Long id) {
        AssetAccount account = require(id);
        boolean hasTransactions = transactionRepository.countByAccountIdAndDeletedAtIsNull(id) > 0;
        long snapshots = snapshotRepository.countByAccountId(id);
        if (hasTransactions || snapshots > 1) {
            throw BusinessException.badRequest(40030, "账户已有数据，不可删除，请使用归档");
        }
        account.setDeletedAt(MoneyTime.now());
        accountRepository.save(account);
    }

    @Transactional
    public void updateOrder(List<AccountDtos.AccountUpdateRequest> ignored, List<Long> orderedIds) {
        int index = 0;
        for (Long id : orderedIds) {
            AssetAccount account = require(id);
            account.setSortOrder(index++);
            account.setUpdatedAt(MoneyTime.now());
            accountRepository.save(account);
        }
    }

    /** 净资产汇总（INV-07）：资产账户余额之和 − 负债账户欠款。 */
    public NetWorthSummary netWorth() {
        BigDecimal assets = MoneyTime.zero();
        BigDecimal liabilities = MoneyTime.zero();
        OffsetDateTime oldest = null;
        String oldestAccount = null;
        List<AssetAccount> accounts =
                accountRepository.findByDeletedAtIsNullAndStatusOrderBySortOrderAscIdAsc(AccountStatus.ACTIVE);
        for (AssetAccount account : accounts) {
            BalanceSnapshot latest = snapshotRepository.findFirstByAccountIdOrderBySnapshotAtDesc(account.getId()).orElse(null);
            BigDecimal balance = latest == null ? MoneyTime.zero() : latest.getBalance();
            if (account.isLiability()) {
                liabilities = liabilities.add(balance.abs());
            } else {
                assets = assets.add(balance);
            }
            if (latest != null && (oldest == null || latest.getSnapshotAt().isBefore(oldest))) {
                oldest = latest.getSnapshotAt();
                oldestAccount = account.getName();
            }
        }
        BigDecimal net = assets.subtract(liabilities);
        return new NetWorthSummary(MoneyTime.scale(net), MoneyTime.scale(assets), MoneyTime.scale(liabilities),
                accounts.size(), oldest, oldestAccount);
    }

    public BigDecimal balanceOf(AssetAccount account) {
        return snapshotRepository.findFirstByAccountIdOrderBySnapshotAtDesc(account.getId())
                .map(BalanceSnapshot::getBalance)
                .map(MoneyTime::scale)
                .orElse(MoneyTime.zero());
    }

    public AccountDtos.AccountView toView(AssetAccount account) {
        BalanceSnapshot latest = snapshotRepository.findFirstByAccountIdOrderBySnapshotAtDesc(account.getId()).orElse(null);
        BigDecimal balance = latest == null ? MoneyTime.zero() : MoneyTime.scale(latest.getBalance());
        return new AccountDtos.AccountView(
                account.getId(), account.getName(), account.getType().name(), account.getType().label(),
                account.getNature().name(), balance,
                latest == null ? null : latest.getSnapshotAt(),
                reconciliationService.pendingCountByAccount(account.getId()),
                account.getSortOrder(), account.getInstitution(), account.getAccountNoTail(),
                account.getStartDate(), account.getStatus().name(), account.getVersion(), account.getRemark());
    }

    public List<AccountDtos.AccountView> activeAccountViews() {
        List<AssetAccount> accounts =
                accountRepository.findByDeletedAtIsNullAndStatusOrderBySortOrderAscIdAsc(AccountStatus.ACTIVE);
        List<AccountDtos.AccountView> views = new ArrayList<>();
        accounts.stream()
                .sorted(Comparator.comparingInt(AssetAccount::getSortOrder))
                .forEach(a -> views.add(toView(a)));
        return views;
    }

    private BigDecimal toStoredBalance(AccountNature nature, BigDecimal input) {
        if (nature == AccountNature.LIABILITY) {
            if (input.compareTo(BigDecimal.ZERO) > 0) {
                return MoneyTime.scale(input.negate());
            }
            return MoneyTime.scale(input);
        }
        return MoneyTime.scale(input);
    }

    private AccountType parseType(String type) {
        try {
            return AccountType.valueOf(type == null ? "" : type.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw BusinessException.badRequest(40001, "账户类型不合法");
        }
    }

    private AccountNature parseNature(String nature, AccountType type) {
        if (nature != null && !nature.isBlank()) {
            try {
                return AccountNature.valueOf(nature.trim().toUpperCase());
            } catch (IllegalArgumentException ex) {
                throw BusinessException.badRequest(40001, "账户性质不合法");
            }
        }
        return type == AccountType.CREDIT_CARD || type == AccountType.LOAN
                ? AccountNature.LIABILITY : AccountNature.ASSET;
    }

    public record NetWorthSummary(BigDecimal netWorth, BigDecimal totalAssets, BigDecimal totalLiabilities,
                                  long accountCount, OffsetDateTime oldestSnapshotAt, String oldestSnapshotAccount) {
    }
}
