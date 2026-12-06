# Tawasol تواصل — handoff notes for Claude

- Android chat app for an OLD phone (**minSdk 19, Android 4.4.4**) so Ahmed can talk to whoever holds it.
  Talk to him in Egyptian Arabic. Page: https://ahmedamgod.github.io/tawasol/ ·
  APK: https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/tawasol-latest/Tawasol.apk
- Transport = Ahmed's own Telegram bot (token typed/pasted once in the app). First private chat that messages the
  bot becomes the linked chat (`chat` pref); others get "🔒 البوت ده خاص". No server.
- `ChatService`: poll thread (getUpdates long-poll 25 s, offset in prefs) + send thread (pending messages in
  `Store`, retries with backoff). START_STICKY + 5-min ELAPSED_REALTIME_WAKEUP alarm + boot/connectivity receiver.
- `Net`: KitKat TLS fix = bundled **Conscrypt 2.5.3** (last version with minSdk 9; 2.10 needs 21) + TLS1.2 forced on
  + trust fallback to bundled roots `res/raw/roots.pem` (Go Daddy G2, Starfield G2, ISRG X1).
- UI is built in code (no XML layouts, no AndroidX), Holo theme, big font (pref `font`), quick-reply chips.
  Settings = long-press the green header.
- v2.0 media: 📎 menu (camera photo/video via ACTION_*_CAPTURE + EXTRA_OUTPUT file:// — StrictMode VmPolicy reset;
  gallery/video/any file via GET_CONTENT, copied into `Store.mediaDir` = Download/Tawasol). Photos shrunk to 1600 px.
  🎤 voice = MediaRecorder AAC .m4a → sendVoice. Upload = `Net.postFile` multipart (≤49 MB; 400 → retry as document).
  Received photo/video/file/audio/voice: getFile + download thread (≤20 MB bot limit), thumbnails in bubbles,
  tap = open with ACTION_VIEW / play in-app. Telegram voice notes are OGG Opus → KitKat can't play them (toast says so).
- Calls: no internet calls possible (bot API + KitKat WebRTC). Instead: header «📞 اتصال» = normal SIM call to
  pref `phone` (set in settings or Ahmed sends `/phone 010...`); Ahmed sends `/call` → ringtone 25 s + orange
  bubble + app brought to front. Bot command menu set once via setMyCommands (pref `cmds2`).
- v2.1 self-update: CI uploads `version.json` next to the APK in release `tawasol-latest` (works without main).
  `Updater` checks it ≤ every 6 h (service poll + app open), downloads the APK to Download/Tawasol, then a
  notification + dialog open the installer (user must tap Install). Settings → «🔄 تحديث التطبيق». Ahmed can send
  `/update` in the bot. Redirects followed by hand in `Net.openGet` (keeps Conscrypt); GitHub roots bundled.
  **Always bump `tawasol/version.json` (versionCode!) for every release**, optional "notes" (Arabic) shown in the dialog.
