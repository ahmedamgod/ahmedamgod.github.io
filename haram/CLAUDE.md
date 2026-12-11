# ابني الهرم (Haram Stack) — notes for Claude

One-tap isometric stacking game for Ahmed, made to earn money from ads. Live at https://ahmedamgod.github.io/haram/ (PWA, Arabic RTL, Egyptian dialect). Plain HTML/CSS/JS, canvas 2D, no build, no libraries.

| File | What |
|---|---|
| `index.html` | Shell: canvas, HUD (score/combo/milestone), coin bar, screens `#home`, `#over`, bottom sheet `#shop`, toast. Bump `?v=N` on css/js when changing them (and in `sw.js` SHELL + CACHE name). |
| `game.js` | Everything else. Save in localStorage `haram_v1` (`best, coins, skin, owned, snd, day, streak, games`). World units: base block 100×100, layer height `LH` 22, slide range `RANGE` 160, perfect tolerance `PERF` 4. Iso projection `P(x,y,z)`; `box()` draws a block (top/left/right faces). Moving stone alternates axis x/z; cut → debris; ≥3 perfects in a row grows the stone back. Coins: 1 per perfect, +1 per 5 floors, +3 every 5-combo, daily gift 20..80 (streak). `SKINS` (shop, prices), `MILES` (funny Egyptian height milestones, also the game-over title). Sky goes day → sunset → night with height; desert + pyramids + clouds parallax. `_dbg` for Playwright (`perfect()`, `place()`, `state`, `score`, `S`). |
| `ads.js` | `Ads.interstitial(name, done)` and `Ads.rewarded(name, cb(ok))`. Back-ends: `window.HaramAds` (future Android app with AdMob, calls `window.onAdResult(tag, ok)`), else AdSense **H5 Games Ads** (Ad Placement API) when `AD_CLIENT` is set, else DEMO (fake 3-s ad, rewards given, interstitials skipped). |
| `sw.js` | Network-first, same-origin only (never caches ads). |

Ad placements: rewarded «كمّل من مكانك» (once per run, score ≥ 3), «ضاعف العملات ×2», shop «شوف إعلان وخد 30 عملة»; interstitial on every 2nd «العب تاني» and on 🏠 (Google's frequency hint 45s caps it).

To go live with ads on the web: AdSense account → put `ca-pub-…` in `AD_CLIENT` (keep `AD_TEST` true until approved) → `ads.txt` at the domain root (`/ads.txt` in this repo: `google.com, pub-XXXX, DIRECT, f08c47fec0942fa0`). AdSense usually needs a domain you own (a github.io subdomain is often refused), so a custom domain or an Android build with AdMob is the realistic path.

## Android app (`haram/android/`)
A WebView app (shared `WebShell`, see root CLAUDE.md) that loads the live site: APK at releases `haram-latest/Haram.apk`, gate id `haram`.
Website changes reach it with no new APK. AdMob is not in it yet: `ads.js` already looks for `window.HaramAds` (to add in a `MainActivity` bridge
once there is an AdMob account); until then the app runs ads.js in DEMO mode (AdSense web ads are not allowed inside a WebView).
