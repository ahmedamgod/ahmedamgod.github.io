// Audible alerts with the Web Audio API (no audio files needed).
// Browsers only allow sound after a user gesture, so unlockAudio() is
// called on the first click anywhere in the app.
let ctx: AudioContext | null = null;
let loopTimer: number | null = null;

export function unlockAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* not supported */ }
}
export const audioReady = () => !!ctx && ctx.state === 'running';

function tone(freq: number, start: number, dur: number, vol = 0.25) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, ctx.currentTime + start);
  g.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start); o.stop(ctx.currentTime + start + dur + 0.05);
}
export function chime() { unlockAudio(); tone(880, 0, 0.18); tone(1320, 0.18, 0.25); }
export function alarmOnce() { unlockAudio(); tone(988, 0, 0.16, 0.35); tone(784, 0.18, 0.16, 0.35); tone(988, 0.36, 0.16, 0.35); tone(1175, 0.54, 0.3, 0.4); }

/** Repeating alarm until stopAlarm() — used for new incoming orders. */
export function startAlarm() {
  if (loopTimer) return;
  alarmOnce();
  loopTimer = window.setInterval(alarmOnce, 2500);
  try { navigator.vibrate?.([300, 150, 300, 150, 600]); } catch { /* ignore */ }
}
export function stopAlarm() { if (loopTimer) { clearInterval(loopTimer); loopTimer = null; } }
export const alarmActive = () => loopTimer !== null;

export async function askBrowserNotifications() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'default') return Notification.requestPermission();
  return Notification.permission;
}
export function browserNotify(title: string, body: string) {
  try {
    if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
      new Notification(title, { body, icon: './icon.svg', tag: title });
    }
  } catch { /* ignore */ }
}
