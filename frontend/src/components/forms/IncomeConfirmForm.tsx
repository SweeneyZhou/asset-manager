import { useState } from 'react';
import { today } from '../../utils/format';
import Modal from '../Modal';
import { Field } from '../Field';

interface Props {
  title: string;
  subtitle: string;
  plannedDate: string;
  plannedAmount: string;
  onSubmit: (body: { actualDate: string; actualAmount: string }) => Promise<void>;
  onClose: () => void;
}

/**
 * 确认到账：金额可改，实际到账日可提前（默认今天）但不能晚于今天。
 */
export default function IncomeConfirmForm({
  title,
  subtitle,
  plannedDate,
  plannedAmount,
  onSubmit,
  onClose,
}: Props) {
  const [actualDate, setActualDate] = useState(today() < plannedDate ? today() : plannedDate);
  const [actualAmount, setActualAmount] = useState(plannedAmount);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      await onSubmit({ actualDate, actualAmount });
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <>
          <button className="button" type="button" onClick={onClose}>
            取消
          </button>
          <button className="button button--primary" type="button" onClick={submit} disabled={saving}>
            {saving ? '保存中…' : '确认到账'}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="实际到账日" hint="可提前，最晚只能是今天">
          <input
            type="date"
            value={actualDate}
            max={today()}
            onChange={(event) => setActualDate(event.target.value)}
          />
        </Field>
        <Field label="实际金额（元）" hint={`计划金额 ${plannedAmount}`}>
          <input value={actualAmount} onChange={(event) => setActualAmount(event.target.value)} inputMode="decimal" />
        </Field>
        {error ? <p className="form-error form-grid__full">{error}</p> : null}
      </div>
    </Modal>
  );
}
