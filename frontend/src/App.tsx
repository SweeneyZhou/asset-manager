import { useCallback, useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Spin } from 'antd';
import { AppProvider } from './AppContext';
import { api, clearAuth } from './api/client';
import AppLayout from './layouts/AppLayout';
import Login from './pages/Login';
import Overview from './pages/Overview';
import Timeline from './pages/Timeline';
import Accounts from './pages/Accounts';
import AccountDetail from './pages/AccountDetail';
import Installments from './pages/Installments';
import InstallmentDetailPage from './pages/InstallmentDetail';
import IncomePlans from './pages/IncomePlans';
import Profile from './pages/Profile';
import NotFound from './pages/NotFound';

type AuthState = 'checking' | 'need-login' | 'ready';

export default function App() {
  const [authState, setAuthState] = useState<AuthState>('checking');

  const checkSession = useCallback(() => {
    api
      .session()
      .then((session) => setAuthState(!session.authRequired || session.authenticated ? 'ready' : 'need-login'))
      .catch((reason: unknown) => {
        const status = (reason as { status?: number }).status;
        setAuthState(status === 401 ? 'need-login' : 'ready');
      });
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const logout = useCallback(() => {
    clearAuth();
    setAuthState('need-login');
  }, []);

  if (authState === 'checking') {
    return (
      <div className="app-boot">
        <Spin size="large" />
        <span>加载中…</span>
      </div>
    );
  }

  if (authState === 'need-login') {
    return <Login onSuccess={() => setAuthState('ready')} />;
  }

  return (
    <AppProvider onLogout={logout}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Overview />} />
          <Route path="timeline" element={<Timeline />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="accounts/:id" element={<AccountDetail />} />
          <Route path="installments" element={<Installments />} />
          <Route path="installments/:id" element={<InstallmentDetailPage />} />
          <Route path="income-plans" element={<IncomePlans />} />
          <Route path="profile" element={<Profile />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </AppProvider>
  );
}
