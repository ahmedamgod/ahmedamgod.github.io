# نيرسورا Nursora (was نيرسي Nursy) — handoff notes

**Name/brand**: renamed to **Nursora نيرسورا** (Ahmed chose it; "Nursy" is taken on Google Play and NURSYS is a US trademark).
Folder/URL `nursy/`, package `io.github.ahmedamgod.nursy`, gate id `nursy`, storage `nursy_v1` stay on purpose (installed APK + links keep
working; pick a new package id before Google Play). Brand kit in `brand/` (logo.svg = icon.svg, wordmark.svg, README with colors + legal
notes: no red cross / Red Crescent emblem, no caduceus; do a trademark search before Play). Logo = white "n" arch + gold lamp dot on a
teal→indigo rounded square; `ART.logo()` in app.js is the same drawing (top bar), Fahhemny draws it on canvas for video intros.

Educational quiz game (PWA, Arabic RTL) for nursing-faculty students. Built from Ahmed's 9 first-year textbooks (PDFs he
uploaded in the chat): Medical-Surgical Nursing theory + practical, Internal Medicine, General Surgery, Critical Care &
Emergency (theory + procedures), Principles of Behavior in Health & Illness, Health Assessment, English for Nursing.
Some of those books say "second year" on the cover; Ahmed said they are الفرقة الأولى, so all subjects are `year: 1`.

Live: https://ahmedamgod.github.io/nursy/ (after merge to main). No build step, no libraries.

## Files
- `index.html` — shell: `<main id="app">`, bottom nav, `<canvas id="fx">` (confetti), loads `../shared/web/about.js` (falls back to the site copy) then `app.js`.
- `app.js` — **part 1 = QUESTION_BANK at the top** (edit questions there directly), then `YEARS`; **part 2 = engine**
  (settings, localStorage, WebAudio sounds, animated SVG art `ART.*`, UI icons `IC.*`, confetti `FX`, ranks, badges, router, views, quiz engine).
- `styles.css` — light theme (default follows the phone) + `:root.dark`; all SVG animation keyframes are at the end (`.a-beat`, `.a-breathe`…).
- `manifest.json`, `sw.js` (network-first, cache fallback; cache `nursy-vN`), `icon.svg`, `icon-192.png`, `icon-512.png`, `fonts/` (Cairo, copied from safety-game).

## Question format (all in English like the exams; explanation `e` in Egyptian Arabic)
- `{t:'mcq', q, o:[correct, …], a:0, e}` — correct is always index 0; the engine shuffles.
- `{t:'tf', q, a:true|false, e}`
- `{t:'match', q:'وصّل …', p:[[left,right]×4], e}` — matching is checked by right-side TEXT, so two equal right texts are fine.
- `{t:'fill', q:'… ____ …', a, o:[a, distractors…], e}` — one blank, word-bank chips.
Subject: `{id, year, title, en, icon, color, levels:[{title, questions}]}`; icons: heart, lungs, syringe, stethoscope, scalpel,
heartbeat, brain, clipboard, book, cell, pill, kidney. 8 subjects, 57 levels, 584 questions (v1.0.0).

## Lessons (شرح) before the questions
Tapping an open level opens `VIEWS.lesson`: lesson video (from `videos.json`) or a «جاي قريب» placeholder, then «أهم المعلومات»
= every question of the level as a fact (correct answer + explanation in `<details>`), then «ابدأ الأسئلة» (act `play` → `startLevel`).
`ACTS.level` = open lesson, `ACTS.play` = start round (result «حاول تاني» uses play, «راجع الشرح» goes back to the lesson).
`videos.json` = `{ "<subjectId>-<level number from 1>": {url, title, date, asset, type} }`, loaded at boot (no-store, cached in
localStorage `nursora_videos`); levels with a video show «فيه فيديو شرح». Watching a video to the end once = +15 XP (`st.watched`).
**Fahhemny writes videos.json itself** (its «ابعته لدرس نيرسورا» button: video → release `nursora-videos` asset, then a commit to main).
sw.js never caches videos (mp4/webm/range) and goes network-first for videos.json. nursy-apk.yml ignores `nursy/videos.json`.

