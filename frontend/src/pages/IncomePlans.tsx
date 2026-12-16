import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert, Button, Card, Empty, Popconfirm, Space, Spin, Table, Tag, Typography } from 'antd';
import { message } from '../utils/feedback';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined } from '@ant-design/icons';
import { api } from '../api/client';
import { PageHeader } from '../components/PageShell';
import IncomePlanForm from '../components/forms/IncomePlanForm';
import IncomeRecordForm from '../components/forms/IncomeRecordForm';
import IncomeConfirmForm from '../components/forms/IncomeConfirmForm';
import TransactionForm from '../components/forms/TransactionForm';
import { useAsync } from '../hooks/useAsync';
import { money, today } from '../utils/format';
import type {
  AccountView,
  IncomePeriodView,
  IncomePlanDetail,
  IncomeRecordView,
} from '../api/types';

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
      message.success('已再生成 12 个月期次');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '滚动生成失败');
    }
  };

  const remove = async (id: number) => {
    setError('');
    try {
      await api.deleteIncomePlan(id);
      if (expanded === id) {
        setExpanded(null);
      }
      plans.refresh();
      message.success('收入计划已删除');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '删除失败');
    }
  };

  const removeRecord = async (record: IncomeRecordView) => {
    setError('');
    try {
      await api.deleteIncomeRecord(record.id);
      reload();
      message.success('收入记录已删除');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '删除失败');
    }
  };

  const periodColumns: ColumnsType<IncomePeriodView> = [
    { title: '工资日', dataIndex: 'periodDate', key: 'periodDate' },
    {
      title: '计划金额',
      dataIndex: 'plannedAmount',
      key: 'plannedAmount',
      align: 'right',
      render: (value: string) => `¥${money(value)}`,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (value: string, period) =>
        value === 'RECEIVED' ? (
          <Tag color="green">已到账</Tag>
        ) : period.confirmable ? (
          <Tag color="orange">待确认</Tag>
        ) : (
          <Tag color="blue">未到工资日</Tag>
        ),
    },
    {
      title: '实际到账',
      key: 'actual',
      render: (_value, period) => (period.actualDate ? `${period.actualDate} ¥${money(period.actualAmount)}` : '—'),
    },
    {
      title: '操作',
      key: 'action',
      align: 'right',
      render: (_value, period) =>
        period.confirmable ? (
          <Button type="link" size="small" onClick={() => setConfirming(period)}>
            确认到账
          </Button>
        ) : (
          <Typography.Text type="secondary">
            {period.status === 'PLANNED' ? `${period.periodDate} 起可确认` : ''}
          </Typography.Text>
        ),
    },
  ];

  const recordColumns: ColumnsType<IncomeRecordView> = [
    {
      title: '到账日',
      key: 'date',
      render: (_value, record) => record.actualDate ?? record.expectedDate,
    },
    {
      title: '金额',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right',
      render: (value: string) => <Typography.Text type="success">+{money(value)}</Typography.Text>,
    },
    { title: '分类', dataIndex: 'categoryName', key: 'categoryName' },
    { title: '账户', dataIndex: 'accountName', key: 'accountName' },
    {
      title: '状态',
      key: 'status',
      render: (_value, record) =>
        record.status === 'RECEIVED' ? (
          <Tag color="green">已到账</Tag>
        ) : record.expectedDate <= today() ? (
          <Tag color="orange">待确认</Tag>
        ) : (
          <Tag color="blue">预计</Tag>
        ),
    },
    {
      title: '备注',
      dataIndex: 'remark',
      key: 'remark',
      render: (value: string | null) => <Typography.Text type="secondary">{value ?? '—'}</Typography.Text>,
    },
    {
      title: '操作',
      key: 'action',
      align: 'right',
      render: (_value, record) => (
        <Space size={4}>
          {record.status === 'PLANNED' && record.expectedDate <= today() ? (
            <Button type="link" size="small" onClick={() => setConfirmingRecord(record)}>
              确认到账
            </Button>
          ) : null}
          <Popconfirm
            title="删除这笔收入"
            description="已入账的会同时删除对应流水，确认删除？"
            okText="删除"
            okButtonProps={{ danger: true }}
            cancelText="取消"
            onConfirm={() => removeRecord(record)}
          >
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="收入"
        description="工资计划从起始月份起自动生成未来期次（至少 12 个月）；历史收入用「记一笔收入」录入，分类选「工资收入」。"
      />

      <Space wrap style={{ marginBottom: 16 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
          新增工资计划
        </Button>
        <Button icon={<PlusOutlined />} onClick={() => setOneOff(true)}>
          记一笔单笔收入
        </Button>
        <Button onClick={() => setRecording(true)}>记一笔收入（含工资）</Button>
      </Space>

      {error ? <Alert type="error" showIcon closable style={{ marginBottom: 16 }} message={error} onClose={() => setError('')} /> : null}
      {plans.error ? <Alert type="error" showIcon style={{ marginBottom: 16 }} message={plans.error} /> : null}

      {plans.loading && !plans.data ? (
        <div className="page-loading">
          <Spin />
        </div>
      ) : null}

      {plans.data && plans.data.length === 0 ? (
        <Card style={{ marginBottom: 16 }}>
          <Empty description="没有工资计划，例如「每月 28 日工资 2800」，从起始月份起自动生成未来期次。" />
        </Card>
      ) : null}

      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {(plans.data ?? []).map((plan) => (
          <Card
            key={plan.id}
            title={plan.name}
            extra={
              <Space size={8} wrap>
                {plan.nextDate ? (
                  <Tag color="blue">
                    下次 {plan.nextDate} ¥{money(plan.nextAmount)}
                  </Tag>
                ) : (
                  <Tag>无待确认</Tag>
                )}
                <Button type="link" size="small" onClick={() => setExpanded(expanded === plan.id ? null : plan.id)}>
                  {expanded === plan.id ? '收起' : '查看期次'}
                </Button>
                <Button type="link" size="small" onClick={() => extend(plan.id)}>
                  再往后 12 个月
                </Button>
                <Popconfirm
                  title="删除收入计划"
                  description="已有到账记录的计划不可删除，确认删除？"
                  okText="删除"
                  okButtonProps={{ danger: true }}
                  cancelText="取消"
                  onConfirm={() => remove(plan.id)}
                >
                  <Button type="link" size="small" danger>
                    删除
                  </Button>
                </Popconfirm>
              </Space>
            }
          >
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
              {plan.accountName} · 每月 {plan.periodDay} 日 · ¥{money(plan.amount)} · 起始月份 {plan.startMonth.slice(0, 7)} · 已到账{' '}
              {plan.receivedCount}/{plan.totalCount}
              {plan.lastPeriodDate ? ` · 已生成至 ${plan.lastPeriodDate}` : ''}
            </Typography.Paragraph>

            {expanded === plan.id && detail && detail.plan.id === plan.id ? (
              <Table
                rowKey="id"
                size="small"
                style={{ marginTop: 12 }}
                pagination={false}
                columns={periodColumns}
                dataSource={detail.periods}
                scroll={{ x: 720 }}
              />
            ) : null}
          </Card>
        ))}
      </Space>

      <Card
        title="单笔收入"
        extra={<Typography.Text type="secondary">非工资收入：过去 / 今天直接入账，未来只记预计到账日</Typography.Text>}
        style={{ marginTop: 16 }}
      >
        <Table
          rowKey="id"
          size="middle"
          pagination={false}
          columns={recordColumns}
          dataSource={records.data ?? []}
          scroll={{ x: 900 }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有单笔收入记录" /> }}
        />
      </Card>

      <Typography.Paragraph type="secondary" style={{ marginTop: 12 }}>
        历史工资收入（起始月份之前）不在这里生成，请用
        <Link to="/accounts"> 账户 · 记一笔 </Link>
        选择「工资收入」分类录入。
      </Typography.Paragraph>

      {creating ? (
        <IncomePlanForm accounts={(accounts.data ?? []) as AccountView[]} onClose={() => setCreating(false)} onSaved={() => reload()} />
      ) : null}
      {oneOff ? (
        <IncomeRecordForm accounts={(accounts.data ?? []) as AccountView[]} onClose={() => setOneOff(false)} onSaved={() => reload()} />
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
