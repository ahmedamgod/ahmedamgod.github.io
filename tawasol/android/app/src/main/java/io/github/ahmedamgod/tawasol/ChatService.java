package io.github.ahmedamgod.tawasol;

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

    private static Map<String, String> f(String... kv) {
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
        if (id != Store.chat(this)) {
            call(this, "sendMessage", f("chat_id", String.valueOf(id), "text", "🔒 البوت ده خاص."), 20000);
            return;
        }
        String text = m.optString("text", "");
        if (text.equals("/start")) return;
        if (text.isEmpty()) {
            String cap = m.optString("caption", "");
            String kind = m.has("photo") ? "📷 صورة" : m.has("voice") ? "🎤 رسالة صوتية" : m.has("sticker")
                    ? "🙂 ستيكر " + m.optJSONObject("sticker").optString("emoji", "") : m.has("video") ? "🎬 فيديو" : "📎 ملف";
            text = kind + (cap.isEmpty() ? "" : "\n" + cap) + "\n(مش بتظهر في التطبيق — ابعت كلام مكتوب)";
            if (!m.has("sticker")) {
                call(this, "sendMessage", f("chat_id", String.valueOf(id), "text",
                        "ℹ️ التطبيق على التليفون التاني بيعرض الكلام المكتوب بس دلوقتي."), 20000);
            }
        }
        if (!name.isEmpty() && !name.equals(Store.chatName(this))) Store.prefs(this).edit().putString("chatName", name).apply();
        Store.add(this, Store.THEM, text, Store.SENT);
        notifyNew(text);
    }

    // ------------------------------------------------------------------ send

    private void sendLoop() {
        int backoff = 3;
        while (running && Store.token(this) != null) {
            JSONObject m = Store.nextPending(this);
            long chat = Store.chat(this);
            if (m == null || chat == 0) {
                synchronized (lock) { try { lock.wait(60000); } catch (InterruptedException ignored) { } }
                continue;
            }
            try {
                JSONObject r = call(this, "sendMessage",
                        f("chat_id", String.valueOf(chat), "text", m.optString("text")), 30000);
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

    private void notifyNew(String text) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "الرسايل", NotificationManager.IMPORTANCE_HIGH));
        }
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        String who = Store.chatName(this);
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
