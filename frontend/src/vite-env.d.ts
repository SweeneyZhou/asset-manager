/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 后端 API 基础地址，默认 /api（由 Vite 代理或 Nginx 转发） */
  readonly VITE_API_BASE_URL?: string;
  /** 本地开发时 Vite 代理的目标后端地址 */
  readonly VITE_DEV_PROXY_TARGET?: string;
  /** 页面标题/品牌名 */
  readonly VITE_APP_NAME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
