# Touch Lock (قفل اللمس) — handoff notes for Claude

## What
- Android app (not a web app). Locks the touch screen while the screen stays on, e.g. to show a photo
  without it being swiped or zoomed. Owner: Ahmed Amgad (Egypt), not a programmer, uses his phone.
  **Talk to him in Egyptian Arabic**, short, exact taps.
- Download page: https://ahmedamgod.github.io/touchlock/
- APK (always newest): https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/touchlock-latest/TouchLock.apk

## How it works
- `TouchLockService` is an **AccessibilityService** (no "draw over apps" permission needed):
  - Floating bubble (`TYPE_ACCESSIBILITY_OVERLAY`), draggable, position saved. Blue = unlocked, tap → lock.
    Red/faded = locked, **long-press 800 ms** → unlock (tap shows a hint toast).
  - Locked = full-screen transparent overlay that swallows all touches, `FLAG_KEEP_SCREEN_ON`.
  - Volume Up + Volume Down together toggles (`onKeyEvent`, `flagRequestFilterKeyEvents`). While locked,
    single volume presses are swallowed. A DOWN passed to the system always gets its UP passed too.
  - Limitation: gesture-navigation home swipe may still work (system-owned).
- `MainActivity`: status, button to Accessibility settings (opened automatically on first launch),
  switches for bubble / volume combo (SharedPreferences `touchlock`), how-to text, Android 13+
  "Restricted setting" steps, app info button, and an **update check**.
- Zero dependencies, Java, programmatic UI, minSdk 24, targetSdk 34, AGP 8.5.2.

## Updating (he approved publishing to `main`)
1. Change code in `touchlock/android/`.
2. **Bump `touchlock/version.json`** (`versionCode` +1, `versionName`). Gradle reads it; the installed app
   fetches the live copy and shows a green "فيه تحديث جديد" button that downloads the new APK.
3. `git fetch origin main && git merge origin/main`, push the session branch, then `git push origin HEAD:main`.
4. Workflow `.github/workflows/touchlock-apk.yml` (main only) builds `assembleRelease` and replaces the asset
   on release `touchlock-latest`. Watch it with `gh api repos/ahmedamgod/ahmedamgod.github.io/actions/runs`.
- Signing key `android/app/touchlock.jks` (password `touchlock`) is committed on purpose: same key every
  build, so updates install over the old app. Never replace it, or he must uninstall first.
- Sandbox has no Android SDK (dl.google.com blocked): CI is the only build. No device to test on; he tests.
