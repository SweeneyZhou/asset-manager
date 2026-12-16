import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, Empty, Popconfirm, Segmented, Space, Spin, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined } from '@ant-design/icons';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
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

  const columns = (liability: boolean): ColumnsType<AccountView> => [
    {
      title: '账户',
      dataIndex: 'name',
      key: 'name',
      render: (_value, account) => (
        <Space size={4} wrap>
          <Link to={`/accounts/${account.id}`}>{account.name}</Link>
          {account.institution ? <Typography.Text type="secondary">· {account.institution}</Typography.Text> : null}
          {account.accountNoTail ? <Typography.Text type="secondary">{account.accountNoTail}</Typography.Text> : null}
        </Space>
      ),
    },
    { title: '类型', dataIndex: 'typeLabel', key: 'typeLabel' },
    {
      title: liability ? '欠款' : '余额',
      dataIndex: 'balance',
      key: 'balance',
      align: 'right',
      render: (value: string) => (
        <Typography.Text type={liability ? 'danger' : undefined}>¥{money(Math.abs(Number(value)))}</Typography.Text>
      ),
    },
    {
      title: '最近快照',
      dataIndex: 'lastSnapshotAt',
      key: 'lastSnapshotAt',
      render: (value: string | null) => (value ? `${shortDate(value)} ${value.slice(11, 16)}` : '—'),
    },
    {
      title: '待归因',
      dataIndex: 'pendingGapCount',
      key: 'pendingGapCount',
      render: (value: number) => (value > 0 ? <Tag color="orange">{value} 个区间</Tag> : <Typography.Text type="secondary">—</Typography.Text>),
    },
    {
      title: '操作',
      key: 'action',
      align: 'right',
      render: (_value, account) => (
        <Space size={4}>
          <Button type="link" size="small" onClick={() => setBalanceFor(account)}>
            更新余额
          </Button>
          <Popconfirm
            title={account.status === 'ARCHIVED' ? '恢复账户' : '归档账户'}
            description={
              account.status === 'ARCHIVED'
                ? `恢复「${account.name}」后重新参与统计与对账。`
                : `归档「${account.name}」后不再出现在启用的账户里，历史数据保留。`
            }
            okText="确认"
            cancelText="取消"
            onConfirm={() => toggleArchive(account)}
          >
            <Button type="link" size="small" danger={account.status !== 'ARCHIVED'}>
              {account.status === 'ARCHIVED' ? '恢复' : '归档'}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const assets = (data ?? []).filter((item) => item.nature === 'ASSET');
  const liabilities = (data ?? []).filter((item) => item.nature === 'LIABILITY');

  const renderGroup = (title: string, list: AccountView[], liability: boolean) => (
    <Card
      title={
        <Space size={6}>
          <span>{title}</span>
          <Typography.Text type="secondary">（{list.length}）</Typography.Text>
        </Space>
      }
      extra={liability ? <Typography.Text type="secondary">按欠款正数显示，余额以负数存储</Typography.Text> : null}
      style={{ marginBottom: 16 }}
    >
      <Table
        rowKey="id"
        size="middle"
        pagination={false}
        columns={columns(liability)}
        dataSource={list}
        scroll={{ x: 720 }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={`暂无${title}`} /> }}
      />
    </Card>
  );

  return (
    <>
      <PageHeader title="账户" description="资产账户与负债账户分开管理；负债按欠款正数录入，系统以负数余额参与对账。" />

      <Space wrap style={{ marginBottom: 16 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
          新增账户
        </Button>
        <Button icon={<PlusOutlined />} onClick={() => setRecording(true)}>
          记一笔
        </Button>
        <Segmented
          value={status}
          onChange={(value) => setStatus(value as 'active' | 'archived')}
          options={[
            { value: 'active', label: '启用中' },
            { value: 'archived', label: '已归档' },
          ]}
        />
      </Space>

      {actionError ? <Alert type="error" showIcon closable style={{ marginBottom: 16 }} message={actionError} onClose={() => setActionError('')} /> : null}
      {error ? <Alert type="error" showIcon style={{ marginBottom: 16 }} message={error} /> : null}
      {loading && !data ? (
        <div className="page-loading">
          <Spin />
        </div>
      ) : null}

      {data && data.length === 0 ? (
        <Card>
          <Empty description="没有账户，先创建一个银行卡、余额宝或现金账户。" />
        </Card>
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
