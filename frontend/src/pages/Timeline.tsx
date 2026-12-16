import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import { Badge, EmptyState } from '../components/Field';
import AttributionForm from '../components/forms/AttributionForm';
import IncomeConfirmForm from '../components/forms/IncomeConfirmForm';
import { useAsync } from '../hooks/useAsync';
import {
  COVERAGE_LABEL,
  GAP_LABEL,
  addDays,
  money,
  signedMoney,
  timePart,
  today,
  weekday,
} from '../utils/format';
import type { IntervalView, TimelineEntry } from '../api/types';

type Granularity = 'DAY' | 'MONTH' | 'YEAR';
type WindowKey = '7' | '30' | '90' | 'year';

const WINDOWS: { key: WindowKey; label: string }[] = [
  { key: '7', label: '近 7 天' },
  { key: '30', label: '近 30 天' },
  { key: '90', label: '近 90 天' },
  { key: 'year', label: '本年' },
];

const GRANULARITIES: { key: Granularity; label: string }[] = [
  { key: 'DAY', label: '按日' },
  { key: 'MONTH', label: '按月' },
  { key: 'YEAR', label: '按年' },
];

function groupKey(entry: TimelineEntry, granularity: Granularity): string {
  if (granularity === 'YEAR') {
    return entry.date.slice(0, 4);
  }
  if (granularity === 'MONTH') {
    return entry.date.slice(0, 7);
  }
  return entry.date;
}

function groupLabel(key: string, granularity: Granularity): string {
  if (granularity === 'YEAR') {
    return `${key} 年`;
  }
  if (granularity === 'MONTH') {
    return `${key.slice(0, 4)} 年 ${Number(key.slice(5, 7))} 月`;
  }
  return `${key} ${weekday(key)}`;
}

