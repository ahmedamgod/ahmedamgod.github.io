// Bridge to the Android app (souq-el-mantka/android). Inside the app the site runs in a
// WebView and `window.SouqNative` exists; in a normal browser everything here is a no-op.
import { rpc } from './supabase';

export interface AlarmState {
  on: boolean;            // the background order alarm is running
  uid: string | null;     // whose notifications it watches
  notifications: boolean; // Android notification permission
  fullScreen: boolean;    // may pop up over the lock screen
  battery: boolean;       // battery optimisation off
  xiaomi: boolean;        // MIUI / HyperOS: also needs Autostart
}
interface Bridge {
  version(): string;
  saveFile(name: string, mime: string, base64: string): void;
  setAlarm(key: string, uid: string): void;
  clearAlarm(): string;            // returns the key that was in use ('' if none)
  alarmState(): string;            // JSON AlarmState
  openSettings(which: 'notifications' | 'fullscreen' | 'battery' | 'autostart' | 'app'): void;
}

const bridge = (): Bridge | undefined => (window as unknown as { SouqNative?: Bridge }).SouqNative;
export const isApp = () => !!bridge();
export const appVersion = () => { try { return bridge()?.version() ?? null; } catch { return null; } };
export const isAndroidBrowser = () => /android/i.test(navigator.userAgent) && !isApp();
export const APK_URL = 'https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/souq-latest/SouqElMantka.apk';

export function alarmState(): AlarmState | null {
  try { const b = bridge(); return b ? JSON.parse(b.alarmState()) as AlarmState : null; } catch { return null; }
}
export const openAppSettings = (w: Parameters<Bridge['openSettings']>[0]) => bridge()?.openSettings(w);

/** turn the phone's order alarm on for the signed-in user */
export async function enableAlarm(uid: string) {
  const b = bridge(); if (!b) return;
  const old = b.clearAlarm();
  if (old) await rpc('unregister_alarm_device', { p_key: old }).catch(() => {});
  const key = await rpc<string>('register_alarm_device', { p_label: `Android app ${appVersion() ?? ''}`.trim() });
  b.setAlarm(key, uid);
}
export async function disableAlarm() {
  const b = bridge(); if (!b) return;
  const old = b.clearAlarm();
  if (old) await rpc('unregister_alarm_device', { p_key: old }).catch(() => {});
}
/** a different account (or nobody) is signed in now: stop ringing for the previous one */
export function guardAlarmOwner(uid: string | null) {
  const s = alarmState();
  if (s?.on && s.uid && s.uid !== uid) disableAlarm();
}

/** save a generated file (Excel export) — browsers download it, the app saves it to Downloads */
export async function saveBlob(blob: Blob, name: string) {
  const b = bridge();
  if (b) {
    const data = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = rej; r.readAsDataURL(blob); });
    b.saveFile(name, blob.type || 'application/octet-stream', data);
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
