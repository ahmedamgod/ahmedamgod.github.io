# Dawarli دوّرلي — handoff notes for Claude

## What
- Android voice assistant that finds anything on the phone. Owner: Ahmed Amgad (not a programmer). **Talk to him in
  Egyptian Arabic**, short, exact taps; menu names in English (his phone is English, see root CLAUDE.md).
- His ask (11/12/2026): "AI app that controls the phone: I say 'I want a photo with X, Y, Z' and it brings it from the gallery
  or anything from the phone right away". He chose: **free on-device AI** (not a cloud API key); tasks: photos+videos,
  files, open apps/settings, songs/films/apps. He did NOT pick full screen control (accessibility) — don't add it unasked.
- Download page: https://ahmedamgod.github.io/dawarli/
- APK: https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/dawarli-latest/Dawarli.apk
- CI: `.github/workflows/dawarli-apk.yml` → release `dawarli-latest` (+ version.json; the app offers updates on open).
  Always bump `dawarli/version.json` versionCode (and "notes", Arabic) for a release.
- minSdk 29, target/compile 34, Java 17, UI built in code (no XML layouts), Material Light theme, RTL.
  Signing key `app/dawarli.jks` (pass `dawarli`) kept in repo so updates install over the old app.
- No Android SDK in the cloud container (dl.google.com/maven.google.com blocked): compile-check with javac against
  `org.robolectric:android-all:14-robolectric-10818077` (Maven Central) + tiny stubs for the ML Kit classes.

## How it works
- `Indexer` (run by `IndexService` = foreground dataSync with progress notification, and `IndexJob` = JobScheduler:
  content-URI trigger on new images/videos + 3-hourly periodic, 8 min each): for every MediaStore image/video,
  `loadThumbnail(720)` → ML Kit **image labeling** (base model ≈400 English labels, threshold 0.45), **face detection**
  (count), **Latin text recognition** (photos only; ML Kit has no Arabic OCR), and a 40×40 HSV **color** histogram
  (colors ≥ 8 %). Saved in SQLite `dawarli.db` table `media` and kept in memory (`Db`). Deleted media are pruned.
- `Query` (pure Java) understands Egyptian Arabic/English: action type (torch, timer, alarm, volume, call, WhatsApp,
  YouTube, maps, web, camera, settings, open app, files, music, film) or a media search with: concepts (`Ar.CONCEPTS`
  Arabic words → ML Kit labels), colors, date window (امبارح، الشهر اللي فات، من شهرين، 2023، months, seasons),
  source folder (screenshots/WhatsApp/camera…), faces (لوحدي، جماعة، من غير ناس), photo/video, leftover words
  (English/numbers → OCR text + names; Arabic → album/file names only, soft).
- `Search`: media ranking = items matching all concepts/colors/English words ("exact") then partial ("قريبة");
  songs (MediaStore audio), videos by name, files (walks storage, needs **All files access**), apps (labels + `Ar.APP_ALIASES`
  Arabic→English), contacts. `FilesProvider` shares found files read-only.
- `MainActivity`: big mic (RecognizerIntent ar-EG, Google voice typing), text box, examples, results grid (tap = open in
  Gallery, long-press = share / open / «🤖 شايف فيها إيه؟» shows labels, faces, colors, text). Speaks short replies (TTS,
  toggle in ⚙). `MicTile` quick-settings tile and a launcher shortcut open it listening. Also handles ASSIST intent.
- Honest limits to tell him: it can't recognise WHO is in a photo (no face recognition / "me"), only counts faces;
  Arabic text inside photos isn't read; place names need the album/file name (no GPS lookup); the first indexing of a big
  gallery takes a while (≈0.2–0.4 s per photo).
- To test parsing: compile `Ar`+`Query`+`Actions` with the stubs and run sample sentences (see git history of this file).
