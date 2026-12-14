# Souq El Mantka (سوق المنطقة) — notes for Claude

- Web app (React + Vite + Supabase) in this folder; `npm run build:pages` builds to `../souq/` (served at ahmedamgod.github.io/souq/).
- DB changes = new file in `supabase/migrations/` (idempotent); the "Souq DB migrations" workflow applies them on merge to main.
  Local tests: `PGHOST=/tmp PGPORT=5544 ./supabase/tests/run_local.sh`. Keep `supabase/setup_all.sql` in sync.
- Owner: Ahmed (not a programmer). Reply in simple Egyptian Arabic. Never ask for secrets in chat.
- Web push: `send-push` Edge Function (deployed by the migrations workflow; needs the token to have edge_functions_write).
- **Android app** (`android/`): WebView of the live site (site updates = app updates) + native order alarm.
  - `AlarmService` (foreground, specialUse) polls `alarm_poll(key, after)` every 10 s with a per-phone key from
    `register_alarm_device()`; urgent items ring at ALARM volume + full-screen `AlarmActivity`.
  - JS bridge `window.SouqNative` (see `src/lib/native.ts`): version, saveFile, setAlarm, clearAlarm, alarmState, openSettings.
  - Version in `public/apk.json` (app compares with souq/apk.json to offer a new APK). Bump it for any change under `android/`.
  - Built by `.github/workflows/souq-apk.yml` → release `souq-latest` / `SouqElMantka.apk`. Keystore `android/app/souq.jks` (pw souqapp).
