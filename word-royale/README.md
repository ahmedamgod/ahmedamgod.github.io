# Word Royale — معركة الكلمات (Unity, Android 4.4 KitKat and newer)

A 3D battle‑royale game whose real goal is to **memorize English words**.
Every round: **Mission** (10 flashcards) → **Mini quiz** (7/10 to pass) → **Match** (Phase 2–3) → **Results** (Phase 3).

This folder is **Phase 1**: the project setup, the words JSON (Level 1 = 50 words), the Mission screen and the Mini quiz.
There is **no 3D yet**. That comes in Phase 2.

> **ملخص بالعربي:** نزّل Unity **2019.4 LTS** (مش أحدث: Unity 2021.2 وما بعدها مبتشتغلش على أندرويد 4.4)، اعمل مشروع 3D جديد،
> انسخ محتويات فولدر `Assets` اللي هنا جوه فولدر `Assets` بتاع مشروعك، من القايمة اللي فوق دوس
> **Word Royale > 1. Setup Android** وبعدها **2. Create Phase 1 scenes**، وبعدين **Play**. التفاصيل كلها تحت خطوة بخطوة.

---

## 0. What you need

| Thing | Where to get it (all free) |
|---|---|
| A Windows 10/11 PC (8 GB RAM, ~20 GB free disk) | — |
| **Unity Hub** | https://unity.com/download |
| **Unity 2019.4 LTS** (e.g. `2019.4.40f1`) + **Android Build Support** | through Unity Hub (step 1) |
| A free Unity account (Unity Personal license) | Unity Hub asks you to sign in |
| The files in this folder | see step 3 |

**Why Unity 2019.4 and not the newest Unity?**
Unity **2021.2 and newer need Android 5.1 or newer**, so they cannot make an APK for the old KitKat phone (Android 4.4 = API level 19).
Unity 2019.4 LTS is the most proven version for KitKat. (Unity 2020.3 LTS also lists API 19, but some people report KitKat problems with its later updates, so use 2019.4.)
If Unity Hub offers a newer **2019.4.x** patch (for example a security update), take the newest 2019.4.x.

The same APK runs on the old KitKat phone **and** on Ahmed's Xiaomi (Android 16): we build both 32‑bit (ARMv7) and 64‑bit (ARM64) code.

---

## 1. Install Unity 2019.4 with Android support

1. Install **Unity Hub** and open it. Sign in (or create a free account). If it asks for a license, choose **Personal**.
2. Open https://unity.com/releases/editor/archive in your browser → tab **Unity 2019.x** → find **2019.4.40f1** (the last 2019.4) → click **Install** (or "Unity Hub"). The Hub opens.
3. In the "Add modules" window tick:
   - ✅ **Microsoft Visual Studio Community** (the code editor), if you don't have it
   - ✅ **Android Build Support**, and under it **both**:
     - ✅ **OpenJDK**
     - ✅ **Android SDK & NDK Tools**
4. Accept the licenses → **Install/Done**. Wait (it is a big download).

---

## 2. Create the project

1. Unity Hub → **Projects** → **New** (or **New project**).
2. Unity version: **2019.4.x**. Template: **3D**.
3. Project name: `WordRoyale`. Location: for example `C:\UnityProjects`. → **Create**.
4. Unity opens. You see the **Project** window (bottom), **Hierarchy** (left), **Inspector** (right), **Scene/Game** (middle).

---

## 3. Copy the Phase 1 files into the project

1. Get the files of this folder (`word-royale/`) — download the ZIP you were sent in the chat, or from GitHub.
2. In Unity, in the **Project** window, right‑click the **Assets** folder → **Show in Explorer**. Open `Assets`.
3. Copy **everything inside** `word-royale/Assets/` (the folders `Scripts`, `Editor`, `Resources` and the file `CREDITS.txt`)
   and paste it into your project's `Assets` folder.
