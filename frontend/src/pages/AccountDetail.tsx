import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import { Badge, EmptyState } from '../components/Field';
import Modal from '../components/Modal';
import UpdateBalanceForm from '../components/forms/UpdateBalanceForm';
import TransactionForm from '../components/forms/TransactionForm';
import AttributionForm from '../components/forms/AttributionForm';
import { useAsync } from '../hooks/useAsync';
import {
  COVERAGE_LABEL,
  GAP_LABEL,
  INTERVAL_STATUS_LABEL,
  dateTime,
  money,
  shortDate,
  signedMoney,
} from '../utils/format';
import type { IntervalView, SnapshotView } from '../api/types';

type Tab = 'recon' | 'snapshots' | 'transactions';

export default function AccountDetail() {
  const { id } = useParams();
  const accountId = Number(id);
  const { refreshPending } = useApp();
  const [tab, setTab] = useState<Tab>('recon');
  const [reconFilter, setReconFilter] = useState('pending');
  const [updating, setUpdating] = useState(false);
  const [recording, setRecording] = useState(false);
  const [editingSnapshot, setEditingSnapshot] = useState<SnapshotView | null>(null);
  const [attributing, setAttributing] = useState<IntervalView | null>(null);
  const [actionError, setActionError] = useState('');

  const detail = useAsync(() => api.account(accountId), [accountId]);
  const intervals = useAsync(() => api.intervals(accountId, reconFilter), [accountId, reconFilter]);
  const snapshots = useAsync(() => api.snapshots(accountId), [accountId]);
  const transactions = useAsync(() => api.transactions({ accountIds: [accountId], limit: 100 }), [accountId]);
  const projection = useAsync(() => api.projection(accountId, 90), [accountId]);

  const reloadAll = () => {
    detail.refresh();
    intervals.refresh();
    snapshots.refresh();
    transactions.refresh();
    projection.refresh();
    refreshPending();
  };

  const account = detail.data?.account;

  const ignore = async (interval: IntervalView) => {
    setActionError('');
    try {
      if (interval.status === 'IGNORED') {
        await api.restoreInterval(interval.id);
      } else {
        await api.ignoreInterval(interval.id);
      }
      reloadAll();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : '操作失败');
    }
  };

  const deleteSnapshot = async (snapshot: SnapshotView) => {
    if (!window.confirm('删除这条余额快照后，相邻两个区间会合并重算，确认删除？')) {
      return;
    }
    setActionError('');
    try {
      await api.deleteSnapshot(snapshot.id);
      reloadAll();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : '删除失败');
    }
  };

  const deleteTransaction = async (txId: number, transferGroupId: number | null) => {
    if (!window.confirm(transferGroupId ? '删除整组转账？两条流水会一起删除。' : '删除这条流水？区间会自动重算。')) {
      return;
    }
    setActionError('');
    try {
      if (transferGroupId) {
        await api.deleteTransfer(transferGroupId);
      } else {
        await api.deleteTransaction(txId);
      }
      reloadAll();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : '删除失败');
    }
  };

  if (detail.error) {
    return <p className="form-error">{detail.error}</p>;
  }
  if (!account) {
    return <p className="muted">加载中…</p>;
  }

  const liability = account.nature === 'LIABILITY';

  return (
    <>
      <PageHeader
        title={account.name}
        description={`${account.typeLabel}${account.institution ? ` · ${account.institution}` : ''} · 起用 ${account.startDate}`}
      />

      <div className="stat-grid">
        <div className="stat stat--hero">
          <span>{liability ? '当前欠款' : '当前余额'}</span>
          <strong className={liability ? 'text-warn' : ''}>¥{money(Math.abs(Number(account.balance)))}</strong>
          <small>{account.lastSnapshotAt ? `快照于 ${dateTime(account.lastSnapshotAt)}` : '暂无快照'}</small>
        </div>
        <div className="stat">
          <span>本月进项</span>
          <strong className="text-in">+{money(detail.data?.monthIn)}</strong>
        </div>
        <div className="stat">
          <span>本月出项</span>
          <strong>−{money(detail.data?.monthOut)}</strong>
        </div>
        <div className="stat">
          <span>未来 90 天最低</span>
          <strong className={projection.data?.overdraftRisk ? 'text-warn' : ''}>
            ¥{money(projection.data?.minBalance)}
          </strong>
          <small>{projection.data?.overdraftRisk ? `存在透支风险（${COVERAGE_LABEL.SHORT}）` : '无透支风险'}</small>
        </div>
      </div>

      {projection.data?.overdraftRisk ? (
        <div className="alert alert--danger">
          按当前收入计划与分期待扣推演，{projection.data.riskDate} 余额可能为负，最大缺口 ¥
          {money(projection.data.maxShortfall)}。
        </div>
      ) : null}

      <div className="toolbar">
        <button className="button button--primary" type="button" onClick={() => setUpdating(true)}>
          更新余额
        </button>
        <button className="button" type="button" onClick={() => setRecording(true)}>
          记一笔 / 转账
        </button>
        {account.status === 'ARCHIVED' ? <Badge tone="neutral">已归档</Badge> : null}
        <Link className="link" to="/accounts">
          返回账户列表
        </Link>
      </div>

      {actionError ? <p className="form-error">{actionError}</p> : null}

      <div className="tabs">
        {[
          { key: 'recon', label: '区间对账' },
          { key: 'snapshots', label: '余额记录' },
          { key: 'transactions', label: '流水' },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            className={tab === item.key ? 'tabs__item tabs__item--active' : 'tabs__item'}
            onClick={() => setTab(item.key as Tab)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'recon' ? (
        <section className="panel">
          <div className="panel__head">
            <h2>区间对账</h2>
            <select value={reconFilter} onChange={(event) => setReconFilter(event.target.value)}>
              <option value="pending">待处理</option>
              <option value="all">全部</option>
              <option value="explained">已归因</option>
              <option value="ignored">已忽略</option>
              <option value="archived">已归档</option>
            </select>
          </div>
          {intervals.data && intervals.data.length === 0 ? (
            <EmptyState title="没有区间" description="至少需要两条余额快照才能形成区间。" />
          ) : null}
          {intervals.data && intervals.data.length > 0 ? (
            <div className="interval-list">
              {intervals.data.map((item) => (
                <div className={item.status === 'ARCHIVED' ? 'interval interval--archived' : 'interval'} key={item.id}>
                  <div className="interval__head">
                    <div>
                      <strong>
                        {shortDate(item.startAt)} {item.startAt.slice(11, 16)} → {shortDate(item.endAt)}{' '}
                        {item.endAt.slice(11, 16)}
                      </strong>
                      <span className="muted"> · {item.transactionCount} 条流水</span>
                    </div>
                    <div className="interval__status">
                      {item.gapAmount === '0.00' ? (
                        <Badge tone="ok">已平</Badge>
                      ) : (
                        <Badge tone={item.status === 'EXPLAINED' ? 'ok' : item.status === 'IGNORED' ? 'neutral' : 'warn'}>
                          {GAP_LABEL[item.gapType]} {money(Math.abs(Number(item.gapAmount)))}
                        </Badge>
                      )}
                      <span className="muted">{INTERVAL_STATUS_LABEL[item.status]}</span>
                    </div>
                  </div>

                  <div className="interval__math">
                    <span>期初 {money(item.openingBalance)}</span>
                    <span>+ 进 {money(item.flowIn)}</span>
                    <span>− 出 {money(item.flowOut)}</span>
                    <span>= 预期 {money(item.expectedBalance)}</span>
                    <span>实际 {money(item.closingBalance)}</span>
                    {item.gapAmount !== '0.00' ? (
                      <span className="text-warn">差额 {money(item.gapAmount)}</span>
                    ) : null}
                  </div>

                  {item.attributions.length > 0 ? (
                    <p className="muted">
                      归因：
                      {item.attributions
                        .map((attr) => `${attr.categoryName} ${money(attr.amount)}`)
                        .join('、')}
                    </p>
                  ) : null}

                  {item.gapAmount !== '0.00' && item.status !== 'ARCHIVED' ? (
                    <div className="interval__actions">
                      <button className="button button--ghost" type="button" onClick={() => setAttributing(item)}>
                        归因
                      </button>
                      <button className="link-button" type="button" onClick={() => ignore(item)}>
                        {item.status === 'IGNORED' ? '恢复' : '忽略'}
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === 'snapshots' ? (
        <section className="panel">
          <div className="panel__head">
            <h2>余额记录</h2>
            <span className="muted">同日可多条，以最新一条为账户当前余额</span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>时刻</th>
                <th className="align-right">余额</th>
                <th>来源</th>
                <th>备注</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(snapshots.data ?? []).map((item) => (
                <tr key={item.id}>
                  <td>
                    {dateTime(item.snapshotAt)}
                    {item.initial ? <Badge tone="info">期初</Badge> : null}
                  </td>
                  <td className={item.balance.startsWith('-') ? 'align-right amount amount--warn' : 'align-right amount'}>
                    ¥{money(Math.abs(Number(item.balance)))}
                  </td>
                  <td>{item.source === 'INITIAL' ? '初始' : '手动'}</td>
                  <td className="muted">{item.remark ?? '—'}</td>
                  <td className="align-right">
                    <button className="link-button" type="button" onClick={() => setEditingSnapshot(item)}>
                      修改
                    </button>
                    <button className="link-button" type="button" onClick={() => deleteSnapshot(item)}>
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {tab === 'transactions' ? (
        <section className="panel">
          <div className="panel__head">
            <h2>流水</h2>
            <span className="muted">最近 100 条</span>
          </div>
          {transactions.data && transactions.data.length === 0 ? (
            <EmptyState title="还没有流水" description="用「记一笔」录入进项/出项，或做账户间转账。" />
          ) : null}
          {transactions.data && transactions.data.length > 0 ? (
            <table className="table">
              <thead>
                <tr>
                  <th>时刻</th>
                  <th>方向</th>
                  <th>分类</th>
                  <th className="align-right">金额</th>
                  <th>备注</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {transactions.data.map((tx) => (
                  <tr key={tx.id}>
                    <td>{dateTime(tx.occurredAt)}</td>
                    <td>{tx.direction === 'IN' ? '进项' : '出项'}</td>
                    <td>
                      {tx.categoryName ?? (tx.transferGroupId ? '转账' : '—')}
                      {tx.transferPeer ? <span className="muted"> · 对手 {tx.transferPeer}</span> : null}
                      {tx.installmentLabel ? <Badge tone="info">{tx.installmentLabel}</Badge> : null}
                    </td>
                    <td className={tx.direction === 'IN' ? 'align-right amount amount--in' : 'align-right amount'}>
                      {signedMoney(tx.amount, tx.direction)}
                    </td>
                    <td className="muted">{tx.remark ?? '—'}</td>
                    <td className="align-right">
                      <button className="link-button" type="button" onClick={() => deleteTransaction(tx.id, tx.transferGroupId)}>
                        删除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </section>
      ) : null}

      {updating ? <UpdateBalanceForm account={account} onClose={() => setUpdating(false)} onSaved={reloadAll} /> : null}
      {recording ? (
        <TransactionForm
          accounts={[account]}
          defaultAccountId={account.id}
          onClose={() => setRecording(false)}
          onSaved={reloadAll}
        />
      ) : null}
      {attributing ? (
        <AttributionForm interval={attributing} onClose={() => setAttributing(null)} onChanged={reloadAll} />
      ) : null}
      {editingSnapshot ? (
        <SnapshotEditForm
          snapshot={editingSnapshot}
          onClose={() => setEditingSnapshot(null)}
          onSaved={reloadAll}
        />
      ) : null}
    </>
  );
}

function SnapshotEditForm({
  snapshot,
  onClose,
  onSaved,
}: {
  snapshot: SnapshotView;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [balance, setBalance] = useState(snapshot.balance);
  const [snapshotAt, setSnapshotAt] = useState(snapshot.snapshotAt.slice(0, 16));
  const [remark, setRemark] = useState(snapshot.remark ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      await api.updateSnapshot(snapshot.id, {
        balance,
        snapshotAt: `${snapshotAt}:00+08:00`,
        remark,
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
      title="修改余额快照"
      subtitle="修改后相邻区间会自动重算，已归因的差额会转为归档。"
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
        <label className="field">
          <span className="field__label">余额（元）</span>
          <input value={balance} onChange={(event) => setBalance(event.target.value)} inputMode="decimal" />
        </label>
        <label className="field">
          <span className="field__label">时刻</span>
          <input type="datetime-local" value={snapshotAt} onChange={(event) => setSnapshotAt(event.target.value)} />
        </label>
        <label className="field form-grid__full">
          <span className="field__label">备注</span>
          <input value={remark} onChange={(event) => setRemark(event.target.value)} maxLength={50} />
        </label>
        {error ? <p className="form-error form-grid__full">{error}</p> : null}
      </div>
    </Modal>
  );
}
