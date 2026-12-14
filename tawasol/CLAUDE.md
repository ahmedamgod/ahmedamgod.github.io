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
  tap = open with ACTION_VIEW / play in-app. Telegram voice notes are OGG Opus → KitKat can't play them natively (fixed in v3.2, see below).
- Calls (SIM): bot can't call. Also: header «📞 اتصال» = normal SIM call to
  pref `phone` (set in settings or Ahmed sends `/phone 010...`); Ahmed sends `/call` → ringtone 25 s + orange
  bubble + app brought to front. Bot command menu set once via setMyCommands (pref `cmdsN`, bump N when commands change).
- v2.1 self-update: CI uploads `version.json` next to the APK in release `tawasol-latest` (works without main).
  `Updater` checks it ≤ every 6 h (service poll + app open), downloads the APK to Download/Tawasol, then a
  notification + dialog open the installer (user must tap Install). Settings → «🔄 تحديث التطبيق». Ahmed can send
  `/update` in the bot. Redirects followed by hand in `Net.openGet` (keeps Conscrypt); GitHub roots bundled.
  **Always bump `tawasol/version.json` (versionCode!) for every release**, optional "notes" (Arabic) shown in the dialog.
- v3.0 **video calls** (Ahmed approved on 2026-12-07: WebRTC from the Aliyun jcenter mirror, ntfy.sh signaling, publish on main).
  - Lib `org.webrtc:google-webrtc:1.0.30039` (last minSdk-16 build; 1.0.32006 needs 21) from
    `maven.aliyun.com/repository/jcenter` (settings.gradle, group-restricted). ABIs filtered to armeabi-v7a + x86.
  - `CallActivity`: Camera1 front 320x240@15, software VP8 enc/dec, 300 kbps cap, speakerphone, STUN only
    (+ optional TURN from `/turn turn:host:port user pass`). Phone ALWAYS makes the offer (non-trickle, waits ICE
    gathering ≤4 s); page answers. Ring/accept/decline UI, 90 s timeout, call line added to chat.
  - `Signal`: secret ntfy.sh topic `tw…` (24 chars). Messages JSON→base64→≤2800-char parts {from,k,i,n,d};
    phone streams `/json?since=`, page uses SSE. Types: hello (page, every 5 s) / ringing / ready / offer{oid,sdp} /
    answer{oid,sdp} / declined / missed / bye / retry / error.
  - Start: Ahmed sends `/video` → link `tawasol/call.html#topic` + phone rings; or the old phone's «📹 فيديو» button
    → Telegram message with the link. Page = `tawasol/call.html` (GitHub Pages, needs main).
- v3.1 `Opener`: received files get their type from the name when Telegram says octet-stream (that caused
  «مفيش برنامج يفتح الملف ده»), chooser fallback. `.apk` bubbles say «دوس تثبّته» → confirm → install screen.
  Bot `/install le3bna` or `/install https://….apk` → phone downloads and opens the install screen (cmds6). `/install studio` → the Studio music player (v3.3).
- v3.2 voice notes (Ahmed: her voice notes didn't open in Telegram — they were AAC .m4a sent with sendVoice).
  `OggOpus.java` + `io.github.jaredmdobson:concentus:1.0.2` (pure-Java Opus, Maven Central): 🎤 records raw 16 kHz
  PCM (AudioRecord) to cache, then encodes to a real OGG Opus voice note (24 kbps, complexity 1, own OGG writer +
  CRC) and sends it with sendVoice + duration. Playback: any OGG file (`isOgg`) is decoded by `OggOpus.Player`
  (Concentus → AudioTrack 24 kHz mono), so Ahmed's Telegram voice notes now play on the old phone too.
  Verified on desktop with stubbed android.media: ffprobe reads our files; a libopus 48 kHz file decodes right.
- v3.4 **save photos + more people**. Received photos/videos are passed to MediaScanner (show in Gallery); long-press a
  bubble → «💾 احفظ في المعرض» (copy to Pictures/Tawasol or Movies/Tawasol) / share / copy text.
  Contacts: any other Telegram user who messages the bot becomes a pending contact (prefs `contacts` [{id,name,ok}]);
  the phone shows an approve dialog (yes → bot tells them ✅, no → pref `blocked` ",id,"). Every message has `chat`
  (0/absent = Ahmed's linked chat). Person chips under the header (only when >1 person) with unread counts
  (`unread_<id>`), selected = pref `cur`. Only Ahmed's chat runs commands; `/people` lists contacts + the invite link t.me/<botUser> (v3.5) (cmds7).
  SIM «📞 اتصال» only for Ahmed; video call goes to the selected person. Settings → «👥 الناس» to remove someone.
