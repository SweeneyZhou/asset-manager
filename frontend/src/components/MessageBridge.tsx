import { useEffect } from 'react';
import { App } from 'antd';
import { bindMessage } from '../utils/feedback';

/** 把 antd App 上下文里的 message 实例交给 utils/feedback 使用 */
export default function MessageBridge() {
  const { message } = App.useApp();

  useEffect(() => {
    bindMessage(message);
  }, [message]);

  return null;
}
