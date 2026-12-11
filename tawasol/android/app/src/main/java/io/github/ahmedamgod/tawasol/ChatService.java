package io.github.ahmedamgod.tawasol;

import io.github.ahmedamgod.shared.Gate;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Talks to the owner's Telegram bot: one thread long-polls getUpdates (messages from the owner → screen +
 * notification), another sends what is typed here. A repeating alarm restarts the service if Android killed it.
 */
public class ChatService extends Service {

    private static final String API = "https://api.telegram.org/bot";
    private static final String CHANNEL = "msgs";
    private static final Object lock = new Object();

    private static volatile boolean running;
    private PowerManager.WakeLock wake;

    /** Start the service (or nudge the sender because a new message was typed). */
    static void kick(Context c) {
        synchronized (lock) { lock.notifyAll(); }
        try { c.startService(new Intent(c, ChatService.class)); } catch (Throwable ignored) { }
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (Gate.guard(this)) return START_NOT_STICKY; // stopped from gate.json
        if (Store.token(this) == null) { stopSelf(); return START_NOT_STICKY; }
        Net.init(this);
        scheduleAlarm(this);
        // Hold the CPU a little after each start (alarm, boot, network back) so a waiting message gets through.
        if (wake == null) {
            wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tawasol:poll");
            wake.setReferenceCounted(false);
        }
        wake.acquire(40000);
        if (!running) {
            running = true;
            new Thread(this::pollLoop, "poll").start();
            new Thread(this::sendLoop, "send").start();
            new Thread(this::downloadLoop, "download").start();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        synchronized (lock) { lock.notifyAll(); }
        super.onDestroy();
    }

    static void scheduleAlarm(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getService(c, 1, new Intent(c, ChatService.class),
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        long every = 5 * 60 * 1000L;
        am.setInexactRepeating(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + every, every, pi);
    }

    // ------------------------------------------------------------------ Telegram

    static JSONObject call(Context c, String method, Map<String, String> fields, int readTimeoutMs) throws Exception {
        Net.init(c);
        String token = Store.token(c);
        if (token == null) throw new Exception("no token");
        return new JSONObject(Net.post(API + token + "/" + method, fields, readTimeoutMs));
    }

    static Map<String, String> f(String... kv) {
        Map<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) m.put(kv[i], kv[i + 1]);
        return m;
    }

    // ------------------------------------------------------------------ receive

    private void pollLoop() {
        int backoff = 3;
        boolean webhookCleared = false;
        while (running && Store.token(this) != null) {
            try {
                long offset = Store.prefs(this).getLong("offset", 0);
                JSONObject r = call(this, "getUpdates",
                        f("offset", String.valueOf(offset), "timeout", "25", "allowed_updates", "[\"message\"]"), 45000);
                if (!r.optBoolean("ok")) {
                    int code = r.optInt("error_code");
                    if (code == 401 || code == 404) {
                        Store.setStatus(false, "⚠️ كود البوت غلط — اضغط مطولاً على العنوان وغيّره");
                        sleep(60);
                    } else if (code == 409 && !webhookCleared && r.optString("description").contains("webhook")) {
                        call(this, "deleteWebhook", f(), 20000);
                        webhookCleared = true;
                    } else if (code == 409) {
                        Store.setStatus(false, "⚠️ نفس البوت متركّب على تليفون تاني كمان. التطبيق لازم يبقى على التليفون التاني بس، وانت بترد من تليجرام");
                        sleep(15);
                    } else {
                        Store.setStatus(false, "⚠️ " + r.optString("description"));
                        sleep(20);
                    }
                    continue;
                }
                backoff = 3;
                if (!Store.prefs(this).getBoolean("cmds7", false)) {
                    call(this, "setMyCommands", f("commands",
                            "[{\"command\":\"call\",\"description\":\"خلّي التليفون يرن عشان يكلّمك\"},"
                            + "{\"command\":\"phone\",\"description\":\"رقمك لزرار الاتصال: /phone 010...\"},"
                            + "{\"command\":\"video\",\"description\":\"📹 مكالمة فيديو\"},"
                            + "{\"command\":\"install\",\"description\":\"ثبّت برنامج عندها: /install le3bna أو /install studio\"},"
                            + "{\"command\":\"people\",\"description\":\"👥 مين تاني بيكلّمها على تواصل\"},"
                            + "{\"command\":\"update\",\"description\":\"حدّث التطبيق على التليفون التاني\"}]"), 20000);
                    Store.prefs(this).edit().putBoolean("cmds7", true).apply();
                }
                if (System.currentTimeMillis() - Store.prefs(this).getLong("updChecked", 0) > 6 * 3600 * 1000L) {
                    new Thread(() -> Updater.check(this, false), "update").start();
                }
                if (Store.chat(this) == 0) {
                    Store.setStatus(true, "⏳ مستني الربط: ابعت /start للبوت من تليجرام");
                } else {
                    Store.setStatus(true, "متصل ✓");
                }
                JSONArray a = r.optJSONArray("result");
                if (a == null) continue;
                for (int i = 0; i < a.length(); i++) {
                    JSONObject u = a.optJSONObject(i);
                    if (u == null) continue;
                    handle(u.optJSONObject("message"));
                    Store.prefs(this).edit().putLong("offset", u.optLong("update_id") + 1).apply();
                }
            } catch (Throwable t) {
                Store.setStatus(false, why(t));
                sleep(backoff);
                backoff = Math.min(backoff * 2, 60);
            }
        }
    }

    private void handle(JSONObject m) throws Exception {
        if (m == null) return;
        JSONObject chat = m.optJSONObject("chat");
        if (chat == null || !"private".equals(chat.optString("type"))) return;
        long id = chat.optLong("id");
        JSONObject from = m.optJSONObject("from");
        String name = from != null ? (from.optString("first_name", "") + " " + from.optString("last_name", "")).trim() : "";

        if (Store.chat(this) == 0) {
            // First person to talk to the bot becomes the one this phone chats with.
            Store.prefs(this).edit().putLong("chat", id).putString("chatName", name).apply();
            call(this, "sendMessage", f("chat_id", String.valueOf(id), "text",
                    "✅ تم الربط بتطبيق «تواصل».\nأي رسالة تكتبها هنا هتظهر على التليفون التاني، واللي يتكتب هناك هيوصلك هنا."), 20000);
            Store.setStatus(true, "متصل ✓");
            synchronized (lock) { lock.notifyAll(); }
            return;
        }
        boolean owner = id == Store.chat(this);
        String text = m.optString("text", "");
        String sid = String.valueOf(id);
        if (!owner) {
            // Someone else: they can chat too once the phone says yes (v3.4).
            if (Store.prefs(this).getString("blocked", "").contains("," + id + ",")) {
                call(this, "sendMessage", f("chat_id", sid, "text", "🔒 البوت ده خاص."), 20000);
                return;
            }
            JSONObject ct = Store.contact(this, id);
            if (ct == null) {
                Store.putContact(this, id, name, false);
                call(this, "sendMessage", f("chat_id", sid, "text",
                        "📩 أهلاً " + name + "! اتبعت طلبك إنك تكلّميها على «تواصل».\nأول ما توافق من التليفون هيوصلك هنا ✅"), 20000);
                notifyNew("👤 " + name + " عايزة تكلّمك على تواصل — افتحي التطبيق ووافقي", 0);
                try { startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Throwable ignored) { }
                return;
            }
            if (!ct.optBoolean("ok")) {
                call(this, "sendMessage", f("chat_id", sid, "text", "⏳ لسه مستنيين توافق على طلبك من التليفون."), 20000);
                return;
            }
            if (!name.isEmpty() && !name.equals(ct.optString("name"))) Store.putContact(this, id, name, true);
            if (text.startsWith("/")) return;     // bot commands are for the owner only
        } else if (!name.isEmpty() && !name.equals(Store.chatName(this))) Store.prefs(this).edit().putString("chatName", name).apply();

        if (text.equals("/start")) return;
        if (text.startsWith("/people")) {
            JSONArray cs = Store.contacts(this);
            StringBuilder sb = new StringBuilder("👥 الناس اللي بتكلّمها على تواصل غيرك:");
            for (int i = 0; i < cs.length(); i++) {
                JSONObject o = cs.optJSONObject(i);
                sb.append("\n• ").append(o.optString("name")).append(o.optBoolean("ok") ? "" : " (مستنية موافقة)");
            }
            if (cs.length() == 0) sb.append("\nمفيش حد لسه.");
            String bu = Store.prefs(this).getString("botUser", "");
            if (!bu.isEmpty()) sb.append("\n\n➕ عشان حد تاني يكلّمها: ابعتله اللينك ده، يفتحه ويدوس Start، وهي توافق من التليفون:\nhttps://t.me/").append(bu);
            call(this, "sendMessage", f("chat_id", sid, "text", sb.toString()), 20000);
            return;
        }
        if (text.startsWith("/call")) { ring(); return; }
        if (text.startsWith("/video")) {
            if (CallActivity.active) {
                call(this, "sendMessage", f("chat_id", sid, "text", "⚠️ في مكالمة شغالة دلوقتي على التليفون."), 20000);
                return;
            }
            String topic = Signal.newTopic();
            call(this, "sendMessage", f("chat_id", sid, "text", "📹 مكالمة فيديو — افتح اللينك ده:\n"
                    + Signal.PAGE + topic + "\n\nالتليفون التاني بيرن دلوقتي."), 20000);
            CallActivity.start(this, topic, true);
            return;
        }
        if (text.startsWith("/turn")) {
            // Optional relay for calls that can't connect directly: /turn turn:host:port user pass
            String[] a = text.trim().split("\\s+");
            if (a.length == 4) Store.prefs(this).edit().putString("turn", a[1] + "|" + a[2] + "|" + a[3]).apply();
            else Store.prefs(this).edit().remove("turn").apply();
            call(this, "sendMessage", f("chat_id", sid, "text", a.length == 4 ? "✅ اتحفظ سيرفر TURN" : "🗑️ اتشال سيرفر TURN"), 20000);
            return;
        }
        if (text.startsWith("/install")) {
            // /install le3bna  |  /install https://.../something.apk  → download, then the install screen opens.
            String arg = text.substring(8).trim();
            String url = arg.equalsIgnoreCase("le3bna") || arg.equals("لعبنا")
                    ? "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/le3bna-latest/Le3bna.apk"
                    : arg.equalsIgnoreCase("studio") || arg.equals("ستوديو") || arg.equals("اغاني") || arg.equals("أغاني")
                    ? "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/studio-latest/Studio.apk" : arg;
            if (!url.startsWith("https://")) {
                call(this, "sendMessage", f("chat_id", sid, "text", "اكتبها كده:\n/install le3bna\nأو\n/install studio\nأو\n/install https://لينك-البرنامج.apk\n\nأو ابعتلها ملف الـ APK نفسه هنا وهي تدوس عليه."), 20000);
                return;
            }
            call(this, "sendMessage", f("chat_id", sid, "text", "⬇️ بينزّل البرنامج على التليفون التاني..."), 20000);
            final String fu = url;
            new Thread(() -> {
                String msg;
                try {
                    String apkName = fu.substring(fu.lastIndexOf('/') + 1).replaceAll("[?#].*", "");
                    if (!Opener.isApk(apkName)) apkName = "app_" + System.currentTimeMillis() + ".apk";
                    java.io.File apk = new java.io.File(Store.mediaDir(this), apkName);
                    Net.download(fu, apk);
                    JSONObject m2 = new JSONObject();
                    m2.put("who", Store.THEM); m2.put("state", Store.SENT); m2.put("kind", "file"); m2.put("text", ""); m2.put("chat", Store.chat(this));
                    m2.put("name", apkName); m2.put("mime", Opener.APK); m2.put("size", apk.length());
                    m2.put("path", apk.getPath()); m2.put("dl", "ok");
                    Store.add(this, m2);
                    Opener.install(this, apk);
                    msg = "📲 " + apkName + " نزل (" + (apk.length() / 1024) + " ك.ب) وظهرلها شاشة التثبيت — لازم تدوس «Install».\nولو الشاشة مظهرتش، تدوس على البرنامج في الشات.";
                } catch (Throwable t) {
                    msg = "⚠️ منزلش: " + why(t);
                }
                try { call(this, "sendMessage", f("chat_id", sid, "text", msg), 20000); } catch (Throwable ignored) { }
            }, "install").start();
            return;
        }
        if (text.startsWith("/update") || text.startsWith("/version")) {
            call(this, "sendMessage", f("chat_id", sid, "text", "🔎 النسخة اللي عندها " + Updater.myName(this) + "، بدوّر على تحديث..."), 20000);
            new Thread(() -> {
                String r = Updater.check(this, true);
                String msg = r.equals("latest") ? "✅ عندها آخر نسخة (" + Updater.myName(this) + ")"
                        : r.equals("ready") ? "📲 نسخة " + Updater.readyName(this) + " نزلت. ظهرلها شاشة التثبيت — لازم تدوس «Install» بنفسها."
                        : r.equals("busy") ? "⏳ لسه بينزّل التحديث..." : "⚠️ التحديث منزلش: " + r;
                if (r.equals("ready")) {
                    try { startActivity(new Intent(this, MainActivity.class).putExtra("install", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Throwable ignored) { }
                }
                try { call(this, "sendMessage", f("chat_id", sid, "text", msg), 20000); } catch (Throwable ignored) { }
            }, "update").start();
            return;
        }
        if (text.startsWith("/phone")) {
            String num = text.substring(6).replaceAll("[^0-9+]", "");
            Store.prefs(this).edit().putString("phone", num).apply();
            call(this, "sendMessage", f("chat_id", sid, "text", num.isEmpty()
                    ? "اكتب الرقم بعد الأمر، مثلاً:\n/phone 01012345678"
                    : "✅ زرار 📞 في التطبيق هيتصل بالرقم: " + num), 20000);
            return;
        }

        JSONObject msg = new JSONObject();
        msg.put("who", Store.THEM);
        msg.put("state", Store.SENT);
        msg.put("chat", id);
        String cap = m.optString("caption", "");
        JSONObject file = null;
        String kind = "text", label;
        if (m.has("photo")) {
            JSONArray ph = m.optJSONArray("photo");
            for (int i = 0; ph != null && i < ph.length(); i++) {
                JSONObject p = ph.optJSONObject(i);
                if (p != null && p.optLong("file_size") < 20_000_000 && p.optInt("width") <= 2600) file = p;
            }
            kind = "photo"; label = "📷 صورة";
            if (file != null) { file.put("mime_type", "image/jpeg"); file.put("file_name", "photo.jpg"); }
        } else if (m.has("video") || m.has("video_note")) {
            file = m.has("video") ? m.optJSONObject("video") : m.optJSONObject("video_note");
            if (!file.has("mime_type")) file.put("mime_type", "video/mp4");
            if (!file.has("file_name")) file.put("file_name", "video.mp4");
            kind = "video"; label = "🎬 فيديو";
        } else if (m.has("voice")) {
            file = m.optJSONObject("voice");
            file.put("file_name", "voice.ogg");
            if (!file.has("mime_type")) file.put("mime_type", "audio/ogg");
            kind = "voice"; label = "🎤 رسالة صوتية";
        } else if (m.has("audio")) {
            file = m.optJSONObject("audio");
            if (!file.has("file_name")) file.put("file_name", "audio.mp3");
            kind = "audio"; label = "🎵 " + file.optString("file_name");
        } else if (m.has("document")) {
            file = m.optJSONObject("document");
            if (!file.has("file_name")) file.put("file_name", "file");
            kind = "file"; label = "📁 " + file.optString("file_name");
        } else if (m.has("sticker")) {
            text = m.optJSONObject("sticker").optString("emoji", "🙂");
            label = text;
        } else if (text.isEmpty()) {
            text = "(رسالة مش مدعومة)";
            label = text;
        } else {
            label = text;
        }
        msg.put("kind", kind);
        msg.put("text", kind.equals("text") ? text : cap);
        if (file != null) {
            msg.put("fileId", file.optString("file_id"));
            msg.put("name", file.optString("file_name"));
            msg.put("mime", file.optString("mime_type", "application/octet-stream"));
            msg.put("size", file.optLong("file_size"));
            msg.put("dl", file.optLong("file_size") > 20_000_000 ? "big" : "wait");
            if (msg.optString("dl").equals("big")) {
                call(this, "sendMessage", f("chat_id", sid, "text",
                        "⚠️ الملف أكبر من 20 ميجا، تليجرام مش بيسمح للبوت ينزّله. ابعته أصغر."), 20000);
            }
        } else if (!kind.equals("text")) {
            msg.put("dl", "fail");
        }
        Store.add(this, msg);
        if (!Store.screenOpen() || Store.cur(this) != id) Store.bumpUnread(this, id);
        Store.changed();
        synchronized (lock) { lock.notifyAll(); }
        notifyNew(label + (cap.isEmpty() || kind.equals("text") ? "" : "\n" + cap), id);
    }

    /** Ahmed sent /call: ring loudly, show a "call him" bubble and bring the app to the front. */
    private void ring() throws Exception {
        String who = Store.chatName(this);
        JSONObject msg = new JSONObject();
        msg.put("who", Store.THEM);
        msg.put("state", Store.SENT);
        msg.put("kind", "ring");
        msg.put("chat", Store.chat(this));
        msg.put("text", "📞 " + (who.isEmpty() ? "" : who + " ") + "عايزك تكلّمه — دوس هنا");
        Store.add(this, msg);
        notifyNew(msg.optString("text"), Store.chat(this));
        try {
            final android.media.Ringtone r = android.media.RingtoneManager.getRingtone(this,
                    android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_RINGTONE));
            if (r != null) {
                r.play();
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
                    try { r.stop(); } catch (Throwable ignored) { }
                }, 25000);
            }
        } catch (Throwable ignored) { }
        try {
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Throwable ignored) { }
        String phone = Store.prefs(this).getString("phone", "");
        call(this, "sendMessage", f("chat_id", String.valueOf(Store.chat(this)), "text", phone.isEmpty()
                ? "🔔 التليفون بيرن دلوقتي.\nعشان زرار الاتصال يشتغل، ابعت رقمك كده:\n/phone 01012345678"
                : "🔔 التليفون بيرن دلوقتي، وهيظهرلها زرار تتصل بيك على " + phone), 20000);
    }

