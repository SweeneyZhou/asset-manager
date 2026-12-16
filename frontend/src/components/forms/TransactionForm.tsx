import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { AccountView, CategoryView } from '../../api/types';
import { nowInput, toServerTime } from '../../utils/format';
import Modal from '../Modal';
import { Field } from '../Field';

interface Props {
  accounts: AccountView[];
  defaultAccountId?: number;
  defaultMode?: 'OUT' | 'IN' | 'TRANSFER';
  onClose: () => void;
  onSaved: () => void;
}

export default function TransactionForm({ accounts, defaultAccountId, defaultMode = 'OUT', onClose, onSaved }: Props) {
  const activeAccounts = accounts.filter((item) => item.status === 'ACTIVE');
  const [mode, setMode] = useState<'OUT' | 'IN' | 'TRANSFER'>(defaultMode);
  const [accountId, setAccountId] = useState(String(defaultAccountId ?? activeAccounts[0]?.id ?? ''));
  const [toAccountId, setToAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [occurredAt, setOccurredAt] = useState(nowInput());
  const [remark, setRemark] = useState('');
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.categories().then(setCategories).catch(() => undefined);
  }, []);

  useEffect(() => {
    setCategoryId('');
  }, [mode]);

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      if (mode === 'TRANSFER') {
        await api.transfer({
          fromAccountId: Number(accountId),
          toAccountId: Number(toAccountId),
          amount,
          occurredAt: toServerTime(occurredAt),
          remark: remark || undefined,
        });
      } else {
        await api.createTransaction({
          accountId: Number(accountId),
          occurredAt: toServerTime(occurredAt),
          direction: mode,
          amount,
          categoryId: Number(categoryId),
          remark: remark || undefined,
        });
      }
      onSaved();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const options = categories.filter((item) => item.direction === mode);

  return (
    <Modal
      title="记一笔"
      subtitle="流水只影响区间差额，不会覆盖余额；余额请用「更新余额」录入。"
      onClose={onClose}
      footer={
        <>
          <button className="button" type="button" onClick={onClose}>
            取消
          </button>
          <button className="button button--primary" type="button" onClick={submit} disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </button>
        </>
      }
    >
      <div className="tabs">
        {[
          { key: 'OUT', label: '支出' },
          { key: 'IN', label: '收入' },
          { key: 'TRANSFER', label: '账户转账' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={mode === tab.key ? 'tabs__item tabs__item--active' : 'tabs__item'}
            onClick={() => setMode(tab.key as 'OUT' | 'IN' | 'TRANSFER')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="form-grid">
        <Field label={mode === 'TRANSFER' ? '转出账户' : '账户'}>
          <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
            {activeAccounts.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>

        {mode === 'TRANSFER' ? (
          <Field label="转入账户">
            <select value={toAccountId} onChange={(event) => setToAccountId(event.target.value)}>
              <option value="">选择账户</option>
              {activeAccounts
                .filter((item) => String(item.id) !== accountId)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </Field>
        ) : (
          <Field label="分类">
            <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <option value="">选择分类</option>
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="金额（元）">
          <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0.00" />
        </Field>
        <Field label="时刻" hint="不能晚于当前时刻，也不能早于账户首个余额快照">
          <input type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} />
        </Field>
        <Field label="备注（选填）" className="form-grid__full">
          <input value={remark} onChange={(event) => setRemark(event.target.value)} maxLength={100} />
        </Field>
        {error ? <p className="form-error form-grid__full">{error}</p> : null}
      </div>
    </Modal>
  );
}
