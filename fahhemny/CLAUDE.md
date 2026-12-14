# فهّمني Fahhemny — handoff notes

Turns any study material into a narrated explainer video, 100% free. Ahmed wanted "AI videos" for teaching material; full AI video
(Veo/Sora) costs ~$0.10–0.50 per second, so he chose the FREE route: animated slides + AI voice + subtitles, rendered in the browser.
Live: https://ahmedamgod.github.io/fahhemny/ (after merge to main). No build step, no libraries.

## Flow
1. **Material**: paste text / topic name, and/or attach PDF, images, txt (sent inline to Gemini, ≤18 MB). Options: language
   (عامية مصرية / فصحى / English), minutes (auto = AI picks by size/difficulty, default; or 1–8), level, tone, shape (landscape 1280×720 / portrait 720×1280), free-text «عايزه إزاي؟».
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
