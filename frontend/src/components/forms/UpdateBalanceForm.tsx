import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';
import type { AccountView, CategoryView, SnapshotPreview } from '../../api/types';
import type { FlowPayload } from '../../api/client';
import { money, nowInput, toServerTime } from '../../utils/format';
import Modal from '../Modal';
import { Field } from '../Field';

interface Props {
  account: AccountView;
  onClose: () => void;
  onSaved: () => void;
}

interface FlowRow {
  key: number;
  direction: 'IN' | 'OUT';
  amount: string;
  categoryId: string;
  remark: string;
}

let rowKey = 1;

export default function UpdateBalanceForm({ account, onClose, onSaved }: Props) {
  const [balance, setBalance] = useState('');
  const [snapshotAt, setSnapshotAt] = useState(nowInput());
  const [remark, setRemark] = useState('');
  const [rows, setRows] = useState<FlowRow[]>([]);
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [preview, setPreview] = useState<SnapshotPreview | null>(null);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.categories().then(setCategories).catch(() => undefined);
  }, []);

  const flows: FlowPayload[] = useMemo(
    () =>
      rows
        .filter((row) => row.amount && row.categoryId)
        .map((row) => ({
          occurredOn: snapshotAt.slice(0, 10),
          direction: row.direction,
          amount: row.amount,
          categoryId: Number(row.categoryId),
          remark: row.remark || undefined,
          // 流水与快照同一时刻，确保不会晚于当前时刻，也一定落在本区间内
          occurredAt: toServerTime(snapshotAt),
        })),
    [rows, snapshotAt],
  );

  useEffect(() => {
    if (!balance) {
      setPreview(null);
      return;
    }
    const timer = window.setTimeout(() => {
      api
        .previewSnapshot(account.id, {
          snapshotAt: toServerTime(snapshotAt),
          balance,
          flows,
        })
        .then(setPreview)
        .catch(() => setPreview(null));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [account.id, balance, snapshotAt, flows]);

  const submit = async (overwrite = false) => {
    setSaving(true);
    setError('');
    try {
      await api.createSnapshot(account.id, {
        snapshotAt: toServerTime(snapshotAt),
        balance,
        remark: remark || undefined,
        overwrite,
        version: account.version,
        flows,
      });
      onSaved();
      onClose();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '保存失败';
      setError(message);
      setConflict(message.includes('已有余额快照'));
    } finally {
      setSaving(false);
    }
  };

  const addRow = () => {
    setRows([...rows, { key: rowKey++, direction: 'OUT', amount: '', categoryId: '', remark: '' }]);
  };

  const updateRow = (key: number, patch: Partial<FlowRow>) => {
    setRows(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  return (
    <Modal
      title={`更新余额 · ${account.name}`}
      subtitle="余额是实时值；同一时刻重复录入需确认覆盖，同一天不同时刻可多条。"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="button" type="button" onClick={onClose}>
            取消
          </button>
          <button
            className="button button--primary"
            type="button"
            disabled={saving || !balance}
            onClick={() => submit(conflict)}
          >
            {saving ? '保存中…' : conflict ? '确认覆盖并保存' : '保存'}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label={account.nature === 'LIABILITY' ? `当前欠款（上次 ¥${money(account.balance)} 已转为负余额）` : `新余额（上次 ¥${money(account.balance)}）`}>
          <input
            value={balance}
            onChange={(event) => setBalance(event.target.value)}
            inputMode="decimal"
            placeholder="0.00"
            autoFocus
          />
        </Field>
        <Field label="余额时刻">
          <input type="datetime-local" value={snapshotAt} onChange={(event) => setSnapshotAt(event.target.value)} />
        </Field>
        <Field label="备注（选填）" className="form-grid__full">
          <input value={remark} onChange={(event) => setRemark(event.target.value)} maxLength={50} placeholder="如：工资到账后" />
        </Field>
      </div>

      {preview && preview.scope === 'INTERVAL' ? (
        <div className="preview-box">
          <div>
            <span>区间已知进项</span>
            <strong>+{money(preview.flowIn)}</strong>
          </div>
          <div>
            <span>区间已知出项</span>
            <strong>−{money(preview.flowOut)}</strong>
          </div>
          <div>
            <span>预期余额</span>
            <strong>{money(preview.expectedBalance)}</strong>
          </div>
          <div>
            <span>预计差额</span>
            <strong className={Number(preview.gapAmount) === 0 ? '' : 'text-warn'}>
              {money(preview.gapAmount)}
            </strong>
          </div>
          <p className="preview-box__hint">
            保存后会自动生成/更新一个区间，差额可在「区间对账」里归因。
          </p>
        </div>
      ) : null}

      <div className="subsection">
        <div className="subsection__header">
          <h3>补录这段区间的流水（选填）</h3>
          <button className="button button--ghost" type="button" onClick={addRow}>
            添加一条
          </button>
        </div>
        {rows.length === 0 ? (
          <p className="muted">如果这段区间的钱进出都知道，现在就补上，可直接对上账。</p>
        ) : null}
        {rows.map((row) => {
          const options = categories.filter((item) => item.direction === row.direction);
          return (
            <div className="flow-row" key={row.key}>
              <select
                value={row.direction}
                onChange={(event) => updateRow(row.key, { direction: event.target.value as 'IN' | 'OUT', categoryId: '' })}
              >
                <option value="OUT">支出</option>
                <option value="IN">收入</option>
              </select>
              <input
                value={row.amount}
                onChange={(event) => updateRow(row.key, { amount: event.target.value })}
                placeholder="金额"
                inputMode="decimal"
              />
              <select value={row.categoryId} onChange={(event) => updateRow(row.key, { categoryId: event.target.value })}>
                <option value="">选择分类</option>
                {options.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <input
                value={row.remark}
                onChange={(event) => updateRow(row.key, { remark: event.target.value })}
                placeholder="备注"
              />
              <button
                className="icon-button"
                type="button"
                onClick={() => setRows(rows.filter((item) => item.key !== row.key))}
                aria-label="删除"
              >
                ×
              </button>
            </div>
          );
        })}
      </div>

      {error ? <p className="form-error">{error}</p> : null}
    </Modal>
  );
}
