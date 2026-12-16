import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, setAuth } from '../api/client';
import { appConfig } from '../config/env';

export default function Login({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setAuth(username.trim(), password);
    try {
      const session = await api.session();
      if (session.authenticated) {
        onSuccess();
      } else {
        setError('密码不正确');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '登录失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login">
      <form className="login__card" onSubmit={submit}>
        <h1>{appConfig.appName}</h1>
        <p className="login__subtitle">单用户自用 · 简单密码登录</p>

        <label className="field">
          <span className="field__label">用户名</span>
          <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" />
        </label>
        <label className="field">
          <span className="field__label">密码</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            placeholder="部署时通过 APP_AUTH_PASSWORD 配置"
          />
        </label>

        {error ? <p className="form-error">{error}</p> : null}

        <button className="button button--primary button--block" type="submit" disabled={submitting}>
          {submitting ? '登录中…' : '登录'}
        </button>
        <p className="login__hint">若未开启鉴权（APP_AUTH_ENABLED=false），直接点击登录即可进入。</p>
      </form>
    </div>
  );
}
