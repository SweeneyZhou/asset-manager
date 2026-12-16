import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, Col, Empty, List, Row, Space, Spin, Statistic, Tag, Typography } from 'antd';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import AccountForm from '../components/forms/AccountForm';
import TransactionForm from '../components/forms/TransactionForm';
import UpdateBalanceForm from '../components/forms/UpdateBalanceForm';
import { useAsync } from '../hooks/useAsync';
import { COVERAGE_LABEL, GAP_LABEL, amountNumber, coverageColor, datePart, money, shortDate, signedMoney, weekday } from '../utils/format';
import type { AccountView } from '../api/types';

const CARD_GUTTER: [number, number] = [16, 16];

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
    return (
      <div className="page-loading">
        <Spin tip="加载中…">
          <div className="page-loading__holder" />
        </Spin>
      </div>
    );
  }
  if (error) {
    return <Alert type="error" showIcon message={error} action={<Button size="small" onClick={refresh}>重试</Button>} />;
  }
  if (!data) {
    return null;
  }

  return (
    <>
      <PageHeader title="总览" description="净资产 = 资产账户余额之和 − 负债账户欠款。" />

      {data.overdraftRisk ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={`按已登记的收入计划与分期推演，${data.overdraftDate} 前后可能出现透支，最大缺口 ¥${money(data.overdraftAmount)}。`}
          action={
            <Link to="/timeline">
              <Button size="small" danger>
                去时间轴查看
              </Button>
            </Link>
          }
        />
      ) : null}

      <Row gutter={CARD_GUTTER}>
        <Col xs={24} sm={12} xl={6}>
          <Card className="stat-card stat-card--hero">
            <Statistic title="净资产" value={amountNumber(data.netWorth)} precision={2} prefix="¥" />
            <Typography.Text type="secondary">{data.accountCount} 个启用账户</Typography.Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Card className="stat-card">
            <Statistic title="资产合计" value={amountNumber(data.totalAssets)} precision={2} prefix="¥" />
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Card className="stat-card">
            <Statistic
              title="负债合计"
              value={amountNumber(data.totalLiabilities)}
              precision={2}
              prefix="¥"
              valueStyle={{ color: '#d4380d' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Link to="/timeline">
            <Card className="stat-card stat-card--link" hoverable>
              <Statistic title="待归因差额" value={data.pendingGap.count} suffix="笔" />
              <Typography.Text type="secondary">合计 ¥{money(data.pendingGap.totalAmount)}</Typography.Text>
            </Card>
          </Link>
        </Col>
      </Row>

      {data.oldestSnapshotAt ? (
        <Typography.Paragraph type="secondary" style={{ marginTop: 12 }}>
          最早的余额记录：{datePart(data.oldestSnapshotAt)}（{data.oldestSnapshotAccount}）· 更早的流水无法对账
        </Typography.Paragraph>
      ) : null}

      <Space wrap style={{ marginBottom: 16 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setRecording(true)}>
          记一笔
        </Button>
        <Button icon={<PlusOutlined />} onClick={() => setCreating(true)}>
          新增账户
        </Button>
        <Button icon={<ReloadOutlined />} onClick={reload}>
          刷新
        </Button>
      </Space>

      <Card
        title="账户"
        extra={<Link to="/accounts">管理账户</Link>}
        style={{ marginBottom: 16 }}
      >
        {data.accounts.length === 0 ? (
          <Empty description="还没有账户，先建一个银行卡或现金账户，录入余额就能开始对账。" />
        ) : (
          <Row gutter={CARD_GUTTER}>
            {data.accounts.slice(0, 6).map((account) => (
              <Col xs={24} sm={12} xl={8} key={account.id}>
                <Card
                  size="small"
                  className="account-card"
                  title={<Link to={`/accounts/${account.id}`}>{account.name}</Link>}
                  extra={<Tag color={account.nature === 'LIABILITY' ? 'orange' : 'blue'}>{account.typeLabel}</Tag>}
                  actions={[
                    <Button key="balance" type="link" size="small" onClick={() => setBalanceFor(account)}>
                      更新余额
                    </Button>,
                  ]}
                >
                  <Statistic
                    value={Math.abs(Number(account.balance))}
                    precision={2}
                    prefix={account.nature === 'LIABILITY' ? '欠款 ¥' : '¥'}
                    valueStyle={account.nature === 'LIABILITY' ? { color: '#d4380d' } : undefined}
                  />
                  <Typography.Text type="secondary" className="card-meta">
                    {account.lastSnapshotAt
                      ? `更新于 ${shortDate(account.lastSnapshotAt)} ${account.lastSnapshotAt.slice(11, 16)}`
                      : '暂无快照'}
                    {account.pendingGapCount > 0 ? ` · ${account.pendingGapCount} 个区间待归因` : ''}
                  </Typography.Text>
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </Card>

      <Row gutter={CARD_GUTTER}>
        <Col xs={24} lg={12}>
          <Card title="未来 7 天待扣" extra={<Link to="/installments">分期管理</Link>} style={{ height: '100%' }}>
            {data.upcoming.items.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="未来 7 天没有分期待扣。" />
            ) : (
              <>
                <Typography.Text type="secondary">合计 ¥{money(data.upcoming.totalAmount)}</Typography.Text>
                <List
                  size="small"
                  dataSource={data.upcoming.items}
                  renderItem={(item) => (
                    <List.Item
                      extra={
                        <Tag color={coverageColor(item.coverage)}>{COVERAGE_LABEL[item.coverage ?? 'OK']}</Tag>
                      }
                    >
                      <List.Item.Meta
                        title={
                          <span>
                            {shortDate(item.dueDate)}
                            <Typography.Text type="secondary"> {weekday(item.dueDate)}</Typography.Text>
                          </span>
                        }
                        description={`${item.accountName} · ¥${money(item.amount)}`}
                      />
                    </List.Item>
                  )}
                />
              </>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="最近动态" extra={<Link to="/timeline">全部</Link>} style={{ height: '100%' }}>
            {data.recent.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有记录。" />
            ) : (
              <List
                size="small"
                dataSource={data.recent}
                rowKey={(entry) => `${entry.type}-${entry.reconciliationId ?? entry.at ?? entry.accountId}`}
                renderItem={(entry) => (
                  <List.Item
                    extra={
                      <Typography.Text type={entry.direction === 'IN' ? 'success' : undefined}>
                        {entry.type === 'SNAPSHOT' ? `¥${money(entry.balance)}` : signedMoney(entry.amount, entry.direction)}
                      </Typography.Text>
                    }
                  >
                    <List.Item.Meta
                      title={
                        <span>
                          {shortDate(entry.date)}
                          <Typography.Text type="secondary"> {entry.accountName}</Typography.Text>
                        </span>
                      }
                      description={entry.type === 'GAP' ? GAP_LABEL[entry.gapType ?? 'FLAT'] : entry.title}
                    />
                  </List.Item>
                )}
              />
            )}
          </Card>
        </Col>
      </Row>

      {creating ? <AccountForm onClose={() => setCreating(false)} onSaved={reload} /> : null}
      {recording ? (
        <TransactionForm accounts={data.accounts} onClose={() => setRecording(false)} onSaved={reload} />
      ) : null}
      {balanceFor ? (
        <UpdateBalanceForm account={balanceFor} onClose={() => setBalanceFor(null)} onSaved={reload} />
      ) : null}
    </>
  );
}
