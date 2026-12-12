# نيرسي Nursy — handoff notes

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

## Game rules
- Level unlocks when the previous one is passed with ≥70% right on the first try (`APP.passPercent`). Stars: 90/80/70%.
- A wrong question is pushed to the END of the same round (must be answered right before the round ends) and saved in the
  review bank (Leitner boxes: today → 1 day → 3 days → 7 days → removed; `REVIEW_DAYS`). Home «مراجعة الأخطاء» plays due ones.
- «تحدي سريع» = 10 random questions from unlocked levels of all subjects.
- XP: 10 first try + combo bonus (2 per streak step, max +10), 4 on a retry, 6 in review, +30 first pass, +10 per new star. 11 ranks (`RANKS`).
- Badges `BADGES` (16 general + one per subject, auto-generated from the bank). Day streak.
- Saved in localStorage key `nursy_v1` (`st`). Settings: sound, dark, calm (less motion). Reset in settings.
- «عن المطوّر» card is in the settings screen (`AhmedAbout.card('نيرسي', …)`).

## Adding a later year
Push new subjects with `year: 2` etc.; the year tabs already exist (`YEARS`), empty years show "قريبًا".
After editing any file: bump `CACHE` in `sw.js` and the `?v=` in index.html + sw.js SHELL.

## Android APK (`nursy/android`)
Same as haram/rehla/training: a 5-line `MainActivity extends WebShell` loading the LIVE site https://ahmedamgod.github.io/nursy/
(so question/website updates need no new APK), gate id `nursy` (in gate.json), package `io.github.ahmedamgod.nursy`,
key `app/nursy.jks` (pass/alias `nursykey`/`nursy`), version in `android/version.json`, launcher icons rendered from `icon.svg`.
Workflow `.github/workflows/nursy-apk.yml` builds on push to main (paths `nursy/android/**`, `shared/android/**`) and publishes
release `nursy-latest` → https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/nursy-latest/Nursy.apk