4. Go back to Unity and wait for the import bar to finish.
5. Open **Window → General → Console**. There must be **no red errors**. (Yellow warnings are OK.)

You should now have this structure:

```
Assets/
├── CREDITS.txt                     free-asset credits (keep it)
├── Editor/
│   └── WordRoyaleEditor.cs         the "Word Royale" menu + picture importer (Editor only)
├── Resources/                      everything the game loads while running
│   ├── Data/words.json             ALL the words (edit this to add words)
│   ├── Fonts/Amiri-Regular.ttf     font with English + Arabic letters
│   ├── Fonts/Amiri-Bold.ttf
│   ├── WordAudio/                  optional recorded pronunciations (empty for now)
│   └── WordImages/                 one 256x256 PNG per word (red.png, cat.png, ...)
└── Scripts/
    ├── Core/
    │   ├── WordEntry.cs            what one word looks like (same fields as the JSON)
    │   ├── WordDatabase.cs         loads words.json, finds pictures and sounds
    │   ├── ProgressManager.cs      saves progress to progress.json on the phone
    │   ├── GameSession.cs          the words of the current round (new + missed words)
    │   └── SceneNames.cs           scene names in one place
    ├── Quiz/
    │   ├── Question.cs             one question (type, prompt, 4 options, answer)
    │   └── QuestionGenerator.cs    makes questions; types rotate (meaning, image, audio, fill, reverse)
    ├── Audio/
    │   └── WordSpeaker.cs          says words: audio file, or the phone's Text-to-Speech
    └── UI/
        ├── ArabicFixer.cs          joins Arabic letters + right-to-left (Unity can't by itself)
        ├── UIFactory.cs            builds buttons/labels/panels from code
        ├── MissionScreen.cs        the flashcards screen
        └── MiniQuizScreen.cs       the 10-question quiz
```

**Important:** keep the folder names exactly (`Resources`, `Editor`). Unity gives those two names a special meaning:
`Resources` = files the game can load by name while running; `Editor` = code that only runs inside Unity, never in the APK.

---

## 4. Android settings for KitKat (one click)

In the top menu bar of Unity click **Word Royale → 1. Setup Android (KitKat 4.4 + new phones)**.
(If Unity asks to switch platform, say yes and wait.) A window says "Android settings are ready".

What it set (you can check in **Edit → Project Settings → Player → Android tab (robot icon) → Other Settings**):

| Setting | Value | Why |
|---|---|---|
| Minimum API Level | **Android 4.4 'KitKat' (API level 19)** | the old phone |
| Scripting Backend | **IL2CPP** | needed for 64‑bit |
| Target Architectures | **ARMv7 + ARM64** | old phone = 32‑bit, new phone = 64‑bit |
| Graphics APIs | **OpenGLES2** only (Auto Graphics API unticked) | old GPUs only have ES 2.0 |
| Color Space (Rendering) | **Gamma** | ES 2.0 can't do Linear |
| Default Orientation | Auto Rotation, **landscape left/right only** | game is played sideways |
| Package Name | `com.ahmedamgad.wordroyale` | |

---

## 5. Create the two scenes

A **scene** = one screen/level of the game. Phase 1 has two: `Mission` and `MiniQuiz`.

**Fast way:** menu **Word Royale → 2. Create Phase 1 scenes (Mission + MiniQuiz)**. It does exactly the steps below. Then go to step 6.

**By hand (to learn how it works):**