    // ------------------------------------------------------------------ download received files

    private void downloadLoop() {
        int backoff = 5;
        while (running && Store.token(this) != null) {
            JSONObject m = Store.nextDownload(this);
            if (m == null) {
                synchronized (lock) { try { lock.wait(60000); } catch (InterruptedException ignored) { } }
                continue;
            }
            long id = m.optLong("id");
            try {
                JSONObject r = call(this, "getFile", f("file_id", m.optString("fileId")), 30000);
                if (!r.optBoolean("ok")) {
                    Store.update(this, id, "dl", r.optInt("error_code") == 400 ? "big" : "fail");
                    continue;
                }
                String path = r.optJSONObject("result").optString("file_path");
                String name = m.optString("name", "file");
                String ext = name.contains(".") ? name.substring(name.lastIndexOf('.')) : "";
                if (ext.isEmpty() && path.contains(".")) ext = path.substring(path.lastIndexOf('.'));
                String base = name.contains(".") ? name.substring(0, name.lastIndexOf('.')) : name;
                java.io.File to = new java.io.File(Store.mediaDir(this),
                        base.replaceAll("[\\\\/:*?\"<>|]", "_") + "_" + (id % 100000) + ext);
                Net.download("https://api.telegram.org/file/bot" + Store.token(this) + "/" + path, to);
                m.put("path", to.getPath());
                Store.update(this, id, "path", to.getPath());
                Store.update(this, id, "dl", "ok");
                try { android.media.MediaScannerConnection.scanFile(this, new String[]{to.getPath()}, null, null); } catch (Throwable ignored) { }
                backoff = 5;
            } catch (Throwable t) {
                int tries = m.optInt("tries") + 1;
                Store.update(this, id, "tries", tries);
                if (tries >= 6) Store.update(this, id, "dl", "fail");
                sleep(backoff);
                backoff = Math.min(backoff * 2, 60);
            }
        }
    }

