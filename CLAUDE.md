# Repo notes for Claude

This repo is Ahmed Amgad's GitHub Pages site. Several apps live here, each built in its own chat:

- `training/` — **HSE Training Tracker**. Before working on it, read `training/CLAUDE.md` (full handoff notes).
- `touchlock/` — **Touch Lock** Android app (APK built by CI). Read `touchlock/CLAUDE.md` first.
- `powerlock/` — **Aman أمان** (was Power Lock) Android anti-theft app (power menu needs PIN, intruder photos, Telegram, tracking; APK built by CI). Read `powerlock/CLAUDE.md` first.
- `tawasol/` — **Tawasol تواصل** chat app for an old Android 4.4.4 phone via Ahmed's Telegram bot (APK built by CI). Read `tawasol/CLAUDE.md` first.
- `safety-game/` — **Safety Hero بطل السلامة** HSE learning game (PWA). Read `safety-game/CLAUDE.md` first.
- `le3bna/` — **Le3bna لعبنا** 16 two-player games (online, vs computer, or two on one phone) (web games in a KitKat-friendly app, ntfy.sh room; APK by CI). Read `le3bna/CLAUDE.md` first.
- `studio/` — **Studio ستوديو الأغاني** music player for the same KitKat phone (APK by CI, sent via the Tawasol bot `/install studio`). Read `studio/CLAUDE.md` first.
- `haram/` — **ابني الهرم (Haram Stack)** one-tap stacking game with ads (rewarded + interstitial, `ads.js`). Read `haram/CLAUDE.md` first.
- `dawarli/` — **Dawarli دوّرلي** voice assistant that finds photos (on-device AI), videos, songs, files, apps, contacts and does quick phone actions (APK by CI). Read `dawarli/CLAUDE.md` first.
- `khafeef/` — **Khafeef خفيف** compress images/videos/audio in the browser keeping the same format (PWA, ffmpeg.wasm). Read `khafeef/CLAUDE.md` first.
- `nursy/` — **نيرسورا Nursora** (was نيرسي Nursy) nursing-faculty study game (PWA, question bank at the top of `app.js`, lesson screen with videos from `videos.json` before each level's questions, levels/XP/badges/spaced repetition; brand kit `nursy/brand/`; APK = WebShell, release `nursy-latest`). Read `nursy/CLAUDE.md` first.
- `fahhemny/` — **فهّمني Fahhemny** turns study material (text/PDF/images) into a narrated explainer video for free (Gemini free key writes the scenes + voice, or phone voice in the APK; canvas + MediaRecorder render the video; APK = WebShell + own bridge, release `fahhemny-latest`; Nursora intro/outro + «ابعته لدرس نيرسورا» publishes a video to a Nursora lesson). Read `fahhemny/CLAUDE.md` first.
- `mishwari/` — **مشواري Mishwari** work-time tracker (رَكبت العربية → دخلت الموقع → طلعت → نزلت؛ each press takes an in-app camera photo stamped with the time; salary 20000/30 days, Friday = extra day; all data in IndexedDB on the phone; PWA + WebShell APK, release `mishwari-latest/Mishwari.apk`, version `mishwari/android/version.json`; home-screen widget `StepsWidget` with 4 step buttons + 4 long-press shortcuts open the page with `?do=ride|in|out|home`, page reports state via `window.MishwariWidget.state()`; «فلوسي» tab = money in/out/deductions (IndexedDB store `money`) + what work still owes + «📋 اللي عليّا» obligations (store `dues`, DB v3: debt/جمعية/قسط/monthly/once, schedule by payments count, «دفعت» writes an out entry cat `dues`, borrowing = in `loan`, collecting a جمعية = in `gam3eya`; home shows ones due within 3 days; «💚 الصافي» = salary still coming (full − got) − `duesUntil(period end)` + جمعية collections, in «حسابك مع الشغل» + home; a due with `sal` (default for جمعية) comes off the SALARY by itself every month (`salDed` in workMoney, never the pocket, no «دفعت»); money entries saying «جمعية» = kind ded cat gam3eya (migration cv 3)); lock-screen bar `LockBar.java` (ongoing notification, 4 round buttons) + widget → `StepService` records in the background with a silent Camera2 photo (`Shot.java`), queued in prefs by `Steps.java` and imported by the page (`importQueue()` via `MishwariApp.takeQueue/photoData/doneQueue`); money by voice: 💸/💰 on lock bar + widget (tap = record, auto-stop on silence / tap again) and hold-to-talk in «فلوسي» → `VoiceService` (.aac) → `Voice.java` sends it to Gemini (user's free key `S.gkey`, synced in state) for {text, amount, reason, cat}; offline → `VoiceJob` (JobScheduler, network) → page imports via `MishwariApp.takeMoney/voiceData/doneMoney`; overtime = site time (in→out) over `S.hours` (8) × `S.otMult`; side bubble `Bubble.java` (overlay service, «Display over other apps», type specialUse; small see-through circle on the screen edge over any app → tap = 6 small circles pop out around it (steps via StepService, hold 💸/💰 = VoiceService auto=false), drag = move/side, long press = open app; on/off from settings via `MishwariApp.bubble(on)/bubbleState()`, prefs `bubble`; lock screen: `LockFace.java` activity (showWhenLocked, wallpaper theme, own clock/date + embedded `Bubble.Face`, swipe up = requestDismissKeyguard) opened by Bubble on SCREEN_ON while locked when prefs `bubble.lock` (`MishwariApp.bubbleLock/bubbleLockOn/xiaomiPerms`), Xiaomi needs Other permissions → Show on Lock screen + pop-up windows); GPS auto steps `Geo.java` + `GeoReceiver` (play-services-location geofences home 150 m / site 300 m saved by the page via `MishwariApp.geoHere/geoOn/geoPerm/geoState`, or on the page's map sheet `geoMap()` (vendored Leaflet `mishwari/lib/leaflet`, OSM/Esri tiles, draggable point + radius 50–1000 m → `MishwariApp.geoSet(kind,lat,lng,r)` 2.3+, radius stored as `r` in the fence JSON); 2.4+: `GeoWatch` foreground service (type location, fused HIGH_ACCURACY 60 s / 15 m) → `Geo.fix` (inside < r, outside > r + max(30, acc), fixes > 120 m ignored) → `Geo.at` (acts only on change; geofences go through it too, prefs st_home/st_site), late confirm alarm also checked on each fix; map sheet shows live blue dot + accuracy + heading cone (watchPosition + deviceorientationabsolute); page loader is `loadLeaflet()` (NOT `leaflet`, Leaflet overwrites window.leaflet); leave home 3–13h → ride (confirmed after 10 min), enter site → in, leave site → out (15 min), enter home → home; time = crossing time, no photo; needs location «Allow all the time»); in-app update `Updater.java` (silent on Android 12+ once it installed itself: auto check hourly → downloads `upd.apk` → installs with USER_ACTION_NOT_REQUIRED on `MainActivity.onStop`; else dialog; PackageInstaller session, reads release `mishwari-latest/version.json` uploaded by CI — bump `mishwari/android/version.json` + `notes` for each APK; page-only changes need NO APK, the app loads the live site). Code notes at the top of `mishwari/app.js`.
- Other folders (`rehla/`, `souq/`, `souq-el-mantka/`, root portfolio files) belong to other apps/chats; leave them alone unless asked.

## Ahmed's phone (use this for every Android app / phone question, in any chat)
- **Xiaomi REDMI Note 15 Pro 5G**, Xiaomi **HyperOS 3.0.305.0** (WPPMIXM), **Android 16**, security patch 2026-05-01, 256 GB.
- Phone language is **English**: when giving him steps, write the menu/setting names in English exactly as on screen (rest of the message in Egyptian Arabic).
- Xiaomi-specific: sideloaded apps need "Autostart" on + battery "No restrictions"; accessibility services of
  sideloaded apps need "Allow restricted settings" first; HyperOS UI lives partly in `miui.systemui.plugin`.

Publishing: GitHub Pages serves `main`. Always `git fetch origin main && git merge origin/main` before pushing, because other chats push there too.

## Shared code for all Android apps (`shared/`) + remote switch
- `shared/android/java/io/github/ahmedamgod/shared/` is code used by EVERY Android app: each app's `app/build.gradle` has
  `sourceSets { main.java.srcDirs += '../../../shared/android/java' }`, and every APK workflow also runs on `shared/android/java/**`.
  **Edit shared code once there; never copy it into an app.** A push to main rebuilds all 12 APKs (bump each app's version.json if phones should get it).
  Shared code must compile on every app: Java 8 (le3bna/studio/tawasol are Java 8 and minSdk 19 / Android 4.4), no app-specific imports.
- `Gate.java` (package `io.github.ahmedamgod.shared`, apps `import io.github.ahmedamgod.shared.Gate;`) reads `gate.json` (site root, served from `main`).
  `MainActivity.onCreate` calls `Gate.attach(this, "<id>")` (ids: khafeef, safety, touchlock, aman, tawasol, le3bna, studio, dawarli, souq, haram, rehla, training, nursy, fahhemny, mishwari);
  background services call `Gate.guard(this)` (after `startForeground` in foreground services) and stop when blocked. KitKat apps' own `Net.openGet` is used
  automatically (reflection) for TLS.
- gate.json `all` = every app: `off` (+ `title`/`msg`) stops all apps, `notice` = non-blocking message shown once (new text shows again), `offlineDays`.
  `apps.<id>` = one app, its non-empty values win: `min` (versionCode below it → "لازم تحدّث" dialog, only update/exit), `off`, `title`/`msg`, `notice`, `url`
  (APK link), `offlineDays` (0 = off). Last answer cached in prefs `gate`; unreadable file = keep last answer, never seen = allowed.
- **Websites as apps** (`haram/android`, `rehla/android`, `training/android`, `nursy/android`): each is only a 5-line `MainActivity extends WebShell`
  (`shared/android/web/java/.../shared/WebShell.java`, added by those apps' `sourceSets` next to `shared/android/java`; their workflows run on
  `shared/android/**`). WebShell loads the LIVE site when online (website updates need no APK) and works with NO internet even on the very first open: CI runs
  `shared/android/web/bundle.py <app>` which packs the app folder + /shared/web + CDN files listed in `<app>/android/offline-urls.txt` into
  assets/web-bundle; offline (or when the live page fails) WebShell answers requests from it (also for the service worker). Tested on an emulator in
  airplane mode (all 4 open). A new website app: add the bundle step to its workflow (+ paths `'<app>/**'`, `'shared/web/**'`) and list its CDN files; attaches Gate, and gives the page
  Notification/showNotification → Android notifications, speechSynthesis → phone TTS, navigator.share, camera/mic (getUserMedia), location, file picker
  (+camera), downloads (http/blob/data → Downloads), back = page back, other links open outside. Pages can detect it: `window.AhmedApp` /
  UA `AhmedApp/<id>`. Version: `<app>/android/version.json`. APKs: releases `haram-latest/Haram.apk`, `rehla-latest/Rehla.apk`,
  `training-latest/HSETraining.apk`, `nursy-latest/Nursy.apk`. Another website → copy one of these `android/` folders + workflow, change package/URL/id, new keystore.
- **«عن المطوّر» card in every app** (he asked: who made the apps + his phone + contact for problems/feature ideas). ONE design, two copies of
  the same thing: `shared/android/java/.../shared/About.java` (`About.card(activity, appName, dark)` / `About.show(activity, appName)`) and
  `shared/web/about.js` (`AhmedAbout.card(appName, {dark, version})` / `.open()` / `.button()`). Name, role, phone, WhatsApp number and text come from
  **gate.json `dev`** (change his number there once; apps fall back to built-in defaults). Buttons: واتساب, اتصال, اقترح ميزة, بلّغ عن مشكلة (WhatsApp
  message with app name + version + phone model). Where: touchlock/powerlock = card at the end of the main screen; studio ⋮ menu, dawarli ⚙️,
  tawasol settings = dialog item; safety home, khafeef bottom, le3bna ⚙️ settings, rehla حسابي, souq حسابي = card; haram home = «عن المطوّر» button;
  training = button under "Created by Ahmed Amgad". Apps that bundle their web files (khafeef, safety, le3bna) get `about.js` copied in as
  `ahmed-about.js` by CI/gradle, and the page falls back to the site copy in a browser. **New app: add the card too.**
  Old Android (KitKat) shows 💻 instead of 👨‍💻 (no ZWJ emoji there).
- To force everyone onto a new version (ads, subscription…): ship the APK first, then set that app's `min` to the new versionCode in gate.json and push to main.
- **New app?** Add the `sourceSets` line + `'shared/android/**'` to its workflow paths, call `attach` + `guard`, add it to gate.json.
  Versions installed before the switch was added don't have it.
