# Word Royale (word-royale/) — handoff notes

- Vocabulary battle-royale for Ahmed (beginner, Egyptian Arabic; phone steps with English menu names). Must run on his old
  **Android 4.4.4 KitKat** phone AND his Xiaomi Android 16.
- **The real game is now Godot: `game/`** (Godot **3.6.1** exactly: last 3.x with minSdk 19; GLES2; 1280x720 landscape).
  Ahmed chose "Godot + you send me the APK". CI `.github/workflows/wordroyale-apk.yml` exports it with the headless editor +
  templates (non-gradle export, so minSdk 19 comes from the template) → release `wordroyale-latest/WordRoyale.apk`.
  Package `io.github.ahmedamgod.wordroyale`, keystore `keystore/wordroyale.jks` (alias/pass wordroyale / wordroyale1).
  Bump `version/code` in `game/export_presets.cfg` on every release.
- Older, obsolete: `Assets/` = Unity 2019.4 Phase 1 (C#, README.md guide) and `preview-android/` (Java WebView preview,
  package ...wordroyale.preview). Kept for reference only; CI no longer builds them.

## Godot game layout (`game/`)
- Autoloads: `UI` (theme, fonts Lilita One + Lalezar fallback, own Arabic shaper/bidi `UI.ar()` — Godot 3 has no shaping;
  digits keep order inside Arabic runs; `UI.go(scene)` fade), `Words` (data/words.json, images, audio), `Progress`
  (user://progress.json: level, round, pending, stats box/learned, coins, wins, kills), `Session` (round words = new + ≤6 review,
  asked/right counts per round incl. mini quiz, practice after match so each word ≥4 times, capped 16), `Sound` (sfx/voice),
  `Quiz` (types meaning/image/audio/fill/reverse/spell, `pick_word()` = least asked).
- Flow: Menu → Mission (flashcards) → QuizScreen (10 q, pass 7) → Lobby (Players x/N bots join, countdown) → Match → Results
  (practice + summary + coins, `Progress.complete_round`).
- Match (`scripts/match/`): procedural Island (themes per level, towns, houses, trees, AStar nav), Fighter (player+bots,
  plane/fall/chute/ground), Bot AI (loot, zone, cover, chase, answer accuracy by level), Crate/Airdrop (questions → loot),
  Zone (6 phases), Hud (custom multi-touch joystick/buttons, minimap, feed), Match.gd director
  (combat question → lock-on 15 s / jam 3 s, revive = 3 correct in a row, teleport ×2, airdrop spell question at 140 s).
- No Godot TTS (its Android call needs API 21): word audio = pre-generated Kokoro OGG in data/audio, sfx by tools/make_sfx.py.
- Tests (excluded from export): `tests/Tour.tscn` (all screens + a match, screenshots in tests/shots/),
  `tests/BotMatch.tscn` (player immortal, bots must finish the match). Run with Godot 3.6.1 under xvfb-run:
  `godot --path game res://tests/Tour.tscn`. GDScript gotchas: no `String.repeat`, `len`/`get` are reserved-ish names, `rand_range`.
- Later stages not done: boss round (spelling), notebook, skins/rewards shop, leaderboard, words for levels 2–5.
