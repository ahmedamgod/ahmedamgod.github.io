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

Pronunciation uses the browser's `speechSynthesis` (en-US). Term 2 can be added as more `UNITS` entries (ids 7+).
