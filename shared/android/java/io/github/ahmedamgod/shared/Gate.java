package io.github.ahmedamgod.shared;

import android.accessibilityservice.AccessibilityService;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Application;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.lang.reflect.Method;
import java.net.HttpURLConnection;

/**
 * ONE copy for every app (each app's build.gradle adds /shared/android/java as a source folder).
 * Edit it here and every app gets the change on its next build.
 *
 * Reads https://ahmedamgod.github.io/gate.json:
 *   all:          {off, title, msg, notice, offlineDays}   → every app
 *   dev:          {name, role, phone, phoneText, whatsapp, msg} → the «عن المطوّر» card (About.java), stored as prefs "dev"
 *   apps.<id>:    {min, off, title, msg, notice, url, offlineDays} → one app (its non-empty values win)
 *  - versionCode < min  → full-screen "update required" dialog ("update" / "exit"),
 *  - off: true          → app stopped with the message (all.off stops every app),
 *  - notice: "text"     → shown once (not blocking) with an OK button; a new text shows again,
 *  - offlineDays > 0    → if the file couldn't be read for that many days, ask for internet once.
 * The last answer is kept in SharedPreferences "gate", so it also holds offline. Background services call
 * guard(this) and stop themselves when blocked. Network errors never block (fail open).
 * Apps for Android 4.4 have a Net class (Conscrypt TLS) in their own package: it is used when present.
 */
public final class Gate {
    static final String URL = "https://ahmedamgod.github.io/gate.json";
    private static boolean hooked;
    private static long lastFetch;
    private static AlertDialog shown;
    private static String netPkg; // java package of the app (to find its optional Net class)
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private Gate() { }

    /** Call once from the launcher activity's onCreate (after super.onCreate). Covers every activity of the app. */
    public static void attach(Activity a, String appId) {
        prefs(a).edit().putString("id", appId).apply();
        remember(a);
        if (hooked) return;
        hooked = true;
        a.getApplication().registerActivityLifecycleCallbacks(new Application.ActivityLifecycleCallbacks() {
            @Override public void onActivityResumed(final Activity x) {
                show(x);
                refresh(x.getApplicationContext(), false, new Runnable() { @Override public void run() { show(x); } });
            }
            @Override public void onActivityDestroyed(Activity x) {
                if (shown != null && shown.getOwnerActivity() == x) { try { shown.dismiss(); } catch (Throwable ignored) { } shown = null; }
            }
            @Override public void onActivityCreated(Activity x, Bundle b) { }
            @Override public void onActivityStarted(Activity x) { }
            @Override public void onActivityPaused(Activity x) { }
            @Override public void onActivityStopped(Activity x) { }
            @Override public void onActivitySaveInstanceState(Activity x, Bundle b) { }
        });
    }

    /** For services: true = blocked (the service is being stopped, return right away). Also re-checks online. */
    public static boolean guard(final Service s) {
        remember(s);
        if (blocked(s)) { stop(s); return true; }
        refresh(s.getApplicationContext(), false, new Runnable() { @Override public void run() { if (blocked(s)) stop(s); } });
        return false;
    }

    public static boolean blocked(Context c) { return reason(c) != null; }

