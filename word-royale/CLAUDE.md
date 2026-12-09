# Word Royale (word-royale/) — handoff notes

- Unity C# vocabulary battle-royale for Ahmed (beginner; wants step-by-step: file paths, which object, LINE NUMBERS for edits).
  Must run on the old **Android 4.4.4 KitKat** phone AND his Xiaomi Android 16 → **Unity 2019.4 LTS** (2021.2+ needs API 22),
  minSdk 19, IL2CPP ARMv7+ARM64, OpenGLES2 only, Gamma, landscape. Settings applied by menu `Word Royale > 1. Setup Android`.
- This folder is NOT a Unity project: it holds `Assets/` that Ahmed copies into his own project (`README.md` = his guide).
  No CI build (Unity needs a license); he builds the APK on his PC.
- Phases (his plan): 1 = setup + words.json + Mission + MiniQuiz (DONE, v0.1) · 2 = 3D map, player, word crates + question popup ·
  3 = bots, shooting, safe zone, airdrop, Results · 4 = levels/boss (spelling)/notebook/rewards/leaderboard.
- UI is built from code (`UIFactory`) with legacy `UnityEngine.UI.Text` + `ArabicFixer` (own shaper: presentation forms + RTL runs;
  Amiri font has FE70–FEFC). Keep Arabic strings one line. No emoji in UI (font lacks them).
- Audio: `WordSpeaker` = Resources audio clip, else Android TextToSpeech via AndroidJavaObject (speak(String,int,HashMap) works API 19–36).
  In Editor no TTS → `QuestionGenerator.MakePossible` swaps Audio questions for Meaning.
- Data: `Resources/Data/words.json` {words:[{id,word,arabic,sentence,imagePath,audioPath,category,level,round}]}. Level 1 = 50 words
  (r1 colors, r2 numbers, r3 animals, r4 food, r5 animals+food). Images: OpenMoji CC BY-SA (animals/food) + generated (colors/numbers),
  256px, generator script was ad-hoc (PIL) — not in repo.
- Save: `ProgressManager` → persistentDataPath/progress.json (PlayerData: level, round 1..6, pendingReview ids, WordStat{seen,correct,wrong,box 0..5,learned}).
  `GameSession.PrepareRound` = new words of (level,round) + up to 6 pendingReview (lowest box first); round 6 = boss = whole level.
  MiniQuiz pass = ceil(0.7*n). Without a "Match" scene in Build Settings the quiz shows "Test: finish round" → `ProgressManager.CompleteRound`.
- Compile check used in the container: dotnet 8 + nuget `UnityEngine.Modules` 2021.3.33 + uGUI 2018.4 source built to UnityEngine.UI.dll
  (Editor/ script not compile-checked: no UnityEditor.dll). C# 7.3 only (no `new()`, no records, no `using var`).
- **Preview APK** (Ahmed wanted something to try now; Unity can't build here without his license): `preview-android/` = plain Java
  WebView app (minSdk 19, Android TTS bridge `Android.speak/ttsState/readAsset/openTtsSettings/exit`) whose page
  `app/src/main/assets/www/index.html` (ES5!) ports Phase 1 (Mission, MiniQuiz, "Next round"); assets srcDirs also include
  `../../Assets/Resources` (words.json + WordImages shared with Unity). Progress in localStorage. CI: `.github/workflows/wordroyale-apk.yml`
  → release `wordroyale-latest/WordRoyale.apk`. Keystore `preview-android/app/wordroyale.jks` (pass wordroyale1). Not the real game.
