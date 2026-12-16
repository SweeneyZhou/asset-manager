/**
 * 运行时配置集中出口：所有可配置项都通过 Vite 环境变量注入，不在代码里写死地址。
 */
function trimTrailingSlash(value: string): string {
  return value.endsWith('/') ? value.slice(0, -1) : value;
}

export const appConfig = {
  appName: import.meta.env.VITE_APP_NAME ?? '个人资产管理',
  /** 例如 /api 或 https://api.example.com/api */
  apiBaseUrl: trimTrailingSlash(import.meta.env.VITE_API_BASE_URL ?? '/api'),
} as const;
