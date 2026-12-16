import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import { Badge, EmptyState } from '../components/Field';
import InstallmentForm from '../components/forms/InstallmentForm';
import { useAsync } from '../hooks/useAsync';
import { COVERAGE_LABEL, money, shortDate } from '../utils/format';

export default function Installments() {
  const { refreshPending } = useApp();
  const [status, setStatus] = useState<'ACTIVE' | 'FINISHED' | ''>('ACTIVE');
  const [creating, setCreating] = useState(false);
  const plans = useAsync(() => api.installments(status || undefined), [status]);
  const upcoming = useAsync(() => api.upcoming(30), []);
  const accounts = useAsync(() => api.accounts('active'), []);

  const reload = () => {
    plans.refresh();
    upcoming.refresh();
    refreshPending();
  };

  const settle = async (id: number, name: string) => {
    if (!window.confirm(`提前结清「${name}」？剩余未扣期次将标记为已取消。`)) {
      return;
    }
    try {
      await api.settleInstallment(id);
      reload();
    } catch (reason) {
      window.alert(reason instanceof Error ? reason.message : '操作失败');
    }
  };

  const remove = async (id: number, name: string) => {
    if (!window.confirm(`删除「${name}」？已扣期次存在时不允许删除。`)) {
      return;
    }
    try {
      await api.deleteInstallment(id);
      reload();
    } catch (reason) {
      window.alert(reason instanceof Error ? reason.message : '删除失败');
    }
  };

  return (
    <>
      <PageHeader title="分期" description="未来扣款按计划生成期次；确认扣款后才生成出项流水并影响对账。" />

      <div className="stat-grid">
        <div className="stat stat--hero">
          <span>未来 30 天待扣</span>
          <strong>¥{money(upcoming.data?.totalAmount)}</strong>
          <small>{upcoming.data?.items.length ?? 0} 笔期次</small>
        </div>
        <div className="stat">
          <span>进行中计划</span>
          <strong>{(plans.data ?? []).filter((item) => item.status === 'ACTIVE').length}</strong>
        </div>
        <div className="stat">
          <span>本月待扣合计</span>
          <strong>¥{money(upcoming.data?.items.reduce((sum, item) => sum + Number(item.amount), 0))}</strong>
        </div>
      </div>

      <div className="toolbar">
        <button className="button button--primary" type="button" onClick={() => setCreating(true)}>
          新建分期
        </button>
        <div className="tabs tabs--inline">
          {[
            { key: 'ACTIVE', label: '进行中' },
            { key: 'FINISHED', label: '已结束' },
            { key: '', label: '全部' },
          ].map((item) => (
            <button
              key={item.key || 'all'}
              type="button"
              className={status === item.key ? 'tabs__item tabs__item--active' : 'tabs__item'}
              onClick={() => setStatus(item.key as 'ACTIVE' | 'FINISHED' | '')}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {plans.error ? <p className="form-error">{plans.error}</p> : null}

      {plans.data && plans.data.length === 0 ? (
        <EmptyState title="没有分期计划" description="新建一个分期，系统会按期数生成未来扣款日。" />
      ) : null}

      <div className="account-grid">
        {(plans.data ?? []).map((plan) => (
          <div className="account-card" key={plan.id}>
            <div className="account-card__head">
              <Link to={`/installments/${plan.id}`}>{plan.name}</Link>
              <Badge tone={plan.status === 'ACTIVE' ? 'info' : 'neutral'}>
                {plan.status === 'ACTIVE' ? '进行中' : '已结束'}
              </Badge>
            </div>
            <p className="amount">¥{money(plan.periodAmount)} × {plan.periods} 期</p>
            <p className="muted">
              已扣 {plan.paidCount}/{plan.periods} · 剩余 ¥{money(plan.remainingAmount)}
              {plan.feeAmount !== '0.00' ? ` · 手续费 ¥${money(plan.feeAmount)}` : ''}
            </p>
            <p className="muted">
              {plan.nextDueDate
                ? `下期 ${shortDate(plan.nextDueDate)} ¥${money(plan.nextAmount)}`
                : '无待扣期次'}
              {plan.nextDueDate ? (
                <Badge tone={plan.coverage === 'SHORT' ? 'danger' : plan.coverage === 'TIGHT' ? 'warn' : 'ok'}>
                  余额{COVERAGE_LABEL[plan.coverage ?? 'OK']}
                </Badge>
              ) : null}
            </p>
            <p className="muted">
              来源账户：{plan.accountName} · 每月 {plan.dueDay} 号
            </p>
            <div className="inline-actions">
              <Link className="button button--ghost" to={`/installments/${plan.id}`}>
                查看期次
              </Link>
              {plan.status === 'ACTIVE' ? (
                <button className="link-button" type="button" onClick={() => settle(plan.id, plan.name)}>
                  提前结清
                </button>
              ) : null}
              <button className="link-button" type="button" onClick={() => remove(plan.id, plan.name)}>
                删除
              </button>
            </div>
          </div>
        ))}
      </div>

      {creating ? (
        <InstallmentForm
          accounts={accounts.data ?? []}
          onClose={() => setCreating(false)}
          onSaved={() => reload()}
        />
      ) : null}
    </>
  );
}
