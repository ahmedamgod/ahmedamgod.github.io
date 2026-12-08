# Le3bna لعبنا — handoff notes for Claude

- Two-player ONLINE games for Ahmed (Android 16 Xiaomi) and the person with the old **Android 4.4.4** phone
  (same person as Tawasol). Talk to him in Egyptian Arabic.
  Page: https://ahmedamgod.github.io/le3bna/ · browser play: /le3bna/www/ ·
  APK: https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/le3bna-latest/Le3bna.apk
- Games = plain web files in `le3bna/www` (**ES5 only** — KitKat WebView is Chrome 30: no let/const/arrows/
  template strings/Promise/fetch/Array.fill/find/includes; only Unicode ≤6 emoji). Gradle copies www → assets.
- Transport: secret ntfy.sh topic `le3bna_<8-char room code>` both players type once. In the app JS calls
  `Android.send(raw)` / `Android.start(room, me, sinceId)`; Java (Conscrypt TLS, `Net`) posts and streams,
  delivering via `NET_recv(id, raw)`. In a browser: XHR + EventSource. Messages > 3000 chars split into `part`s.
- Protocol (core.js): hi/yo (presence), inv{sid,g,gn,seed,first} / acc / dec / cancel, mv{sid,n,m,p,gn},
  sq{sid,n} → sy{moves} (resync), q (quit), e (emoji reaction). Both phones replay the move list
  (`replay`, cached); a game = {id,name,icon,color,rules,init(rng),turn,apply(s,m,p)→new state|null,result,view,
  [status],[canAct]}. Seeded RNG (mulberry32) for shuffles; dice rolled by the mover and sent in the move.
- Games: xo, c4 (connect four), snk (snakes & ladders), dama (Egyptian/Turkish orthogonal draughts, forced max
  capture, flying kings), chess (full rules + promotion choice), rev (reversi), dots, man (Kalah), mem, rps.
- `GameService`: streams the room (foreground service on Android 8+), forwards to the open WebView, else
  notifies invites / "دورك". Self-update like Tawasol (`Updater`, release `le3bna-latest`; on Android 7+ it
  opens the APK link in the browser). Always bump `le3bna/version.json` versionCode.
- Local test: serve le3bna/www, two Playwright contexts with a fake `window.Android` relaying `send` to both pages.
- v1.1 (she reported a game froze): `replay` is now incremental (old version replayed the whole game per move —
  ~100 ms per move at 6x CPU throttle, far worse on the real KitKat phone); chess/dama memoize legal moves,
  chess copies boards with slice. Simultaneous games (rps) used to DEADLOCK (both sent move n=0, each ignored
  the other's) → moves carry `id`, simultaneous games accept n < length. Lost moves: `sq` answered both ways,
  auto `sq` after 60 s waiting (≤10×), 🔄 button (also `Android.reconnect()`), Java retries a send ~5 min.
  Errors caught + logged (settings → «📋 سجل المشاكل»). Chat: 💬 button (lobby + game), msg `ch{tx,cid,nm}`,
  quick phrases, pop-up + unread badge, notification when the app is closed.
- v1.2 (Ahmed: «النت ضعيف... بيحاول يبعت» on good internet, Android 16): likely ntfy.sh per-IP rate/daily limit
  (429) exhausted by our own traffic: every `send` had its own 14× retry thread, catch-up replays of old `hi`/`sq`
  were each answered (yo/sq/multi-part sy). Now `Sender.java` = ONE queue + ONE thread (in order, 250 ms apart,
  backoff ≥30 s on 429, drops hi/yo/sq/e when piled up); JS `gap(key,ms)` throttles auto replies and ignores
  hi > 10 min / sq > 15 min old. Java reports the failure text via `NET_err` → «📋 سجل المشاكل» (ask for it if it recurs).
