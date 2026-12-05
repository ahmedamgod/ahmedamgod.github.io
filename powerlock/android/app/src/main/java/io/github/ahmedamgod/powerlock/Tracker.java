package io.github.ahmedamgod.powerlock;

import android.content.Context;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Follows the phone after someone tried to power it off: keeps GPS on (up to 2 hours) and, every
 * 30 seconds, updates two Telegram messages: a live-location pin, and a message with a link to the
 * track page (powerlock/track.html) that draws the whole route. The route travels inside the link
 * itself (after the #), so no server is needed. The owner stops it with /stop in the bot, from the
 * app, or by typing the right PIN.
 */
final class Tracker {

    static final String PAGE = MainActivity.SITE + "track.html#";
    private static final long MAX_MS = 2 * 60 * 60_000L;
    private static final long UPDATE_MS = 30_000;
    private static final int MAX_LINK = 3000;

    static volatile boolean active;
    private static Tracker current;

    private final Context c;
    private final HandlerThread thread = new HandlerThread("tracker");
    private final Handler h;
    private final ArrayList<double[]> pts = new ArrayList<>();   // lat, lon, epochSeconds, accuracy
    private LocationManager lm;
    private LocationListener ll;
    private long session, until;
    private long liveId, linkId;
    private int sentCount;
    private long updateOffset;

    private Tracker(Context c) {
        this.c = c.getApplicationContext();
        thread.start();
        h = new Handler(thread.getLooper());
    }

    /** Someone opened the power menu: start following (or keep following for 2 more hours). */
    static synchronized void start(Context c, long session) {
        if (current == null) current = new Tracker(c);
        Tracker t = current;
        t.h.post(() -> t.begin(session));
    }

    /** The owner typed the right PIN: stop; if this very attempt started it, delete its messages too. */
    static synchronized void ownerConfirmed(long session) {
        Tracker t = current;
        if (t != null) t.h.post(() -> { if (active) t.finish(null, session == t.session); });
    }

    /** Stop button in the app. */
    static synchronized void stopByOwner() {
        Tracker t = current;
        if (t != null) t.h.post(() -> { if (active) t.finish("⏹️ التتبع اتوقف من التطبيق", false); });
    }

    // ------------------------------------------------------------------ on the tracker thread

    @SuppressWarnings("MissingPermission")
    private void begin(long s) {
        until = SystemClock.elapsedRealtime() + MAX_MS;
        if (active) return;
        if (!TelegramSender.linked(c)) return;
        session = s;
        active = true;
        pts.clear();
        liveId = linkId = 0;
        sentCount = 0;
        lm = c.getSystemService(LocationManager.class);
        ll = new LocationListener() {
            @Override public void onLocationChanged(Location l) { add(l); }
            @Override public void onProviderEnabled(String p) { }
            @Override public void onProviderDisabled(String p) { }
            @Override public void onStatusChanged(String p, int st, Bundle e) { }
        };
        try {
            for (String p : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
                if (lm.isProviderEnabled(p)) lm.requestLocationUpdates(p, 5_000, 5, ll, thread.getLooper());
            }
        } catch (Exception e) { PowerLockService.logStatic("🛰️ " + e.getClass().getSimpleName()); }
        // Skip old bot messages so an old "/stop" can't stop this tracking.
        try { pollCommands(); } catch (Exception ignored) { }
        PowerLockService.logStatic("🛰️ التتبع بدأ");
        h.postDelayed(tick, 3_000);
    }

    private void add(Location l) {
        double[] p = {l.getLatitude(), l.getLongitude(), l.getTime() / 1000.0, l.getAccuracy()};
        if (pts.isEmpty()) { pts.add(p); return; }
        double[] last = pts.get(pts.size() - 1);
        float[] d = new float[1];
        Location.distanceBetween(last[0], last[1], p[0], p[1], d);
        boolean moved = d[0] >= Math.max(15, Math.min(p[3], last[3]));
        if (moved || p[2] - last[2] >= 120) pts.add(p);              // a new point on the route
        else if (p[3] < last[3]) pts.set(pts.size() - 1, p);          // same place, better fix
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!active) return;
            if (SystemClock.elapsedRealtime() > until) { finish("⏹️ التتبع وقف بعد ساعتين — لو لسه محتاجه افتح قايمة الإطفاء تاني أو استنى المحاولة الجاية", false); return; }
            try { pollCommands(); } catch (Exception ignored) { }
            if (!active) return;
            if (pts.size() != sentCount) {
                try { push(); } catch (Exception e) { /* no internet now: next tick */ }
            }
            h.postDelayed(this, UPDATE_MS);
        }
    };

    private void push() throws Exception {
        double[] last = pts.get(pts.size() - 1);
        String lat = String.valueOf(last[0]), lon = String.valueOf(last[1]);
        if (liveId == 0) {
            JSONObject r = TelegramSender.api(c, "sendLocation", "latitude=" + lat + "&longitude=" + lon + "&live_period=7200");
            liveId = r.getJSONObject("result").getLong("message_id");
            TelegramSender.remember(session, liveId);
        } else {
            try {
                TelegramSender.api(c, "editMessageLiveLocation", "message_id=" + liveId + "&latitude=" + lat + "&longitude=" + lon);
            } catch (IllegalStateException ignored) { /* "not modified" or expired: fine */ }
        }
        String text = "🛰️ تتبع التليفون شغال\n\n🗺️ خط السير على الخريطة:\n" + link()
                + "\n\n🕒 آخر تحديث: " + time((long) last[2])
                + "\n📍 عدد النقط: " + pts.size()
                + "\n\nعشان توقّف التتبع ابعت /stop";
        String form = "text=" + URLEncoder.encode(text, "UTF-8") + "&disable_web_page_preview=true";
        if (linkId == 0) {
            JSONObject r = TelegramSender.api(c, "sendMessage", form);
            linkId = r.getJSONObject("result").getLong("message_id");
            TelegramSender.remember(session, linkId);
        } else {
            try { TelegramSender.api(c, "editMessageText", "message_id=" + linkId + "&" + form); }
            catch (IllegalStateException ignored) { }
        }
        sentCount = pts.size();
    }

    /** Reads what the owner wrote to the bot: /stop ends tracking, /where sends the position now. */
    private void pollCommands() throws Exception {
        JSONObject r = TelegramSender.api(c, "getUpdates", "offset=" + (updateOffset + 1) + "&timeout=0");
        JSONArray a = r.optJSONArray("result");
        if (a == null) return;
        String chat = TelegramSender.chatId(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject u = a.getJSONObject(i);
            updateOffset = Math.max(updateOffset, u.getLong("update_id"));
            JSONObject m = u.optJSONObject("message");
            if (m == null || m.optJSONObject("chat") == null) continue;
            if (!String.valueOf(m.getJSONObject("chat").getLong("id")).equals(chat)) continue;
            String t = m.optString("text", "").trim().toLowerCase(Locale.US);
            if (t.startsWith("/stop") || t.equals("stop") || t.equals("وقف")) {
                finish("⏹️ التتبع اتوقف بأمرك", false);
                return;
            }
            if (t.startsWith("/where") && !pts.isEmpty()) sentCount = -1;   // force a fresh update
        }
    }

    private void finish(String message, boolean deleteAll) {
        active = false;
        h.removeCallbacks(tick);
        try { if (lm != null && ll != null) lm.removeUpdates(ll); } catch (Exception ignored) { }
        try {
            if (liveId != 0) TelegramSender.api(c, "stopMessageLiveLocation", "message_id=" + liveId);
        } catch (Exception ignored) { }
        if (deleteAll) {
            for (long id : new long[]{liveId, linkId}) {
                if (id == 0) continue;
                try { TelegramSender.api(c, "deleteMessage", "message_id=" + id); } catch (Exception ignored) { }
            }
        } else if (message != null) {
            try { TelegramSender.api(c, "sendMessage", "text=" + URLEncoder.encode(message, "UTF-8")); }
            catch (Exception ignored) { }
        }
        PowerLockService.logStatic("🛰️ التتبع وقف");
    }

    // ------------------------------------------------------------------ the link

    /** Route packed as base64url varints: lat/lon ×1e5 and time in seconds, each as a delta. */
    private String link() {
        List<double[]> p = new ArrayList<>(pts);
        String enc = encode(p);
        while (enc.length() > MAX_LINK && p.size() > 2) {        // too long for one message: thin the route
            List<double[]> q = new ArrayList<>();
            for (int i = 0; i < p.size(); i++) if (i % 2 == 0 || i == p.size() - 1) q.add(p.get(i));
            p = q;
            enc = encode(p);
        }
        return PAGE + enc;
    }

    private static String encode(List<double[]> p) {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        long pa = 0, po = 0, pt = 0;
        for (double[] x : p) {
            long a = Math.round(x[0] * 1e5), o = Math.round(x[1] * 1e5), t = Math.round(x[2]);
            varint(b, zig(a - pa));
            varint(b, zig(o - po));
            varint(b, zig(t - pt));
            pa = a; po = o; pt = t;
        }
        return Base64.encodeToString(b.toByteArray(), Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
    }

    private static long zig(long v) { return (v << 1) ^ (v >> 63); }

    private static void varint(ByteArrayOutputStream b, long v) {
        while ((v & ~0x7FL) != 0) { b.write((int) ((v & 0x7F) | 0x80)); v >>>= 7; }
        b.write((int) v);
    }

    private static String time(long epochSec) {
        return new SimpleDateFormat("dd/MM hh:mm:ss a", Locale.US).format(new Date(epochSec * 1000));
    }
}
