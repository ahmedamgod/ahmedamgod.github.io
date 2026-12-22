# ورقة Waraqa — notes for Claude

Document scanner like CamScanner (Ahmed: «عايز تطبيق يعمل زي كام سكانر»). No ads, no watermark, no account, nothing uploaded.
Live at https://ahmedamgod.github.io/waraqa/ (PWA, Arabic RTL, Egyptian dialect). Plain HTML/CSS/JS, no build.

| File | What |
|---|---|
| `scan.js` | The image maths, no DOM, also runs in node. `detect` = colour gradients → thinned edges → Hough lines → best 2×2 lines scored by edge support + area + same-side brightness, then a sub-pixel refit; **280 px input works better than bigger** (table grain and small print vanish), 460 is the second try. `warp` = perspective with the paper's true aspect (Zhang), snaps to A4 within 7%, 0.5% inset. `filter`: magic / gray / bw divide by a map of the empty paper (`paper()`: max → min → mean), which removes shadows. |
| `scan-worker.js` | Runs scan.js off the screen thread. |
| `app.js` | Everything else: IndexedDB `waraqa` (docs, pages with original + finished + thumbnail blobs), screens as history entries (back button works; `go/swap/back`), `add()` saves the raw photo at once (`raw` page) and `finish()` crops/cleans it in the background, `resume()` finishes leftovers after a restart, camera with live outline + auto shoot (`look`, 4 still frames, own worker; no review between shots: Ahmed asked to shoot page after page without seeing each one; `moved()` re-arms when a page is turned), crop with loupe, `makePdf` (own PDF writer, JPEG pages; sizes auto / A4 / card = 2 photos per A4 at 85.6 mm), `ocr`. Settings in localStorage `waraqa`. |
| `lib/ocr/` | tesseract.js 7.0.0 + core 7.0.0 (simd-lstm) + `ara`/`eng` best_int data (gzipped, but named without `.gz`: the Android build unpacks and renames `.gz` assets), vendored (8 MB, loaded only on «النص», then cached by `sw.js` in `waraqa-lib-1`; change that name if you replace the files). |

Page change: bump `?v=` in `index.html`, `V` in `app.js` and `CACHE` in `sw.js`. No APK needed.

## Android (`android/`)
WebShell (`/shared/android/web`) + `window.WaraqaNative` (see the comment in `MainActivity.java`): `scan()` = Google's ML Kit document scanner
(already cropped and cleaned pages, so they come in with filter `orig`; not available → `noscan` → our camera; OFF by default since 1.1 because it shows every photo for review, switch `S.gscan` in ⚙️), `share`/`save` of real files
(PDF → Documents/Waraqa, pictures → Pictures/Waraqa), pictures shared INTO the app from Gallery/WhatsApp.
Release `waraqa-latest/Waraqa.apk` by `.github/workflows/waraqa-apk.yml` on push to main. **Bump `android/version.json` for every APK.**
Key `android/app/waraqa.jks` (password `waraqakey`, alias `waraqa`) is committed on purpose; never replace it.

## Test
Serve the repo root, Playwright with `--use-fake-device-for-media-stream --use-file-for-fake-video-capture=x.mjpeg` for the camera, `setInputFiles('#pick', …)` for photos.
The ML Kit screen can only be tested on a real phone.
