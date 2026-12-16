import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, Col, Empty, Popconfirm, Row, Segmented, Space, Spin, Statistic, Tag, Typography } from 'antd';
import { message } from '../utils/feedback';
import { PlusOutlined } from '@ant-design/icons';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import InstallmentForm from '../components/forms/InstallmentForm';
import { useAsync } from '../hooks/useAsync';
import { COVERAGE_LABEL, coverageColor, money, shortDate } from '../utils/format';

const GUTTER: [number, number] = [16, 16];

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

  const settle = async (id: number) => {
    try {
      await api.settleInstallment(id);
      message.success('已提前结清');
      reload();
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : '操作失败');
    }
  };

  const remove = async (id: number) => {
    try {
      await api.deleteInstallment(id);
      message.success('分期计划已删除');
      reload();
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : '删除失败');
    }
  };

  return (
    <>
      <PageHeader title="分期" description="未来扣款按计划生成期次；确认扣款后才生成出项流水并影响对账。" />

      <Row gutter={GUTTER} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} xl={8}>
          <Card className="stat-card stat-card--hero">
            <Statistic title="未来 30 天待扣" value={Number(upcoming.data?.totalAmount ?? 0)} precision={2} prefix="¥" />
            <Typography.Text type="secondary">{upcoming.data?.items.length ?? 0} 笔期次</Typography.Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={8}>
          <Card className="stat-card">
            <Statistic title="进行中计划" value={(plans.data ?? []).filter((item) => item.status === 'ACTIVE').length} />
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={8}>
          <Card className="stat-card">
            <Statistic
              title="近 30 天待扣合计"
              value={(upcoming.data?.items ?? []).reduce((sum, item) => sum + Number(item.amount), 0)}
              precision={2}
              prefix="¥"
            />
          </Card>
        </Col>
      </Row>

      <Space wrap style={{ marginBottom: 16 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
          新建分期
        </Button>
        <Segmented
          value={status}
          onChange={(value) => setStatus(value as 'ACTIVE' | 'FINISHED' | '')}
          options={[
            { value: 'ACTIVE', label: '进行中' },
            { value: 'FINISHED', label: '已结束' },
            { value: '', label: '全部' },
          ]}
        />
      </Space>

      {plans.error ? <Alert type="error" showIcon style={{ marginBottom: 16 }} message={plans.error} /> : null}
      {plans.loading && !plans.data ? (
        <div className="page-loading">
          <Spin />
        </div>
      ) : null}

      {plans.data && plans.data.length === 0 ? (
        <Card>
          <Empty description="没有分期计划，新建一个分期，系统会按期数生成未来扣款日。" />
        </Card>
      ) : null}

      <Row gutter={GUTTER}>
        {(plans.data ?? []).map((plan) => (
          <Col xs={24} md={12} xl={8} key={plan.id}>
            <Card
              className="plan-card"
              title={<Link to={`/installments/${plan.id}`}>{plan.name}</Link>}
              extra={<Tag color={plan.status === 'ACTIVE' ? 'blue' : 'default'}>{plan.status === 'ACTIVE' ? '进行中' : '已结束'}</Tag>}
              actions={[
                <Link key="detail" to={`/installments/${plan.id}`}>
                  查看期次
                </Link>,
                plan.status === 'ACTIVE' ? (
                  <Popconfirm
                    key="settle"
                    title="提前结清"
                    description="剩余未扣期次将标记为已取消，确认结清？"
                    okText="结清"
                    cancelText="取消"
                    onConfirm={() => settle(plan.id)}
                  >
                    <Button type="link" size="small">
                      提前结清
                    </Button>
                  </Popconfirm>
                ) : null,
                <Popconfirm
                  key="delete"
                  title="删除分期计划"
                  description="已扣期次存在时不允许删除，确认删除？"
                  okText="删除"
                  okButtonProps={{ danger: true }}
                  cancelText="取消"
                  onConfirm={() => remove(plan.id)}
                >
                  <Button type="link" size="small" danger>
                    删除
                  </Button>
                </Popconfirm>,
              ]}
            >
              <Statistic value={Number(plan.periodAmount)} precision={2} prefix="¥" suffix={`× ${plan.periods} 期`} />
              <Typography.Paragraph type="secondary" style={{ marginBottom: 8, marginTop: 8 }}>
                已扣 {plan.paidCount}/{plan.periods} · 剩余 ¥{money(plan.remainingAmount)}
                {plan.feeAmount !== '0.00' ? ` · 手续费 ¥${money(plan.feeAmount)}` : ''}
              </Typography.Paragraph>
              <Space size={6} wrap style={{ marginBottom: 8 }}>
                <Typography.Text type="secondary">
                  {plan.nextDueDate ? `下期 ${shortDate(plan.nextDueDate)} ¥${money(plan.nextAmount)}` : '无待扣期次'}
                </Typography.Text>
                {plan.nextDueDate ? (
                  <Tag color={coverageColor(plan.coverage)}>余额{COVERAGE_LABEL[plan.coverage ?? 'OK']}</Tag>
                ) : null}
              </Space>
              <Typography.Text type="secondary" className="card-meta">
                来源账户：{plan.accountName} · 每月 {plan.dueDay} 号
              </Typography.Text>
            </Card>
          </Col>
        ))}
      </Row>

      {creating ? (
        <InstallmentForm accounts={accounts.data ?? []} onClose={() => setCreating(false)} onSaved={() => reload()} />
      ) : null}
    </>
  );
}
