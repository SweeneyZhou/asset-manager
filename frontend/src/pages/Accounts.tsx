import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import { Badge, EmptyState } from '../components/Field';
import AccountForm from '../components/forms/AccountForm';
import UpdateBalanceForm from '../components/forms/UpdateBalanceForm';
import TransactionForm from '../components/forms/TransactionForm';
import { useAsync } from '../hooks/useAsync';
import { money, shortDate } from '../utils/format';
import type { AccountView } from '../api/types';

export default function Accounts() {
  const [status, setStatus] = useState<'active' | 'archived'>('active');
  const { data, loading, error, refresh } = useAsync(() => api.accounts(status), [status]);
  const { refreshPending } = useApp();
  const [creating, setCreating] = useState(false);
  const [balanceFor, setBalanceFor] = useState<AccountView | null>(null);
  const [recording, setRecording] = useState(false);
  const [actionError, setActionError] = useState('');

  const reload = () => {
    refresh();
    refreshPending();
  };

  const toggleArchive = async (account: AccountView) => {
    setActionError('');
    try {
      if (account.status === 'ARCHIVED') {
        await api.restoreAccount(account.id);
      } else {
        await api.archiveAccount(account.id);
      }
      reload();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : '操作失败');
    }
  };

  const assets = (data ?? []).filter((item) => item.nature === 'ASSET');
  const liabilities = (data ?? []).filter((item) => item.nature === 'LIABILITY');

  const renderGroup = (title: string, list: AccountView[], liability: boolean) => (
    <section className="panel">
      <div className="panel__head">
        <h2>
          {title} <span className="muted">（{list.length}）</span>
        </h2>
        {liability ? <span className="muted">按欠款正数显示，余额以负数存储</span> : null}
      </div>
      {list.length === 0 ? (
        <p className="muted">暂无{title}。</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>账户</th>
              <th>类型</th>
              <th className="align-right">{liability ? '欠款' : '余额'}</th>
              <th>最近快照</th>
              <th>待归因</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((account) => (
              <tr key={account.id}>
                <td>
                  <Link to={`/accounts/${account.id}`}>{account.name}</Link>
                  {account.institution ? <span className="muted"> · {account.institution}</span> : null}
                  {account.accountNoTail ? <span className="muted"> {account.accountNoTail}</span> : null}
                </td>
                <td>{account.typeLabel}</td>
                <td className={liability ? 'align-right amount amount--warn' : 'align-right amount'}>
                  ¥{money(Math.abs(Number(account.balance)))}
                </td>
                <td>{account.lastSnapshotAt ? `${shortDate(account.lastSnapshotAt)} ${account.lastSnapshotAt.slice(11, 16)}` : '—'}</td>
                <td>
                  {account.pendingGapCount > 0 ? (
                    <Badge tone="warn">{account.pendingGapCount} 个区间</Badge>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
                <td className="align-right">
                  <button className="link-button" type="button" onClick={() => setBalanceFor(account)}>
                    更新余额
                  </button>
                  <button className="link-button" type="button" onClick={() => toggleArchive(account)}>
                    {account.status === 'ARCHIVED' ? '恢复' : '归档'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );

  return (
    <>
      <PageHeader title="账户" description="资产账户与负债账户分开管理；负债按欠款正数录入，系统以负数余额参与对账。" />

      <div className="toolbar">
        <button className="button button--primary" type="button" onClick={() => setCreating(true)}>
          新增账户
        </button>
        <button className="button" type="button" onClick={() => setRecording(true)}>
          记一笔
        </button>
        <div className="tabs tabs--inline">
          <button
            type="button"
            className={status === 'active' ? 'tabs__item tabs__item--active' : 'tabs__item'}
            onClick={() => setStatus('active')}
          >
            启用中
          </button>
          <button
            type="button"
            className={status === 'archived' ? 'tabs__item tabs__item--active' : 'tabs__item'}
            onClick={() => setStatus('archived')}
          >
            已归档
          </button>
        </div>
      </div>

      {actionError ? <p className="form-error">{actionError}</p> : null}
      {error ? <p className="form-error">{error}</p> : null}
      {loading && !data ? <p className="muted">加载中…</p> : null}

      {data && data.length === 0 ? (
        <EmptyState title="没有账户" description="先创建一个银行卡、余额宝或现金账户。" />
      ) : null}

      {assets.length > 0 ? renderGroup('资产账户', assets, false) : null}
      {liabilities.length > 0 ? renderGroup('负债账户', liabilities, true) : null}

      {creating ? <AccountForm onClose={() => setCreating(false)} onSaved={reload} /> : null}
      {balanceFor ? <UpdateBalanceForm account={balanceFor} onClose={() => setBalanceFor(null)} onSaved={reload} /> : null}
      {recording ? (
        <TransactionForm accounts={data ?? []} onClose={() => setRecording(false)} onSaved={reload} />
      ) : null}
    </>
  );
}
