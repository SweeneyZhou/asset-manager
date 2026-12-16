import { NavLink, Outlet } from 'react-router-dom';
import { appConfig } from '../config/env';
import { navItems } from '../navigation';
import { useApp } from '../AppContext';
import { money } from '../utils/format';

export default function AppLayout() {
  const { pendingGap, logout } = useApp();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar__brand">
          <span className="sidebar__logo">PA</span>
          <div>
            <p className="sidebar__title">{appConfig.appName}</p>
            <p className="sidebar__subtitle">V1.1</p>
          </div>
        </div>

        <nav className="sidebar__nav" aria-label="主导航">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => (isActive ? 'nav-item nav-item--active' : 'nav-item')}
            >
              <span>{item.label}</span>
              {item.path === '/timeline' && pendingGap.count > 0 ? (
                <span className="nav-item__badge">{pendingGap.count}</span>
              ) : null}
            </NavLink>
          ))}
        </nav>

        {pendingGap.count > 0 ? (
          <div className="sidebar__notice">
            <p>待归因差额</p>
            <strong>¥{money(pendingGap.totalAmount)}</strong>
          </div>
        ) : null}

        <div className="sidebar__footer">
          <p>API 地址</p>
          <code>{appConfig.apiBaseUrl}</code>
          <button type="button" className="link-button" onClick={logout}>
            退出登录
          </button>
        </div>
      </aside>

      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
