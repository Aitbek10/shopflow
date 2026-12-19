/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** ISO 4217 currency code for prices (default "RUB"). */
  readonly VITE_CURRENCY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
