import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import { Badge, EmptyState, Field } from '../components/Field';
import Modal from '../components/Modal';
import { useAsync } from '../hooks/useAsync';
import { COVERAGE_LABEL, datePart, money, shortDate, today } from '../utils/format';
import type { InstallmentPeriodView } from '../api/types';

export default function InstallmentDetail() {
  const { id } = useParams();
  const planId = Number(id);
  const { refreshPending } = useApp();
  const detail = useAsync(() => api.installment(planId), [planId]);
  const [paying, setPaying] = useState<InstallmentPeriodView | null>(null);
  const [error, setError] = useState('');

  const reload = () => {
    detail.refresh();
    refreshPending();
  };

  const skip = async (period: InstallmentPeriodView) => {
    if (!window.confirm(`跳过第 ${period.seq} 期？该期将标记为已跳过，不再参与推演。`)) {
      return;
    }
    try {
      await api.skipPeriod(period.id);
      reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作失败');
    }
  };

  const plan = detail.data?.plan;
  if (!plan) {
    return <p className="muted">{detail.error ?? '加载中…'}</p>;
  }

  return (
    <>
      <PageHeader
        title={plan.name}
        description={`${plan.accountName} · 每月 ${plan.dueDay} 号扣款 · 共 ${plan.periods} 期`}
      />

      <div className="stat-grid">
        <div className="stat stat--hero">
          <span>每期金额</span>
          <strong>¥{money(plan.periodAmount)}</strong>
          <small>总额 ¥{money(plan.totalAmount)} + 手续费 ¥{money(plan.feeAmount)}</small>
        </div>
        <div className="stat">
          <span>已扣</span>
          <strong>
            {plan.paidCount}/{plan.periods}
          </strong>
          <small>¥{money(plan.paidAmount)}</small>
        </div>
        <div className="stat">
          <span>剩余待扣</span>
          <strong>¥{money(plan.remainingAmount)}</strong>
          <small>
            手续费{plan.feeMode === 'SHARE' ? '均摊到每期' : '一次性计入首期'}
          </small>
        </div>
        <div className="stat">
          <span>下期</span>
          <strong>{plan.nextDueDate ? shortDate(plan.nextDueDate) : '—'}</strong>
          <small>
            {plan.nextAmount ? `¥${money(plan.nextAmount)}` : '无待扣'}
            {plan.coverage ? ` · 余额${COVERAGE_LABEL[plan.coverage]}` : ''}
          </small>
        </div>
      </div>

      {detail.data?.projection?.overdraftRisk ? (
        <div className="alert alert--danger">
          按该账户余额与未来收支推演，{detail.data.projection.riskDate} 可能透支，最大缺口 ¥
          {money(detail.data.projection.maxShortfall)}。
        </div>
      ) : null}

      {error ? <p className="form-error">{error}</p> : null}

      <section className="panel">
        <div className="panel__head">
          <h2>期次</h2>
          <Link className="link" to="/installments">
            返回分期列表
          </Link>
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>期次</th>
              <th>应扣日</th>
              <th className="align-right">金额</th>
              <th>状态</th>
              <th>余额充足性</th>
              <th>实际还款</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {detail.data?.periods.map((period) => (
              <tr key={period.id}>
                <td>{period.seq}</td>
                <td>
                  {datePart(period.dueDate)}
                  {period.overdue ? <Badge tone="warn">已到期</Badge> : null}
                </td>
                <td className="align-right amount">¥{money(period.amount)}</td>
                <td>
                  {period.status === 'PAID' ? (
                    <Badge tone="ok">已扣</Badge>
                  ) : period.status === 'SKIPPED' ? (
                    <Badge tone="neutral">已跳过</Badge>
                  ) : period.status === 'CANCELLED' ? (
                    <Badge tone="neutral">已取消</Badge>
                  ) : (
                    <Badge tone="info">待扣</Badge>
                  )}
                </td>
                <td>
                  {period.coverage ? (
                    <Badge tone={period.coverage === 'SHORT' ? 'danger' : period.coverage === 'TIGHT' ? 'warn' : 'ok'}>
                      {COVERAGE_LABEL[period.coverage]}
                    </Badge>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
                <td>{period.paidOn ?? '—'}</td>
                <td className="align-right">
                  {period.status === 'PENDING' ? (
                    <>
                      <button className="link-button" type="button" onClick={() => setPaying(period)}>
                        确认扣款
                      </button>
                      <button className="link-button" type="button" onClick={() => skip(period)}>
                        跳过
                      </button>
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {detail.data?.periods.length === 0 ? <EmptyState title="没有期次" /> : null}
      </section>

      {paying ? (
        <PayForm
          period={paying}
          planName={plan.name}
          onClose={() => setPaying(null)}
          onSaved={reload}
        />
      ) : null}
    </>
  );
}

function PayForm({
  period,
  planName,
  onClose,
  onSaved,
}: {
  period: InstallmentPeriodView;
  planName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [paidOn, setPaidOn] = useState(period.dueDate > today() ? today() : period.dueDate);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      await api.payPeriod(period.id, paidOn);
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
      title={`确认扣款 · ${planName} 第 ${period.seq} 期`}
      subtitle="确认后会生成一条出项流水（分类：还款与手续费），并重算所在区间。"
      onClose={onClose}
      footer={
        <>
          <button className="button" type="button" onClick={onClose}>
            取消
          </button>
          <button className="button button--primary" type="button" onClick={submit} disabled={saving}>
            {saving ? '保存中…' : '确认扣款'}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="实际还款日" hint="按实际入账日期记录，用于对账">
          <input type="date" value={paidOn} max={today()} onChange={(event) => setPaidOn(event.target.value)} />
        </Field>
        <Field label="金额">
          <input value={`¥${money(period.amount)}`} readOnly />
        </Field>
        {error ? <p className="form-error form-grid__full">{error}</p> : null}
      </div>
    </Modal>
  );
}
