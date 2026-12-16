import { useState } from 'react';
import { Alert, Button, Card, Form, Input, Typography } from 'antd';
import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { api, setAuth } from '../api/client';
import { appConfig } from '../config/env';

interface Values {
  username: string;
  password: string;
}

export default function Login({ onSuccess }: { onSuccess: () => void }) {
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (values: Values) => {
    setSubmitting(true);
    setError('');
    setAuth(values.username.trim(), values.password);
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
      <Card className="login__card">
        <Typography.Title level={3} className="login__title">
          {appConfig.appName}
        </Typography.Title>
        <Typography.Paragraph type="secondary">单用户自用 · 简单密码登录</Typography.Paragraph>

        {error ? <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} /> : null}

        <Form<Values> layout="vertical" initialValues={{ username: 'admin' }} onFinish={submit} requiredMark={false}>
          <Form.Item label="用户名" name="username" rules={[{ required: true, message: '请输入用户名' }]}>
            <Input prefix={<UserOutlined />} autoComplete="username" placeholder="admin" />
          </Form.Item>
          <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password prefix={<LockOutlined />} autoComplete="current-password" placeholder="部署时通过 APP_AUTH_PASSWORD 配置" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 8 }}>
            <Button type="primary" htmlType="submit" block loading={submitting}>
              登录
            </Button>
          </Form.Item>
        </Form>

        <Typography.Text type="secondary" className="login__hint">
          若未开启鉴权（APP_AUTH_ENABLED=false），直接点击登录即可进入。
        </Typography.Text>
      </Card>
    </div>
  );
}
