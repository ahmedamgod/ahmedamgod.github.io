# HSE Training Tracker — handoff notes for Claude

Read this first. It is everything the previous session knew about this app.

## Who and what
- Owner: Ahmed Amgad, HSE officer (not an engineer: never write "Eng.") (Egypt). Not a programmer; uses the app and Claude from his phone.
- **Talk to him in Egyptian Arabic**, short and step by step. He sends screenshots; give exact taps ("دوس كذا ← كذا").
  Never paste Arabic prose inside code he must copy (he once pasted a whole message into Firebase Rules).
- The app tracks HSE **induction** and **daily toolbox talks** per worker, plus admin **orders** (broadcast announcements).
- Live URL: https://ahmedamgod.github.io/training/ (GitHub Pages, repo `ahmedamgod/ahmedamgod.github.io`, folder `training/`).
- The repo also holds other apps (`rehla/`, `souq/`, `souq-el-mantka/`) built in **other chats**. Do not touch them.
  This folder (`training/`) and the root `.well-known/`, `.nojekyll` are ours.

## Files
| File | What |
|---|---|
| `index.html` | Shell, splash, header, loads scripts with `?v=N` cache-busting, auto-zoom script for Chrome "Desktop site" mode (`--z` CSS var). |
| `app.js` | All UI (vanilla JS, `h()` helper, hash router). Sections: scanner/QR/OCR, worker panel, sessions, register, admin tabs (reports, officers, workers, import, data, project, projects), orders, tour, guest mode, router, update check. |
| `store.js` | Data layer with the same API in three stores: `FirebaseStore`, `DemoStore` (localStorage, used when `config.firebase` is null) and guest sandbox (`DemoStore` in sessionStorage with sample data). |
| `idocr.js` | Custom reader for the Egyptian national ID number (Arabic-Indic digits) — rule-based, tuned on a real card. Tesseract can't read those digits; Tesseract (`ara`) is used only for name/address lines. |
| `config.js` | Firebase web config (project `hse-training-51df2`), legacy ntfy topic. |
| `firestore.rules` | Security rules (commented). `rules.txt` = same rules **without comments/Arabic** for him to copy. Keep both in sync. |
| `sw.js`, `version.json` | Service worker (network-first) and version for the in-app "new update" banner. |
| `SETUP.md` | Old user setup guide (partly outdated: login no longer needs a code). |

## Data model (Firestore)
- `users/{uid}`: `username, name, role ('master'|'officer'), isOwner (project manager), projectId, active, status ('pending'|'approved'|'rejected'), jobTitle, company, phone, replacedBy`.
- `logins/{username}` → `{email, uid}` (username → auth email; password reset creates a new auth account).
- `codes/{CODE}` → `{pid, name, active}` (project join codes, public get).
- `projects/{pid}`: `name, code, status ('active'|'pending'|'rejected'), notifyTopic, createdBy`.
  - `projects/{pid}/workers/{nid}`, `faces/{nid}`, `sessions/{id}`, `attendance/{sessionId_nid}`, `announcements/{id}/acks/{uid}`.
- Auth: Firebase email/password with fake emails `<username>@hse.example.com`. **No real emails**.

## Roles
- **App owner** = account `admin` (`admin@hse.example.com`, `superAdmin` in code). Sees all projects, approves new projects, **chooses each project's manager**, switches project (`localStorage hse_sa_project`). Rules give him everything via `match /{document=**}`.
- **Project manager** = `isOwner: true` (UI says "مدير السيفتي" = safety manager): delete accounts, wipe project data, rename project.
- **master**: register workers/induction, import Excel, orders, reports, approve officer requests.
- **officer**: daily talks, lookup, acknowledge orders.
- Sign-in = username + password only (project comes from the profile).
- Sign-up (v43): a list of active projects (`listPublicProjects()` reads `codes`, rules allow `list`), preselected from a share link `?p=CODE`; new project is a small link with a look-alike name warning.
- Guest mode: "جرّب التطبيق كضيف" — local sample data only, never touches Firebase/ntfy.