1. In the Project window, right‑click **Assets → Create → Folder**, name it `Scenes`.
2. **File → New Scene**. Then **File → Save As…** → open `Assets/Scenes` → name `Mission` → Save.
3. In the **Hierarchy**, right‑click an empty area → **Create Empty**. Rename the new object (F2) to `MissionScreen`.
4. With `MissionScreen` selected, in the **Inspector** click **Add Component**, type `MissionScreen`, click it.
   (The script builds the whole screen by itself when you press Play: canvas, card, buttons. You don't need to drag anything.)
5. **File → Save** (Ctrl+S).
6. **File → New Scene** → **Save As** `Assets/Scenes/MiniQuiz`.
7. **Create Empty** → rename to `MiniQuizScreen` → **Add Component** → `MiniQuizScreen`. Save.
8. **File → Build Settings…** → open the `Mission` scene → **Add Open Scenes**; open `MiniQuiz` → **Add Open Scenes**.
   In the list, `Scenes/Mission` must be **0** (first) and `Scenes/MiniQuiz` **1**. Drag to reorder if needed.

---

## 6. Play it in Unity

1. Open `Assets/Scenes/Mission` (double‑click it).
2. Click the **Game** tab. In its top‑left dropdown (says *Free Aspect*) choose **16:9 Landscape** (or click **+** and add 1280×720).
3. Press **▶ Play**.

**Mission screen:** a card with the picture, the English word, a **Listen** button. **Tap the card** (or **Flip**) to see the Arabic meaning and the example sentence.
Next / previous: the **<  >** buttons, swiping the card, or the arrow keys. **Space** flips.
**Start Quiz** unlocks after you have seen every card. Words in a **red REVIEW** badge are words you missed in an earlier round.

**Mini quiz:** 10 questions, one per word, types rotate:

| Type | You see | You choose |
|---|---|---|
| Meaning | English word (and hear it) | Arabic meaning |
| Reverse | Arabic meaning | English word |
| Image | the picture | English word |
| Audio | "Listen!" (plays the word) | English word |
| Fill blank | `The sky is _____.` | English word |

Green = correct, red = your wrong choice. After a wrong answer the right word is shown and spoken.
**7/10 or more → PASSED.** Less → **Back to the Mission** (same words) to study again.

Because the 3D match doesn't exist yet, a PASSED quiz shows **"Test: finish round"**: it ends the round, saves the words you got right as learned, puts the ones you got wrong
into the **next** round (they appear with the red REVIEW badge), and opens round 2. That's how you can test all 5 rounds now. Phase 3 replaces this with the real Results screen.

To start again from Level 1 Round 1: stop Play, then menu **Word Royale → Reset saved progress**.

**Sound in the Editor:** there is no sound in Unity on the PC unless you add audio files (see step 8). On the phone the game uses Android's own
Text‑to‑Speech, so every word is spoken. In the Editor, "Audio" questions are automatically replaced by other types.

---

## 7. Build the APK and install it on the phones

1. **File → Build Settings…** → Platform **Android** (it should already be selected) → **Build**.
2. Choose a folder (for example `C:\UnityProjects\Builds`), name `WordRoyale.apk` → Save.
   The **first build is slow** (10–20 minutes with IL2CPP). Later builds are faster.
3. If you get *"Unable to locate Android SDK/JDK"*: **Edit → Preferences → External Tools** → tick the boxes
   *"JDK / Android SDK / Android NDK installed with Unity (recommended)"*.

**Old phone (Android 4.4):**
- **Settings → Security → Unknown sources** → ON.
- Copy `WordRoyale.apk` to the phone (USB cable or Bluetooth), open it with the file manager → **Install**.
- For the voice: **Settings → Language & input → Text-to-speech output** → choose **Google Text-to-speech** (or Pico TTS) → tap the ⚙ next to it →
  **Install voice data** → **English (United States)**. Test with **Listen an example**.

**Xiaomi (HyperOS, Android 16):** open the APK from **Files** / Telegram → when asked, allow **Install unknown apps** for that app → **Install**.

---

## 8. Adding words (no code changes)

Open `Assets/Resources/Data/words.json` (double‑click → opens in Visual Studio). Each word is one line:

```json
{"id": "L1_red", "word": "red", "arabic": "أحمر", "sentence": "The apple is red.", "imagePath": "WordImages/red", "audioPath": "WordAudio/red", "category": "colors", "level": 1, "round": 1},
```

| Field | Rule |
|---|---|
| `id` | unique, e.g. `L2_run`. |
| `word` | the English word. |
| `arabic` | short meaning (one line). |
| `sentence` | short sentence that **contains the exact word** (used for "fill the blank"). |
| `imagePath` | picture `Assets/Resources/WordImages/run.png` → write `WordImages/run` (no `.png`). Square PNG, 256×256 is enough. |
| `audioPath` | optional MP3/OGG/WAV in `Assets/Resources/WordAudio/` (no extension). If missing, the phone's voice is used. |
| `level`, `round` | level 1, 2, 3…; round 1–5. Each round = 10 words. |

Every line ends with a comma **except the last one**. Then click **Word Royale → Check words.json**: it lists mistakes (missing picture, sentence without the word, duplicate id…).

Level 1 (included) = 50 words: Round 1 colors, Round 2 numbers, Round 3 animals, Round 4 food, Round 5 more animals and food.

---

## 9. Free assets (now and for the next phases)

Used in Phase 1:
- **OpenMoji** pictures (animals, food) — https://openmoji.org — license **CC BY‑SA 4.0**: keep the credit in `CREDITS.txt` and show it in a Credits screen.
- **Amiri** font (English + Arabic) — https://github.com/aliftype/amiri — SIL Open Font License.

For Phase 2–4 (all free; choose **low‑poly** packs so the KitKat phone can run them):
- **Kenney** — https://kenney.nl/assets — license **CC0** (no credit needed): *Nature Kit*, *Survival Kit*, *Blaster Kit* (guns),
  *Mini Characters*, *City Kit*, *Desert/… kits*, *UI Pack*, *Interface Sounds*, *Impact Sounds*.
- **Quaternius** — https://quaternius.com — CC0: *Ultimate Animated Character Pack*, *Ultimate Nature Pack*, guns packs.
- **Mixamo** — https://www.mixamo.com — free character animations (needs a free Adobe account).
- More pictures for new words: OpenMoji again, or https://kenney.nl (CC0) / https://game-icons.net (CC BY 3.0).
- Recorded pronunciations: you can record yourself with Audacity (https://www.audacityteam.org), or keep using Text‑to‑Speech.

---

## 10. Problems?

| Problem | Fix |
|---|---|
| Red errors in Console after copying | Make sure the Unity version is 2019.4 and that you copied **all** folders. Send me the first red error. |
| Arabic shows as boxes or separate letters | `Assets/Resources/Fonts/Amiri-Regular.ttf` is missing or renamed. |
| "words.json not found" | The file must be exactly `Assets/Resources/Data/words.json`. |
| Pictures don't appear | Menu **Word Royale → 1. Setup Android** re-imports them as Sprites. Check names match `imagePath`. |
| Nothing happens when pressing buttons | The scene must not contain a second, broken EventSystem. Delete extra EventSystem objects. |
| "App not installed" on the old phone | You built with a Unity newer than 2020.3, or Minimum API Level isn't 19. |
| Black screen on the old phone | Graphics APIs must be **OpenGLES2** only (step 4). |
| No voice on the old phone | Install English voice data (step 7). |

---

## Next phases (not done yet)

- **Phase 2:** a simple 3D island, player with on‑screen joystick, word crates and the question popup (reuses `QuestionGenerator`), every word asked ≥ 4 times.
- **Phase 3:** bots, shooting with "answer first to hit", ammo from answers, shrinking safe zone + teleport question, airdrop, Results screen.
- **Phase 4:** levels 2–5 + map themes, Boss round (spelling), review matches, Word Notebook, spaced repetition everywhere, skins at 50/100/200 words, local leaderboard.

When a later phase changes an existing script, the instructions will say the file, the **line numbers**, and what to paste.
So please don't edit these Phase 1 scripts yourself yet (or tell me what you changed), otherwise the line numbers won't match.
