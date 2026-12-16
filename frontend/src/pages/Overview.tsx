import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import { Badge, EmptyState } from '../components/Field';
import AccountForm from '../components/forms/AccountForm';
import TransactionForm from '../components/forms/TransactionForm';
import UpdateBalanceForm from '../components/forms/UpdateBalanceForm';
import { useAsync } from '../hooks/useAsync';
import { COVERAGE_LABEL, GAP_LABEL, datePart, money, shortDate, signedMoney, weekday } from '../utils/format';
import type { AccountView } from '../api/types';

export default function Overview() {
  const { data, loading, error, refresh } = useAsync(() => api.overview(), []);
  const { refreshPending } = useApp();
  const [creating, setCreating] = useState(false);
  const [recording, setRecording] = useState(false);
  const [balanceFor, setBalanceFor] = useState<AccountView | null>(null);

  const reload = () => {
    refresh();
    refreshPending();
  };

  if (loading && !data) {
    return <p className="muted">加载中…</p>;
  }
  if (error) {
    return <p className="form-error">{error}</p>;
  }
  if (!data) {
    return null;
  }

  return (
    <>
      <PageHeader title="总览" description="净资产 = 资产账户余额之和 − 负债账户欠款。" />

      {data.overdraftRisk ? (
        <div className="alert alert--danger">
          按已登记的收入计划与分期推演，{data.overdraftDate} 前后可能出现透支，最大缺口 ¥{money(data.overdraftAmount)}。
          <Link className="link" to="/timeline">
            去时间轴查看
          </Link>
        </div>
      ) : null}

      <div className="stat-grid">
        <div className="stat stat--hero">
          <span>净资产</span>
          <strong>¥{money(data.netWorth)}</strong>
          <small>{data.accountCount} 个启用账户</small>
        </div>
        <div className="stat">
          <span>资产合计</span>
          <strong>¥{money(data.totalAssets)}</strong>
        </div>
        <div className="stat">
          <span>负债合计</span>
          <strong className="text-warn">¥{money(data.totalLiabilities)}</strong>
        </div>
        <Link className="stat stat--link" to="/timeline">
          <span>待归因差额</span>
          <strong>{data.pendingGap.count} 笔</strong>
          <small>合计 ¥{money(data.pendingGap.totalAmount)}</small>
        </Link>
      </div>

      {data.oldestSnapshotAt ? (
        <p className="muted">
          最早的余额记录：{datePart(data.oldestSnapshotAt)}（{data.oldestSnapshotAccount}）· 更早的流水无法对账
        </p>
      ) : null}

      <div className="toolbar">
        <button className="button button--primary" type="button" onClick={() => setRecording(true)}>
          记一笔
        </button>
        <button className="button" type="button" onClick={() => setCreating(true)}>
          新增账户
        </button>
      </div>

      <section className="panel">
        <div className="panel__head">
          <h2>账户</h2>
          <Link className="link" to="/accounts">
            管理账户
          </Link>
        </div>
        {data.accounts.length === 0 ? (
          <EmptyState title="还没有账户" description="先建一个银行卡或现金账户，录入余额就能开始对账。" />
        ) : (
          <div className="account-grid">
            {data.accounts.slice(0, 6).map((account) => (
              <div className="account-card" key={account.id}>
                <div className="account-card__head">
                  <Link to={`/accounts/${account.id}`}>{account.name}</Link>
                  <Badge tone={account.nature === 'LIABILITY' ? 'warn' : 'info'}>{account.typeLabel}</Badge>
                </div>
                <p className={account.nature === 'LIABILITY' ? 'amount amount--warn' : 'amount'}>
                  {account.nature === 'LIABILITY' ? '欠款 ' : ''}¥{money(Math.abs(Number(account.balance)))}
                </p>
                <p className="muted">
                  {account.lastSnapshotAt ? `更新于 ${shortDate(account.lastSnapshotAt)} ${account.lastSnapshotAt.slice(11, 16)}` : '暂无快照'}
                  {account.pendingGapCount > 0 ? ` · ${account.pendingGapCount} 个区间待归因` : ''}
                </p>
                <button className="button button--ghost" type="button" onClick={() => setBalanceFor(account)}>
                  更新余额
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="two-column">
        <section className="panel">
          <div className="panel__head">
            <h2>未来 7 天待扣</h2>
            <Link className="link" to="/installments">
              分期管理
            </Link>
          </div>
          {data.upcoming.items.length === 0 ? (
            <p className="muted">未来 7 天没有分期待扣。</p>
          ) : (
            <>
              <p className="muted">合计 ¥{money(data.upcoming.totalAmount)}</p>
              <ul className="list">
                {data.upcoming.items.map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong>{shortDate(item.dueDate)}</strong>
                      <span className="muted"> {weekday(item.dueDate)}</span>
                    </div>
                    <div>{item.accountName}</div>
                    <div className="amount">¥{money(item.amount)}</div>
                    <Badge tone={item.coverage === 'SHORT' ? 'danger' : item.coverage === 'TIGHT' ? 'warn' : 'ok'}>
                      {COVERAGE_LABEL[item.coverage ?? 'OK']}
                    </Badge>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2>最近动态</h2>
            <Link className="link" to="/timeline">
              全部
            </Link>
          </div>
          {data.recent.length === 0 ? (
            <p className="muted">还没有记录。</p>
          ) : (
            <ul className="list">
              {data.recent.map((entry, index) => (
                <li key={`${entry.type}-${entry.reconciliationId ?? entry.at ?? index}`}>
                  <div>
                    <strong>{shortDate(entry.date)}</strong>
                    <span className="muted"> {entry.accountName}</span>
                  </div>
                  <div>{entry.type === 'GAP' ? GAP_LABEL[entry.gapType ?? 'FLAT'] : entry.title}</div>
                  <div className={entry.direction === 'IN' ? 'amount amount--in' : 'amount'}>
                    {entry.type === 'SNAPSHOT' ? `¥${money(entry.balance)}` : signedMoney(entry.amount, entry.direction)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {creating ? <AccountForm onClose={() => setCreating(false)} onSaved={reload} /> : null}
      {recording ? (
        <TransactionForm
          accounts={data.accounts}
          onClose={() => setRecording(false)}
          onSaved={reload}
        />
      ) : null}
      {balanceFor ? (
        <UpdateBalanceForm account={balanceFor} onClose={() => setBalanceFor(null)} onSaved={reload} />
      ) : null}
    </>
  );
}
