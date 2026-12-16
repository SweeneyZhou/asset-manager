import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button, Layout, Menu, Tag, Typography } from 'antd';
import type { MenuProps } from 'antd';
import {
  CreditCardOutlined,
  DashboardOutlined,
  FieldTimeOutlined,
  LogoutOutlined,
  UserOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import type { ReactNode } from 'react';
import { appConfig } from '../config/env';
import { navItems } from '../navigation';
import { useApp } from '../AppContext';
import { money } from '../utils/format';

const { Sider, Content } = Layout;

const ICONS: Record<string, ReactNode> = {
  '/': <DashboardOutlined />,
  '/timeline': <FieldTimeOutlined />,
  '/accounts': <WalletOutlined />,
  '/installments': <CreditCardOutlined />,
  '/profile': <UserOutlined />,
};

export default function AppLayout() {
  const { pendingGap, logout } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  const selected = navItems.find((item) => item.path !== '/' && location.pathname.startsWith(item.path))?.path ?? '/';

  const items: MenuProps['items'] = navItems.map((item) => ({
    key: item.path,
    icon: ICONS[item.path],
    label:
      item.path === '/timeline' && pendingGap.count > 0 ? (
        <span className="nav-label">
          {item.label}
          <Tag color="red" className="nav-tag">
            {pendingGap.count}
          </Tag>
        </span>
      ) : (
        item.label
      ),
  }));

  return (
    <Layout className="app-shell">
      <Sider width={224} className="app-sider" breakpoint="lg" collapsedWidth={0}>
        <div className="app-brand">
          <span className="app-brand__logo">PA</span>
          <div>
            <Typography.Text strong className="app-brand__title">
              {appConfig.appName}
            </Typography.Text>
            <Typography.Text className="app-brand__subtitle">V1.1</Typography.Text>
          </div>
        </div>

        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selected]}
          items={items}
          onClick={({ key }) => navigate(key)}
          className="app-menu"
        />

        {pendingGap.count > 0 ? (
          <div className="app-notice">
            <Typography.Text className="app-notice__label">待归因差额</Typography.Text>
            <Typography.Text strong className="app-notice__value">
              ¥{money(pendingGap.totalAmount)}
            </Typography.Text>
          </div>
        ) : null}

        <div className="app-sider__footer">
          <Typography.Text className="app-sider__label">API 地址</Typography.Text>
          <Typography.Text code className="app-sider__code">
            {appConfig.apiBaseUrl}
          </Typography.Text>
          <Button type="text" icon={<LogoutOutlined />} onClick={logout} className="app-sider__logout">
            退出登录
          </Button>
        </div>
      </Sider>

      <Layout>
        <Content className="app-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
