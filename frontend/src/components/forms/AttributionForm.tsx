import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { CategoryView, IntervalView } from '../../api/types';
import { GAP_LABEL, INTERVAL_STATUS_LABEL, dateTime, money } from '../../utils/format';
import Modal from '../Modal';
import { Badge, Field } from '../Field';

interface Props {
  interval: IntervalView;
  onClose: () => void;
  onChanged: () => void;
}

interface Row {
  key: number;
  categoryId: string;
  amount: string;
  note: string;
}

let keySeed = 1;

export default function AttributionForm({ interval, onClose, onChanged }: Props) {
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const direction = interval.gapType === 'UNKNOWN_OUT' ? 'OUT' : 'IN';
  const options = categories.filter((item) => item.direction === direction);
  const defaultName = direction === 'OUT' ? '杂项支出' : '其他收入';

  useEffect(() => {
    api.categories().then((list) => {
      setCategories(list);
      const fallback = list.find((item) => item.name === defaultName);
      setRows([
        {
          key: keySeed++,
          categoryId: fallback ? String(fallback.id) : '',
          amount: interval.remainingAmount,
          note: '',
        },
      ]);
    });
  }, [defaultName, interval.remainingAmount]);

  const total = rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const over = total > Number(interval.remainingAmount) + 0.001;

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      const items = rows
        .filter((row) => row.categoryId && Number(row.amount) > 0)
        .map((row) => ({ categoryId: Number(row.categoryId), amount: row.amount, note: row.note || undefined }));
      if (items.length === 0) {
        setError('请至少填写一条归因');
        return;
      }
      await api.attribute(interval.id, items);
      onChanged();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const toggleIgnore = async () => {
    setSaving(true);
    try {
      if (interval.status === 'IGNORED') {
        await api.restoreInterval(interval.id);
      } else {
        await api.ignoreInterval(interval.id);
      }
      onChanged();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作失败');
    } finally {
      setSaving(false);
    }
  };

  const revoke = async (id: number) => {
    setSaving(true);
    try {
      await api.revokeAttribution(id);
      onChanged();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '撤销失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={`${GAP_LABEL[interval.gapType]} ${money(Math.abs(Number(interval.gapAmount)))}`}
      subtitle={`${dateTime(interval.startAt)} → ${dateTime(interval.endAt)}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="button" type="button" onClick={toggleIgnore} disabled={saving}>
            {interval.status === 'IGNORED' ? '恢复待处理' : '忽略此差额'}
          </button>
          <button className="button button--primary" type="button" onClick={submit} disabled={saving || over}>
            {saving ? '保存中…' : '保存归因'}
          </button>
        </>
      }
    >
      <div className="recon-summary">
        <div>
          <span>期初</span>
          <strong>{money(interval.openingBalance)}</strong>
        </div>
        <div>
          <span>已知进项</span>
          <strong>+{money(interval.flowIn)}</strong>
        </div>
        <div>
          <span>已知出项</span>
          <strong>−{money(interval.flowOut)}</strong>
        </div>
        <div>
          <span>预期</span>
          <strong>{money(interval.expectedBalance)}</strong>
        </div>
        <div>
          <span>实际</span>
          <strong>{money(interval.closingBalance)}</strong>
        </div>
      </div>

      <p className="muted">
        状态：
        <Badge tone={interval.status === 'EXPLAINED' ? 'ok' : interval.status === 'IGNORED' ? 'neutral' : 'warn'}>
          {INTERVAL_STATUS_LABEL[interval.status]}
        </Badge>
        {' '}已归因 ¥{money(interval.attributedAmount)} · 剩余 ¥{money(interval.remainingAmount)}。归因只打标签，不改变任何金额。
      </p>

      {interval.attributions.length > 0 ? (
        <div className="subsection">
          <h3>已有归因</h3>
          {interval.attributions.map((item) => (
            <div className="attribution-row" key={item.id}>
              <span>{item.categoryName}</span>
              <strong>{money(item.amount)}</strong>
              <span className="muted">{item.note ?? ''}</span>
              <button className="link-button" type="button" onClick={() => revoke(item.id)} disabled={saving}>
                撤销
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div className="subsection">
        <div className="subsection__header">
          <h3>新增归因</h3>
          <button
            className="button button--ghost"
            type="button"
            onClick={() => setRows([...rows, { key: keySeed++, categoryId: '', amount: '', note: '' }])}
          >
            再加一条
          </button>
        </div>
        {rows.map((row) => (
          <div className="flow-row" key={row.key}>
            <select
              value={row.categoryId}
              onChange={(event) =>
                setRows(rows.map((item) => (item.key === row.key ? { ...item, categoryId: event.target.value } : item)))
              }
            >
              <option value="">选择分类</option>
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <input
              value={row.amount}
              onChange={(event) =>
                setRows(rows.map((item) => (item.key === row.key ? { ...item, amount: event.target.value } : item)))
              }
              placeholder="金额"
              inputMode="decimal"
            />
            <input
              value={row.note}
              onChange={(event) =>
                setRows(rows.map((item) => (item.key === row.key ? { ...item, note: event.target.value } : item)))
              }
              placeholder="备注"
            />
          </div>
        ))}
        <p className={over ? 'form-error' : 'muted'}>
          本次归因合计 ¥{money(total)} / 可归因 ¥{money(interval.remainingAmount)}
          {over ? '（超出差额，请调整）' : ''}
        </p>
      </div>

      <Field label="更准确的做法">
        <span className="muted">
          若这笔钱其实知道去向，直接在「账户 · 流水」里补录一条{interval.gapType === 'UNKNOWN_OUT' ? '支出' : '收入'}，
          差额会自动收敛。归因适合“确实想不起来”的部分。
        </span>
      </Field>

      {error ? <p className="form-error">{error}</p> : null}
    </Modal>
  );
}
