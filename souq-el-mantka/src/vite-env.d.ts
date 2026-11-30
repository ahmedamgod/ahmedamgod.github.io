/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_AUTH_MODE?: string;
  readonly VITE_PHONE_EMAIL_DOMAIN?: string;
}
declare const __APP_VERSION__: string;
declare const __APP_BUILD__: string;
