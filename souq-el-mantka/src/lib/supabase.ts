import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = Boolean(url && anon && !url.includes('YOUR-PROJECT'));
export const AUTH_MODE: 'password' | 'otp' = import.meta.env.VITE_AUTH_MODE === 'otp' ? 'otp' : 'password';
export const PHONE_EMAIL_DOMAIN = (import.meta.env.VITE_PHONE_EMAIL_DOMAIN as string) || 'phone.souq-el-mantka.app';

// When not configured we still create a client pointing nowhere so imports
// don't crash; the app shows the setup screen instead of making calls.
export const supabase: SupabaseClient = createClient(
  isConfigured ? url! : 'http://localhost:54321',
  isConfigured ? anon! : 'public-anon-key-not-configured',
  { auth: { persistSession: true, autoRefreshToken: true }, realtime: { params: { eventsPerSecond: 5 } } },
);

/** Calls a Postgres function and throws a readable Error on failure. */
export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** Throws on Supabase query error, returns data. */
export function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/** Client clock skew vs. the database clock (ms). Countdowns use server time. */
let skew = 0;
export async function syncServerClock() {
  try {
    const t0 = Date.now();
    const now = await rpc<string>('server_now');
    const t1 = Date.now();
    skew = new Date(now).getTime() - (t0 + t1) / 2;
  } catch { /* keep previous */ }
}
export const serverNow = () => Date.now() + skew;

export async function uploadImage(file: File, folder: string): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('AUTH_REQUIRED');
  const blob = await resizeImage(file, 1280);
  const path = `${u.user.id}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
  const { error } = await supabase.storage.from('media').upload(path, blob, { contentType: 'image/webp', upsert: false });
  if (error) throw new Error(error.message);
  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl;
}

async function resizeImage(file: File, max: number): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('INVALID_IMAGE');
  if (file.size > 15 * 1024 * 1024) throw new Error('IMAGE_TOO_LARGE');
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('INVALID_IMAGE'))), 'image/webp', 0.85));
}
