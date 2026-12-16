import { useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../../api/client';
import { ACCOUNT_TYPE_LABEL, today } from '../../utils/format';
import Modal from '../Modal';
import { Field } from '../Field';

const TYPES = ['BANK_CARD', 'PAYMENT', 'MONEY_FUND', 'CASH', 'PREPAID', 'CREDIT_CARD', 'LOAN', 'OTHER'];

export default function AccountForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('BANK_CARD');
  const [nature, setNature] = useState('ASSET');
  const [balance, setBalance] = useState('');
  const [startDate, setStartDate] = useState(today());
  const [institution, setInstitution] = useState('');
  const [tail, setTail] = useState('');
  const [remark, setRemark] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const changeType = (value: string) => {
    setType(value);
    setNature(value === 'CREDIT_CARD' || value === 'LOAN' ? 'LIABILITY' : 'ASSET');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.createAccount({
        name: name.trim(),
        type,
        nature,
        balance,
        startDate,
        institution: institution || undefined,
        accountNoTail: tail || undefined,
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
      title="新增账户"
      subtitle="创建时会自动生成期初快照，余额是后续对账的锚点。"
      onClose={onClose}
      footer={
        <>
          <button className="button" type="button" onClick={onClose}>
            取消
          </button>
          <button className="button button--primary" type="submit" form="account-form" disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </button>
        </>
      }
    >
      <form id="account-form" className="form-grid" onSubmit={submit}>
        <Field label="账户名称" hint="1~20 字，不可重名">
          <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={20} />
        </Field>
        <Field label="账户类型">
          <select value={type} onChange={(event) => changeType(event.target.value)}>
            {TYPES.map((item) => (
              <option key={item} value={item}>
                {ACCOUNT_TYPE_LABEL[item]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="账户性质">
          <select value={nature} onChange={(event) => setNature(event.target.value)}>
            <option value="ASSET">资产账户</option>
            <option value="LIABILITY">负债账户（信用卡/花呗）</option>
          </select>
        </Field>
        <Field label={nature === 'LIABILITY' ? '当前欠款（元）' : '当前余额（元）'}>
          <input
            value={balance}
            onChange={(event) => setBalance(event.target.value)}
            placeholder="0.00"
            inputMode="decimal"
            required
          />
        </Field>
        <Field label="起用日期">
          <input type="date" value={startDate} max={today()} onChange={(event) => setStartDate(event.target.value)} />
        </Field>
        <Field label="开户机构（选填）">
          <input value={institution} onChange={(event) => setInstitution(event.target.value)} maxLength={20} />
        </Field>
        <Field label="尾号（选填）">
          <input value={tail} onChange={(event) => setTail(event.target.value)} maxLength={8} />
        </Field>
        <Field label="备注（选填）">
          <input value={remark} onChange={(event) => setRemark(event.target.value)} maxLength={50} />
        </Field>
        {error ? <p className="form-error form-grid__full">{error}</p> : null}
      </form>
    </Modal>
  );
}
