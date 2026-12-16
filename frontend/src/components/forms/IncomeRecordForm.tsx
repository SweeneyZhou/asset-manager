import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { AccountView, CategoryView } from '../../api/types';
import { today } from '../../utils/format';
import Modal from '../Modal';
import { Field } from '../Field';

/**
 * 单笔收入（非工资）：过去 / 今天录入直接入账；未来只记预计到账日。
 */
export default function IncomeRecordForm({
  accounts,
  onClose,
  onSaved,
}: {
  accounts: AccountView[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const active = accounts.filter((item) => item.status === 'ACTIVE');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [accountId, setAccountId] = useState(String(active[0]?.id ?? ''));
  const [categoryId, setCategoryId] = useState('');
  const [remark, setRemark] = useState('');
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.categories().then((list) => {
      const income = list.filter((item) => item.direction === 'IN');
      setCategories(income);
      const other = income.find((item) => item.name === '其他收入');
      setCategoryId(other ? String(other.id) : '');
    });
  }, []);

  const future = date > today();

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      await api.createIncomeRecord({
        amount,
        date,
        accountId: Number(accountId),
        categoryId: categoryId ? Number(categoryId) : undefined,
        remark: remark || undefined,
      });
      onSaved();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="记一笔单笔收入"
      subtitle={future ? '未来日期只登记预计到账，到期后再确认实际金额。' : '过去 / 今天的收入会直接入账并参与对账。'}
      onClose={onClose}
      footer={
        <>
          <button className="button" type="button" onClick={onClose}>
            取消
          </button>
          <button className="button button--primary" type="button" onClick={submit} disabled={saving}>
            {saving ? '保存中…' : future ? '登记预计收入' : '入账'}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="金额（元）">
          <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0.00" />
        </Field>
        <Field label="到账日" hint="过去、今天、未来都可以">
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>
        <Field label="账户">
          <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
            {active.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="分类">
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="备注（选填）" className="form-grid__full">
          <input value={remark} onChange={(event) => setRemark(event.target.value)} maxLength={100} placeholder="如：年终奖、报销" />
        </Field>
        {error ? <p className="form-error form-grid__full">{error}</p> : null}
      </div>
    </Modal>
  );
}
