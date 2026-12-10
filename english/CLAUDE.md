# English Quest (إنجليزي أولى ثانوي) — notes for Claude

Learning game for English, 1st Secondary (بكالوريا), Term 1 2026-2027, built from Ahmed's study-book PDF
(`English_1st_Secondary_Term_1_Complete.pdf`, 6 units). Live at https://ahmedamgod.github.io/english/ once merged to `main`.
Plain HTML/CSS/JS, no build, Arabic RTL UI (Egyptian dialect), English content LTR (`.en`). PWA (offline via `sw.js`).

| File | What |
|---|---|
| `data.js` | All content: `UNITS[]` → `words` rows `[en, ar, example, emoji, lesson]`, `forms` (word-form MCQ), `syn` (synonym/antonym), `grammarTitle`, `cards` (grammar cards, colours blue/red/green/yellow like the book's pictures), `gq` (grammar MCQ). In every MCQ the **first option is the correct one** (shuffled at runtime). `RANKS` = XP ranks. |
| `app.js` | Hash router (`#`, `#u/<id>`, `#u/<id>/<mode>`, `#boss`), state in localStorage `englishquest_v1` (`xp`, `m` = word mastery 0..3, `best` = stars per `unit-mode`, `streak`, `sound`). Modes: `flash` (flip + swipe flashcards with emoji pictures + TTS), `pic`, `mean`, `spell`, `memory`, `speed` (60s true/false), `gcards`, `gq`, `forms`, `list`; `boss` = 20 mixed questions, 5 hearts. Generic `quiz()` engine (hearts, combo ×2/×3, review list) → `results()` (stars ≥90/70/50%). |
| `style.css` | Look. Don't name a class `.back` (taken by the top-bar back button). |
| `sw.js` | Network-first cache. Bump `?v=N` in index.html + `SHELL` + `CACHE` when changing css/js. |

Pronunciation uses the browser's `speechSynthesis` (en-US), or `Android.speak` in the app. `judge(ok, answer)` = big ✅ صح / ❌ غلط stamp + spoken "Correct!" / "Wrong! The answer is: …" in every mode (Ahmed asked for it). Word games (pic, mean, spell) open `lenPick` first: 10 / 20 / all words (all = unlimited hearts); `byNeed` picks the least-mastered words first. Lesson 5 of each unit = writing terms. `words` picture may be an inline `<svg…>` string (rendered by `P()`), e.g. hieroglyphs. Flashcards: green «حافظها» on the right = swipe right. Term 2 can be added as more `UNITS` entries (ids 7+).

## Android app (APK)
- `android/` = WebView shell (Java, zero deps, minSdk 24, targetSdk 34, portrait), package `io.github.ahmedamgod.englishquest`.
  Serves `assets/game/` under fake origin `https://app.englishquest.local/` (localStorage works), adds `EnglishQuestApp` to the UA.
  `window.Android`: `versionCode()`, `openUrl(url)`, `speak(text, rate)` / `hush()` / `ttsState()` / `ttsSettings()` (phone TTS, en-US —
  WebView has no speechSynthesis), `exit()`. Back button calls `window.appBack()` (returns false on home → app closes).
- Web files are NOT duplicated in git: `.github/workflows/english-apk.yml` (on `english/**` push to main or `ccr-*`) copies
  `index.html style.css data.js app.js version.json icon.svg icon-192.png manifest.webmanifest fonts/` into the assets, builds,
  publishes release `english-latest`. APK: https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/english-latest/EnglishQuest.apk
  If you add a web file, add it to that `cp` line.
- Updates: bump `english/version.json` (`versionCode` +1, `notes[0]` = what's new). The app fetches the live `version.json`
  (needs it merged to `main`) and shows an «تحديث جديد» card that opens the APK link. On the website, Android browsers get a «نزّل التطبيق» card.
- Signing key `android/app/englishquest.jks` (password `englishquest`) is committed on purpose; never replace it (installed apps couldn't update).
