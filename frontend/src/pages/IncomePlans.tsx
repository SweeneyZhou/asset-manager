import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { PageHeader } from '../components/PageShell';
import { Badge, EmptyState } from '../components/Field';
import IncomePlanForm from '../components/forms/IncomePlanForm';
import IncomeRecordForm from '../components/forms/IncomeRecordForm';
import IncomeConfirmForm from '../components/forms/IncomeConfirmForm';
import TransactionForm from '../components/forms/TransactionForm';
import { useAsync } from '../hooks/useAsync';
import { money, today } from '../utils/format';
import type { AccountView, IncomePlanDetail, IncomePeriodView, IncomeRecordView } from '../api/types';

export default function IncomePlans() {
  const plans = useAsync(() => api.incomePlans(), []);
  const records = useAsync(() => api.incomeRecords(), []);
  const accounts = useAsync(() => api.accounts('active'), []);
  const [creating, setCreating] = useState(false);
  const [recording, setRecording] = useState(false);
  const [oneOff, setOneOff] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [detail, setDetail] = useState<IncomePlanDetail | null>(null);
  const [confirming, setConfirming] = useState<IncomePeriodView | null>(null);
  const [confirmingRecord, setConfirmingRecord] = useState<IncomeRecordView | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (expanded === null) {
      setDetail(null);
      return;
    }
    api
      .incomePlan(expanded)
      .then(setDetail)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : '加载失败'));
  }, [expanded]);

  const reload = () => {
    plans.refresh();
    records.refresh();
    if (expanded !== null) {
      api.incomePlan(expanded).then(setDetail).catch(() => undefined);
    }
  };

  const extend = async (id: number) => {
    setError('');
    try {
      const next = await api.extendIncomePlan(id, 12);
      setDetail(next);
      plans.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '滚动生成失败');
    }
  };

  const remove = async (id: number, name: string) => {
    if (!window.confirm(`删除收入计划「${name}」？已有到账记录的计划不可删除。`)) {
      return;
    }
    setError('');
    try {
      await api.deleteIncomePlan(id);
      if (expanded === id) {
        setExpanded(null);
      }
      plans.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '删除失败');
    }
  };

  const removeRecord = async (record: IncomeRecordView) => {
    if (!window.confirm('删除这笔收入？已入账的会同时删除对应流水。')) {
      return;
    }
    setError('');
    try {
      await api.deleteIncomeRecord(record.id);
      reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '删除失败');
    }
  };

  return (
    <>
      <PageHeader
        title="收入"
        description="工资计划从起始月份起自动生成未来期次（至少 12 个月）；历史收入用「记一笔收入」录入，分类选「工资收入」。"
      />

      <div className="toolbar">
        <button className="button button--primary" type="button" onClick={() => setCreating(true)}>
          新增工资计划
        </button>
        <button className="button" type="button" onClick={() => setOneOff(true)}>
          记一笔单笔收入
        </button>
        <button className="button button--ghost" type="button" onClick={() => setRecording(true)}>
          记一笔收入（含工资）
        </button>
      </div>

      {error ? <p className="form-error">{error}</p> : null}
      {plans.error ? <p className="form-error">{plans.error}</p> : null}

      {plans.data && plans.data.length === 0 ? (
        <EmptyState
          title="没有工资计划"
          description="例如「每月 28 日工资 2800」，从起始月份起自动生成未来期次。"
        />
      ) : null}

      <div className="plan-list">
        {(plans.data ?? []).map((plan) => (
          <div className="panel" key={plan.id}>
            <div className="panel__head">
              <div>
                <h2>{plan.name}</h2>
                <p className="muted">
                  {plan.accountName} · 每月 {plan.periodDay} 日 · ¥{money(plan.amount)} · 起始月份{' '}
                  {plan.startMonth.slice(0, 7)} · 已到账 {plan.receivedCount}/{plan.totalCount}
                  {plan.lastPeriodDate ? ` · 已生成至 ${plan.lastPeriodDate}` : ''}
                </p>
              </div>
              <div className="inline-actions">
                {plan.nextDate ? (
                  <Badge tone="info">
                    下次 {plan.nextDate} ¥{money(plan.nextAmount)}
                  </Badge>
                ) : (
                  <Badge tone="neutral">无待确认</Badge>
                )}
                <button
                  className="link-button"
                  type="button"
                  onClick={() => setExpanded(expanded === plan.id ? null : plan.id)}
                >
                  {expanded === plan.id ? '收起' : '查看期次'}
                </button>
                <button className="link-button" type="button" onClick={() => extend(plan.id)}>
                  再往后 12 个月
                </button>
                <button className="link-button" type="button" onClick={() => remove(plan.id, plan.name)}>
                  删除
                </button>
              </div>
            </div>

            {expanded === plan.id && detail && detail.plan.id === plan.id ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>工资日</th>
                    <th className="align-right">计划金额</th>
                    <th>状态</th>
                    <th>实际到账</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {detail.periods.map((period) => (
                    <tr key={period.id}>
                      <td>{period.periodDate}</td>
                      <td className="align-right amount">¥{money(period.plannedAmount)}</td>
                      <td>
                        {period.status === 'RECEIVED' ? (
                          <Badge tone="ok">已到账</Badge>
                        ) : period.confirmable ? (
                          <Badge tone="warn">待确认</Badge>
                        ) : (
                          <Badge tone="info">未到工资日</Badge>
                        )}
                      </td>
                      <td>
                        {period.actualDate ? `${period.actualDate} ¥${money(period.actualAmount)}` : '—'}
                      </td>
                      <td className="align-right">
                        {period.confirmable ? (
                          <button className="link-button" type="button" onClick={() => setConfirming(period)}>
                            确认到账
                          </button>
                        ) : (
                          <span className="muted">
                            {period.status === 'PLANNED' ? `${period.periodDate} 起可确认` : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        ))}
      </div>

      <section className="panel">
        <div className="panel__head">
          <h2>单笔收入</h2>
          <span className="muted">非工资收入：过去 / 今天直接入账，未来只记预计到账日</span>
        </div>
        {records.data && records.data.length === 0 ? (
          <p className="muted">还没有单笔收入记录。</p>
        ) : null}
        {records.data && records.data.length > 0 ? (
          <table className="table">
            <thead>
              <tr>
                <th>到账日</th>
                <th className="align-right">金额</th>
                <th>分类</th>
                <th>账户</th>
                <th>状态</th>
                <th>备注</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {records.data.map((record) => (
                <tr key={record.id}>
                  <td>{record.actualDate ?? record.expectedDate}</td>
                  <td className="align-right amount amount--in">+{money(record.amount)}</td>
                  <td>{record.categoryName}</td>
                  <td>{record.accountName}</td>
                  <td>
                    {record.status === 'RECEIVED' ? (
                      <Badge tone="ok">已到账</Badge>
                    ) : record.expectedDate <= today() ? (
                      <Badge tone="warn">待确认</Badge>
                    ) : (
                      <Badge tone="info">预计</Badge>
                    )}
                  </td>
                  <td className="muted">{record.remark ?? '—'}</td>
                  <td className="align-right">
                    {record.status === 'PLANNED' && record.expectedDate <= today() ? (
                      <button className="link-button" type="button" onClick={() => setConfirmingRecord(record)}>
                        确认到账
                      </button>
                    ) : null}
                    <button className="link-button" type="button" onClick={() => removeRecord(record)}>
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>

      <p className="muted">
        历史工资收入（起始月份之前）不在这里生成，请用
        <Link className="link" to="/accounts">
          {' '}
          账户 · 记一笔{' '}
        </Link>
        选择「工资收入」分类录入。
      </p>

      {creating ? (
        <IncomePlanForm
          accounts={(accounts.data ?? []) as AccountView[]}
          onClose={() => setCreating(false)}
          onSaved={() => reload()}
        />
      ) : null}
      {oneOff ? (
        <IncomeRecordForm
          accounts={(accounts.data ?? []) as AccountView[]}
          onClose={() => setOneOff(false)}
          onSaved={() => reload()}
        />
      ) : null}
      {recording ? (
        <TransactionForm
          accounts={(accounts.data ?? []) as AccountView[]}
          defaultMode="IN"
          onClose={() => setRecording(false)}
          onSaved={() => reload()}
        />
      ) : null}
      {confirming ? (
        <IncomeConfirmForm
          title={`确认到账 · ${confirming.planName}`}
          subtitle={`工资日 ${confirming.periodDate} · 计划 ¥${money(confirming.plannedAmount)}`}
          plannedDate={confirming.periodDate}
          plannedAmount={confirming.plannedAmount}
          onSubmit={async (body) => {
            const next = await api.confirmIncome(confirming.id, body);
            setDetail(next);
            plans.refresh();
          }}
          onClose={() => setConfirming(null)}
        />
      ) : null}
      {confirmingRecord ? (
        <IncomeConfirmForm
          title={`确认到账 · ${confirmingRecord.remark ?? '单笔收入'}`}
          subtitle={`预计 ${confirmingRecord.expectedDate} · ¥${money(confirmingRecord.amount)}`}
          plannedDate={confirmingRecord.expectedDate}
          plannedAmount={confirmingRecord.amount}
          onSubmit={async (body) => {
            await api.confirmIncomeRecord(confirmingRecord.id, body);
            reload();
          }}
          onClose={() => setConfirmingRecord(null)}
        />
      ) : null}
    </>
  );
}
