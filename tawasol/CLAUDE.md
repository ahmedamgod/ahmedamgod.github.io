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
- Only text for now (photos/voice from Telegram show a placeholder). Ideas: photos, voice notes.
