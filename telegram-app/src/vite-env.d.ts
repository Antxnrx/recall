/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Backend origin. Empty = same origin (production: the backend serves /app/). */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface Window {
  Telegram?: {
    WebApp?: {
      initData: string
      ready: () => void
      expand: () => void
    }
  }
}
