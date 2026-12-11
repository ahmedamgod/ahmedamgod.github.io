# Khafeef خفيف — notes for Claude

Compress images / video / audio **in the browser, keeping the same format** (Ahmed asked: "compress without changing the format").
Live at https://ahmedamgod.github.io/khafeef/ (PWA, Arabic RTL, Egyptian dialect). Plain HTML/CSS/JS, no build. Nothing is uploaded.

| File | What |
|---|---|
| `index.html` / `style.css` | UI: pick/drop zone, options (level 0/1/2 = خفيف/متوسط/قوي, max side `#res`, `#mute` = drop video audio), item list, sticky action bar. Bump `?v=N` (and in `sw.js`). |
| `app.js` | Everything. `EXT` → format id, `KIND` = img / gif / vid / aud. Queue `run()` processes `wait` items one by one; result smaller than 98% of the original → `done` (download `name-small.ext`, share, preview), else `same` ("already compressed", original kept). |
| `png-worker.js` | PNG via UPNG.js (`lib/UPNG.js` + `lib/pako.min.js`): lossy color quantization 256/128/64, stays PNG. |
| `lib/ffmpeg/` | `@ffmpeg/ffmpeg` 0.12.15 ESM (MIT), vendored so its module worker is same-origin. `lib/ffmpeg-core.js` = `@ffmpeg/core` 0.12.10 single-thread (no COOP/COEP needed on GitHub Pages). The 32 MB `ffmpeg-core.wasm` is NOT in git: downloaded from jsdelivr (unpkg fallback) with progress on first use and kept in Cache Storage `khafeef-core`. |

Per format (`ffArgs`): JPEG/WebP = canvas `toBlob` q .82/.70/.55; MP4/MOV/M4V/3GP/MKV = libx264 veryfast crf 25/28/32 + aac; WebM = libvpx realtime + opus;
AVI = mpeg4 q + mp3; GIF = palettegen/paletteuse (colors 256/128/64, level 2 also fps=10); MP3/M4A/AAC/OGG/OPUS = lower bitrate same codec;
WAV = s16 (+mono, +22.05 kHz); FLAC = level 12 s16 (+mono, +32 kHz). `maxSide()` caps the long side (auto: images 2560/1920, video 1920/1280, gif 640/480 for levels 1/2).
Input is mounted with WORKERFS (no copy into memory), fallback `writeFile`. Progress = `time=` / `Duration:` from the ffmpeg log. Stop = `ff.terminate()` (engine reloads next time). Screen wake lock while running.

Test: serve the repo (`python3 -m http.server`), Playwright `route()` the jsdelivr wasm URL to a local copy from `npm pack @ffmpeg/core@0.12.10`, `setInputFiles('#pick', …)`, click `#go`, read `window._khafeef.items`.
