# فهّمني Fahhemny — handoff notes

Turns any study material into a narrated explainer video, 100% free. Ahmed wanted "AI videos" for teaching material; full AI video
(Veo/Sora) costs ~$0.10–0.50 per second, so he chose the FREE route: animated slides + AI voice + subtitles, rendered in the browser.
Live: https://ahmedamgod.github.io/fahhemny/ (after merge to main). No build step, no libraries.

## Flow
1. **Material**: paste text / topic name, and/or attach PDF, images, txt (sent inline to Gemini, ≤18 MB). Options: language
   (chips عامية مصرية / فصحى / English + «🌍 لغة تانية» select: fr de es it pt tr ru nl pl ro uk hi bn id vi th ja ko — all Gemini-TTS languages; `LANGS` built from a table, `isAr()`), minutes (auto = AI picks by size/difficulty, default; or 1–8), level, tone, shape (landscape 1280×720 / portrait 720×1280), free-text «عايزه إزاي؟».
2. **Script**: Gemini (user's FREE key from aistudio.google.com/apikey, stored in localStorage) returns JSON scenes via `responseSchema`.
   Models are discovered with `models?pageSize=1000` (cached a day) and tried newest-first; 429 per-minute → wait `retryDelay`,
   per-day/404 → next model (`G.generate`). Scene: `{kind, heading, emoji, items[], left, right, value, answer, narration}`,
   kinds: title, points, steps, compare (rows "a || b"), definition, number (count-up), example, quiz (answer revealed with ✓), summary.
   **Pictures**: with «اعرض الصور اللي رفعتها جوه الفيديو» (default on) uploaded images are resized (≤1600px JPEG) into IndexedDB store
   `img` (`saveImage`), sent labelled "IMAGE n", and Gemini sets `image: n` per scene → scene `img` = key. Kind `image` = big picture +
   caption + label pills (`sImage`); any other kind shows the picture instead of the emoji (`photo`, slow zoom); title shows it above.
3. **Editor**: per-scene «حط صورة / غيّر / شيلها», «🖼️ مشهد صورة» button; every field editable, add/move/delete scenes, voice, theme (grape/sky/mint/night/paper), subtitles on/off.
4. **Voice** (`prepareAudio`): `g:<GeminiVoice>` = Gemini TTS (free tier is tiny, ~10 requests/day, so scenes are batched ≤2400 chars
   per request and the returned PCM is split at the silences nearest each scene's expected position, `splitBySilence`);
   `p:<voice>` = phone TTS (Android app only, unlimited, via `FahhemnyNative.synth` → WAV); `none` = subtitles only.
   Every scene's audio is cached in IndexedDB `fahhemny/audio` by hash(voice|lang|narration) → editing redoes only changed scenes.
5. **Video**: `Renderer` draws each frame on a canvas (Cairo font, emoji, cards appear when the narration reaches their words,
   subtitles by phrase, progress bar); `Player.record` = canvas.captureStream + WebAudio → MediaRecorder (MP4 if supported, else WebM),
   real time, then `fixvideo.js` (`FixVideo.fix`) rewrites the fragmented MP4 (header duration 0 → WhatsApp/Gallery showed ~3 s)
   into a normal MP4 (full moov first, one mdat, no re-encode), or writes Duration into a WebM. Browser: normal download. Android app: `FahhemnyNative.saveBegin/saveChunk/saveEnd` → Movies/Fahhemny (Gallery).

## Languages + fixed Arabic subtitle (Ahmed asked: «العربي ثابت أساسي تحت وفوقه اللي بيتقال»)
- Non-Arabic project: schema gets `ar` (array, one simple Egyptian-Arabic line per narration sentence, `AR_RULE`), kept by `cleanScene`.
  `buildTimeline` → `S1.arSubs` (sentence-aligned when counts match, else by length; long lines split with `phrases`).
  `chrome()` draws the Arabic box (gold text) fixed at the bottom and the spoken-language subtitle above it; `regions()` reserves more room.
- Project `P.subAr` (default on) «🇪🇬 ترجمة عربي ثابتة تحت»; editor per-scene textarea `data-k="ar"`; buttons «اعمل الترجمة العربي»
  and «🔁 ترجم الفيديو كله للغة دي» → `aiTranslate(P, 'ar'|'all')` (one Gemini text request). `makeVideo` auto-fills missing `ar` (one request).
- Languages without spaces (ja/th): `phrases`/`wrap` break by characters. Voice preview for languages without `SAMPLE` reads the first narration sentence.
  App UI stays Arabic; the language is for the video.
- Editor TOP card (Ahmed: «من فوق أغيّر كل حاجة للغة أختارها + أكتب اللي هيتقال في الآخر»): «🌍 لغة الفيديو كله» select → confirm →
  `aiTranslate(P,'all')` translates title, scenes, `ar`, AND the outro (`P.otext`/`P.osub`); failure reverts the language.
  «🔚 الكلام اللي هيتقال في الآخر» = per-video `P.otext` (+ `P.osub`), over the global `BO()` via `PBO(P)`; typing turns brand+outro on.
  Outro voice language = `outroLang` (Arabic letters → egy, else the video language); key includes it. ▶️ اسمع next to it.

## Nursora نيرسورا link (Ahmed's nursing study app, `nursy/`)
- **Intro/outro**: project toggle «مقدمة ونهاية نيرسورا» (`P.brand`, new projects default on via `S.brand`; old projects off).
  `buildTimeline` adds `BRAND.intro` 3.2 s before and `BRAND.outro` 4.6 s after the scenes (+ a synthesized chime in the audio);
  `Renderer.brandFrame` draws the animated Nursora logo (`logo()`, same drawing as nursy/brand/logo.svg) + lesson name / call to action.
- **Brand options** (editor, under «علامة نيرسورا», global `S.bo` via `BO()` / `BO_DEF`): intro on/off, small logo top corner during the
  lesson (`TL.mark`, drawn in `chrome`), outro on/off, outro sentence (`bo.text`, default «الفيديو ده مقدّم من نيرسورا», shown in gold and
  SPOKEN at outro+1.5 s), small line under it (`bo.sub`), voice for the sentence (`same` or a Gemini/phone voice, default Alnilam) + style.
  `prepareOutro` = one TTS request, cached in IndexedDB under `outroKey` (voice+style+text) → reused by every video; on failure the sentence is only written.
- **Voice style** `P.vstyle` (`VSTYLES`: عادي / جهوري وفخم / هادي / حماسي) goes into the Gemini TTS prompt and is part of the audio cache key;
  phone voice uses its rate/pitch (جهوري = pitch 0.8). More male voices (Alnilam, Algenib, Orus, Rasalgethi, Schedar) + Gacrux.
- **Hear a voice first**: «▶️ اسمع» next to the voice (editor) plays `SAMPLE[lang]` with the chosen voice + style (`previewVoice` →
  `synthText`); cached in IndexedDB as `prev_<hash>` (never cleaned), so each voice+style costs ONE Gemini request only once.
  «▶️ اسمع جملة النهاية» records the real outro under `outroKey`, so the video reuses it.
- **Lessons**: `NUR.bank()` fetches `../nursy/app.js`, cuts it before «الجزء (٢): محرك اللعبة» and evals part 1 → QUESTION_BANK.
  New video screen: «هات المادة من درس في نيرسورا» fills the material with the lesson's facts and links the project; editor: lesson select
  (`P.lesson = {sid, li, key, label}`, key = `<subjectId>-<level from 1>`).
- **Send** (play screen «📤 ابعته لدرس نيرسورا»): records once (`mem.blob`, shared with download) → confirm box with preview →
  `NUR.publish`: release `nursora-videos` (created if missing) → asset upload (browser: fetch to uploads.github.com; APK: native
  `upBegin/upChunk/upSend` → `window.__fhUp`) → GET+PUT `nursy/videos.json` on main (retries on 409) → deletes the lesson's old asset.
  Needs a fine-grained GitHub token (this repo, Contents: Read and write) saved in settings (`S.gh`, localStorage only, never in the repo).
  Tested with GitHub mocked; real token/CORS of uploads.github.com and the native upload were not tested in the sandbox.
- **One button** (Ahmed: «عايز زرار بس» + auto-send + AI knows the lesson): `sendNow(auto)` in `viewPlay`: no token → `ghSetup()`
  dialog (opens `GH_NEW`, the token page pre-filled by URL params, paste + verify, then continues); no lesson → `guessLesson(P)`
  (one small Gemini request over `lessonRule(lessonList())`, confirm() only when sent by hand); then record + publish, no preview box.
  `writeScript` gets `o.lessons` → top-level schema field `lesson` → new project's `P.lesson` + `P.lessonAI` (editor note).
  `P.autoSend` (default on via `S.autoSend`, editor switch «🚀 أول ما الفيديو يخلص ابعته…»): `makeVideo` sets `MEM.autoSend`
  → play screen starts `sendNow(true)` by itself (skipped if already sent with the same `sig`). `makeVideo` calls `actx()` first (gesture).
- **Smaller files**: recording at 24 fps, video 0.55 Mb/s (landscape) / 0.5 Mb/s (portrait), audio 48 kb/s ≈ 4.5 MB a minute (was 30 fps, 1.8/1.6 Mb/s, 96k). A 3:42 video at 0.96 Mb/s got HTTP 408 from uploads.github.com on mobile data (slow upload → GitHub timed out); `upErr` explains 408/timeouts, the recorded blob is kept so retrying does not re-record.

- **Resumable upload** (Ahmed: «لو وصل ١٠٪ يثبت، ولو فصل يكمّل من مكان ما وقف»): `NUR.publish(P, blob, vid, onStep)` uploads 1 MB parts
  as release assets `<lessonKey>-<t36>.p000…` (state in `P.up` = {vid, key, base, size, n}; on retry lists `assets(rel)` and skips
  uploaded parts; each part retried 3× then stops with «هيكمّل من مكان ما وقف»). The recorded video is kept in IndexedDB
  `audio/vid_<projectId>` = {id, sig, blob} (kept by `cleanupAudio`) → even after closing the app nothing is re-recorded.
  Then a queue file `nursy/videos-queue/<base>.json` is PUT on main → `.github/workflows/nursora-join.yml` runs
  `.github/scripts/nursora_join.py` (gh CLI): downloads the parts, joins them, uploads `<base>.mp4`, writes `nursy/videos.json[key]`
  (+ `base`), deletes parts + the lesson's old video + the queue file, commits, asks Pages to build. Parts older than 3 days are cleaned.
  The app polls videos.json (8 s × 30) until `base` matches. Tested with GitHub mocked (browser) and the join script with a fake `gh`;
  the real Actions run was not tested in the sandbox.

- **Reopen = same screen, less data** (Ahmed: after closing/reopening he landed back in the editor; wants low data use): `render()` saves
  the hash in localStorage `fahhemny_last`; opening with no hash returns to that `#play/<id>` / `#edit/<id>`. Audio + recorded video are
  in IndexedDB, so nothing is re-requested. Nursora lessons cached in localStorage `fahhemny_bank` (refetched at most once a day).
  sw.js: files with `?v=` + fonts/icons are cache-first (no download on every launch); index.html stays network-first.

## Live explanation «🎬 شرح حي» (Ahmed: «ممرض بيشرح للطلبة، ماشي مع الممرضين، بيدخل على المريض… مش كلام مكتوب بس»)
- Real AI video costs money per second, so the free way: one realistic AI PHOTO per scene of the same nurse (ممرضة محجبة `f` / ممرض `m`,
  `LIVE.CAST`) doing what the scene says, full-screen with a slow camera move (`Renderer.liveBg`, direction by scene index), text panel
  darkened on the text side (landscape text width 47 %, portrait text from y=560), compare/quiz/title get a full dim. Theme forced dark.
- `P.live`, `P.liveWho`, `P.seed` (new projects from `S.live`/`S.liveWho`; switch on the new-video page + editor «🎬 شرح حي بصور ناس حقيقية»).
  `liveRule()` makes Gemini write `shot` (English photo description, no face/clothes, no text) per scene; old/manual scenes get shots from
  one Gemini request (`LIVE.shots`). Editor per scene: «🎬 اللي بيحصل في الصورة» (`data-k="shot"`) + thumb + «🔄 صورة تانية» (`relive`,
  new `sc.seedX`). «🔄 كل الصور من جديد» = new seed.
- `LIVE.make` (in `makeVideo` before audio): for scenes whose `sc.live` is missing or whose prompt hash `sc.liveP` changed →
  Pollinations `image.pollinations.ai/prompt/…?width&height&seed&nologo&model=flux` (free, no key, 3 tries with waits) → else a Gemini
  image model if the key has quota → `saveImage` → `sc.live`. Failures are non-fatal (that scene uses the normal look, toast). Uploaded-picture
  scenes (`kind image` + `img`) keep their picture. `cleanupAudio` keeps `sc.live`; `loadImgs` loads them.
- Tested with Pollinations + Gemini mocked (photo stand-in); the real Pollinations/Gemini image output was NOT reachable from the sandbox.
- **Moving clips** (Ahmed asked where people make AI videos, then «عايز أعمل الفيديوهات دي»): no free API makes real AI video, so the app
  helps him use the daily free credits of Kling / Hailuo (image-to-video): per scene «📋 انسخ الوصف» (`LIVE.clipPrompt`, English, motion +
  same cast; clipboard or prompt() fallback), «💾 نزّل الصورة» (the scene's `sc.live` photo = first frame → same nurse in every clip),
  «＋ ارفع مقطع» (`pickFile('video/*')`, ≤80 MB, stored in IndexedDB `img` store as `clip_<id>` → `sc.clip`, kept by `cleanupAudio`).
  `loadImgs` makes a muted NON-looping `<video>` per clip; `Renderer.clipSync(v, segT, segDur)` keeps it at its shot time (slowed to ≥0.5×
  if shorter than the shot, then holds the last frame; plays while `R.playing`, seeks when paused; `pauseClips` from `Player.pause`/end). Editor «🎥 أو اعملها انت من Kling / Hailuo» → `clipHelp()` steps. Tested with a WebM test clip (sync during playback checked).
- **Automatic motion** (Ahmed: «ما تخلي فهّمني يعمل الحاجات دي»): `VID` = free Hugging Face image-to-video Spaces (Wan / LTX-Video;
  `VID.CANDS` from memory, NOT verified + `VID.discover()` HF search, cache `fahhemny_viddisc` 6 h). `api(sp)` picks an endpoint with an
  Image param and a Video return; `once` uploads the scene photo, fills prompt (`LIVE.clipPrompt`), negative/others = defaults, reads the
  SSE result, finds the video URL (`findUrl`), stores it as `sc.clip` (`sc.clipAI = 1`). Failures → next Space (`VID.bad`, `VID.why`).
  `P.autoClip` some (default, `VID.pick` = 3 most important scenes: patient/walk/exam shots, not title/quiz/summary) / all / off — editor
  select in the live box; `makeVideo` runs it after the photos (cancel = continue with photos). Per scene «🤖 حرّكها لوحدها».
  Uses `S.hfTok` if set. Tested with mocked Spaces (first one quota error → second one used, 3 clips, scene button).
- **All at once** (Ahmed: «زرار في الآخر يعمل كله مرة واحدة»): editor card `.allbox` under the scenes: «🎬 اعمل صور كل المشاهد» (`LIVE.make`)
  and «🤖 حرّك كل المشاهد» (every scene without a clip, `VID.bad` cleared per scene so each scene tries every Space); both turn `P.live` on,
  skip what is already done (resume), `#allnote` shows «🖼️ n من m ليهم صورة · 🎥 k متحرّكين».
- **Consecutive shots** (Ahmed: «الحركة بتتكرر كل شوية… عايز الفيديو أطول على حسب الكلام، أكتر من صورة وتتحرك، عمل متابع ورا بعض»):
  each scene = `needShots(P, sc)` shots (narration seconds / `SHOT_SEC` 5, 1–6). `sc.shots[]` (English, each continues the last; `liveRule`
  asks Gemini for them, `LIVE.shots` fills missing ones in one request, padding with «continues the same action» without a key),
  `sc.lives[]` photos, `sc.clips[]` clips (`sc.shot/live/clip` = index 0 for old code/projects; helpers `shotsOf/livesOf/clipsOf/setShotArr/clipsDone`).
  `VID.one` animates shot by shot: shot 0 from its photo, shot k from `lastFrame(clip k-1)` (continuous action), prompt
  `LIVE.clipPrompt(P,sc,i,k)` says «continue from this exact frame»; resumes from the first missing shot. Renderer: `shotMedia(sc)` (clip,
  else photo), scene time split equally, 0.45 s crossfade (`liveBg` → `drawMedia` + `overlay`). Editor: textarea one shot per line
  (`data-k="shots"`), thumbs of all shots, «📋 انسخ الوصف» copies every shot prompt, «＋ ارفع مقطع» fills the next missing shot.
  Tested with mocks: 60-word scene → 6 shots, 6 photos, 6 clips, uploads 2–6 = last frame, playback shot 0→5 no loop.
- **Preview one scene** (Ahmed: «أختار المشهد اللي حابب أشوفه وهو بيتحرك قبل ما أعمل الفيديو كله»): `previewScene(P, i)` = overlay with a
  small `Player` on a one-scene copy of the project (brand off; audio from the cache if it exists, else silent with text timing), ⏸️/🔁,
  prev/next, back button closes. Buttons: per scene «▶️ شوف المشهد ده» (`pview`) and in `.allbox` a scene select `#pvsel` + «▶️ شوفه».

## Cartoon «🧸 كرتون» (Ahmed: «حركات كرتونية أخف من الفيديوهات الحقيقية، شخصية كرتون بتقول الكلام… الكلام بيغطي على الصور والمتفرج مش عارف يتفرج ولا يقرا»)
- `P.toon` (new page `#toon`, editor `#etoon`; exclusive with `P.live`), `P.liveWho` f/m reused, `P.toonPics` (default on).
- Original cartoon nurse drawn in code (`Renderer.drawToon`: outlines, scrubs, stethoscope, hijab `f` / hair+beard `m`, blinking eyes, eyebrows) = zero data.
  Mouth follows the voice loudness (`talkAmp`: RMS of `S1.audio` at t; no audio → from subtitle timing). Poses: points at the board when an item
  appears (`S1.reveal`), waves on title/end of summary, «thinking» on quiz until the answer. Landscape: character left 1/3, board right;
  portrait: board on top, character bottom-left.
- Whiteboard (`boardRect`/`toonBoard`, light theme `TOON_T`, room background in `makeBg`); `regions()` puts the text + picture INSIDE the board side
  by side, title has its own board layout. Subtitles become a speech bubble next to the character (`toonActor`), never over the picture;
  Arabic fixed line (other languages) sits under the board.
- Board drawing per scene (optional): `toonRule()` makes Gemini write `toon` (English cartoon description) per scene; `TOON.describe` fills
  missing ones in one request; `TOON.make` (in `makeVideo`) → Pollinations 640×480 flat-cartoon prompt → `sc.toonImg` (hash `toonP`),
  shown instead of the emoji. Editor per scene: «🎨 الرسمة اللي على السبورة» (`data-k="toon"`) + «🔄 رسمة تانية» (`retoon`) / ✕; «🔄 كل الرسومات من جديد».
  Clip/live controls are hidden in toon mode (only «▶️ شوف المشهد ده»).
- Tested with Gemini + Pollinations mocked (rendered frames landscape/portrait, f/m); the real Pollinations cartoon output not reachable from the sandbox.
- **Patient room** (Ahmed: «إيه اللي دخّل الفراشة؟ عايز الفيديو يمشي على الكلام: يروح لأوضة فيها مريض على السرير والأعراض بتحصل»; the 🦋 was
  Gemini's emoji for the butterfly-shaped thyroid): `placeOf(sc)` = `sc.place` (Gemini / editor select «🎭 المشهد ده») else auto: narration
  mentions a patient/bed and kind isn't title/quiz/summary/compare → `room`. `Renderer.roomScene` = full-screen cartoon hospital room
  (window, AC, heart monitor, bed, patient `patientOf`: f / m / old_f / old_m via `toonHead`, shared with the nurse), heading + item chips in a
  top strip (never over the picture), nurse walks in (`drawToon` `o.walk`, `o.aim`) and points as each cue fires; speech bubble (`speech`).
  `cuesOf(sc)` = `sc.cues` [{say, fx}] from Gemini (time = where `say` is in the narration) else keyword regexes `FX_KEYS` over the narration
  (Arabic + English). Effects `FX` (~32): thyroid gland glowing on the neck, tremor (hands shake on the blanket), fast/slow pulse (monitor
  ECG speed + red HR + beating heart), heat/fever (sweat, heat waves, thermometer, AC air), cold, pain (burst at head/chest/belly), dizzy, tired,
  cough, breathless, bulging eyes, weight ↓/↑ scale, thirst, BP high/low on the monitor, sugar, anxious, nausea, itch, confusion, better,
  and `NEAR_FX` (check_pulse, listen, injection, iv) where the nurse walks up to the bed. Effects stay on once started (they add up).
  `toonRule` asks Gemini for place/patient/cues (schema `actSchema`, `cleanAct`); `TOON.describe` asks once for old scenes (`sc.actAsked`).
  Board drawings (`TOON.want`) skip room scenes. Editor note lists the effects in order. Tested with renders + mocked Gemini.
- **Fix a scene with AI + coma** (Ahmed: the myxedema-coma patient was blinking and looking around «كأنه محصلّوش حاجة… عايز أعدّل على كل
  سلايد لو فيه مشكلة، بالـAI»): new FX `coma` (eyes closed `toonHead m.closed`, slack mouth, head tilted, no tremor/anxious), `swollen`
  (puffy cheeks, `m.puffy`), `oxygen` (mask + tube + wall outlet); `cold` also matches ساقع / hypothermia. Every scene card has `.aibox`:
  textarea «فيه حاجة غلط…» + «✨ صلّح المشهد ده» → `aiFixScene(P, i, req)` = one Gemini request with the current scene JSON (+ place/patient/cues
  in toon, shots in live) and the one-scene schema `sceneSchema(...).properties.scenes.items`; replaces text/act, keeps id/media; sets
  `cuesSet`. Room scenes also show the effects as chips (`.fxrow`): ✕ removes, «➕ زوّد حاجة تحصل» adds (`sc.cues` + `sc.cuesSet = 1` = manual list,
  even empty; added cues without `say` go after the last one). `cuesOf` now returns `say` too. Toon mode hides the live/clip buttons in `.allbox`.
  Tested with mocked Gemini (request carries the user text + FX list; coma frame rendered).
- CSS: `[hidden]{display:none!important}` added (`.row` used to override `hidden`, so `#elivebox` stayed visible).

- **Faster drawings + better AI fix** (Ahmed: «بيطوّل في التحميل… ولما قلتله على المشاكل معملش حاجة»): `TOON.make` draws 2 at a time,
  each `pollin(..., {tries: 2, timeout: 40 s, wait: 4})`, whole step ≤ 90 s (rest stays emoji, made next time); «إلغاء» there = continue the
  video without the missing drawings; busy line says what is happening (describe step too). AI fix: `fixRules()` = when the request is vague,
  REVIEW the scene (cues must follow the narration, coma ⇒ no awake fx, patient matches, items/heading/emoji fit, facts) and return `note`
  (Egyptian Arabic, what changed); empty box = review. `applyFix` returns the changed field names → `fixReport` overlay («اتغيّر: …» + note,
  or «مفيش حاجة اتغيّرت»). Whole video: editor box above the scenes `#aiall` + «✨ راجع وصلّح كل المشاهد» → `aiFixAll` (one request, all
  scenes `sceneForAI`, same count required). Tested with mocks (fix-all changed scene 2 tremor → coma+cold; drawings 2 parallel, 5 in 7.9 s).
- **Play all** (Ahmed: «أوبشن تشغيل الكل أشوف كله مع بعض»): first option of `#pvsel` = «▶️ شغّل الكل» (default) → `previewAll(P)` = overlay
  Player over all scenes (brand off, cached scene audio where it exists, else silent text timing), title «المشهد k من n», seek bar, ⏸️/🔁,
  previous/next scene, back button closes. Nothing is generated or recorded.

- `TOON.describe(P, onNote, limit=40000)`: one Gemini call before the drawings; shows elapsed seconds + Google wait, races a 40 s limit and then continues without it (keywords act the room, emoji instead of a drawing); failures go to `LOG`.

- **Same voice in every scene** (Ahmed: «سلايد ٤ الصوت متغيّر»): a scene recorded alone in another Gemini TTS request sounds different. `prepareAudio`
  (Gemini branch): if the whole video fits one request (≤12 scenes, ≤2400 chars) and only some scenes need audio, it re-records ALL of them together
  (same number of requests). The model that recorded is kept in `P.ttsModel` and tried first next time. Director's notes ask for the same voice
  throughout. `P.revoice` (voice tab `#revoice`, assistant op `revoice`) ignores the cache once; `doneRevoice` bumps `P.voiceGen` (in `sig` only when set).

- `voiceNow(P, again)` records the voice right away without making the video (Ahmed: «من جوّه السلايد أظبط الصوت»): scene preview button `#pvv`
  («🔊 سجّل الصوت دلوقتي» when missing / «🔄 الصوت مختلف؟» = all scenes again together), and the voice-tab `#revoice` button.

- Scene card has `data-act="voice"` «🔊 اسمع صوت المشهد ده / ظبّطه» under the narration: records (voiceNow) if missing, then opens the preview.
- `cuesOf`: manual effects only when `sc.cues` is non-empty or `sc.cuesNone` (user deleted every chip). Empty cues from the AI fall back to the
  keyword regexes (a coma scene showed «المريض على السرير بس»).

- `data-act="fxauto"` «✨ زوّد تلقائي من الكلام» next to the add-effect select: adds keyword effects missing from the list (instant, with `say`
  so they land on the right word); if none are new and there is a key, `aiFixScene` is asked to add the cues the narration mentions.

- **Updates** (Ahmed: «التعديل بيتأخر… لسه زي ما هي»): `WEBV` = this page's `app.js?v=`. `checkUpdate` fetches `index.html?u=<now>` (no-store) 4 s after
  start, every 10 min and when the app comes back to the screen; a newer `?v=` shows the green `#updbar` («🆕 فيه تحديث جديد»). `applyUpdate` deletes the
  `fahhemny-*` caches, asks the SW to update and reloads with `?r=<now>`. Settings card shows «نسخة التطبيق: N» + `#updchk`.

- **No endless waiting** (Ahmed: «قاعد فترة كبيرة وهو بيحمّل»): `G.req` has an AbortController: 90 s limit (150 s for TTS) → status `slow`
  (`generate` tries one more model, then stops with a message), and «إلغاء» aborts the fetch at once (only while `#busy` is shown).
  `busy.show` adds a seconds counter `#busy-e`.

- New effects `warm` (orange blanket unrolls over the patient + warm waves; cold snow/blue tint fade out; nurse walks to the bed) and
  `emergency` (red siren over the bed + red room flash). Regexes widened: iv (محاليل/بالوريد/وريدي/جلوكوز…), pills (هرمون/ثيروكسين…).
  Up to 8 effects per scene; the AI is told to include treatments too.

- **The AI reads every scene** (Ahmed: «عايز كل الفيديوهات يتعمل في الصورة زي ما مكتوب في الشرح… بتكلم مع AI مش حد حافظ»):
  `actKey(sc)` = hash of the narration the AI last read (`sc.actFor`); `actStale(sc)` = narration changed or never read by the AI.
  `TOON.describe` (runs on «اعمل الفيديو») re-reads every stale scene in one request: place (unless the user picked it, `placeUser`), patient, cues,
  and the board drawing text when the narration changed (unless typed by the user, `toonUser`). AI fixes and chip edits set `actFor`.
  Prompt: act out EVERYTHING said (signs, tests, measurements, treatments) in order. fx `other` = `{emoji, label}` for anything without a drawing:
  a white card pops above the bed when said, then becomes a chip in a list on the left. `fxName(c)` names any cue. Up to 10 cues.
  The scene button is now «🎬 خلّي الذكاء الاصطناعي يقرا الكلام ويمثّله» (`fxauto`): AI first, keywords only without a key.

## Smarter assistant 🤖 (Ahmed: «حسّنلي استيعاب الـ AI وطريقة حله للمشاكل… حاسس إنه غبي»)
- Model: `G.smartModels()` tries Pro first (up to 2 `gemini-X-pro*`, newest first), then the usual Flash list. Thought parts are skipped when reading the reply.
- The schema has `understanding` first (restate the request as checkable facts, resolve «سلايد ٣»/«ده») plus `ok`.
- The prompt has HOW TO WORK rules (do ALL of it, keep untouched fields, never claim what isn't in ops, ask one question only if truly ambiguous) and APP FACTS (10 items, two columns, compare format, what affects the voice).
- `ASK.focus` is the scene the user last opened, previewed or watched in «شغّل الكل». It goes into the prompt as FOCUS.
- Self-check round: when scene/add ops changed something (`out.touched`), a second call gets the request, the understanding, `did`, and the RESULT as stored after the app's rules.
  - If the request is not fully met, it returns `ok=false` with corrective ops, and those are applied (same undo).
  - Its `reply` replaces the first one, so the message describes the real result.
  - Claude/Gemini selection goes through `call()`. The wait line shows «🔎 بيراجع شغله».
- Tests: t62 (the first answer gives 6 of 8 items, the check fixes it to 8, other scenes are untouched, pro is used, focus3). t39 and t40 were updated for the check call.

## Long lists in two columns (Ahmed: «عايز التمن حاجات موجودين وجنب بعض… مرة يمسحهم ومرة يعملي ٦»)
- Root cause: `cleanScene` cut items to 6, so the AI chat/fix could never keep 8. The limit is now 10.
- The prompt ("usually 2–5, but list ALL when the narration names more, up to 10") and `fixRules()` (the LISTS rule: never drop or merge) say the same. The assistant's scene op uses `fixRules()` too.
- `sList`:
  - With more than 5 items it uses 2 columns, filled column by column (1–4 then 5–8) and starting from the right in RTL.
  - Portrait uses 2 columns only when items are short (avg ≤ 28 chars) or there are more than 7.
  - The step connector lines stay inside a column.
- `drawScene2`: a points/steps/summary list with more than 5 items takes the whole board width (`fullWidth`, the small emoji goes in the corner) unless the scene has a real photo.
- Test t61 (`p8-*.jpg`).

## Compare scenes + English spelling (Ahmed: «مش بيكتب المقارنات… ومش مظبوطة في الكتابة»)
- The AI sometimes returned compare scenes with left/right "A"/"B" and rows without "||", which left the board empty. `normCompare(sc)` (called from `cleanScene`, so also for AI fixes, and once at startup for old projects) repairs them:
  - rows "x vs/ضد/مقابل/قصاد/| y" become "x || y"
  - names come from a heading like "Topic: X vs Y"
  - if no usable row is left, the scene becomes "points".
- The compare prompt line is stricter: real names, every row "a || b", otherwise use points.
- The egy/msa language rules and `fixRules()` now say: English words and sentences stay in Latin letters, never spelled with Arabic letters (he saw «أ ليتل ميت» in the bubble).
  - Existing scenes change only through «✨ صلّح» (the default fix-all prompt applies these rules).
- Test t60 (cases + render `cmp.jpg`).

## Long chapters → parts (Ahmed: «قسّمه لو الفصل كبير»)
- `nurMake` splits a chapter longer than `NUR_MAXP`=8 pages into equal parts (`chParts`). Each part is its own project, «<title> (جزء k من n)», about 10 min long.
  - The chapter stores `ch.pids[]` and `ch.parts`; `ch.pid` = the first part, for old code.
  - Resume works per part: if `fullNext` is set or a part is missing, «⏩ كمّل» continues.
  - The chapter row lists the parts with ▶️/✏️.
  - A chapter made before this change as one video stays as one video (`chParts` → 1).
- Every part links to the same lesson through `P.lesson.part = "<from>-<k>"`. `vidKey(lesson)` = `key~part` is the key in nursy/videos.json; `publish` uses it, and the asset base name has `~` changed to `_`.
- Nursora (`nursy/app.js` `lessonVids(key)`) shows `key` plus all `key~A-B` entries, ordered by (A, B), as «📼 الجزء n من m». «Watched» and the XP are tracked per video key.
  - This also means two chapters on one lesson no longer overwrite each other.
- `splitProject(P)` handles any video longer than 15 min (`estSec`): the edit screen shows the banner «✂️ الفيديو ده طويل… قسّمه N أجزاء».
  - It splits the video into chunks of about 12 min by scene, adds a silent «جزء k» title card to parts 2 and up, and copies the settings.
  - Recorded voice is kept, because audio keys depend only on the narration.
  - If the video belongs to a chapter, `ch.pids` gets the new parts.
- Tests: t58 (an 18-page chapter makes 3 parts with keys ms-theory-2~3-1..3; 291 scenes → 6 parts of about 11 min) and t59 (Nursora lists the 3 videos in order).

## Backup Gemini keys (Ahmed: «أسجّل أكتر من جوجل، لو خلصت واحد يدخل على التاني»)
- Settings → under the key, «🔑 مفاتيح احتياطية» (`#xkeys`, one key per line) is saved to `S.keys` (localStorage only, like `S.key`). «احفظ وجرّبهم» tests each key. «📋 الصق مفتاح جديد» (`#xkpaste`) reads the clipboard (falls back to prompt()), adds the key on a new line, then saves and tests (t56).
- How rotation works:
  - `G.generate` wraps `generate1(models, body, onWait, key)`, and `G.req` takes a `key` argument.
  - When every model returns 429, or a backup key is bad, that key is marked used up for today in `S.keyOut[kind+hash(key)]`. `kind` is `tts` or `txt`, because their quotas are separate.
  - It then moves on to the next key. The day is counted from 08:00 UTC, which is the Pacific midnight reset.
  - The voice stays the same because the voice name and the model are the same on every key.
- When every key is used up, the message is «الحصة المجانية خلصت في كل المفاتيح (n)».
- Test t55.
- He was told this may go against Google's free-tier terms (using several accounts to get around limits), so it is his decision.

## Resume after a stop (Ahmed: «أي تحميل لو وقف وفصل لما أجي أشغّله يكمّل ميجيبش من الأول»)
- **Voice:** every group (and every scene, for hf/el/phone) is saved to the DB as soon as it is done.
  - When `P.revoice` is set, the cache is ignored. So `putVoice` stores each re-recorded key in `P.revDone` (saved), and `prepareAudio` keeps those keys.
  - `doneRevoice` clears `revDone`.
  - The progress line reads «(N مشهد اتسجّلوا قبل كده ✅)».
  - Test t53: 40 scenes, the 3rd request fails, then the rerun makes 2 requests instead of 4.
- **«الصوت مرجعش» (a 291-scene chapter):** Gemini TTS sometimes answers with no audio (finishReason OTHER), especially for big groups.
  - Now a group that fails is split in half at once (no request wasted on retrying the same size). The remaining queue is regrouped with a smaller limit, saved in `P.ttsLim`.
  - A single scene gets one retry with another TTS model first. If it still fails, it is skipped (`bad`) and every other scene is still recorded and saved.
  - At the end, one error names the bad scenes so he can edit them; pressing again records only those.
  - Test t54.
- **Phone switched off mid-recording (Ahmed: «التليفون فصل… عاد من الأول»):** the re-record marker used to live only in localStorage (`P.revDone`). If the phone died before localStorage flushed, or localStorage was full, `P.revoice` stayed set and every scene was recorded again.
  - The marker now lives in IndexedDB next to the audio, under `rv_<id>_<voiceGen>` (a key array, through `RVD`/`putVoice`). `doneRevoice` deletes it, and `DB.keep` skips the `rv_` keys.
  - `DB.put` uses `durability:'strict'`, so the write really reaches disk.
  - `navigator.storage.persist()` runs at startup.
  - Test t57: after a page reload with `revDone` lost, 36/40 scenes were kept and only 1 request was made.
- **Cartoon description:** `TOON.describe` now sends 10 scenes per request (`describe1`) and saves after each batch. If Google is slow, the remaining scenes are done the next time.
- **Already resumable:** Nursora chapter writing (`P.fullNext`), cartoon/live pictures and clips (saved one by one), and the upload (parts).
- **Not resumable:** the screen recording of the video itself (MediaRecorder cannot append). Once it finishes, it is cached in `vid_<id>`.

## 📚 Nursora section (#nur): his request was «قسم خاص بنيرسورا… أرفع PDF المادة مرة واحدة… الفصول بالترتيب… ومش عايز تلخيص»
- The home card «📚 نيرسورا» opens `#nur`, which lists the Nursora subjects from the bank (`NUR.bank()`). Each card shows whether the PDF is there, the chapter count, and how many lessons have a video.
- `#nur/<sid>` (`viewNurSub`) is the subject screen. From top to bottom:
  - «＋ اعمل فصل فيديو»
  - the PDF card: upload, «🔎 اعرف الفصول», «🔄 غيّر الـ PDF»
  - the chapters in order, each with: number, title, pages, the Nursora lesson it is linked to, status (⏸️ stopped at a page / ✅ sent / 🎬 ready), and the buttons 🎬, ⏩, ▶️, ✏️ and ⚙️ (`chEdit`: title, from/to page, lesson)
  - the list of Nursora lessons, with the videos linked to each lesson.
- Storage:
  - `S.nur[sid] = {pdf:{name,size,pages}, chapters:[{id,title,from,to,li,pid}]}`.
  - The PDF itself lives in IndexedDB under `'nurpdf_'+sid` as `{blob,name}`. `DB.keep` skips the `nurpdf_` keys.
- `pdf-lib.min.js` (v1.17.1, vendored, loaded lazily by `PDFLIB.load()`, listed in the sw SHELL) cuts out the pages (`pdfPart`).
- `nurDetect`: Gemini reads the PDF and returns where each chapter STARTS (it counts PDF page indices, not printed page numbers).
  - The whole PDF goes in one request if it is ≤12 MB and ≤150 pages; otherwise it is sent in chunks.
  - A chapter ends one page before the next chapter starts.
  - A second, text-only request maps each chapter to a lesson number.
  - When chapters are found again, the ones that already have a video keep it.
- `nurMake`: no-summary mode.
  - It sends 4 pages per `writeScript` call with `o.full={part,parts,chapter,from,to,prev}`.
  - In this mode `buildPrompt` says: explain EVERYTHING in order and summarize nothing; parts after the first have no title scene, and parts before the last have no summary.
  - The project is created after part 1 (`P.nur={sid,ch}`, `P.lesson` = the chapter's lesson), and later parts are appended to it.
  - `P.fullNext` holds the next page if it stopped, which drives «⏩ كمّل». The settings come from the make dialog (lang, shape, style) and `S.nurNotes`.
- Nursora shows only ONE video per lesson key, so the screen warns when two chapters with videos share a lesson.
- Tests (scratchpad): t51 (detect + make + manual chapter) and t52 (a part fails, then «⏩ كمّل» resumes).

## Video size self-calibration (Ahmed: a 4:10 video was 56.6 MB, «المساحة كبيرة كدا ليه؟»)
- Android WebView's MediaRecorder (hardware H.264) often ignores `videoBitsPerSecond`; 56.6 MB means about 1.8 Mbps instead of about 0.6.
- `Player.record` loops over up to 3 `recOnce` attempts. The target is (550k land / 500k port) + 48k audio.
- Between 5 and 30 s into a recording, `rec.requestData()` runs every second, because MP4 does not flush on its own.
  - Once the measured rate is above 1.6× the target, it stops and restarts with `ask = target/k`, where `k` (actual/requested) is saved in `S.recK`.
  - If the second attempt is still too big, or `ask` has hit the 150k floor, it sets `S.recVp8=1` and from then on records WebM VP8, which respects the bitrate. FixVideo writes the WebM duration.
- After every full recording, `k` is relearned from the whole file, so the next recording starts right.
- Cached videos (`vid_<id>`) recorded before this fix (no `rv`) that are bigger than 140 kbit/s are recorded again.
- The upload text now reads «X من Y ميجا (N%)», because whole-percent rounding stayed at 0% for a long time on a slow network.
- Test: scratchpad t50.js fakes an encoder that inflates the size (FAT=1/3/20). Results: 1 → no restart; 3 → one restart, then MP4 at target; 20 → VP8 WebM.

## Editor layout (Ahmed: «حاسس إني تهت، جمّعلي الحاجات بشكل منسّق»)
- `viewEdit` = sticky tab bar `#etabs` (`data-tab`) + panels `.tabp[data-p]`; current tab in module var `ETAB` (kept across re-renders).
  - 🎬 المشاهد (`sc`): steps card, `#ttl`, `#pvsel`/`#pvgo`, `#aiall` box, `#scenes`, `#add`/`#addimg`, `#allbox` (only when `P.live && !P.toon`).
  - 🎨 الشكل (`look`): `#shape`, colors, «🎭 شكل الشرح» (`#etoon`… / `#elive`…), subtitles (`#subs`, `#arwrap`).
  - 🎙️ الصوت (`voice`): `#voice`, `#recbtn`, `#fpbox`, `#vstyle`. ⚙️ نيرسورا (`more`): language + end line (topcard), brand, lesson, autosend, `#del`.
- Scene cards are closed by default (`.scene.closed`): header + `.ssum` (heading, narration snippet, room FX, ▶️ شوف / ✏️ عدّل); body in `.sbody`.
  Open scenes = `WeakSet OPEN` of scene objects (survives redraws and moves; a new scene opens). In the body the narration comes right after the heading.
- All element ids are unchanged, so handlers and tests work; tests must click a tab / open a card before using controls inside it.

## 🤖 Assistant (Ahmed: «AI شامل أتواصل معاه في التطبيق… لو حاجة حصلها خلل… يرد يقولي عمل إيه»)
- `ASK` (app.js, before `render`): floating 🤖 `#askfab` on every screen (`ASK.fab()` in `render`, raised `.up` on the editor above «اعمل الفيديو»).
  Chat overlay `.ovl.ask` (`#askm`, `#askt`, `#asks`, `#askx`). History in `P.chat` (on edit/play) or `S.chat` (other screens), last 40.
- One Gemini call per message (`G.generate`, JSON schema `{reply, ops[]}`). Prompt = `ASK_GUIDE` (what the app has + common problems), the current video
  (settings + `sceneForAI` scenes), `LOG` (last 30 toasts/errors/crashes: `logIt` hooked into `toast`, `errorMsg`, window error/unhandledrejection), last 12 turns.
- ops: `set` (title/shape/theme/voice/vstyle/subs/subAr/toon/live/liveWho/toonPics, validated), `scene` (whole scene → `applyFix`), `add`, `del`, `move`,
  `button` (make/pview n/all/edit/settings → buttons in the chat, real taps so audio works). The app lists what was done («🛠️ عملت:»), adds
  «↩️ رجّع زي ما كان» (snapshot in memory `UNDO`), and «🎬 اعمل الفيديو تاني» when `P.made` (set when a video is made). Editor re-renders after changes.

- **Claude option** (Ahmed: «دخّلك إنت في البرنامج… وأدفع مع جيميناي»): `CL` calls the Messages API straight from the page with his own key
  `S.ckey` (localStorage only; Settings card `#ckey`/`#cksave`, steps for console.anthropic.com). Raw `fetch` (static no-build PWA) with headers
  `x-api-key`, `anthropic-version: 2026-10-21`, `anthropic-dangerous-direct-browser-access: true`, `anthropic-beta: server-side-fallback-2026-07-01`;
  body `model: claude-opus-5-5`, `max_tokens 16000`, `fallbacks: "default"`, `output_config: {effort: medium, format: json_schema}` (Gemini schema →
  `jsSchema`: lowercase types + `additionalProperties:false`); on a 400 (not credit) it retries without format/fallbacks and parses the JSON from text.
  Checks `stop_reason === 'refusal'`, reads only `text` blocks. Chat header `#askai` picks Gemini/Claude (`S.askAI`); if Claude fails and a Gemini key
  exists, Gemini answers with a ⚠️ line saying why. Messages show `.aby` (who answered). ~$0.05 per message.

## Your own voice (Ahmed: «حد بيتكلم زي صوتي» — he chose to have all 3 ways)
- `rec` «🎙️ صوتي أنا»: `recorder(P)` overlay = teleprompter (big narration text, 🔴/⏹️, ▶️, prev/next, ✅ n of m), mic via
  `micStart()` (getUserMedia + MediaRecorder → `decodeToRate`), `cleanVoice` (trim + normalize). Saved under `recKey(sc)` =
  `rec_<sceneId>_<sc.recT>` (= `audioKey` for voice rec, so re-recording changes `sig`). Outro with voice rec is recorded as the last
  step under `outroKey`. `makeVideo` opens the recorder when scenes are missing (`GErr` status `rec`). Editor button «سجّل الكلام بصوتك (n من m)».
- Settings «🎤 صوتك»: voice sample (read `MYSAMPLE`, ≥8 s, or upload a file) → IndexedDB `myvoice` {id, blob wav, sec} (`MYV`, `S.myvId`).
- `el:<voiceId>` ElevenLabs (paid Starter, user's key `S.elKey`): `EL.clone` → POST /v1/voices/add (multipart) → `S.elVid`;
  `EL.tts` → /v1/text-to-speech/{id}?output_format=pcm_24000, model eleven_multilingual_v2. Errors mapped in `EL.err`.
- `hf` free clone (experimental): coqui/xtts turned out dead on Ahmed's phone → `HF.CANDS` (mohammedaly22/VoiceTut-TTS = Egyptian, k2-fsa/OmniVoice,
  IbrahimSalah/Arabic-TTS-Spark, silma-ai/silma-tts, coqui/xtts + later ResembleAI/Chatterbox-Multilingual-TTS, mrfakename/E2-F5-TTS) tried in order (or only `S.hfSpace` if set); the one that answers is kept in
  `S.hfWork`; optional free HF token `S.hfTok` (bigger ZeroGPU quota) sent as Bearer. These Space ids came from a web search and were NOT
  reachable from the sandbox. `HF` talks to any Gradio Space: reads `/gradio_api/info`
  (or `/info`), picks an endpoint with a Textbox + Audio/File param, uploads the sample, fills params by type (text, language
  'ar'/code, agree checkboxes true, defaults), `/call/<name>` + SSE result → audio. Text split ≤220 chars. Cache key = `hf|<sample id>` (same for every Space).
  **Auto-failover** (Ahmed: «ميجرّب من غير ما يقفل لغاية ما يلاقي»): `HF.tryAll` = any Space failure (info/upload/call/`event: error`/no audio)
  marks it in `HF.bad` and moves to the next silently (busy line «الموديل … مشغول، بيجرّب موديل تاني…»); when all fail it loops again right away (1.5 s pause; Ahmed: «خليه يلف عليهم علطول ورا بعض») with NO limit (Ahmed: «لما أدوس اعمل فيديو يدوّر لغاية ما يلاقي ويحمّل»), until it works or he presses إلغاء; `HF.maxRounds` = 1 only for the settings 🧪 button.
  **More models** (Ahmed: «ضيف موديلات كتيرة… المهم تكون شغالة»): `HF.CANDS` has 17 known Spaces, plus `HF.discover()` which searches
  `huggingface.co/api/spaces?search=…&expand[]=runtime&expand[]=sdk` from the phone (18 queries in parallel, once per 6 h, localStorage
  `fahhemny_hfdisc`), keeps only gradio Spaces with runtime.stage RUNNING (skips whisper/asr/music/rvc…), Arabic/multilingual first → `HF.disc`
  (up to 80) added to `list()`; re-discovered every 3 rounds. huggingface.co was NOT reachable from the sandbox; tested with a mocked API.
  Screen kept on (`keepOn`) while clone scenes are made. `HF.why[space]` = last failure reason, shown under the busy text each round (to diagnose from his screenshots). Tested with mocks: OmniVoice error → IbrahimSalah used; all 5 down in round 1 → round 2 → video done, no dialog.
- Editor (Ahmed: «مش عامل إن الذكاء الاصطناعي ياخد بصمة صوتي»): voice list shows the AI-clone options first («🧬 الذكاء الاصطناعي يتكلم بصوتي»);
  choosing one shows `#fpbox` (`fpDraw`): «🔴 سجّل بصمة صوتي» → `sampleRecorder()` overlay (MYSAMPLE teleprompter) → `MYV.set`;
  for ElevenLabs also key + «اعمل النسخة» right there (`el:` with no id until cloned).
- All three tested only with a fake mic and mocked ElevenLabs/HF in Chromium; real ElevenLabs/HF (hosts not reachable from the
  sandbox) and the mic in the APK (RECORD_AUDIO added, versionCode 3) not tested.

- **Voice cleaning** (Ahmed: «صوتي بيطلع مش نقي والـAI بياخده كده… نقّيه واسمعه قبل ما يتطبق»): `denoise(f, level)` = high-pass 80 Hz biquad +
  spectral gating (FFT 512 / hop 128, noise profile = quietest 15 % of frames, over-subtraction + floor per level, time/frequency gain
  smoothing, quiet frames lowered more); `polish(raw, lv)` = denoise + `cleanVoice`. Levels `DENOISE` 0 off / 1 light / 2 medium (default) /
  3 strong, saved in `S.denoise`. On a synthetic test: silence noise -28 → -52 dB, speech SNR ~12 → ~21 dB. After every sample recording/upload
  `voiceCheck(raw)` overlay: level buttons, ▶️ before / ▶️ after, «✅ استخدم الصوت النضيف» or «🔁 هسجّل تاني». `MYV` now stores `raw` too
  (`MYV.rawF()`; old samples fall back to `blob`), so the level can be changed later: editor `#fpbox` «🎚️ اسمع/نقّي البصمة» and
  «🧪 اسمع الذكاء الاصطناعي بصوتي» (= ▶️ اسمع with the clone, before making the video). Teleprompter `rec` recordings use `polish` too.
- **Phone back button closes overlays** (Ahmed: back left the app from the recorder): `backClose(onBack)` pushes a history state;
  popstate closes the overlay; closing by button calls the returned function (history.back). Used by recorder (+ ✕), sampleRecorder,
  ghSetup, confirmBox, alertBox, voiceCheck. Stacked overlays: `bcDepth` + state `fhOvl: depth`, popstate closes only the top one
  (bug found when voiceCheck opened over sampleRecorder).

## Files
`index.html`, `fixvideo.js`, `app.js` (everything, sections marked), `styles.css`, `sw.js` (network-first; cache `fahhemny-vN`, never caches Gemini),
`manifest.json`, `icon.svg` (+ PNGs rendered from it), `fonts/` (Cairo). localStorage `fahhemny_v1` = settings + projects (text only).
After editing: bump `CACHE` in sw.js and `?v=` in index.html + sw.js SHELL. «عن المطوّر» card: home + settings.

## Android (`fahhemny/android`)
WebShell app (live site) + its own `MainActivity` adds `window.FahhemnyNative` (phone TTS to file, voices list, keepOn, chunked save).
Gate id `fahhemny`, package `io.github.ahmedamgod.fahhemny`, key `app/fahhemny.jks` (pass/alias `fahhemnykey`/`fahhemny`),
version `android/version.json`. Workflow `.github/workflows/fahhemny-apk.yml` → release `fahhemny-latest/Fahhemny.apk`.
Tested in Chromium with a mocked Gemini + mocked bridge (script → audio split → frames → recording); the real Gemini key/quota and the
APK on the phone were not tested in the sandbox.

## Better cartoon drawings (Ahmed: «إيه الصورة الغريبة دي، عايزين صور أحلى ومفهومة»)
- The free image service sometimes returns a blurry gray/empty image. `TOON.looksOk(blob)` samples it at 64×48 (colour share `colF`, edge strength `edge`, dark share);
  rejects `colF<0.06 && edge<6` or `edge<2.5`. `TOON.one` tries 2 seeds, then falls back to the emoji (logged). Good result → `sc.toonQ=1`.
- New sharper prompt (`TOON.prompt`: flat vector, one big subject, white background, no text/blur). `promptOld(sc)` = old prompt hash, so old good drawings aren't redrawn;
  on «اعمل الفيديو» old drawings that fail `looksOk` (and no `toonQ`) are redrawn.
- `toonRule`: toon must be a concrete recognizable object/action; abstract ideas (grammar etc.) get toon "" → `sc.toonNone=1` (no picture, emoji + text).
- Scene card «✕ شيلها» sets `sc.noPic=1` (sticks; renderer ignores toonImg); «🎨 ارسمها / 🔄 رسمة تانية» clears noPic/toonNone. Test t63/t64.

## Drawings follow the narration (Ahmed: «علّم التطبيق إن الصور على حسب الكلام اللي بيتقال»)
- `toonRule`: `toon` must show EXACTLY what the narration says at the start (not a general topic picture); new field `pics` = 0–2 more drawings
  `{say, toon}` when the narration moves to another concrete thing (schema `actSchema`, `cleanPics`, kept by `cleanAct`/`cleanScene`).
- Images of extra drawings: `sc.picImg = {hash(TOON.prompt({toon})): imgKey}` (changing a description only redraws that one); drawn by `TOON.pic`
  in `TOON.make` (same `looksOk` check, budget grows with the count up to 240 s). `picsAt(sc, imgs)` = [{key, f}], f = where `say` is in the narration.
  `Renderer.toonPic(S1, lt)` switches the board picture at `a0 + f*ad` (cached in `S1._pics`).
- Old scenes: `TOON.describe` asks once more for scenes without `picsAsked` (also rewrites `toon` unless `toonUser`), so «اعمل الفيديو» updates them.
- Editor: «🔁 الرسمة بتتغيّر مع الكلام» list (thumb + «لما يقول …» + ✕ `data-picdel` → `picsUser`). AI fix/assistant see and can set `pics`.
  `loadImgs`, `cleanupAudio` keep and `sig` include them; «كل الرسومات من جديد» clears `picImg`. Test t65.

## Strange pictures in the English section + assistant really fixes drawings (Ahmed: «الصور غير دقيقة وغريبة… بلّغت الـAI بيقولي تم التصحيح ومش بيكون متصحح»)
- His 6 screenshots (grammar scenes) had gray, washed-out, blurry flux outputs that passed the old check. `looksOk` now also measures `whiteF`
  (min channel > 215) and `strong` (neighbour luminance jump > 45): ok = (whiteF ≥ 0.3 && strong ≥ 0.02) || (strong ≥ 0.06 && colF ≥ 0.3).
  All 6 crops (scratchpad bad0–5) + bad.png rejected; good.png, synthetic cartoons, line art, our renders pass (t66, t63).
- New quality flag `toonQ = 2`. `loadImgs` checks old toon pictures without it: a failing one is not loaded (`sc.toonBad = 1`, emoji shown at once,
  even in preview) and `TOON.make` redraws it. The editor shows «⚠️ الرسمة دي مش واضحة…» under such a thumb.
- `toonRule`: grammar/language lessons draw ONLY concrete examples named in the narration, else toon "" ("a strange picture is worse than none").
  First re-read with the new rule (`picsAsked` missing) clears the old drawing when the AI returns empty toon (unless `toonUser`).
- Assistant: new op `{op:"pic", n, key: remove|redraw, value}` (n=0 = all board scenes) → `ASK.pic` removes (`noPic`) or draws NOW with
  `TOON.one` (quality-checked) and reports honestly («رسمت… واتأكدت إنها واضحة» / «⚠️ … طلعت مش واضحة، فسبته بالإيموجي»). A `scene` op
  that changes `toon` redraws right away too. Scenes in the prompt carry `drawing: ok|none|removed|bad` (`drawState`), also in the self-check
  RESULT. `apply` is async now (awaited in both loops). Test t67.

## «Everything understandable, and don't break things» (Ahmed: «على كل التطبيق… متبقاش أي حاجة وخلاص، تكون حاجة مفهومة، ومتبوّظليش حاجة لما تصلّح حاجة»)
- Live photos (`LIVE.one`): `photoOk(blob)` rejects gray/blurry/empty photos (colF < 0.3 and (edge < 4.5 or strong < 0.015)) → second seed → Gemini → else
  the normal look. Colourful flat images still pass (t24–t26 fixtures). Test t68.
- Script prompt: emoji must be one a student instantly connects with the scene (no puns/look-alikes like 🦋 for the thyroid; unsure → 📘).
- **Regression routine** (do this after big changes): scratchpad `runreg.sh` runs every t*.js against the current site (port 8765) AND an old
  commit served from a git worktree on port 8766 (`sed` the port), 6 in parallel (`xargs -P 6`), and compares exit codes + normalized output.
  `openall.js` (`node -r ./openall.js tN.js`) injects CSS that opens every editor tab/scene card, so old tests written before the tabbed editor still run.
  Result on 2026-12-17: no differences between old and new; the tests that still fail, fail identically on the old version (old selectors/fixtures).

## Board = narration, meanings, apostrophes, scene counter (Ahmed: «الكلام اللي بيتقال مش بيتكتب على السبورة… الأبوستروف في الجمع… Ottawa… النقط البرتقالي بتثبت… قول معنى الكلمة»)
- `matchRules()` (in `buildPrompt` and `fixRules`, so script writing, ✨ fix, fix-all and the assistant): BOARD = NARRATION (every idea/term/example
  said is on the board in order, nothing on the board that isn't said), MEANING (every English word/name/sentence said gets its Arabic meaning,
  board may show "lake (بحيرة)"), ENGLISH SPELLING (plurals never take an apostrophe).
- `boardIssues(sc)` = automatic check without AI: English words said but not on the board, and words with 's. Fed to fix-all per batch.
- `aiFixAll(P, req, onStep)` used to send ALL scenes in one request (37 scenes → cut reply → «محدش اتغيّر»). Now batches of 6 (`P.fixRun` =
  {sig, at, changed, notes} → resumes after a failure), Pro first then Flash on a short reply, each batch applied and saved at once, scene numbers in
  the request refer to the whole video (outline sent). The final note lists scenes where English words are still said but not written. Test t70.
- Scene counter in `chrome()`: there were max 14 dots (the dot stuck on the last one after scene 14). Now ≤ 12 scenes = one dot per scene,
  more = pill «8 / 37».

## Board in sync with the voice (Ahmed: «عايز السبورة تظهر مع الكلام، لسه فيه مشاكل»)
- Item reveal times, subtitles, room cues and changing drawings used to be text-proportional (char position × audio length), which drifts with
  pauses at commas/sentence ends and English words (test: third item 1.2 s late). `speechMap(audio)` (20 ms RMS frames, threshold 6 % of peak,
  gaps ≤ 120 ms filled) maps a letter fraction to the time when that much VOICED audio has passed (+80 ms so a phrase start lands on its first
  word, not the end of the previous pause). `letterFrac(txt,pos)`. Used in `buildTimeline` (`S1.smap`, `S1.reveal`, `S1.subs`), room cues and
  `toonPic`. No audio → old proportional timing. Test t71: reveal within 0.17–0.25 s before the word (intended lead), subtitles on the voice.
- Fixed a race in `TOON.pic`: `Object.assign({}, sc.picImg, {[h]: await …})` read picImg before the await, so two drawings finishing together lost one (t65 flaky 2/3 → 6/6 runs 3/3).

## Fix-all no longer stops on «جوجل بطيء جدًا» (Ahmed's screenshot after 8 minutes)
- Cause: fix-all used Pro first (slow, tiny free quota → 429 waits) with 6 scenes per reply; two 90 s timeouts → `generate1` threw «جوجل بطيء جدًا».
- Now: Flash list (`G.textModels`) only, `G.lim = 120000` per request (G.req uses `G.lim || 90000`), batch `R.sz` starts at 4; on slow/short reply
  the batch halves (4→2→1) and the same scenes are retried; after 2 good batches it doubles back up to 4. If even 1 scene is too slow, it saves and
  throws «اتراجع N مشهد… هيكمّل من المشهد N+1» (resume via `P.fixRun`, which restarts at size 2). Test t72 (mocked slow once / always / resume).
- **Never stops by itself** (Ahmed: «من غير ما أدوس خلّيه يكمّل»): at batch size 1 a slow/`net`/5xx reply → `waitBack` countdown (20, 40, 80, 120 s…)
  «هيكمّل لوحده بعد X ث (اتراجع a من N ✅)», waits for `navigator.onLine`, then retries — forever until «إلغاء». A scene whose reply is broken 3 times
  in a row is skipped and named in the final note. Screen kept on (`NATIVE.keepOn`). App closed mid-run → opening that video's editor auto-clicks
  `#aiallgo` after 1.5 s with the saved request (`P.fixRun.q`, `.n` = scene count must match); «إلغاء» sets `P.fixRun.stop` (no auto-resume). Test t73.

## 📁 Folders + grouped videos (Ahmed: «عايز واجهة كويسة… اسم التمريض لوحده لأني ممكن أزوّد أي حاجة تانية» + «بيجيبلي الفيديوهات القديمة، متلخبط»)
- Cause of the confusion: home cards cut the title with ellipsis («PARTS OF SPEECH (…»), so the 7 parts of a Nursora chapter looked like old copies.
- `FOLD` (app.js): `S.folders = [{id, name, emoji, nursora}]`; first run creates «🩺 التمريض» (`id 'nurse'`, `nursora:1`) and puts every project
  there (`P.folder`). `FOLD.cur()` (= `S.curFolder`, set when a folder or #nur is opened, or by the new-video select `#nfold`), `FOLD.nur()`, `FOLD.of(P)`.
  `newProject` puts new videos in `FOLD.cur()`; split parts copy `folder`.
- Home (`viewHome`): hero + «🕘 آخر فيديو اشتغلت عليه» (most recently edited) + «📁 أقسامي» grid (`.fgrid/.fcard`, «＋ قسم جديد» `#fnew` → `folderDlg`).
  Route `#f/<id>` → `viewFolder`: «＋ فيديو جديد في …», the Nursora card only in the `nursora` folder, videos grouped by `groupProjects` (base title from
  `titleParts` «… (جزء k من n)», + Nursora chapter), parts in order («الجزء 2 من 7»), duplicate copies of the same part = «🕘 نسخة أقدم» (faded),
  each row: scenes · state (`projState`) · edited time (`fmtWhen`) · ▶️ ✏️ ⋯. ⋯ (`bindMore`) = move to another folder / new folder / delete.
  ✏️ in the folder header renames (+emoji); an empty folder can be deleted. Edit/play/new/#nur back buttons go to the folder. Test t74 (screens f_*.png).

## Voice ≠ nurse's bubble after fix-all + 22-min «بيراجع من المشهد 1» (Ahmed: «غيّرت جملة واحدة غيّرلي الترتيب والصوت مش ماشي مع كلام الممرض… وبص البطء»)
- **Cause of voice/bubble mismatch:** changed scenes are recorded by Gemini TTS in one request per group (≤12 scenes / 2400 chars) and cut with
  `splitBySilence`. The old cutter picked each cut on its own → one wrong cut shifted the rest (part of scene k's voice heard in scene k+1, while the
  bubble shows scene k+1's text). Now: dynamic programming over all silence runs at once; cost = 2·ln(voiced frames / expected by letters)² per part
  − bonus for long silences (min(len,50)/50); lengths = letters without spaces. Synthetic test (300 videos, ±20% speech rate, 1 s paragraph pauses):
  0 wrong groups vs 56 with the old cutter (`scratchpad/split.js`). `out.bad` when a part's ratio is outside 0.6–1.65 or a cut lands on a short silence
  while a longer one (top k−1) was skipped → `prepareAudio` keeps the parts but re-records that group as two halves (once per group, logged in LOG).
  TTS prompt now asks for a 1.5 s pause between paragraphs.
- **Order:** fix-all prompt has an ORDER rule (never move/swap/merge scenes or move sentences, keep narration except real mistakes / missing meanings);
  `keepOrder(P, ids, arr)` puts back scenes the AI returned swapped (word-Jaccard of narration+heading, best permutation of the batch, needs +0.3).
- **Slowness:** fix-all bodies carry `fast:1` → `G.generate1` adds per model `thinkingConfig` (Gemini 3+: `thinkingLevel:'low'`, 2.5: budget 512,
  lite: 0; a 400 mentioning "think" → resend without it) and logs every failure with model + seconds. Timeout per request 75 s. Model that answered
  last goes first (`fixRun.model`); a slow model goes to the end for the rest of the run (`fixRun.slow`). Live busy line:
  «بيراجع المشاهد a–b من N — مستني رد جوجل (model) X ث». Tests t75 (order/thinking/rotation), t76 (group cut + re-record).
