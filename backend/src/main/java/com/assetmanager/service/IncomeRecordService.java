package com.assetmanager.service;

import com.assetmanager.common.BusinessException;
import com.assetmanager.common.MoneyTime;
import com.assetmanager.common.Validation;
import com.assetmanager.domain.AccountTransaction;
import com.assetmanager.domain.AssetAccount;
import com.assetmanager.domain.Category;
import com.assetmanager.domain.Direction;
import com.assetmanager.domain.IncomePeriodStatus;
import com.assetmanager.domain.IncomeRecord;
import com.assetmanager.domain.TxSource;
import com.assetmanager.dto.IncomeDtos;
import com.assetmanager.repository.AssetAccountRepository;
import com.assetmanager.repository.CategoryRepository;
import com.assetmanager.repository.IncomeRecordRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 单笔收入（非工资）：
 * <ul>
 *   <li>过去 / 今天录入：直接生成 IN 流水并重算区间；</li>
 *   <li>未来录入：只记预计到账日，时间轴上显示为预计收入；到期后可确认到账（金额可改、到账日可提前但不晚于今天）。</li>
 * </ul>
 */
@Service
public class IncomeRecordService {

    private final IncomeRecordRepository recordRepository;
    private final AssetAccountRepository accountRepository;
    private final CategoryRepository categoryRepository;
    private final AccountService accountService;
    private final TransactionService transactionService;
    private final ReconciliationService reconciliationService;

    public IncomeRecordService(IncomeRecordRepository recordRepository,
                               AssetAccountRepository accountRepository,
                               CategoryRepository categoryRepository,
                               AccountService accountService,
                               TransactionService transactionService,
                               ReconciliationService reconciliationService) {
        this.recordRepository = recordRepository;
        this.accountRepository = accountRepository;
        this.categoryRepository = categoryRepository;
        this.accountService = accountService;
        this.transactionService = transactionService;
        this.reconciliationService = reconciliationService;
    }

    public List<IncomeDtos.RecordView> list() {
        Map<Long, String> accountNames = accountNames();
        Map<Long, String> categoryNames = categoryNames();
        return recordRepository.findAllByOrderByExpectedDateDescIdDesc().stream()
                .map(r -> toView(r, accountNames, categoryNames))
                .toList();
    }

    @Transactional
    public IncomeDtos.RecordView create(IncomeDtos.RecordCreateRequest request) {
        BigDecimal amount = Validation.requirePositiveAmount(request.amount(), "金额");
        AssetAccount account = accountService.requireActive(request.accountId());
        Category category = requireIncomeCategory(request.categoryId());
        LocalDate today = MoneyTime.today();
        LocalDate date = request.date() == null ? today : request.date();
        String remark = Validation.requireText(request.remark(), "备注", 100, false);

        IncomeRecord record = new IncomeRecord();
        record.setExpectedDate(date);
        record.setAmount(amount);
        record.setAccountId(account.getId());
        record.setCategoryId(category.getId());
        record.setRemark(remark);
        record.setCreatedAt(MoneyTime.now());

        if (date.isAfter(today)) {
            // 未来收入：只记预计到账日，不产生流水
            record.setStatus(IncomePeriodStatus.PLANNED);
        } else {
            record.setStatus(IncomePeriodStatus.RECEIVED);
            record.setActualDate(date);
            record.setTransactionId(book(account, date, amount, category, remark));
        }
        return toView(recordRepository.save(record), accountNames(), categoryNames());
    }

    @Transactional
    public IncomeDtos.RecordView confirm(Long id, IncomeDtos.RecordConfirmRequest request) {
        IncomeRecord record = recordRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("收入记录不存在"));
        if (record.getStatus() != IncomePeriodStatus.PLANNED) {
            throw BusinessException.badRequest(40036, "该笔收入已到账");
        }
        LocalDate today = MoneyTime.today();
        if (record.getExpectedDate().isAfter(today)) {
            throw BusinessException.badRequest(40037,
                    "预计到账日（" + record.getExpectedDate() + "）还没到，暂不能确认");
        }
        LocalDate actualDate = request == null || request.actualDate() == null ? today : request.actualDate();
        if (actualDate.isAfter(today)) {
            throw BusinessException.badRequest(40004, "实际到账日不能晚于今天");
        }
        BigDecimal actualAmount = request == null || request.actualAmount() == null
                ? record.getAmount() : Validation.requirePositiveAmount(request.actualAmount(), "实际金额");
        AssetAccount account = accountService.requireActive(record.getAccountId());
        Category category = categoryRepository.findById(record.getCategoryId())
                .orElseThrow(() -> BusinessException.badRequest(40001, "分类不存在"));

        record.setStatus(IncomePeriodStatus.RECEIVED);
        record.setActualDate(actualDate);
        record.setAmount(MoneyTime.scale(actualAmount));
        record.setTransactionId(book(account, actualDate, actualAmount, category, record.getRemark()));
        return toView(recordRepository.save(record), accountNames(), categoryNames());
    }

    @Transactional
    public void delete(Long id) {
        IncomeRecord record = recordRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("收入记录不存在"));
        if (record.getTransactionId() != null) {
            transactionService.delete(record.getTransactionId());
        }
        recordRepository.delete(record);
    }

    private Long book(AssetAccount account, LocalDate date, BigDecimal amount, Category category, String remark) {
        LocalDate today = MoneyTime.today();
        OffsetDateTime at = date.equals(today) ? MoneyTime.now() : MoneyTime.noonOf(date);
        try {
            transactionService.validateOccurrence(account, at);
        } catch (BusinessException ex) {
            throw BusinessException.badRequest(ex.code(), "到账日早于账户首个余额快照，请改用更晚日期");
        }
        AccountTransaction tx = transactionService.persist(account, at, Direction.IN, amount, category,
                TxSource.INCOME, remark == null ? "单笔收入" : remark, null);
        reconciliationService.reconcile(account.getId());
        return tx.getId();
    }

    private Category requireIncomeCategory(Long categoryId) {
        if (categoryId == null) {
            return categoryRepository.findByDirectionAndName(Direction.IN, "其他收入")
                    .orElseThrow(() -> BusinessException.badRequest(40001, "缺少进项分类"));
        }
        Category category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> BusinessException.badRequest(40001, "分类不存在"));
        if (category.getDirection() != Direction.IN) {
            throw BusinessException.badRequest(40021, "单笔收入只能选择进项分类");
        }
        return category;
    }

    private Map<Long, String> accountNames() {
        return accountRepository.findAll().stream()
                .collect(Collectors.toMap(AssetAccount::getId, AssetAccount::getName));
    }

    private Map<Long, String> categoryNames() {
        return categoryRepository.findAll().stream()
                .collect(Collectors.toMap(Category::getId, Category::getName));
    }

    private IncomeDtos.RecordView toView(IncomeRecord record, Map<Long, String> accountNames,
                                         Map<Long, String> categoryNames) {
        return new IncomeDtos.RecordView(record.getId(), record.getExpectedDate(), record.getActualDate(),
                MoneyTime.scale(record.getAmount()), record.getAccountId(),
                accountNames.getOrDefault(record.getAccountId(), ""),
                record.getCategoryId(), categoryNames.get(record.getCategoryId()),
                record.getStatus().name(), record.getRemark());
    }
}
