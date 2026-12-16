import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Alert, Button, Card, Col, DatePicker, Empty, Form, InputNumber, Modal, Popconfirm, Row, Space, Spin, Statistic, Table, Tag, Typography } from 'antd';
import { message } from '../utils/feedback';
import type { ColumnsType } from 'antd/es/table';
import type { Dayjs } from 'dayjs';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import { useAsync } from '../hooks/useAsync';
import { COVERAGE_LABEL, coverageColor, datePart, money, parseDay, shortDate, today } from '../utils/format';
import type { InstallmentPeriodView } from '../api/types';

const GUTTER: [number, number] = [16, 16];

const STATUS_TAG: Record<string, { color: string; label: string }> = {
  PAID: { color: 'green', label: '已扣' },
  SKIPPED: { color: 'default', label: '已跳过' },
  CANCELLED: { color: 'default', label: '已取消' },
  PENDING: { color: 'blue', label: '待扣' },
};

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
    try {
      await api.skipPeriod(period.id);
      message.success(`第 ${period.seq} 期已跳过`);
      reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作失败');
    }
  };

  const plan = detail.data?.plan;
  if (!plan) {
    return detail.error ? <Alert type="error" showIcon message={detail.error} /> : <div className="page-loading"><Spin /></div>;
  }

  const columns: ColumnsType<InstallmentPeriodView> = [
    { title: '期次', dataIndex: 'seq', key: 'seq' },
    {
      title: '应扣日',
      dataIndex: 'dueDate',
      key: 'dueDate',
      render: (value: string, period) => (
        <Space size={4}>
          {datePart(value)}
          {period.overdue ? <Tag color="orange">已到期</Tag> : null}
        </Space>
      ),
    },
    {
      title: '金额',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right',
      render: (value: string) => `¥${money(value)}`,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (value: string) => {
        const tag = STATUS_TAG[value] ?? { color: 'default', label: value };
        return <Tag color={tag.color}>{tag.label}</Tag>;
      },
    },
    {
      title: '余额充足性',
      dataIndex: 'coverage',
      key: 'coverage',
      render: (value: string | null) =>
        value ? <Tag color={coverageColor(value)}>{COVERAGE_LABEL[value]}</Tag> : <Typography.Text type="secondary">—</Typography.Text>,
    },
    { title: '实际还款', dataIndex: 'paidOn', key: 'paidOn', render: (value: string | null) => value ?? '—' },
    {
      title: '操作',
      key: 'action',
      align: 'right',
      render: (_value, period) =>
        period.status === 'PENDING' ? (
          <Space size={4}>
            <Button type="link" size="small" onClick={() => setPaying(period)}>
              确认扣款
            </Button>
            <Popconfirm
              title="跳过该期"
              description={`跳过第 ${period.seq} 期？该期将标记为已跳过，不再参与推演。`}
              okText="跳过"
              cancelText="取消"
              onConfirm={() => skip(period)}
            >
              <Button type="link" size="small">
                跳过
              </Button>
            </Popconfirm>
          </Space>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title={plan.name}
        description={`${plan.accountName} · 每月 ${plan.dueDay} 号扣款 · 共 ${plan.periods} 期`}
      />

      <Row gutter={GUTTER} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} xl={6}>
          <Card className="stat-card stat-card--hero">
            <Statistic title="每期金额" value={Number(plan.periodAmount)} precision={2} prefix="¥" />
            <Typography.Text type="secondary">
              总额 ¥{money(plan.totalAmount)} + 手续费 ¥{money(plan.feeAmount)}
            </Typography.Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Card className="stat-card">
            <Statistic title="已扣" value={`${plan.paidCount}/${plan.periods}`} />
            <Typography.Text type="secondary">¥{money(plan.paidAmount)}</Typography.Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Card className="stat-card">
            <Statistic title="剩余待扣" value={Number(plan.remainingAmount)} precision={2} prefix="¥" />
            <Typography.Text type="secondary">
              手续费{plan.feeMode === 'SHARE' ? '均摊到每期' : '一次性计入首期'}
            </Typography.Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Card className="stat-card">
            <Statistic title="下期" value={plan.nextDueDate ? shortDate(plan.nextDueDate) : '—'} />
            <Typography.Text type="secondary">
              {plan.nextAmount ? `¥${money(plan.nextAmount)}` : '无待扣'}
              {plan.coverage ? ` · 余额${COVERAGE_LABEL[plan.coverage]}` : ''}
            </Typography.Text>
          </Card>
        </Col>
      </Row>

      {detail.data?.projection?.overdraftRisk ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={`按该账户余额与未来收支推演，${detail.data.projection.riskDate} 可能透支，最大缺口 ¥${money(detail.data.projection.maxShortfall)}。`}
        />
      ) : null}

      {error ? <Alert type="error" showIcon closable style={{ marginBottom: 16 }} message={error} onClose={() => setError('')} /> : null}

      <Card title="期次" extra={<Link to="/installments">返回分期列表</Link>}>
        <Table
          rowKey="id"
          size="middle"
          pagination={false}
          columns={columns}
          dataSource={detail.data?.periods ?? []}
          scroll={{ x: 860 }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有期次" /> }}
        />
      </Card>

      {paying ? <PayForm period={paying} planName={plan.name} onClose={() => setPaying(null)} onSaved={reload} /> : null}
    </>
  );
}

interface PayValues {
  paidOn: Dayjs;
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
  const [form] = Form.useForm<PayValues>();
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    let values: PayValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      await api.payPeriod(period.id, values.paidOn.format('YYYY-MM-DD'));
      message.success('已确认扣款');
      onSaved();
      onClose();
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={`确认扣款 · ${planName} 第 ${period.seq} 期`}
      open
      onCancel={onClose}
      onOk={submit}
      okText="确认扣款"
      cancelText="取消"
      confirmLoading={saving}
      width={520}
    >
      <p className="modal-hint">确认后会生成一条出项流水（分类：还款与手续费），并重算所在区间。</p>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ paidOn: parseDay(period.dueDate > today() ? today() : period.dueDate) }}
      >
        <Form.Item label="实际还款日" name="paidOn" rules={[{ required: true, message: '请选择还款日' }]} extra="按实际入账日期记录，用于对账">
          <DatePicker
            format="YYYY-MM-DD"
            style={{ width: '100%' }}
            disabledDate={(current) => current && current.isAfter(parseDay(today()), 'day')}
          />
        </Form.Item>
        <Form.Item label="金额">
          <InputNumber<string> stringMode value={`${money(period.amount)}`} disabled style={{ width: '100%' }} prefix="¥" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