    private static void remember(Object o) {
        if (netPkg != null) return;
        String n = o.getClass().getName();
        int i = n.lastIndexOf('.');
        netPkg = i > 0 ? n.substring(0, i) : "";
    }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("gate", Context.MODE_PRIVATE); }

    static int version(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode; }
        catch (Exception e) { return Integer.MAX_VALUE; }
    }

    private static String or(String v, String def) { return v == null || v.length() == 0 ? def : v; }

    /** null = allowed, else {title, message, url}. */
    static String[] reason(Context c) {
        SharedPreferences p = prefs(c);
        String url = p.getString("url", "");
        if (p.getBoolean("off", false))
            return new String[]{or(p.getString("title", ""), "التطبيق متوقف"), or(p.getString("msg", ""), "التطبيق متوقف دلوقتي."), url};
        if (version(c) < p.getInt("min", 0))
            return new String[]{or(p.getString("title", ""), "لازم تحدّث التطبيق"),
                    or(p.getString("msg", ""), "فيه نسخة جديدة من التطبيق ولازم تنزّلها علشان تكمل استخدامه."), url};
        int days = p.getInt("offlineDays", 0);
        long ok = p.getLong("ok", 0);
        if (days > 0 && ok > 0 && System.currentTimeMillis() - ok > days * 86400000L)
            return new String[]{"محتاج نت", "افتح النت مرة واحدة علشان التطبيق يتأكد إنه آخر نسخة، وبعدين دوس «حاول تاني».", ""};
        return null;
    }

    static void stop(Service s) {
        try {
            if (s instanceof AccessibilityService && Build.VERSION.SDK_INT >= 24) ((AccessibilityService) s).disableSelf();
            else s.stopSelf();
        } catch (Throwable ignored) { }
    }

    private static void show(final Activity a) {
        final String[] r = reason(a);
        if (r == null) {
            if (shown != null) { try { shown.dismiss(); } catch (Throwable ignored) { } shown = null; }
            showNotice(a);
            return;
        }
        if (shown != null && shown.isShowing() && shown.getOwnerActivity() == a) return;
        if (a.isFinishing()) return;
        if (shown != null) { try { shown.dismiss(); } catch (Throwable ignored) { } shown = null; }
        AlertDialog.Builder b = new AlertDialog.Builder(a).setTitle(r[0]).setMessage(r[1]).setCancelable(false);
        if (r[2].length() > 0) {
            b.setPositiveButton("حدّث دلوقتي", (d, w) -> {
                try { a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(r[2])).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
                catch (Throwable ignored) { }
                shown = null;
            });
        } else {
            b.setPositiveButton("حاول تاني", (d, w) -> {
                shown = null;
                refresh(a.getApplicationContext(), true, () -> show(a));
            });
        }
        b.setNegativeButton("خروج", (d, w) -> { shown = null; a.finishAffinity(); });
        try {
            shown = b.create();
            shown.setOwnerActivity(a);
            shown.show();
        } catch (Throwable ignored) { shown = null; }
    }

    /** Non-blocking message from gate.json ("notice"), shown once per text. */
    private static void showNotice(final Activity a) {
        final SharedPreferences p = prefs(a);
        final String n = p.getString("notice", "");
        if (n.length() == 0 || n.equals(p.getString("noticeSeen", "")) || a.isFinishing()) return;
        if (shown != null && shown.isShowing()) return;
        try {
            shown = new AlertDialog.Builder(a).setMessage(n).setCancelable(false)
                    .setPositiveButton("تمام", (d, w) -> { p.edit().putString("noticeSeen", n).apply(); shown = null; })
                    .create();
            shown.setOwnerActivity(a);
            shown.show();
        } catch (Throwable ignored) { shown = null; }
    }

    private static String pick(JSONObject app, JSONObject all, String key) {
        String v = app.optString(key, "");
        return v.length() > 0 ? v : all.optString(key, "");
    }

    /** Reads gate.json in the background (at most every 10 minutes unless forced) and stores this app's answer. */
    static void refresh(final Context c, boolean force, final Runnable after) {
        final long now = System.currentTimeMillis();
        if (!force && now - lastFetch < 10 * 60 * 1000L) return;
        lastFetch = now;
        new Thread(() -> {
            try {
                JSONObject root = new JSONObject(get(URL + "?t=" + now));
                JSONObject apps = root.optJSONObject("apps");
                JSONObject all = root.optJSONObject("all");
                if (all == null) all = new JSONObject();
                String id = prefs(c).getString("id", "");
                JSONObject o = apps == null ? null : apps.optJSONObject(id);
                if (o == null) o = new JSONObject();
                boolean appOff = o.optBoolean("off", false);
                boolean off = appOff || all.optBoolean("off", false);
                // texts: when only "all" is off, use all's texts; otherwise the app's (falling back to all's)
                String title = appOff ? o.optString("title", "") : pick(o, all, "title");
                String msg = appOff ? o.optString("msg", "") : pick(o, all, "msg");
                if (off && !appOff) { title = all.optString("title", ""); msg = all.optString("msg", ""); }
                int days = o.has("offlineDays") ? o.optInt("offlineDays", 0)
                        : all.has("offlineDays") ? all.optInt("offlineDays", 0) : root.optInt("offlineDays", 0);
                prefs(c).edit()
                        .putInt("min", o.optInt("min", 0))
                        .putBoolean("off", off)
                        .putInt("offlineDays", days)
                        .putString("title", title)
                        .putString("msg", msg)
                        .putString("notice", pick(o, all, "notice"))
                        .putString("url", o.optString("url", ""))
                        .putString("dev", root.optJSONObject("dev") != null ? root.optJSONObject("dev").toString() : "")
                        .putLong("ok", now)
                        .apply();
            } catch (Throwable ignored) {
                return; // offline or file missing: keep the last answer
            }
            if (after != null) MAIN.post(after);
        }).start();
    }

    /** Uses the app's own Net.openGet(url, timeout) when it has one (Android 4.4 TLS), else plain HttpURLConnection. */
    private static HttpURLConnection open(String url) throws Exception {
        if (netPkg != null && netPkg.length() > 0) {
            try {
                Method m = Class.forName(netPkg + ".Net").getDeclaredMethod("openGet", String.class, int.class);
                m.setAccessible(true);
                return (HttpURLConnection) m.invoke(null, url, 15000);
            } catch (ClassNotFoundException | NoSuchMethodException ignored) {
                // this app has no Net class: fall through
            }
        }
        HttpURLConnection h = (HttpURLConnection) new java.net.URL(url).openConnection();
        h.setConnectTimeout(15000);
        h.setReadTimeout(15000);
        return h;
    }

    private static String get(String url) throws Exception {
        HttpURLConnection h = open(url);
        h.setUseCaches(false);
        try (InputStream in = h.getInputStream()) {
            if (h.getResponseCode() != 200) throw new Exception("HTTP " + h.getResponseCode());
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } finally {
            h.disconnect();
        }
    }
}
