import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Spin,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { Dayjs } from 'dayjs';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import UpdateBalanceForm from '../components/forms/UpdateBalanceForm';
import TransactionForm from '../components/forms/TransactionForm';
import AttributionForm from '../components/forms/AttributionForm';
import { useAsync } from '../hooks/useAsync';
import {
  COVERAGE_LABEL,
  GAP_LABEL,
  INTERVAL_STATUS_LABEL,
  dateTime,
  intervalColor,
  money,
  parseDateTime,
  shortDate,
  signedMoney,
  toAmount,
  toServerTime,
} from '../utils/format';
import { amountRules } from '../utils/validation';
import type { IntervalView, SnapshotView, TransactionView } from '../api/types';

type Tab = 'recon' | 'snapshots' | 'transactions';

const GUTTER: [number, number] = [16, 16];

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
    setActionError('');
    try {
      await api.deleteSnapshot(snapshot.id);
      message.success('快照已删除，相邻区间已重算');
      reloadAll();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : '删除失败');
    }
  };

  const deleteTransaction = async (txId: number, transferGroupId: number | null) => {
    setActionError('');
    try {
      if (transferGroupId) {
        await api.deleteTransfer(transferGroupId);
      } else {
        await api.deleteTransaction(txId);
      }
      message.success('流水已删除，区间已重算');
      reloadAll();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : '删除失败');
    }
  };

  if (detail.error) {
    return <Alert type="error" showIcon message={detail.error} />;
  }
  if (!account) {
    return (
      <div className="page-loading">
        <Spin />
      </div>
    );
  }

  const liability = account.nature === 'LIABILITY';

  const snapshotColumns: ColumnsType<SnapshotView> = [
    {
      title: '时刻',
      dataIndex: 'snapshotAt',
      key: 'snapshotAt',
      render: (value: string, item) => (
        <Space size={4}>
          {dateTime(value)}
          {item.initial ? <Tag color="blue">期初</Tag> : null}
        </Space>
      ),
    },
    {
      title: '余额',
      dataIndex: 'balance',
      key: 'balance',
      align: 'right',
      render: (value: string) => (
        <Typography.Text type={value.startsWith('-') ? 'danger' : undefined}>¥{money(Math.abs(Number(value)))}</Typography.Text>
      ),
    },
    {
      title: '来源',
      dataIndex: 'source',
      key: 'source',
      render: (value: string) => (value === 'INITIAL' ? '初始' : '手动'),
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
      render: (_value, item) => (
        <Space size={4}>
          <Button type="link" size="small" onClick={() => setEditingSnapshot(item)}>
            修改
          </Button>
          <Popconfirm
            title="删除余额快照"
            description="删除后相邻两个区间会合并重算，确认删除？"
            okText="删除"
            okButtonProps={{ danger: true }}
            cancelText="取消"
            onConfirm={() => deleteSnapshot(item)}
          >
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const transactionColumns: ColumnsType<TransactionView> = [
    { title: '时刻', dataIndex: 'occurredAt', key: 'occurredAt', render: (value: string) => dateTime(value) },
    { title: '方向', dataIndex: 'direction', key: 'direction', render: (value: string) => (value === 'IN' ? '进项' : '出项') },
    {
      title: '分类',
      key: 'category',
      render: (_value, tx) => (
        <Space size={4} wrap>
          <span>{tx.categoryName ?? (tx.transferGroupId ? '转账' : '—')}</span>
          {tx.transferPeer ? <Typography.Text type="secondary">· 对手 {tx.transferPeer}</Typography.Text> : null}
          {tx.installmentLabel ? <Tag color="blue">{tx.installmentLabel}</Tag> : null}
        </Space>
      ),
    },
    {
      title: '金额',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right',
      render: (value: string, tx) => (
        <Typography.Text type={tx.direction === 'IN' ? 'success' : undefined}>{signedMoney(value, tx.direction)}</Typography.Text>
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
      render: (_value, tx) => (
        <Popconfirm
          title={tx.transferGroupId ? '删除整组转账' : '删除流水'}
          description={tx.transferGroupId ? '两条流水会一起删除，区间会自动重算。' : '删除后区间会自动重算，确认删除？'}
          okText="删除"
          okButtonProps={{ danger: true }}
          cancelText="取消"
          onConfirm={() => deleteTransaction(tx.id, tx.transferGroupId)}
        >
          <Button type="link" size="small" danger>
            删除
          </Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={account.name}
        description={`${account.typeLabel}${account.institution ? ` · ${account.institution}` : ''} · 起用 ${account.startDate}`}
      />

      <Row gutter={GUTTER} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} xl={6}>
          <Card className="stat-card stat-card--hero">
            <Statistic
              title={liability ? '当前欠款' : '当前余额'}
              value={Math.abs(Number(account.balance))}
              precision={2}
              prefix="¥"
              valueStyle={liability ? { color: '#d4380d' } : undefined}
            />
            <Typography.Text type="secondary">
              {account.lastSnapshotAt ? `快照于 ${dateTime(account.lastSnapshotAt)}` : '暂无快照'}
            </Typography.Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Card className="stat-card">
            <Statistic title="本月进项" value={Number(detail.data?.monthIn ?? 0)} precision={2} prefix="+" valueStyle={{ color: '#389e0d' }} />
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Card className="stat-card">
            <Statistic title="本月出项" value={Number(detail.data?.monthOut ?? 0)} precision={2} prefix="−" />
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Card className="stat-card">
            <Statistic
              title="未来 90 天最低"
              value={Number(projection.data?.minBalance ?? 0)}
              precision={2}
              prefix="¥"
              valueStyle={projection.data?.overdraftRisk ? { color: '#d4380d' } : undefined}
            />
            <Typography.Text type="secondary">
              {projection.data?.overdraftRisk ? `存在透支风险（${COVERAGE_LABEL.SHORT}）` : '无透支风险'}
            </Typography.Text>
          </Card>
        </Col>
      </Row>

      {projection.data?.overdraftRisk ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={`按当前收入计划与分期待扣推演，${projection.data.riskDate} 余额可能为负，最大缺口 ¥${money(projection.data.maxShortfall)}。`}
        />
      ) : null}

      <Space wrap style={{ marginBottom: 16 }}>
        <Button type="primary" onClick={() => setUpdating(true)}>
          更新余额
        </Button>
        <Button onClick={() => setRecording(true)}>记一笔 / 转账</Button>
        {account.status === 'ARCHIVED' ? <Tag>已归档</Tag> : null}
        <Link to="/accounts">返回账户列表</Link>
      </Space>

      {actionError ? (
        <Alert type="error" showIcon closable style={{ marginBottom: 16 }} message={actionError} onClose={() => setActionError('')} />
      ) : null}

      <Tabs
        activeKey={tab}
        onChange={(key) => setTab(key as Tab)}
        items={[
          {
            key: 'recon',
            label: '区间对账',
            children: (
              <Card
                extra={
                  <Select
                    size="small"
                    style={{ width: 120 }}
                    value={reconFilter}
                    onChange={setReconFilter}
                    options={[
                      { value: 'pending', label: '待处理' },
                      { value: 'all', label: '全部' },
                      { value: 'explained', label: '已归因' },
                      { value: 'ignored', label: '已忽略' },
                      { value: 'archived', label: '已归档' },
                    ]}
                  />
                }
                title="区间对账"
              >
                {intervals.data && intervals.data.length === 0 ? (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有区间，至少需要两条余额快照才能形成区间。" />
                ) : null}
                <Space direction="vertical" size={12} style={{ width: '100%' }}>
                  {(intervals.data ?? []).map((item) => (
                    <Card
                      key={item.id}
                      size="small"
                      type="inner"
                      title={
                        <Space size={6} wrap>
                          <span>
                            {shortDate(item.startAt)} {item.startAt.slice(11, 16)} → {shortDate(item.endAt)} {item.endAt.slice(11, 16)}
                          </span>
                          <Typography.Text type="secondary">· {item.transactionCount} 条流水</Typography.Text>
                        </Space>
                      }
                      extra={
                        <Space size={6}>
                          {item.gapAmount === '0.00' ? (
                            <Tag color="green">已平</Tag>
                          ) : (
                            <Tag color={intervalColor(item.status)}>
                              {GAP_LABEL[item.gapType]} {money(Math.abs(Number(item.gapAmount)))}
                            </Tag>
                          )}
                          <Typography.Text type="secondary">{INTERVAL_STATUS_LABEL[item.status]}</Typography.Text>
                        </Space>
                      }
                    >
                      <Descriptions size="small" column={{ xs: 1, sm: 2, md: 6 }} colon={false}>
                        <Descriptions.Item label="期初">{money(item.openingBalance)}</Descriptions.Item>
                        <Descriptions.Item label="+ 进">{money(item.flowIn)}</Descriptions.Item>
                        <Descriptions.Item label="− 出">{money(item.flowOut)}</Descriptions.Item>
                        <Descriptions.Item label="= 预期">{money(item.expectedBalance)}</Descriptions.Item>
                        <Descriptions.Item label="实际">{money(item.closingBalance)}</Descriptions.Item>
                        {item.gapAmount !== '0.00' ? (
                          <Descriptions.Item label="差额">
                            <Typography.Text type="warning">{money(item.gapAmount)}</Typography.Text>
                          </Descriptions.Item>
                        ) : null}
                      </Descriptions>

                      {item.attributions.length > 0 ? (
                        <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
                          归因：{item.attributions.map((attr) => `${attr.categoryName} ${money(attr.amount)}`).join('、')}
                        </Typography.Paragraph>
                      ) : null}

                      {item.gapAmount !== '0.00' && item.status !== 'ARCHIVED' ? (
                        <Space size={8}>
                          <Button size="small" onClick={() => setAttributing(item)}>
                            归因
                          </Button>
                          <Popconfirm
                            title={item.status === 'IGNORED' ? '恢复待处理' : '忽略此差额'}
                            description={
                              item.status === 'IGNORED'
                                ? '恢复后该区间重新计入待归因。'
                                : '忽略后该区间不再计入待归因，金额不变。'
                            }
                            okText="确认"
                            cancelText="取消"
                            onConfirm={() => ignore(item)}
                          >
                            <Button type="link" size="small">
                              {item.status === 'IGNORED' ? '恢复' : '忽略'}
                            </Button>
                          </Popconfirm>
                        </Space>
                      ) : null}
                    </Card>
                  ))}
                </Space>
              </Card>
            ),
          },
          {
            key: 'snapshots',
            label: '余额记录',
            children: (
              <Card title="余额记录" extra={<Typography.Text type="secondary">同日可多条，以最新一条为账户当前余额</Typography.Text>}>
                <Table
                  rowKey="id"
                  size="middle"
                  pagination={false}
                  columns={snapshotColumns}
                  dataSource={snapshots.data ?? []}
                  scroll={{ x: 720 }}
                  locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有余额记录" /> }}
                />
              </Card>
            ),
          },
          {
            key: 'transactions',
            label: '流水',
            children: (
              <Card title="流水" extra={<Typography.Text type="secondary">最近 100 条</Typography.Text>}>
                <Table
                  rowKey="id"
                  size="middle"
                  pagination={false}
                  columns={transactionColumns}
                  dataSource={transactions.data ?? []}
                  scroll={{ x: 860 }}
                  locale={{
                    emptyText: (
                      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有流水，用「记一笔」录入进项/出项，或做账户间转账。" />
                    ),
                  }}
                />
              </Card>
            ),
          },
        ]}
      />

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
        <SnapshotEditForm snapshot={editingSnapshot} onClose={() => setEditingSnapshot(null)} onSaved={reloadAll} />
      ) : null}
    </>
  );
}

interface SnapshotValues {
  balance: string;
  snapshotAt: Dayjs;
  remark?: string;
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
  const [form] = Form.useForm<SnapshotValues>();
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    let values: SnapshotValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      await api.updateSnapshot(snapshot.id, {
        balance: toAmount(values.balance),
        snapshotAt: toServerTime(values.snapshotAt.format('YYYY-MM-DDTHH:mm')),
        remark: values.remark || undefined,
      });
      message.success('快照已更新');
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
      title="修改余额快照"
      open
      onCancel={onClose}
      onOk={submit}
      okText="保存"
      cancelText="取消"
      confirmLoading={saving}
      width={520}
    >
      <p className="modal-hint">修改后相邻区间会自动重算，已归因的差额会转为归档。</p>
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          balance: snapshot.balance,
          snapshotAt: parseDateTime(snapshot.snapshotAt),
          remark: snapshot.remark ?? '',
        }}
      >
        <Form.Item label="余额（元）" name="balance" rules={amountRules()}>
          <InputNumber<string> stringMode style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="时刻" name="snapshotAt" rules={[{ required: true, message: '请选择时刻' }]}>
          <DatePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="备注" name="remark">
          <Input maxLength={50} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
