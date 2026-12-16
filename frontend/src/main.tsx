import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App as AntApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import App from './App';
import MessageBridge from './components/MessageBridge';
import 'antd/dist/reset.css';
import './styles/global.css';

// 日期组件统一走 dayjs，并固定为中文（周一为一周起点）与本地化文案
dayjs.locale('zh-cn');

const container = document.getElementById('root');
if (!container) {
  throw new Error('root 容器不存在');
}

createRoot(container).render(
  <StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#1677ff',
          borderRadius: 8,
          fontSize: 14,
        },
        components: {
          Layout: {
            bodyBg: '#f5f7fa',
            siderBg: '#0f172a',
          },
          Menu: {
            darkItemBg: 'transparent',
            darkSubMenuItemBg: 'transparent',
            darkItemSelectedBg: '#1677ff',
          },
        },
      }}
    >
      <BrowserRouter>
        <AntApp>
          <MessageBridge />
          <App />
        </AntApp>
      </BrowserRouter>
    </ConfigProvider>
  </StrictMode>,
);
