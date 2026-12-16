import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Empty,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Spin,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import AttributionForm from '../components/forms/AttributionForm';
import IncomeConfirmForm from '../components/forms/IncomeConfirmForm';
import { useAsync } from '../hooks/useAsync';
import {
  COVERAGE_LABEL,
  GAP_LABEL,
  addDays,
  coverageColor,
  money,
  signedMoney,
  timePart,
  today,
  weekday,
} from '../utils/format';
import type { IntervalView, TimelineEntry } from '../api/types';

type Granularity = 'DAY' | 'MONTH' | 'YEAR';
type WindowKey = '7' | '30' | '90' | 'year';

const WINDOWS: { value: WindowKey; label: string }[] = [
  { value: '7', label: '近 7 天' },
  { value: '30', label: '近 30 天' },
  { value: '90', label: '近 90 天' },
  { value: 'year', label: '本年' },
];

const GRANULARITIES: { value: Granularity; label: string }[] = [
  { value: 'DAY', label: '按日' },
  { value: 'MONTH', label: '按月' },
  { value: 'YEAR', label: '按年' },
];

const ENTRY_COLOR: Record<string, string> = {
  GAP: 'orange',
  INSTALLMENT_DUE: 'blue',
  INSTALLMENT_OVERDUE: 'red',
  INCOME_PLANNED: 'green',
  INCOME_PENDING: 'green',
  INCOME_ONEOFF: 'green',
  SNAPSHOT: 'gray',
};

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