## Deploying (he approved publishing to `main`)
1. Work on branch `ccr-d97fe612-lbbylx` (or the branch your session is told to use).
2. Bump the version on every user-visible change: `APP_VERSION` in `app.js`, `version.json`, every `?v=N` in `index.html`, `CACHE` name in `sw.js`.
3. `git fetch origin main && git merge origin/main` (other chats push to main), then push the branch and `git push origin HEAD:main`.
4. Tell him to tap the green "فيه تحديث جديد" banner or Admin → "↻ تحديث التطبيق".
5. **If rules change**: update both `firestore.rules` and `rules.txt`. Since 2026-12-14 a push to main that touches `training/firestore.rules` publishes them automatically
   (`.github/workflows/training-rules.yml` + `training/deploy/deploy-rules.js`, secret `FIREBASE_SERVICE_ACCOUNT` = Firebase service-account JSON; check the Actions run).
   If the secret is missing the run says so and does nothing; then send him
   https://ahmedamgod.github.io/training/rules.txt and the console link
   https://console.firebase.google.com/project/hse-training-51df2/firestore/rules (long-press → Select all → Copy → paste → Publish).

## Testing (sandbox has no camera and CDNs are blocked)
- Copy `training/` to a scratch folder, set `firebase: null` in its `config.js` (demo mode; login `admin`/`admin`), serve with `python3 -m http.server`.
- Playwright + npm copies of libs (qrcode-generator, jsqr, xlsx, tesseract.js + `@tesseract.js-data/ara`), routed in place of CDN URLs.
- Fake camera: `ffmpeg` an image to `.y4m`, launch Chromium with `--use-fake-device-for-media-stream --use-file-for-fake-video-capture=...`.
- Firebase itself can't be reached from the sandbox: say so honestly; rules/Firebase behaviour is verified by him.

## Offline (v36)
- Service worker: own files network-first; CDN libs/fonts (gstatic firebasejs, cdnjs, jsdelivr, Google Fonts) cache-first in `hse-libs-v1`. Needs two online opens after an update before everything is cached.
- Firestore persistence keeps a copy on the phone. `store.sync()` (on login, project switch, `online`, app resume, every 5 min): first run per device/project reads all workers+faces and the last 30 days of sessions+attendance; later runs read only docs with `updatedAt` newer than the last sync (2-min overlap). State in `localStorage hse_sync:<pid>`.
- Every write sets `updatedAt: serverTimestamp()`. Deletes of workers/faces/sessions/attendance are **soft** (`deleted: true`) so other phones learn about them; all reads filter `deleted`. Project wipe sets `projects/{pid}.resetAt`; phones that see it clear their local copy and reload.
- Reads use the local copy once synced (or when offline) via `rd()`/`useCache()`; worker history and date ranges older than 30 days still ask Firebase when online.
- Writes go through `commit()` (waits ≤4 s for Firebase, otherwise stays queued). Needs internet: first login, new worker (transaction), Excel import, accounts, export, wipe.
- `sync-bar` under the header shows offline / uploading / done. `sizeWarning()` warns managers at ≥2500 workers or ≥40k attendance in 30 days (he asked to be told when a project grows).

## Live requests (v37)
- `store.watchRequests()` (onSnapshot on pending users of the project; pending projects for the app owner) → popup with sound + quick approve, red badge on the Admin nav item, officers/projects tabs refresh themselves.

## Pending accounts (v42)
- A pending account (active false, status pending) can sign in to a waiting screen (`viewPending`) with no project data; `watchSelf()` listens to its own user doc and opens the app live on approval (toast). Stopped/rejected accounts are signed out with `takeNotice()` shown on the sign-in screen.

## Moving accounts between projects (v44)
- App owner: `moveUser(uid, pid, role)` from officers tab ("↪ نقل لمشروع") or a pending project request ("ده مشروع موجود عندي"). Account is approved in the new project; a wrong pending project it created is rejected.
- Waiting account: `requestMove(pid)` from the waiting screen ("اخترت مشروع غلط؟"), stays pending for the new project's admins. Rules allow this self-update only while pending and only for projectId/projectName/role(officer)/isOwner(false)/movedAt, plus the creator rejecting his own pending project.

## Masters locked (v45)
- Only the app owner (`admin`) can stop, delete or reset the password of a master or the safety manager (`lockedFor()` in store.js + rules on users/logins). Others get "اطلب إيقافه/حذفه" which writes `staffRequests` {pid, uid, action stop|delete, by, status}; the app owner sees them live (badge + toast) in كل المشاريع and approves (`decideStaff`).

## Google sign-in (v46)
- Home card "اربط بجوجل" → `linkGoogle()` (linkWithPopup on the same uid, so the account keeps its fake email and the rules still work). Login "ادخل بحساب جوجل" → `googleLogin()`; a Google account not linked to an app account is deleted/signed out with a message. Needs Google provider enabled + `ahmedamgod.github.io` in Authorized domains (Firebase console). Popup may not work inside the TWA.
- Lost admin password: Firebase console → Authentication → delete `admin@hse.example.com` → Add user with same email and new password; the app recreates `users/{uid}` for admin on first login.

