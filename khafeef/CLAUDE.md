# Khafeef خفيف — notes for Claude

Compress images / video / audio **in the browser, keeping the same format** (Ahmed asked: "compress without changing the format").
Live at https://ahmedamgod.github.io/khafeef/ (PWA, Arabic RTL, Egyptian dialect). Plain HTML/CSS/JS, no build. Nothing is uploaded.

| File | What |
|---|---|
| `index.html` / `style.css` | UI: pick/drop zone, options (level 0/1/2 = خفيف/متوسط/قوي, max side `#res`, `#mute` = drop video audio), item list, sticky action bar. Bump `?v=N` (and in `sw.js`). |
| `app.js` | Everything. **Size groups (1.2)**: `#sizes` card (shown with 2+ items): sort `sortMode` add/big/small (also reorders `items` = the queue order), split points `#cuts` in MB (saved in localStorage `khafeefCuts`) → `groups()`, group headers `.grp` in the list + `#chips`, each with ✕ remove; `#rmin/#rmax` remove a size range; `removeItems()` has a 7 s undo (`#undo`). `run()` always takes the next `wait` item in list order. `EXT` → format id, `KIND` = img / gif / vid / aud. Queue `run()` processes `wait` items one by one; result smaller than 98% of the original → `done` (download `name-small.ext`, share, preview), else `same` ("already compressed", original kept). |
| `png-worker.js` | PNG via UPNG.js (`lib/UPNG.js` + `lib/pako.min.js`): lossy color quantization 256/128/64, stays PNG. |
| `lib/ffmpeg/` | `@ffmpeg/ffmpeg` 0.12.15 ESM (MIT), vendored so its module worker is same-origin. `lib/ffmpeg-core.js` = `@ffmpeg/core` 0.12.10 single-thread (no COOP/COEP needed on GitHub Pages). The 32 MB `ffmpeg-core.wasm` is NOT in git: downloaded from jsdelivr (unpkg fallback) with progress on first use and kept in Cache Storage `khafeef-core`. |

Per format (`ffArgs`): JPEG/WebP = canvas `toBlob` q .82/.70/.55; MP4/MOV/M4V/3GP/MKV = libx264 veryfast crf 25/28/32 + aac; WebM = libvpx realtime + opus;
AVI = mpeg4 q + mp3; GIF = palettegen/paletteuse (colors 256/128/64, level 2 also fps=10); MP3/M4A/AAC/OGG/OPUS = lower bitrate same codec;
WAV = s16 (+mono, +22.05 kHz); FLAC = level 12 s16 (+mono, +32 kHz). `maxSide()` caps the long side (auto: images 2560/1920, video 1920/1280, gif 640/480 for levels 1/2).
Input is mounted with WORKERFS (no copy into memory), fallback `writeFile`. Progress = `time=` / `Duration:` from the ffmpeg log. Stop = `ff.terminate()` (engine reloads next time). Screen wake lock while running.

Test: serve the repo (`python3 -m http.server`), Playwright `route()` the jsdelivr wasm URL to a local copy from `npm pack @ffmpeg/core@0.12.10`, `setInputFiles('#pick', …)`, click `#go`, read `window._khafeef.items`.

## Android app (APK)
- `android/` = WebView shell (Java, deps: only Media3 transformer/effect/common 1.4.1 (AndroidX on), minSdk 24, targetSdk 34), like Safety Hero's. Serves `assets/web/` under the fake origin
  `https://app.khafeef.local/`, UA gets `KhafeefApp/<versionCode>` → `app.js` sets `APP = window.Android`.
- Web files + `ffmpeg-core.wasm` are NOT duplicated in git: `.github/workflows/khafeef-apk.yml` copies `index.html style.css app.js png-worker.js version.json icon.svg icon-192.png fonts lib`
  into the assets, `npm pack`s `@ffmpeg/core@0.12.10` for the wasm (bundled → works offline), builds, publishes release `khafeef-latest`
  (https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/khafeef-latest/Khafeef.apk). Add new web files to that `cp` line.