## Languages (two separate settings, downloadable packs)
- Settings «اللغة»: **لغة التطبيق** `st.settings.lang` 'ar' (default) | 'en' = screens, explanations, videos (+ `dir`/`lang` on <html>);
  **لغة الأسئلة** `st.settings.qlang` 'en' (default, like exams) | 'ar'.
- Packs in `lang/` (NOT in app.js, fetched only when chosen, cached in localStorage `nursora_pack_en` / `nursora_pack_ar` + SW → offline after first download):
  `lang/en.json` = `{v, ui:{arabic UI text: English}, levels:{sid:[level titles]}, e:{sid:[[explanations]]}, mq:{sid:[[English match prompts]]}}`;
  `lang/q-ar.json` = `{v, q:{sid:[[{h, q, o|p}|null]]}}` (o = same order as bank, so o[0] stays correct; h = FNV hash of the English q —
  if a bank question changes, its translation is ignored until re-translated). English course (`english`) = null (stays English).
  Translations were written by Claude by meaning (not word-for-word), medical terms kept in English.
- Code: `L('نص عربي {x}', {x})` for every UI string (key = the Arabic text; missing key → Arabic shows), `locQ(q, ref)` localizes a question when
  a round starts and in lesson facts, `subjTitle/lvTitle/yearTitle`, `setLang`, `PACK_VER` (bump + pack `v` after editing a pack).
- **Adding/changing questions or UI text**: add the English to `lang/en.json` ui / e / levels / mq and the Arabic to `lang/q-ar.json` (with `h`),
  then bump `v` in the pack and `PACK_VER`.
- Videos per language: videos.json key `<sid>-<n>` = Arabic, `<sid>-<n>.en` = English; if missing, the other language shows with a note.
  Fahhemny publishes English-voice projects to the `.en` key (and uses the English explanations from lang/en.json as material).

## Game rules
- Level unlocks when the previous one is passed with ≥70% right on the first try (`APP.passPercent`). Stars: 90/80/70%.
- A wrong question is pushed to the END of the same round (must be answered right before the round ends) and saved in the
  review bank (Leitner boxes: today → 1 day → 3 days → 7 days → removed; `REVIEW_DAYS`). Home «مراجعة الأخطاء» plays due ones.
- «تحدي سريع» = 10 random questions from unlocked levels of all subjects.
- XP: 10 first try + combo bonus (2 per streak step, max +10), 4 on a retry, 6 in review, +30 first pass, +10 per new star. 11 ranks (`RANKS`).
- Badges `BADGES` (16 general + one per subject, auto-generated from the bank). Day streak.
- Saved in localStorage key `nursy_v1` (`st`). Settings: sound, dark, calm (less motion). Reset in settings.
- «عن المطوّر» card is in the settings screen (`AhmedAbout.card('نيرسورا', …)`).

## Adding a later year
Push new subjects with `year: 2` etc.; the year tabs already exist (`YEARS`), empty years show "قريبًا".
After editing any file: bump `CACHE` in `sw.js` and the `?v=` in index.html + sw.js SHELL.

## Android APK (`nursy/android`)
Same as haram/rehla/training: a 5-line `MainActivity extends WebShell` loading the LIVE site https://ahmedamgod.github.io/nursy/
(so question/website updates need no new APK), gate id `nursy` (in gate.json), package `io.github.ahmedamgod.nursy`,
key `app/nursy.jks` (pass/alias `nursykey`/`nursy`), version in `android/version.json`, launcher icons rendered from `icon.svg`.
Workflow `.github/workflows/nursy-apk.yml` builds on push to main (paths `nursy/android/**`, `shared/android/**`) and publishes
release `nursy-latest` → https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/nursy-latest/Nursy.apk