## Google sign-up (v55)
- Sign-up form has «سجّل بحساب جوجل» (GIS `signup_with`; APK shows the open-in-Chrome hint). `googleSignupStart(idToken)` signs in with Google
  (googleCheck keeps onUser away); if `users/{uid}` exists it just logs in. Else username/password fields hide, form submit calls `registerGoogle()`
  which writes the pending `users/{uid}` (+ `google` email) and `logins/{username}` (username made from the Gmail name, unique) as that Google user,
  then onUser → waiting screen. Cancel deletes the empty auth user. `googleLogin` now decides by "users doc exists", not by email domain.
  v58: he wants a username + password too: the form keeps those fields (username prefilled from Gmail) and `registerGoogle` links an
  EmailAuthProvider credential `<username>@hse.example.com` to the same uid; `logins/{username}.email` = that fake email. Unknown Google
  account at login → `authNotice` (survives the login redraw) + toast. Demo store has none of these methods (button hidden in demo).

## Google inside the APK (v57, APK 1.2 versionCode 3)
- `training/android/.../MainActivity.java` adds JS bridge `window.HSEGoogle.pick()` → Credential Manager (phone's accounts sheet,
  `GetGoogleIdOption` with serverClientId = web client id) → `window.__hseGoogle(token, err)`; `googleButton()` uses it when present
  (old APKs keep the "open in Chrome" hint). Training-only (no shared code touched); `android.useAndroidX=true` in its gradle.properties.
- Needs a Google Cloud **Android** OAuth client: package `io.github.ahmedamgod.hsetraining`, SHA-1
  `F6:2C:19:73:C9:0C:09:0C:BC:24:C8:45:42:84:1A:E0:09:20:36:B0` (hsetraining.jks), same project as the web client.

## Positions and features (v52, he rejected levels)
- Position (`POSITIONS` in store.js, or free text "أخرى") is only a title shown as a chip. The app does NOT derive features from it.
- Features (`caps`): induction, import, orders, reports, approve, manage, ticked one by one by whoever approves/edits the account (`accessEditor` in app.js). Everyone has talks, lookup and orders inbox.
- A granter can only tick features he has; approve/manage only from the safety manager (isOwner) or the app owner (`checkGrant` + rules `grantOk`).
- Senior = isOwner or has approve/manage (old masters count as senior): only the app owner can stop/edit/delete them (`seniorOf`/`lockedFor`, rules `senior()`); others send staffRequests.
- Old accounts without `caps`: master = induction, import, orders, reports, approve; officer = none. UI checks `can(cap)` / `hasAdmin()`.

## Other integrations
- **Push when the app is closed**: free **ntfy** app. Each project has `notifyTopic`; orders POST a content-free alert to `https://ntfy.sh/` at priority 5. Nefer keeps the legacy topic from `config.js`.
- **Android app (new, 2026-12-11)**: `training/android/` = WebView app on the shared `WebShell` (root CLAUDE.md), loads the live site, gate id `training`,
  APK at releases `training-latest/HSETraining.apk`, package `io.github.ahmedamgod.hsetraining`. speechSynthesis/Notification/camera are bridged natively.
- **Old Android app**: TWA built by him on PWABuilder, package `io.github.ahmedamgod.twa`; `/.well-known/assetlinks.json` at the repo root (fingerprint 64:5A:DD:…). If the URL bar shows, he must reinstall the same APK; check with Google's digitalassetlinks API. Building a native APK needs `dl.google.com`, which he declined once.
- iPhone: Safari → Add to Home Screen.
- Firebase free (Spark) limits are shared by all projects (≈50k reads, 20k writes per day, 1 GiB).

## State at handoff (2026-12-01)
- Multi-project version is live (v35); offline version v36 needs the new rules (attendance update rule).
- Multi-project version is live (v35). He was asked to: paste the new rules (done), sign in as `admin` and press "انقل البيانات لمشروع" to move the old data into project `nefer` (name "Nefer – Hassan Allam", code `NEFER`). **Confirm with him whether the migration succeeded** before anything else.
- Next idea he mentioned: a second project for Hassan Allam's Minya site (create it from "كل المشاريع", set code e.g. `MINYA`).
- Open question: the Android TWA still showed a Chrome URL bar for him (needs reinstall of the original APK).

## Style rules he cares about
- Must feel like a real app: no text selection / Google "touch to search", fills the screen, animated logo splash, "Created by Ahmed Amgad" credit.
- Don't make people configure things (e.g. auto-zoom instead of asking to turn off Desktop site).
- No project-specific branding in the generic app; project name comes from the project.