export default function TimelinePage() {
  const { refreshPending } = useApp();
  const [windowKey, setWindowKey] = useState<WindowKey>('30');
  const [granularity, setGranularity] = useState<Granularity>('DAY');
  const [accountId, setAccountId] = useState<string | undefined>(undefined);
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

  const payNow = async (entry: TimelineEntry) => {
    if (!entry.installmentPeriodId) {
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
        <Card
          key={key}
          size="small"
          className="day-group"
          title={groupLabel(key, granularity)}
          extra={
            <Typography.Text type="secondary">
              {income > 0 ? `进 +${money(income)} ` : ''}
              {expense > 0 ? `出 −${money(expense)}` : ''}
            </Typography.Text>
          }
        >
          <Timeline
            items={list.map((entry) => ({
              color: ENTRY_COLOR[entry.type] ?? 'blue',
              children: (
                <div className="entry">
                  <div className="entry__head">
                    <Space size={6} wrap>
                      <Typography.Text type="secondary" className="entry__time">
                        {granularity === 'DAY' ? timePart(entry.at) : entry.date.slice(5)}
                      </Typography.Text>
                      <Typography.Text strong>{entry.title}</Typography.Text>
                      {entry.type === 'GAP' && entry.gapType ? (
                        <Tag color={entry.status === '已归因' ? 'green' : entry.status === '已忽略' ? 'default' : 'orange'}>
                          {GAP_LABEL[entry.gapType]}
                          {entry.pendingConfirm ? ' · 待归因' : ''}
                        </Tag>
                      ) : null}
                      {entry.type === 'INSTALLMENT_DUE' || entry.type === 'INSTALLMENT_OVERDUE' ? (
                        <Tag color={coverageColor(entry.coverage)}>余额 {COVERAGE_LABEL[entry.coverage ?? 'OK']}</Tag>
                      ) : null}
                      {entry.type === 'INCOME_PLANNED' || entry.type === 'INCOME_PENDING' || entry.type === 'INCOME_ONEOFF' ? (
                        <Tag color="blue">计划</Tag>
                      ) : null}
                    </Space>
                  </div>
                  <div className="entry__meta">
                    <Link to={`/accounts/${entry.accountId}`}>{entry.accountName}</Link>
                    {entry.subtitle ? <Typography.Text type="secondary"> · {entry.subtitle}</Typography.Text> : null}
                    {entry.categoryName && entry.type === 'GAP' ? (
                      <Typography.Text type="secondary"> · {entry.categoryName}</Typography.Text>
                    ) : null}
                  </div>
                  <div className="entry__amount">
                    {entry.type === 'SNAPSHOT' ? (
                      <Typography.Text type="secondary">余额 ¥{money(entry.balance)}</Typography.Text>
                    ) : (
                      <Typography.Text type={entry.direction === 'IN' ? 'success' : undefined}>
                        {signedMoney(entry.amount, entry.direction)}
                      </Typography.Text>
                    )}
                  </div>
                  <div className="entry__actions">
                    {entry.type === 'GAP' && entry.reconciliationId ? (
                      <Button type="link" size="small" onClick={() => openAttribution(entry)}>
                        {entry.pendingConfirm ? '归因' : '查看'}
                      </Button>
                    ) : null}
                    {(entry.type === 'INSTALLMENT_DUE' || entry.type === 'INSTALLMENT_OVERDUE') && entry.installmentPeriodId ? (
                      <Popconfirm
                        title="确认扣款"
                        description={`确认「${entry.title}」已于今天扣款？将生成一条出项流水。`}
                        okText="确认扣款"
                        cancelText="取消"
                        onConfirm={() => payNow(entry)}
                      >
                        <Button type="link" size="small">
                          确认扣款
                        </Button>
                      </Popconfirm>
                    ) : null}
                    {(entry.type === 'INCOME_PLANNED' || entry.type === 'INCOME_PENDING' || entry.type === 'INCOME_ONEOFF') &&
                    entry.incomePlanPeriodId ? (
                      entry.pendingConfirm ? (
                        <Button type="link" size="small" onClick={() => setConfirmingIncome(entry)}>
                          确认到账
                        </Button>
                      ) : (
                        <Typography.Text type="secondary">到期后可确认</Typography.Text>
                      )
                    ) : null}
                  </div>
                </div>
              ),
            }))}
          />
        </Card>
      );
    });
  };

  return (
    <>
      <PageHeader title="时间轴" description="过去看流水与差额，未来看分期待扣与收入计划；窗口改变不会改变任何金额。" />

      <Card size="small" style={{ marginBottom: 16 }}>
        <Space wrap size={12}>
          <Segmented value={windowKey} onChange={(value) => setWindowKey(value as WindowKey)} options={WINDOWS} />
          <Segmented value={granularity} onChange={(value) => setGranularity(value as Granularity)} options={GRANULARITIES} />
          <Select
            allowClear
            placeholder="全部账户"
            style={{ width: 180 }}
            value={accountId}
            onChange={(value) => setAccountId(value)}
            options={(accounts.data ?? []).map((item) => ({ value: String(item.id), label: item.name }))}
          />
          <Checkbox checked={pendingOnly} onChange={(event) => setPendingOnly(event.target.checked)}>
            只看待归因
          </Checkbox>
        </Space>
      </Card>

      {data?.projection.overdraftRisk ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={`推演提示：${data.projection.accountName} 在 ${data.projection.riskDate} 前后可能透支，最大缺口 ¥${money(data.projection.maxShortfall)}。`}
        />
      ) : null}

      {data ? (
        <Card size="small" style={{ marginBottom: 16 }}>
          <Descriptions size="small" column={{ xs: 1, sm: 2, md: 4, xl: 6 }} colon={false}>
            <Descriptions.Item label="区间">{`${data.from} ~ ${data.to}`}</Descriptions.Item>
            <Descriptions.Item label="过去进项">+{money(data.pastInTotal)}</Descriptions.Item>
            <Descriptions.Item label="过去出项">−{money(data.pastOutTotal)}</Descriptions.Item>
            <Descriptions.Item label="未来待扣">−{money(data.futureDueTotal)}</Descriptions.Item>
            <Descriptions.Item label="未来收入">+{money(data.futureIncomeTotal)}</Descriptions.Item>
            <Descriptions.Item label="收入计划">
              <Link to="/income-plans">去查看</Link>
            </Descriptions.Item>
          </Descriptions>
        </Card>
      ) : null}

      {actionError ? <Alert type="error" showIcon style={{ marginBottom: 16 }} message={actionError} closable onClose={() => setActionError('')} /> : null}
      {timeline.error ? <Alert type="error" showIcon style={{ marginBottom: 16 }} message={timeline.error} /> : null}
      {timeline.loading && !data ? (
        <div className="page-loading">
          <Spin />
        </div>
      ) : null}

      {data ? (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Card
            title="未来"
            extra={<Typography.Text type="secondary">待扣与预计收入，未确认前不写入余额</Typography.Text>}
          >
            {data.future.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="未来没有排期，可以在「分期」或「收入计划」里登记未来收支。" />
            ) : (
              <Space direction="vertical" size={12} style={{ width: '100%' }}>
                {renderGroups(data.future)}
              </Space>
            )}
          </Card>

          <Card
            title="过去"
            extra={
              <Typography.Text type="secondary">
                待归因 {data.pendingGap.count} 笔 · ¥{money(data.pendingGap.totalAmount)}
              </Typography.Text>
            }
          >
            {data.past.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="这段时间没有记录，换个窗口，或去账户里更新余额、记一笔。" />
            ) : (
              <Space direction="vertical" size={12} style={{ width: '100%' }}>
                {renderGroups(data.past)}
              </Space>
            )}
          </Card>
        </Space>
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