export default function Timeline() {
  const { refreshPending } = useApp();
  const [windowKey, setWindowKey] = useState<WindowKey>('30');
  const [granularity, setGranularity] = useState<Granularity>('DAY');
  const [accountId, setAccountId] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [attributing, setAttributing] = useState<IntervalView | null>(null);
  const [confirmingIncome, setConfirmingIncome] = useState<TimelineEntry | null>(null);
  const [actionError, setActionError] = useState('');

  const range = useMemo(() => {
    const now = today();
    if (windowKey === 'year') {
      return { from: `${now.slice(0, 4)}-01-01`, to: `${now.slice(0, 4)}-12-31` };
    }
    const days = Number(windowKey);
    return { from: addDays(now, -days), to: addDays(now, days) };
  }, [windowKey]);

  const accounts = useAsync(() => api.accounts('active'), []);
  const timeline = useAsync(
    () =>
      api.timeline({
        accountIds: accountId ? [Number(accountId)] : undefined,
        from: range.from,
        to: range.to,
        granularity,
        pendingOnly,
      }),
    [range.from, range.to, granularity, accountId, pendingOnly],
  );

  const reload = () => {
    timeline.refresh();
    refreshPending();
  };

  const openAttribution = async (entry: TimelineEntry) => {
    if (!entry.reconciliationId) {
      return;
    }
    setActionError('');
    try {
      const interval = await api.interval(entry.reconciliationId);
      setAttributing(interval);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : '加载区间失败');
    }
  };

  const payNow = async (entry: TimelineEntry) => {
    if (!entry.installmentPeriodId) {
      return;
    }
    if (!window.confirm(`确认「${entry.title}」已于今天扣款？将生成一条出项流水。`)) {
      return;
    }
    setActionError('');
    try {
      await api.payPeriod(entry.installmentPeriodId, today());
      reload();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : '操作失败');
    }
  };

  const data = timeline.data;

  const renderGroups = (entries: TimelineEntry[]) => {
    const groups = new Map<string, TimelineEntry[]>();
    entries.forEach((entry) => {
      const key = groupKey(entry, granularity);
      groups.set(key, [...(groups.get(key) ?? []), entry]);
    });
    return Array.from(groups.entries()).map(([key, list]) => {
      const income = list
        .filter((item) => item.direction === 'IN' && item.amount)
        .reduce((sum, item) => sum + Math.abs(Number(item.amount)), 0);
      const expense = list
        .filter((item) => item.direction === 'OUT' && item.amount)
        .reduce((sum, item) => sum + Math.abs(Number(item.amount)), 0);
      return (
        <div className="day-group" key={key}>
          <div className="day-group__head">
            <strong>{groupLabel(key, granularity)}</strong>
            <span className="muted">
              {income > 0 ? `进 +${money(income)}` : ''} {expense > 0 ? `出 −${money(expense)}` : ''}
            </span>
          </div>
          {list.map((entry, index) => (
            <div className={`entry entry--${entry.type.toLowerCase()}`} key={`${entry.type}-${entry.reconciliationId ?? entry.installmentPeriodId ?? entry.incomePlanPeriodId ?? entry.at ?? index}`}>
              <div className="entry__time">{granularity === 'DAY' ? timePart(entry.at) : entry.date.slice(5)}</div>
              <div className="entry__main">
                <div className="entry__title">
                  {entry.title}
                  {entry.type === 'GAP' && entry.gapType ? (
                    <Badge tone={entry.status === '已归因' ? 'ok' : entry.status === '已忽略' ? 'neutral' : 'warn'}>
                      {GAP_LABEL[entry.gapType]}
                      {entry.pendingConfirm ? ' · 待归因' : ''}
                    </Badge>
                  ) : null}
                  {entry.type === 'INSTALLMENT_DUE' || entry.type === 'INSTALLMENT_OVERDUE' ? (
                    <Badge tone={entry.coverage === 'SHORT' ? 'danger' : entry.coverage === 'TIGHT' ? 'warn' : 'ok'}>
                      余额 {COVERAGE_LABEL[entry.coverage ?? 'OK']}
                    </Badge>
                  ) : null}
                  {entry.type === 'INCOME_PLANNED' || entry.type === 'INCOME_PENDING' || entry.type === 'INCOME_ONEOFF' ? (
                    <Badge tone="info">计划</Badge>
                  ) : null}
                </div>
                <div className="entry__meta">
                  <Link className="link" to={`/accounts/${entry.accountId}`}>
                    {entry.accountName}
                  </Link>
                  {entry.subtitle ? <span className="muted"> · {entry.subtitle}</span> : null}
                  {entry.categoryName && entry.type === 'GAP' ? <span className="muted"> · {entry.categoryName}</span> : null}
                </div>
              </div>
              <div className="entry__amount">
                {entry.type === 'SNAPSHOT' ? (
                  <span className="muted">余额 ¥{money(entry.balance)}</span>
                ) : (
                  <span className={entry.direction === 'IN' ? 'amount amount--in' : 'amount'}>
                    {signedMoney(entry.amount, entry.direction)}
                  </span>
                )}
              </div>
              <div className="entry__actions">
                {entry.type === 'GAP' && entry.reconciliationId ? (
                  <button className="link-button" type="button" onClick={() => openAttribution(entry)}>
                    {entry.pendingConfirm ? '归因' : '查看'}
                  </button>
                ) : null}
                {(entry.type === 'INSTALLMENT_DUE' || entry.type === 'INSTALLMENT_OVERDUE') && entry.installmentPeriodId ? (
                  <>
                    <button className="link-button" type="button" onClick={() => payNow(entry)}>
                      确认扣款
                    </button>
                  </>
                ) : null}
                {(entry.type === 'INCOME_PLANNED'
                  || entry.type === 'INCOME_PENDING'
                  || entry.type === 'INCOME_ONEOFF') && entry.incomePlanPeriodId ? (
                  entry.pendingConfirm ? (
                    <button className="link-button" type="button" onClick={() => setConfirmingIncome(entry)}>
                      确认到账
                    </button>
                  ) : (
                    <span className="muted">到期后可确认</span>
                  )
                ) : null}
              </div>
            </div>
          ))}
        </div>
      );
    });
  };

  return (
    <>
      <PageHeader title="时间轴" description="过去看流水与差额，未来看分期待扣与收入计划；窗口改变不会改变任何金额。" />

      <div className="toolbar toolbar--wrap">
        <div className="tabs tabs--inline">
          {WINDOWS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={windowKey === item.key ? 'tabs__item tabs__item--active' : 'tabs__item'}
              onClick={() => setWindowKey(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="tabs tabs--inline">
          {GRANULARITIES.map((item) => (
            <button
              key={item.key}
              type="button"
              className={granularity === item.key ? 'tabs__item tabs__item--active' : 'tabs__item'}
              onClick={() => setGranularity(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          <option value="">全部账户</option>
          {(accounts.data ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <label className="checkbox">
          <input type="checkbox" checked={pendingOnly} onChange={(event) => setPendingOnly(event.target.checked)} />
          只看待归因
        </label>
      </div>

      {data?.projection.overdraftRisk ? (
        <div className="alert alert--danger">
          推演提示：{data.projection.accountName} 在 {data.projection.riskDate} 前后可能透支，最大缺口 ¥
          {money(data.projection.maxShortfall)}。
        </div>
      ) : null}

      {data ? (
        <div className="summary-bar">
          <span>区间 {data.from} ~ {data.to}</span>
          <span>过去进项 +{money(data.pastInTotal)}</span>
          <span>过去出项 −{money(data.pastOutTotal)}</span>
          <span>未来待扣 −{money(data.futureDueTotal)}</span>
          <span>未来收入 +{money(data.futureIncomeTotal)}</span>
          <Link className="link" to="/income-plans">
            收入计划
          </Link>
        </div>
      ) : null}

      {actionError ? <p className="form-error">{actionError}</p> : null}
      {timeline.error ? <p className="form-error">{timeline.error}</p> : null}
      {timeline.loading && !data ? <p className="muted">加载中…</p> : null}

      {data ? (
        <>
          <section className="panel">
            <div className="panel__head">
              <h2>未来</h2>
              <span className="muted">待扣与预计收入，未确认前不写入余额</span>
            </div>
            {data.future.length === 0 ? (
              <EmptyState title="未来没有排期" description="可以在「分期」或「收入计划」里登记未来收支。" />
            ) : (
              renderGroups(data.future)
            )}
          </section>

          <section className="panel">
            <div className="panel__head">
              <h2>过去</h2>
              <span className="muted">
                待归因 {data.pendingGap.count} 笔 · ¥{money(data.pendingGap.totalAmount)}
              </span>
            </div>
            {data.past.length === 0 ? (
              <EmptyState title="这段时间没有记录" description="换个窗口，或去账户里更新余额、记一笔。" />
            ) : (
              renderGroups(data.past)
            )}
          </section>
        </>
      ) : null}

      {attributing ? (
        <AttributionForm interval={attributing} onClose={() => setAttributing(null)} onChanged={reload} />
      ) : null}
      {confirmingIncome ? (
        <IncomeConfirmForm
          title={`确认到账 · ${confirmingIncome.title}`}
          subtitle={`预计 ${confirmingIncome.date} ¥${money(confirmingIncome.amount)}`}
          plannedDate={confirmingIncome.date}
          plannedAmount={String(confirmingIncome.amount ?? '')}
          onSubmit={async (body) => {
            if (confirmingIncome.type === 'INCOME_ONEOFF') {
              await api.confirmIncomeRecord(confirmingIncome.incomePlanPeriodId as number, body);
            } else {
              await api.confirmIncome(confirmingIncome.incomePlanPeriodId as number, body);
            }
            reload();
          }}
          onClose={() => setConfirmingIncome(null)}
        />
      ) : null}
    </>
  );
}