- Bridge `window.Android`: `saveBegin(name,mime)` → handle | `perm` | `err:…`, `saveChunk(h, base64)` (app.js sends 3 MB slices), `saveEnd(h,mime)` → `{ok,uri|path,where}`
  (MediaStore → Pictures|Movies|Music/Khafeef; Android 7-9 writes the public folder with WRITE_EXTERNAL_STORAGE), `saveAbort`, `share(uri,mime)`, `open(uri,mime)`,
  `keepAwake(bool)` (FLAG_KEEP_SCREEN_ON while compressing), `takeShared()` → `[{url,name,type,size}]` for files shared INTO the app (SEND/SEND_MULTIPLE
  image/video/audio; served at `/shared/N`, page fetches them into `File`s; `window.onShared()` on a new share), `versionCode()`, `openUrl()`.
  File input → `onShowFileChooser` (GET_CONTENT, multiple). Back: `window.appBack()` closes a preview, else the task goes to background (compression continues).
- In the app the "download" buttons become 💾 احفظ / ✔ اتحفظ · افتح / ↗ شارك and «احفظ الكل»; no service worker. On the website, Android browsers get a «حمّل التطبيق» card.
- Updates: the app fetches the LIVE `khafeef/version.json`; higher `versionCode` → «حدّث التطبيق» card opening the APK link. **Bump `version.json` for every APK release.**
- Signing key `android/app/khafeef.jks` (password `khafeef`, alias `khafeef`) is committed on purpose; never replace it.
- **Hardware MP4 path (1.1)**: ffmpeg.wasm is single-threaded and slow on phones (a 450 MB video = over an hour), so in the app MP4/M4V items with a content uri
  (`it.src`, from `Android.takePicked()` matched by name+size after the file chooser, or from `takeShared()` `uri`) go to `Android.hwCompress(id, uri, level, maxSide, mute)`
  = Media3 Transformer, H.264 hardware encoder, `Presentation` scale-to-fit, bitrate = w*h*fps*bpp (bpp .11/.075/.05, ≤ 75% of the original), HDR tone-mapped to SDR,
  audio passed through. Progress/done/err come back via `window.onHw(id, ev, val)`; output in `cacheDir/hw/` (cleared at start), served at `/hwout/<file>`,
  saved with `Android.saveCopy(path,name,mime)` (native copy, no base64). Stop → `hwCancel()`. If the hardware path fails, app.js falls back to ffmpeg.
  Shared-in MP4s are "lazy" (no bytes copied into JS unless the ffmpeg fallback needs them, `realFile()`).
- **Delete originals (1.4)**: option `#delorig` (app only, localStorage `khafeefDel`) runs `deleteOriginals()` at the end of `run()` and after «احفظ الكل»; per item «🗑 امسح الأصلي» (`rmorig`).
  Only items `done` + saved + with `it.src`. Java `deleteOriginals(json [{id,uri}])` → `mediaUri()` (MediaStore uri, documents via `MediaStore.getMediaUri`) →
  one `MediaStore.createDeleteRequest` system confirmation (Android 11+), else `DocumentsContract.deleteDocument`; answer via `window.onDeleted({deleted,failed})`.
  Saved copies get the original's DATE_TAKEN (`saveBegin/saveCopy` take `src`) so they stay in the same place in the Gallery. Deleted items lose «اضغط تاني».
- **Background (1.5)**: HyperOS freezes background apps, so `run()` calls `Android.bgStart()` → `WorkService` (foreground service, type dataSync, partial
  wake lock ≤ 6 h, asks POST_NOTIFICATIONS once) + `setRendererPriorityPolicy(IMPORTANT, false)` keeps the WebView renderer alive. `setProg` → `bgProgress(title,text,pct)`
  (notification, throttled 0.8 s); end → `bgDone(title,text)` stops it and posts a "done" notification if the app isn't visible. The system delete confirmation can't
  open from the background → `pendingDel`, run on `window.onAppResume()` (Java `onResume`). Swiping the app away from Recents still kills the page.
- **Original date/time (1.6)**: every save goes through `publish(file,name,mime,src)`: bytes land in `cacheDir/save/*.tmp` (or the hw output), then
  `Meta.time()` finds when the original was taken (MediaStore DATE_TAKEN → photo EXIF → video METADATA_KEY_DATE → last modified) and `Meta.fix()` writes it:
  photos (JPEG/PNG/WebP) get the original's EXIF copied with androidx ExifInterface (dates, offsets, camera, GPS; orientation → normal), MP4/MOV/3GP/M4A get
  mvhd/tkhd/mdhd creation+modification times patched in place (`mp4Time`, 1904 epoch), every file gets setLastModified + DATE_TAKEN (set again after
  IS_PENDING=0 because the scan can overwrite it). Metadata errors never fail a save. The website version can't set file dates (browser downloads).
