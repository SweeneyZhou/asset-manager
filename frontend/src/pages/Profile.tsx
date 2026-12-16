import { Link } from 'react-router-dom';
import { useApp } from '../AppContext';
import { PageHeader } from '../components/PageShell';
import { appConfig } from '../config/env';
import { money } from '../utils/format';

export default function Profile() {
  const { pendingGap, logout } = useApp();

  return (
    <>
      <PageHeader title="我的" description="V1 第一轮只保留最小设置项，分类维护、提醒与数据导入导出在后续版本提供。" />

      <section className="panel">
        <h2>账号与安全</h2>
        <p className="muted">
          当前为单用户自用模式，登录密码由部署环境变量 <code>APP_AUTH_PASSWORD</code> 配置；
          关闭鉴权（<code>APP_AUTH_ENABLED=false</code>）时无需登录。
        </p>
        <button className="button" type="button" onClick={logout}>
          退出登录
        </button>
      </section>

      <section className="panel">
        <h2>数据现状</h2>
        <ul className="list list--plain">
          <li>
            <span>待归因差额</span>
            <strong>
              {pendingGap.count} 笔 · ¥{money(pendingGap.totalAmount)}
            </strong>
          </li>
          <li>
            <span>API 基础地址</span>
            <code>{appConfig.apiBaseUrl}</code>
          </li>
          <li>
            <span>收入计划</span>
            <Link className="link" to="/income-plans">
              去管理
            </Link>
          </li>
        </ul>
      </section>

      <section className="panel">
        <h2>版本</h2>
        <p className="muted">
          设计书 V1.1 第一轮范围：核心对账闭环（账户 / 余额快照 / 流水 / 转账 / 区间对账与归因）+ 未来视图
          （时间轴 / 收入计划 / 分期 / 余额推演）。
        </p>
        <p className="muted">分类为附录 D 预置分类，暂不提供维护界面；站内 / 邮件提醒暂未实现。</p>
      </section>
    </>
  );
}
