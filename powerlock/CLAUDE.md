# Aman أمان (was Power Lock / قفل الإطفاء) — handoff notes for Claude

Renamed in v2.0 to **«أمان» / Aman** (label, accessibility service name, notification). Package, folder `powerlock/`,
release tag and APK URL are unchanged on purpose (installed apps update from them).

## What
- Android app. Stops the phone being powered off / restarted from the power menu unless the PIN is entered.
  Owner: Ahmed Amgad (Egypt), not a programmer. **Talk to him in Egyptian Arabic**, short, exact taps.
- Download page: https://ahmedamgod.github.io/powerlock/
- APK (always newest): https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/powerlock-latest/PowerLock.apk

## How it works
- `PowerLockService` is an **AccessibilityService** (window state + windows-changed events, reads window text):
  - Power menu detected = system package (`android`, `*systemui*`, ...) window whose class name has
    globalaction/powermenu/shutdown..., or whose text has both a "power off" word and a "restart" word (EN + AR).
  - Then `GLOBAL_ACTION_BACK` (re-checked 4× every 200 ms) closes it, and a full-screen PIN pad
    (`TYPE_ACCESSIBILITY_OVERLAY`, not focusable so BACK can't close it) is shown. Works over the lock screen.
  - Right PIN → `GLOBAL_ACTION_POWER_DIALOG`, allowed ONCE: grace ends as soon as that menu closes (`endGraceWhenMenuCloses`), max 30 s (v1.3, his request: PIN every time). 5 wrong → 30 s lockout. Pad auto-hides after 45 s.
- v1.1: user reported v1.0 did NOT block (his phone: Xiaomi REDMI Note 15 Pro 5G, HyperOS 3, Android 16 — see root CLAUDE.md). Added: content-changed events, Arabic
  normalisation, any system app without launcher icon counts as system, view ids in text, a "🧪 test" button
  (opens power menu via the service) and a "📋 diagnostics log" (last 60 window events, share button).
  Ask him to share that log if it still fails.
- v1.1 log from his phone showed NO events before he opened the app → service process was likely killed by
  HyperOS. He opens the power menu with **Power + Volume Up**. v1.2: log persisted to filesDir/log.txt
  (120 lines, logs service start/stop), onKeyEvent on volume/power keys → rescans windows for 2.5 s and dumps
  every window (type, layer, package/class, text) to the log. Next step: read that dump to see what the
  HyperOS power menu window looks like.
- v1.2 log (05/12) CONFIRMED detection works on his HyperOS 3: power menu = package `miui.systemui.plugin`,
  class `android.app.Dialog`, text "Slide up to power off or slide down to reboot ... Power off Reboot".
  Blocked repeatedly 10:56:09–10:56:20, then menu allowed 10:56:30–46 (= 60 s grace after right PIN).
  No `[زرار]` lines → volume keys not delivered yet (service probably not re-enabled after update). PIN pad
  events are logged since v1.3 (shown / right / wrong / cancel / protection back).
- v1.4: he reported protection disappears when he swipes the app away in Recents (HyperOS force-stops the
  package → accessibility service unbound/disabled). Fix: MainActivity `excludeFromRecents` + `finishAndRemoveTask()`
  in onStop (unless we opened another screen ourselves, `openedOther`), so there is no card to swipe.
  If it still dies: next ideas = Recents lock / Autostart / No restrictions, or a foreground notification.
- v1.5: Battery details showed **CPU total 7m38s** → the service was heavy (content-changed events + full
  window-tree walks of systemui on every event + rewriting the log file per line), so HyperOS killed it and
  Accessibility showed "Not working / This service is malfunctioning". Now: no content-changed events, no view
  ids, window checks debounced (120 ms after a burst), big systemui windows (shade/lock screen/status bar) never
  walked, tree walk ≤150 nodes, log appended + deduped. Keep it this light.
- v1.6: hiding from Recents did NOT help: HyperOS "Clear all" also kills background apps that aren't in
  Recents. Reverted v1.4 (no excludeFromRecents / finishAndRemoveTask). Fix = he **locks the card in Recents**
  (long-press card → 🔒), which HyperOS spares from Clear all. App text tells him so.
- v1.7: he wants it to survive everything. Added a permanent notification: the accessibility service calls
  `startForeground` (type specialUse, channel "guard", icon `ic_stat`) on connect and again from
  MainActivity.onResume (allowed while app is visible). Asks POST_NOTIFICATIONS once. Told him honestly:
  no normal app can be "part of the system" without root; hardware force-restart can't be blocked; real
  anti-theft = screen lock + Xiaomi Find device + Google Theft protection.
- v1.8: intruder photos (switch `photo`, needs CAMERA). While the PIN pad is shown, every 5 s (v1.9, his request; skipped while the previous pair is still running) the service
  starts invisible `CaptureActivity` (translucent, showWhenLocked, own task) — a visible activity because Android
  blocks the camera in background; accessibility services are exempt from background-activity-start limits, but
  HyperOS also needs Other permissions → "Show on Lock screen" + "Display pop-up windows while running in the
  background". Camera2: 1.2 s YUV preview for exposure, then JPEG, front then back, saved to DCIM/Camera (v1.12: moved to **Pictures/PowerLock** — he has Google Photos backup OFF and wants only this folder backed up)
  (`PowerLock_<time>_front|back.jpg`) so Google Photos backs them up. Right PIN → that session's photos deleted
  (`ownerConfirmed`). Log lines start with 📸.
- v1.10 (his request: photo immediately, then every 2 s, clarity > space): CaptureActivity now lives for the
  whole PIN pad (`PowerLockService.pinShowing` / `currentSession`, max 70 s): front photo as soon as exposure
  settles (≤0.9 s), one back photo, then front camera stays open and shoots every 2 s. JPEG ≤4000 px, q92,
  continuous AF if available. Service watchdog (every 3 s) restarts it if `CaptureActivity.alive` is stale.
- v1.11 (his request: first photo instantly, under a second): camera activity started before the PIN pad is
  drawn; 1st front photo 30 ms after the session is ready (no exposure wait), 2nd front when AE settles
  (≤700 ms), then back, then front every 2 s. Tick every 30 ms.
- v1.13: Google Photos on his phone can't turn off camera-roll backup ("Default backup" stuck On), so he left
  Photos backup OFF. Instead `TelegramSender`: his own bot (token from @BotFather, chat id found via getUpdates
  after he presses Start; prefs `tgToken`/`tgChat`; link/test/unlink from the settings screen, unlink needs PIN).
  Sends a text alert when the PIN pad appears, each wrong PIN, and every photo (caption with time + camera).
  Queue = files in filesDir/tg, worker thread retries with backoff (no internet / restarts). Right PIN → queued
  items of that session dropped and already-sent messages deleted (deleteMessage).
- v1.14: location to Telegram (switch `location`, FINE+COARSE, then "Allow all the time" via
  ACCESS_BACKGROUND_LOCATION). On PIN pad: last known fix at once, then LocationManager NETWORK+GPS updates:
  first fix sent as "approximate", a ≤30 m fix sent as "accurate" and stops; after 2 min the best fix is sent.
  Telegram gets sendLocation (map pin) + a text with a Google Maps link, accuracy and fix time. Location off →
  text warning. Stops / deletes if the owner types the right PIN. No Play Services (zero deps).
- v2.0: **tracking link**. `Tracker` (own HandlerThread) starts with the PIN pad when location+Telegram are on:
  GPS+NETWORK updates for up to 2 h; every 30 s it edits one Telegram live-location pin (live_period 7200) and
  one message holding a link to `powerlock/track.html#<route>` (route = base64url zigzag varints of lat/lon×1e5
  and time deltas; thinned to ≤3000 chars). Page = Leaflet + OSM, start/last markers, distance/duration,
  Google Maps buttons; works without Leaflet too. Stops: /stop (or "وقف") in the bot (polled via getUpdates),
  app button (PIN), right PIN (deletes its messages if that attempt started it), 2 h. /where forces an update.
  UI redesigned: blue gradient header, white rounded cards (status, protection, thief actions, Telegram, help),
  new shield launcher icon.
- PIN stored as SHA-256 in SharedPreferences `powerlock` (`pinHash`, `on`). Turning protection off or changing
  the PIN in `MainActivity` needs the old PIN.
- Limits (told to user): hardware force-restart (long hold power ~10 s) can't be blocked by any app.
- Zero dependencies, Java, programmatic UI, minSdk 24, targetSdk 34. Same layout as `touchlock/`.

## Updating
Same as Touch Lock: bump `powerlock/version.json`, merge origin/main, push branch then `git push origin HEAD:main`.
Workflow `.github/workflows/powerlock-apk.yml` publishes release `powerlock-latest`.
Signing key `android/app/powerlock.jks` (password `powerlock`) is committed on purpose; never replace it.
No Android SDK in sandbox: CI is the only build.
