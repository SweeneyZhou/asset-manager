import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Badge, Button, Drawer, Layout, Menu, Tag, Tooltip, Typography } from 'antd';
import type { MenuProps } from 'antd';
import {
  CreditCardOutlined,
  DashboardOutlined,
  FieldTimeOutlined,
  LogoutOutlined,
  MenuOutlined,
  UserOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import type { ReactNode } from 'react';
import { appConfig } from '../config/env';
import { navItems } from '../navigation';
import { useApp } from '../AppContext';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { money } from '../utils/format';

const { Sider, Content, Header } = Layout;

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
  const { isMobile, isTablet } = useBreakpoint();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // 平板默认收起 Sider，桌面保持展开
  useEffect(() => {
    setCollapsed(isTablet);
  }, [isTablet]);

  // 切换断点或路由后关闭抽屉，避免遮罩残留
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, isMobile]);

  const selected = navItems.find((item) => item.path !== '/' && location.pathname.startsWith(item.path))?.path ?? '/';
  const currentTitle = navItems.find((item) => item.path === selected)?.label ?? '个人资产管理';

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

  const navigateTo = ({ key }: { key: string }) => {
    navigate(key);
    setDrawerOpen(false);
  };

  const sidebarBody = (compact: boolean) => (
    <>
      <div className={compact ? 'app-brand app-brand--compact' : 'app-brand'}>
        <span className="app-brand__logo">PA</span>
        {compact ? null : (
          <div>
            <Typography.Text strong className="app-brand__title">
              {appConfig.appName}
            </Typography.Text>
            <Typography.Text className="app-brand__subtitle">V1.1</Typography.Text>
          </div>
        )}
      </div>

      <Menu theme="dark" mode="inline" selectedKeys={[selected]} items={items} onClick={navigateTo} className="app-menu" />

      {pendingGap.count > 0 && !compact ? (
        <div className="app-notice">
          <Typography.Text className="app-notice__label">待归因差额</Typography.Text>
          <Typography.Text strong className="app-notice__value">
            ¥{money(pendingGap.totalAmount)}
          </Typography.Text>
        </div>
      ) : null}

      <div className="app-sider__footer">
        {compact ? (
          <Tooltip title={`API 地址：${appConfig.apiBaseUrl}`} placement="right">
            <Typography.Text className="app-sider__label">API</Typography.Text>
          </Tooltip>
        ) : (
          <>
            <Typography.Text className="app-sider__label">API 地址</Typography.Text>
            <Typography.Text code className="app-sider__code">
              {appConfig.apiBaseUrl}
            </Typography.Text>
          </>
        )}
        <Button type="text" icon={<LogoutOutlined />} onClick={logout} className="app-sider__logout">
          {compact ? null : '退出登录'}
        </Button>
      </div>
    </>
  );

  return (
    <Layout className="app-shell">
      {isMobile ? (
        <>
          <Header className="app-header">
            <Button
              type="text"
              icon={<MenuOutlined />}
              onClick={() => setDrawerOpen(true)}
              aria-label="打开菜单"
              className="app-header__menu"
            />
            <Typography.Text strong className="app-header__title">
              {currentTitle}
            </Typography.Text>
            <span className="app-header__spacer" />
            {pendingGap.count > 0 ? (
              <Link to="/timeline" className="app-header__badge" aria-label="待归因差额">
                <Badge count={pendingGap.count} size="small" />
              </Link>
            ) : null}
          </Header>
          <Drawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            placement="left"
            width={244}
            closable={false}
            styles={{ body: { padding: 0, background: '#0f172a' }, header: { display: 'none' } }}
          >
            <div className="app-drawer">{sidebarBody(false)}</div>
          </Drawer>
        </>
      ) : (
        <Sider
          width={224}
          collapsedWidth={64}
          collapsible={isTablet}
          collapsed={isTablet ? collapsed : false}
          onCollapse={setCollapsed}
          className="app-sider"
        >
          {sidebarBody(isTablet && collapsed)}
        </Sider>
      )}

      <Layout className="app-main">
        <Content className="app-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
