import type { MessageInstance } from 'antd/es/message/interface';

/**
 * antd v5 的 message 静态方法无法读取 ConfigProvider 的主题上下文，
 * 这里统一从 <App> 上下文注入实例，调用方仍然使用 message.success / message.error。
 */
let instance: MessageInstance | null = null;

export function bindMessage(api: MessageInstance): void {
  instance = api;
}

export const message = {
  success(content: string): void {
    instance?.success(content);
  },
  error(content: string): void {
    instance?.error(content);
  },
  info(content: string): void {
    instance?.info(content);
  },
  warning(content: string): void {
    instance?.warning(content);
  },
};