    // ------------------------------------------------------------------ send

    private void sendLoop() {
        int backoff = 3;
        while (running && Store.token(this) != null) {
            JSONObject m = Store.nextPending(this);
            long chat = m == null ? Store.chat(this) : Store.chatOf(this, m);
            if (m == null || chat == 0) {
                synchronized (lock) { try { lock.wait(60000); } catch (InterruptedException ignored) { } }
                continue;
            }
            try {
                JSONObject r = sendOne(m, chat);
                if (r == null) continue;   // file gone / too big: already marked
                if (r.optBoolean("ok")) {
                    Store.markSent(this, m.optLong("id"));
                    backoff = 3;
                    continue;
                }
                Store.setStatus(false, "⚠️ " + r.optString("description"));
            } catch (Throwable t) {
                Store.setStatus(false, why(t));
            }
            synchronized (lock) { try { lock.wait(backoff * 1000L); } catch (InterruptedException ignored) { } }
            backoff = Math.min(backoff * 2, 60);
        }
    }

    /** Send one of my messages (text, photo, video, voice or file). */
    private JSONObject sendOne(JSONObject m, long chat) throws Exception {
        String kind = m.optString("kind", "text");
        String sid = String.valueOf(chat);
        if (kind.equals("text")) return call(this, "sendMessage", f("chat_id", sid, "text", m.optString("text")), 30000);
        java.io.File file = new java.io.File(m.optString("path"));
        long id = m.optLong("id");
        if (!file.exists()) { Store.update(this, id, "state", "fail"); return null; }
        if (file.length() > 49_000_000) { Store.update(this, id, "state", "big"); return null; }
        String method, field;
        switch (kind) {
            case "photo": method = "sendPhoto"; field = "photo"; break;
            case "video": method = "sendVideo"; field = "video"; break;
            case "voice": method = "sendVoice"; field = "voice"; break;
            default: method = "sendDocument"; field = "document";
        }
        if (kind.equals("photo") && file.length() > 9_500_000) { method = "sendDocument"; field = "document"; }
        Map<String, String> fields = f("chat_id", sid);
        if (!m.optString("text").isEmpty()) fields.put("caption", m.optString("text"));
        if (kind.equals("video")) fields.put("supports_streaming", "true");
        if (kind.equals("voice") && m.optInt("secs") > 0) fields.put("duration", String.valueOf(m.optInt("secs")));
        String url = API + Store.token(this) + "/" + method;
        JSONObject r = new JSONObject(Net.postFile(url, fields, field, file, m.optString("name", file.getName()),
                m.optString("mime", "application/octet-stream")));
        if (!r.optBoolean("ok") && !method.equals("sendDocument") && r.optInt("error_code") == 400) {
            // Telegram refused it as photo/video/voice: send it as a plain file instead.
            r = new JSONObject(Net.postFile(API + Store.token(this) + "/sendDocument", fields, "document", file,
                    m.optString("name", file.getName()), m.optString("mime", "application/octet-stream")));
        }
        return r;
    }

