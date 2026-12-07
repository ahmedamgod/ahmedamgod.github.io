# Safety Hero (بطل السلامة) — notes for Claude

HSE learning game for Ahmed, live at https://ahmedamgod.github.io/safety-game/ (PWA, works offline, Arabic RTL, Egyptian dialect).
Plain HTML/CSS/JS, no build, no libraries. All graphics are inline SVG drawn in code.

| File | What |
|---|---|
| `index.html` | Shell: splash, 3 screens (`#home`, `#play`, `#result`), bottom sheet, toast, confetti canvas. Bump `?v=N` on css/js when changing them (and in `sw.js` SHELL + CACHE name). |
| `art.js` | Drawings: `W()` small worker, two hazard-hunt scenes (`SCENES.site`, `SCENES.wh`, each with `hazards` = tap circles + tips), PPE character `BODY` + overlays `OV`, fire objects/flames/extinguishers, ISO-7010-style safety signs, level icons. |
| `game.js` | Content (`LEVELS`, `PPE_TASKS`, `FIRES`, `TF`, `TIPS`, `RANKS`), state in localStorage `safetyhero_v1`, WebAudio sfx, and the 5 modes: `hunt`, `ppe`, `fire`, `signs`, `tf`. Each mode calls `api.end(score0to1, learnList)`; stars: ≥90% 3, ≥70% 2, ≥50% 1. A level unlocks when the previous has ≥1 star. |
| `sw.js` | Network-first service worker. |

To add a level: push to `LEVELS` (type = one of the modes) and add content. To add a hazard: draw it in the scene and add a `{id,x,y,r,t,tip}` entry (scene viewBox 400x600; keep circles from overlapping).

## Android app (APK)
- `android/` = native WebView shell (Java, zero deps, minSdk 24, targetSdk 34). `MainActivity` serves the game from
  `assets/game/` under the fake origin `https://app.safetyhero.local/` (so localStorage works), adds `SafetyHeroApp` to the
  user agent (the web page hides its "download the app" card then), routes the back button to `window.appBack()`,
  and checks the live `version.json` to offer an update dialog.
- The web files are NOT duplicated in git: workflow `.github/workflows/safety-apk.yml` (main only, on any `safety-game/**` change)
  copies `index.html game.css art.js game.js icon.svg icon-192.png fonts/` into the assets, builds, and publishes to release
  `safety-latest`. APK: https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/safety-latest/SafetyHero.apk
  If you add a new web file, add it to that `cp` line.
- To ship an update to installed apps: bump `version.json` (`versionCode` +1). Signing key `android/app/safetyhero.jks`
  (password `safetyhero`) is committed on purpose; never replace it.
- Fonts are bundled in `fonts/` (Cairo variable woff2), no Google Fonts call.
