# Safety Hero (بطل السلامة) — notes for Claude

HSE learning game for Ahmed, live at https://ahmedamgod.github.io/safety-game/ (PWA, works offline, Arabic RTL, Egyptian dialect).
Plain HTML/CSS/JS, no build. 2D graphics are inline SVG drawn in code; the 3D level uses three.js r170 bundled in `lib/` (MIT).

| File | What |
|---|---|
| `index.html` | Shell: splash, 3 screens (`#home`, `#play`, `#result`), bottom sheet, toast, confetti canvas. Bump `?v=N` on css/js when changing them (and in `sw.js` SHELL + CACHE name). |
| `art.js` | Drawings: `W()` small worker, two hazard-hunt scenes (`SCENES.site`, `SCENES.wh`, each with `hazards` = tap circles + tips), PPE character `BODY` + overlays `OV`, fire objects/flames/extinguishers, ISO-7010-style safety signs, level icons. |
| `game.js` | Content (`LEVELS`, `PPE_TASKS`, `FIRES`, `TF`, `TIPS`, `RANKS`), state in localStorage `safetyhero_v1`, WebAudio sfx, and the 5 modes: `hunt`, `ppe`, `fire`, `signs`, `tf`. Each mode calls `api.end(score0to1, learnList)`; stars: ≥90% 3, ≥70% 2, ≥50% 1. A level unlocks when the previous has ≥1 star. |
| `world.js` | ES module, loaded on demand by the `world` mode: **3D construction-site inspection round** (level `world`, `free: true`, second featured card). Gate with PPE check (helmet+vest+boots required), site with building/scaffold/crane+suspended load/excavator/trench/generator/welding/yard/container, walking & working NPCs, moving truck + forklift. 15 `items` (10 hazards + 5 safe) inspected with the 🔍 button and judged from 3 options. Player health: truck/forklift hits, standing under load, excavator swing zone, trench, oil spill. Joystick left half, camera drag right half (WASD/QE on desktop), minimap, pause menu. Score = 80% correct judgments + 20% health (x0.5 if dead). Camera collision uses `occ` meshes. Exports `startWorld({tone,sfx,buzz,onEnd,onExit})` → `{stop, back}`. |
| `solar.js` | ES module, loaded on demand by the `solar` mode (level `solar`, `free`, first featured card): **3D solar-plant site, GTA-style missions** (`MIS`: arrive → permit (TBT, hierarchy of controls, attachments RA/MS/TBT/checklists/competency, 4 signatures مقاول الباطن then المقاول الرئيسي) → equip (new loader inspection, random `EQ_BAD`) → patrol (6 violations) → nearmiss → heat → drill (assembly point) → close permit). Car from camp: asphalt fog (lights, limit 80) → track 60/40 → site 20 (`zoneAt(z)`); gas/brake pedals + limiter 🔒; `F` out/in, `L` lights. Site split into 6 `BLOCKS` (B1..B6). Machines work only after the permit; movers with/without flagman. `items`: `V` violation (then Observation ACT/COND), `G` safe, `D` paperwork (on foot). Inspect panel has ↩ back button; a correct violation opens `obsForm` (type ACT/COND → consequence → risk, data in `OB[id]` = {cq,cw,rk,fx,fix}) and then `OB[id].fix()` animates the correction in the scene (`goTo()` scripted walks). `N` items (`kind:'nm'`, e.g. falling steel in B3) and the new-loader item start `hidden`. Far from the car, «اركب» opens `callFlow()`: pick your block (`areaAt`), the car drives along `SITE_ROADS` (`route`/`roadPt`) at 20 km/h. Kiosks: `station()` has an isolation point (`handle`, `lock`), LOTO goes there, not on the cabinet door. Hitting a person (>7 km/h) → `accident()`: crowd + ambulance + Accident question; close pass → player near miss. Distance culling via `cullList`. Score = missions 40% + items 35% + observations 10% + fines 10% + health 5%. `_dbg` (Playwright): `tp(x,z,h)`, `setMission(i)`, `accidentAt`, `permitOk`. |
| (v6) | `game.js`: mode `quiz` (levels `q-*`, banks in `QUIZ` = `[q,right,[wrongs],why]`, 8 random Qs, 25 s). `solar.js`: 3 days — `DN` from `o.day` (localStorage `sh_solar_day`, game.js passes `day` + `restart`), `DAY` config (eq, tbt, q2, mis, fixed items, attachments); `EQS` per-equipment model + checklist; traffic `TPATH`/`updTraffic` (oncoming cars); fog band `fogAt(z)` → zone «شبورة» limit 40; gas pedal = cruise (speed holds on release); green arrow; day missions spill/fire/firstaid/storm. |
| `version.json` | `versionCode`, `versionName`, `date`, `notes[]`, `history[]`. The game shows "what's new" once per version and a changelog (footer link). In the app it fetches the LIVE copy and shows an update card; **bump it for every release** and write the notes in Egyptian Arabic. |
| `sw.js` | Network-first service worker. |

To add a level: push to `LEVELS` (type = one of the modes) and add content. To add a hazard: draw it in the scene and add a `{id,x,y,r,t,tip}` entry (scene viewBox 400x600; keep circles from overlapping).

## Android app (APK)
- `android/` = native WebView shell (Java, zero deps, minSdk 24, targetSdk 34). `MainActivity` serves the game from
  `assets/game/` under the fake origin `https://app.safetyhero.local/` (so localStorage works), adds `SafetyHeroApp` to the
  user agent (the web page hides its "download the app" card then), routes the back button to `window.appBack()`,
  and exposes `window.Android` (`versionCode()`, `downloadUpdate()`): the page shows the update card, the app downloads the
  APK with DownloadManager (progress → `window.onUpdateProgress(pct)` / `onUpdateState('perm'|'fail'|'idle')`), asks for
  "Install unknown apps" if needed, then opens the installer. (v1.0 had a native dialog instead.)
- The web files are NOT duplicated in git: workflow `.github/workflows/safety-apk.yml` (main only, on any `safety-game/**` change)
  copies `index.html game.css art.js game.js world.js solar.js version.json icon.svg icon-192.png fonts/ lib/` into the assets, builds, and publishes to release
  `safety-latest`. APK: https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/safety-latest/SafetyHero.apk
  If you add a new web file, add it to that `cp` line.
- To ship an update to installed apps: bump `version.json` (`versionCode` +1). Signing key `android/app/safetyhero.jks`
  (password `safetyhero`) is committed on purpose; never replace it.
- Fonts are bundled in `fonts/` (Cairo variable woff2), no Google Fonts call.
