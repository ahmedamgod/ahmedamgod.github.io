# Studio ستوديو الأغاني — handoff notes for Claude

- Music player for the OLD **Android 4.4.4** phone (same person as Tawasol / Le3bna). Ahmed sends it with the
  Tawasol bot: `/install studio`. Talk to him in Egyptian Arabic.
  APK: https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/studio-latest/Studio.apk
  CI: `.github/workflows/studio-apk.yml` → release `studio-latest` (+ version.json for self-update).
- minSdk 19, targetSdk 34, Java 8, UI built in code (no XML layouts, no AndroidX), Holo theme. Only KitKat-safe
  emoji (Unicode ≤ 6): ⏸/🎚/🗑/🤍 are NOT safe — pause is drawn as «❚❚», favorites ❤/♡, delete ❌.
- `Library`: MediaStore audio (skips ringtones/notifications/voice notes/< 15 s) + direct scan of Download/Tawasol,
  Download, Music, Bluetooth, WhatsApp/Telegram audio (depth 2); unindexed files are passed to MediaScanner.
  Favorites = JSON array of paths in prefs "studio". Newest first.
- `PlayerService`: one MediaPlayer (session id stays, so the effects stay attached), queue/shuffle/repeat(0 off,
  1 all, 2 one), audio focus (pauses for calls, resumes after), becoming-noisy pause, notification with
  prev/toggle/next (MediaStyle on 5+), foreground type mediaPlayback, sleep timer, resume last song + position.
  Effects (the «🎧 الستوديو» dialog): Equalizer presets (Arabic names) + bands, BassBoost, Virtualizer, saved in prefs.
- `MediaButtons`: headset button. `Updater`/`Net` copied from Le3bna (Conscrypt TLS for GitHub on KitKat).
- Always bump `studio/version.json` versionCode for a release.