    /** This phone starts a video call: send Ahmed the link (background thread). */
    static void startVideoCall(final Context c) {
        final String topic = Signal.newTopic();
        final long chat = Store.cur(c);
        new Thread(() -> {
            try {
                call(c, "sendMessage", f("chat_id", String.valueOf(chat), "text",
                        "📹📞 عايز يكلّمك فيديو دلوقتي — دوس على اللينك:\n" + Signal.PAGE + topic), 20000);
            } catch (Throwable ignored) { }
        }).start();
        CallActivity.start(c, topic, false);
    }

    // ------------------------------------------------------------------ helpers

    static String why(Throwable t) {
        String s = String.valueOf(t);
        for (Throwable c = t; c != null; c = c.getCause()) s += " " + c;
        String l = s.toLowerCase();
        if (l.contains("certificate") && (l.contains("expired") || l.contains("not yet valid") || l.contains("notyetvalid")))
            return "⚠️ اتأكد إن التاريخ والساعة في التليفون مظبوطين";
        if (l.contains("unknownhost") || l.contains("unable to resolve") || l.contains("network is unreachable")
                || l.contains("timeout") || l.contains("timed out") || l.contains("connect"))
            return "📵 مفيش إنترنت — هيتبعت لوحده أول ما النت يرجع";
        if (l.contains("ssl") || l.contains("certificate") || l.contains("handshake"))
            return "⚠️ مشكلة اتصال آمن: " + t.getClass().getSimpleName();
        return "⚠️ " + t.getClass().getSimpleName();
    }

    private void sleep(int seconds) {
        try { Thread.sleep(seconds * 1000L); } catch (InterruptedException ignored) { }
    }

    private void notifyNew(String text, long from) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "الرسايل", NotificationManager.IMPORTANCE_HIGH));
        }
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("chat", from);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        String who = from == 0 ? "" : Store.nameOf(this, from);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_launcher)
         .setContentTitle(who.isEmpty() ? "رسالة جديدة" : "رسالة من " + who)
         .setContentText(text)
         .setStyle(new Notification.BigTextStyle().bigText(text))
         .setContentIntent(pi)
         .setAutoCancel(true)
         .setDefaults(Notification.DEFAULT_ALL)
         .setPriority(Notification.PRIORITY_HIGH);
        nm.notify(1, b.build());
    }
}
