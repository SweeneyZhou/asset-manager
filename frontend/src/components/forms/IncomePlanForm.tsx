import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { AccountView, CategoryView } from '../../api/types';
import Modal from '../Modal';
import { Field } from '../Field';

export default function IncomePlanForm({
  accounts,
  onClose,
  onSaved,
}: {
  accounts: AccountView[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const active = accounts.filter((item) => item.status === 'ACTIVE');
  const [name, setName] = useState('工资');
  const [amount, setAmount] = useState('2800');
  const [periodDay, setPeriodDay] = useState('28');
  const [accountId, setAccountId] = useState(String(active[0]?.id ?? ''));
  const [categoryId, setCategoryId] = useState('');
  const [months, setMonths] = useState('12');
  const [startMonth, setStartMonth] = useState(new Date().toISOString().slice(0, 7));
  const [remark, setRemark] = useState('');
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.categories().then((list) => {
      const income = list.filter((item) => item.direction === 'IN');
      setCategories(income);
      const salary = income.find((item) => item.name === '工资');
      setCategoryId(salary ? String(salary.id) : '');
    });
  }, []);

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      await api.createIncomePlan({
        name: name.trim(),
        amount,
        periodDay: Number(periodDay),
        accountId: Number(accountId),
        categoryId: categoryId ? Number(categoryId) : undefined,
        startMonth: `${startMonth}-01`,
        months: Number(months),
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
      title="新增收入计划"
      subtitle="从起始月份起按工资日自动生成未来期次（至少覆盖 12 个月），到期再确认实际到账。"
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
      <div className="form-grid">
        <Field label="计划名称">
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={30} />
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
        <Field label="每期金额（元）">
          <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
        </Field>
        <Field label="每月到账日" hint="29~31 号遇小月顺延到月末">
          <input value={periodDay} onChange={(event) => setPeriodDay(event.target.value)} inputMode="numeric" />
        </Field>
        <Field label="起始月份" hint="此前的历史收入请用「记一笔收入」补">
          <input type="month" value={startMonth} onChange={(event) => setStartMonth(event.target.value)} />
        </Field>
        <Field label="到账分类">
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">其他收入</option>
            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="生成月数" hint="至少覆盖未来 12 个月">
          <input value={months} onChange={(event) => setMonths(event.target.value)} inputMode="numeric" />
        </Field>
        <Field label="备注（选填）" className="form-grid__full">
          <input value={remark} onChange={(event) => setRemark(event.target.value)} maxLength={100} />
        </Field>
        {error ? <p className="form-error form-grid__full">{error}</p> : null}
      </div>
    </Modal>
  );
}
