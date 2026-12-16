import { Link } from 'react-router-dom';
import { Button, Card, Descriptions, Space, Typography } from 'antd';
import { LogoutOutlined } from '@ant-design/icons';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import { appConfig } from '../config/env';
import { money } from '../utils/format';

export default function Profile() {
  const { pendingGap, logout } = useApp();

  return (
    <>
      <PageHeader title="我的" description="V1 第一轮只保留最小设置项，分类维护、提醒与数据导入导出在后续版本提供。" />

      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Card title="账号与安全">
          <Typography.Paragraph type="secondary">
            当前为单用户自用模式，登录密码由部署环境变量 <Typography.Text code>APP_AUTH_PASSWORD</Typography.Text> 配置；
            关闭鉴权（<Typography.Text code>APP_AUTH_ENABLED=false</Typography.Text>）时无需登录。
          </Typography.Paragraph>
          <Button icon={<LogoutOutlined />} onClick={logout}>
            退出登录
          </Button>
        </Card>

        <Card title="数据现状">
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label="待归因差额">
              {pendingGap.count} 笔 · ¥{money(pendingGap.totalAmount)}
            </Descriptions.Item>
            <Descriptions.Item label="API 基础地址">
              <Typography.Text code>{appConfig.apiBaseUrl}</Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label="收入计划">
              <Link to="/income-plans">去管理</Link>
            </Descriptions.Item>
          </Descriptions>
        </Card>

        <Card title="版本">
          <Typography.Paragraph type="secondary">
            设计书 V1.1 第一轮范围：核心对账闭环（账户 / 余额快照 / 流水 / 转账 / 区间对账与归因）+ 未来视图
            （时间轴 / 收入计划 / 分期 / 余额推演）。
          </Typography.Paragraph>
          <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
            分类为附录 D 预置分类，暂不提供维护界面；站内 / 邮件提醒暂未实现。
          </Typography.Paragraph>
        </Card>
      </Space>
    </>
  );
}
