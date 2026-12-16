import { useState } from 'react';
import { api } from '../../api/client';
import type { AccountView } from '../../api/types';
import { today } from '../../utils/format';
import Modal from '../Modal';
import { Field } from '../Field';

export default function InstallmentForm({
  accounts,
  onClose,
  onSaved,
}: {
  accounts: AccountView[];
  onClose: () => void;
  onSaved: (planId: number) => void;
}) {
  const active = accounts.filter((item) => item.status === 'ACTIVE');
  const [name, setName] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [periods, setPeriods] = useState('12');
  const [firstDueDate, setFirstDueDate] = useState(today());
  const [dueDay, setDueDay] = useState(String(new Date().getDate()));
  const [accountId, setAccountId] = useState(String(active[0]?.id ?? ''));
  const [feeAmount, setFeeAmount] = useState('');
  const [feeMode, setFeeMode] = useState('SHARE');
  const [remark, setRemark] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      const detail = await api.createInstallment({
        name: name.trim(),
        totalAmount,
        periods: Number(periods),
        firstDueDate,
        dueDay: Number(dueDay),
        accountId: Number(accountId),
        feeAmount: feeAmount || undefined,
        feeMode,
        remark: remark || undefined,
      });
      onSaved(detail.plan.id);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="新建分期计划"
      subtitle="期次按扣款日逐月生成；29~31 号遇小月自动顺延到月末。"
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
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={30} placeholder="如：手机分期" />
        </Field>
        <Field label="账户">
          <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
            {active.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}（{item.typeLabel}）
              </option>
            ))}
          </select>
        </Field>
        <Field label="分期总额（元）">
          <input value={totalAmount} onChange={(event) => setTotalAmount(event.target.value)} inputMode="decimal" />
        </Field>
        <Field label="期数" hint="2~60 期">
          <input value={periods} onChange={(event) => setPeriods(event.target.value)} inputMode="numeric" />
        </Field>
        <Field label="首期扣款日">
          <input type="date" value={firstDueDate} onChange={(event) => setFirstDueDate(event.target.value)} />
        </Field>
        <Field label="每月扣款日" hint="29~31 号遇小月自动顺延到月末">
          <input value={dueDay} onChange={(event) => setDueDay(event.target.value)} inputMode="numeric" />
        </Field>
        <Field label="手续费（选填）">
          <input value={feeAmount} onChange={(event) => setFeeAmount(event.target.value)} inputMode="decimal" placeholder="0.00" />
        </Field>
        <Field label="手续费方式">
          <select value={feeMode} onChange={(event) => setFeeMode(event.target.value)}>
            <option value="SHARE">均摊到每期</option>
            <option value="FIRST">一次性计入首期</option>
          </select>
        </Field>
        <Field label="备注（选填）" className="form-grid__full">
          <input value={remark} onChange={(event) => setRemark(event.target.value)} maxLength={100} />
        </Field>
        {error ? <p className="form-error form-grid__full">{error}</p> : null}
      </div>
    </Modal>
  );
}
