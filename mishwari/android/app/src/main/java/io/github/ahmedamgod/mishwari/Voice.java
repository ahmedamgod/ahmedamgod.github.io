package io.github.ahmedamgod.mishwari;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.util.Locale;

/**
 * Money by voice («💸 خرجت» / «💰 دخلت»): VoiceService records a short .aac note → prefs "money_p" (pending, waits for internet + key)
 * → Gemini (the user's free key, state.gkey) writes {text, amount, reason, cat, kind} → prefs "money_q" → the page imports it
 * (MishwariApp.takeMoney / fileData / doneMoney) into the «فلوسي» store. No internet → VoiceJob runs when the network is back.
 */
final class Voice {
    static final String[] CATS = {"transport", "food", "home", "bills", "family", "salary", "advance", "bonus", "other"};
    static final String[] MODELS = {"gemini-2.5-flash", "gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-flash-lite-latest"};
    private static boolean running;

    private Voice() { }

    static SharedPreferences prefs(Context c) { return Steps.prefs(c); }
    static File dir(Context c) { File d = new File(c.getFilesDir(), "voice"); d.mkdirs(); return d; }

    static synchronized JSONArray list(Context c, String key) {
        try { return new JSONArray(prefs(c).getString(key, "[]")); } catch (Exception e) { return new JSONArray(); }
    }
    static synchronized void save(Context c, String key, JSONArray a) { prefs(c).edit().putString(key, a.toString()).apply(); }

    static synchronized void addPending(Context c, String kind, long t, String file) {
        JSONArray p = list(c, "money_p");
        try { p.put(new JSONObject().put("kind", kind).put("t", t).put("file", file)); } catch (Exception ignored) { }
        save(c, "money_p", p);
    }

    static JSONObject pendingInfo(Context c) {
        try { return new JSONObject().put("n", list(c, "money_p").length()).put("why", prefs(c).getString("money_why", "")); }
        catch (Exception e) { return new JSONObject(); }
    }

    /** The page took these (by time): drop them (their audio was copied into the page). */
    static synchronized void done(Context c, String timesJson) {
        try {
            JSONArray ts = new JSONArray(timesJson), q = list(c, "money_q"), keep = new JSONArray();
            for (int i = 0; i < q.length(); i++) {
                JSONObject e = q.getJSONObject(i); boolean gone = false;
                for (int j = 0; j < ts.length(); j++) if (ts.getLong(j) == e.getLong("t")) gone = true;
                if (!gone) keep.put(e); else if (e.has("file")) new File(dir(c), e.getString("file")).delete();
            }
            save(c, "money_q", keep);
        } catch (Exception ignored) { }
    }

    /** Process waiting notes in the background (one at a time). */
    static void kick(Context c) {
        Context a = c.getApplicationContext();
        synchronized (Voice.class) { if (running) return; running = true; }
        new Thread(() -> { try { processAll(a); } finally { synchronized (Voice.class) { running = false; } } }).start();
    }

    static void processAll(Context c) {
        String key = Steps.state(c).optString("gkey", "").trim();
        int did = 0;
        while (true) {
            JSONArray p = list(c, "money_p");
            if (p.length() == 0) { why(c, ""); break; }
            if (key.isEmpty()) { why(c, "nokey"); break; }
            JSONObject e = p.optJSONObject(0);
            String err = null; JSONObject r = null;
            try { r = gemini(c, key, e.optString("kind"), new File(dir(c), e.optString("file"))); }
            catch (Ex x) { err = x.getMessage(); }
            catch (IOException x) { err = "net"; }
            catch (Exception x) { err = "bad"; }
            if ("net".equals(err) || "quota".equals(err)) { why(c, err); schedule(c, "quota".equals(err) ? 20 * 60_000L : 0); break; }
            if ("badkey".equals(err)) { why(c, "badkey"); break; }
            try {
                JSONObject out = new JSONObject().put("t", e.getLong("t")).put("file", e.optString("file"))
                        .put("kind", r != null && "in".equals(r.optString("kind")) ? "in" : r != null && "out".equals(r.optString("kind")) ? "out" : e.optString("kind"))
                        .put("amount", r == null ? 0 : r.optDouble("amount", 0))
                        .put("reason", r == null ? "" : r.optString("reason"))
                        .put("cat", r == null ? "other" : r.optString("cat", "other"))
                        .put("text", r == null ? "" : r.optString("text"));
                synchronized (Voice.class) {
                    JSONArray q = list(c, "money_q"); q.put(out); save(c, "money_q", q);
                    JSONArray p2 = list(c, "money_p"), rest = new JSONArray();
                    for (int i = 0; i < p2.length(); i++) if (p2.getJSONObject(i).getLong("t") != e.getLong("t")) rest.put(p2.get(i));
                    save(c, "money_p", rest);
                }
                did++;
                Bubble.refresh(); // pocket money in the bubble moves right away
                double amt = out.getDouble("amount");
                String msg = ("in".equals(out.getString("kind")) ? "💰 دخلت " : "💸 خرجت ")
                        + (amt > 0 ? fmt(amt) + " جنيه" : "؟ (ماسمعتش المبلغ)") + (out.getString("reason").isEmpty() ? "" : " — " + out.getString("reason"));
                toast(c, msg);
            } catch (Exception ignored) { break; }
        }
        if (did > 0) MainActivity.ping();
    }

    static String fmt(double a) { return a == Math.floor(a) ? String.valueOf((long) a) : String.format(Locale.US, "%.2f", a); }

    private static void why(Context c, String w) { prefs(c).edit().putString("money_why", w).apply(); MainActivity.ping(); }

    static void toast(Context c, String m) { new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(c, m, Toast.LENGTH_LONG).show()); }

    static void schedule(Context c, long delay) {
        try {
            JobInfo.Builder b = new JobInfo.Builder(91, new ComponentName(c, VoiceJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true);
            if (delay > 0) b.setMinimumLatency(delay);
            c.getSystemService(JobScheduler.class).schedule(b.build());
        } catch (Throwable ignored) { }
    }

    static android.app.PendingIntent pressIntent(Context c, String kind) {
        android.content.Intent i = new android.content.Intent(c, VoiceService.class).setAction("voice." + kind).putExtra("kind", kind).putExtra("auto", true);
        int fl = android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE;
        return android.os.Build.VERSION.SDK_INT >= 26 ? android.app.PendingIntent.getForegroundService(c, 300 + ("in".equals(kind) ? 1 : 0), i, fl)
                : android.app.PendingIntent.getService(c, 300 + ("in".equals(kind) ? 1 : 0), i, fl);
    }

    static class Ex extends Exception { Ex(String m) { super(m); } }

    private static JSONObject gemini(Context c, String key, String kind, File f) throws Exception {
        if (!f.exists()) throw new Ex("bad");
        String audio = Base64.encodeToString(Files.readAllBytes(f.toPath()), Base64.NO_WRAP);
        String prompt = "This is a short voice note in Egyptian Arabic from a worker logging money he "
                + ("in".equals(kind) ? "RECEIVED (money came in)" : "SPENT (money went out)") + ".\n"
                + "Return JSON:\n"
                + "- text: exactly what he said, in Arabic letters (keep English words in Latin letters). Empty if nothing was said.\n"
                + "- amount: Egyptian pounds as a number. Egyptian number words: مية=100, ميتين=200, تلتمية=300, ربعمية=400, خمسمية=500, ستمية=600, "
                + "سبعمية=700, تمنمية=800, تسعمية=900, ألف=1000, ألفين=2000, تلات تلاف=3000, عشرة=10, خمستاشر=15, عشرين=20, خمسة وعشرين=25, تلاتين=30, "
                + "خمسين=50, ستين=60, سبعين=70, تمانين=80, تسعين=90; «ونص» adds half (ميتين ونص=250, ألف ونص=1500, جنيه ونص=1.5), «وربع» a quarter. "
                + "If he lists several amounts for this one note, add them up. 0 if no amount was said.\n"
                + "- reason: a short Arabic phrase: what it was for / where it came from, without the amount (e.g. «فطار», «بنزين للعربية», «سلفة من المشرف»).\n"
                + "- cat: transport (مواصلات/بنزين/أجرة), food (أكل/شرب/فطار/غدا), home (البيت/إيجار/أدوات), bills (فواتير/شحن/نت/كهربا), family (العيلة/الأولاد), "
                + "salary (مرتب/قبضت), advance (سلفة), bonus (مكافأة/حافز), other.\n"
                + "- kind: \"" + ("in".equals(kind) ? "in" : "out") + "\" unless he clearly says the opposite (e.g. «قبضت» = in, «دفعت» = out).";
        JSONObject schema = new JSONObject().put("type", "OBJECT").put("properties", new JSONObject()
                .put("text", new JSONObject().put("type", "STRING"))
                .put("amount", new JSONObject().put("type", "NUMBER"))
                .put("reason", new JSONObject().put("type", "STRING"))
                .put("cat", new JSONObject().put("type", "STRING").put("enum", new JSONArray(CATS)))
                .put("kind", new JSONObject().put("type", "STRING").put("enum", new JSONArray(new String[]{"in", "out"}))))
                .put("required", new JSONArray(new String[]{"text", "amount", "reason", "cat", "kind"}));
        JSONObject body = new JSONObject()
                .put("contents", new JSONArray().put(new JSONObject().put("parts", new JSONArray()
                        .put(new JSONObject().put("text", prompt))
                        .put(new JSONObject().put("inline_data", new JSONObject().put("mime_type", "audio/aac").put("data", audio))))))
                .put("generationConfig", new JSONObject().put("responseMimeType", "application/json").put("responseSchema", schema).put("temperature", 0));
        byte[] bytes = body.toString().getBytes("UTF-8");
        boolean quota = false;
        for (String m : MODELS) {
            HttpURLConnection h = (HttpURLConnection) new URL("https://generativelanguage.googleapis.com/v1beta/models/" + m + ":generateContent").openConnection();
            h.setConnectTimeout(15_000); h.setReadTimeout(60_000); h.setDoOutput(true); h.setRequestMethod("POST");
            h.setRequestProperty("Content-Type", "application/json"); h.setRequestProperty("x-goog-api-key", key);
            try (OutputStream o = h.getOutputStream()) { o.write(bytes); }
            int code = h.getResponseCode();
            String txt = read(code >= 400 ? h.getErrorStream() : h.getInputStream());
            if (code == 200) {
                JSONArray parts = new JSONObject(txt).getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts");
                for (int i = 0; i < parts.length(); i++) {
                    JSONObject p = parts.getJSONObject(i);
                    if (p.optBoolean("thought")) continue;
                    String t = p.optString("text").trim();
                    if (t.startsWith("```")) t = t.replaceAll("^```(json)?", "").replaceAll("```$", "").trim();
                    if (!t.isEmpty()) return new JSONObject(t);
                }
                throw new Ex("bad");
            }
            if (code == 400 && txt.contains("API key") || code == 401 || code == 403) throw new Ex("badkey");
            if (code == 429) { quota = true; continue; }
            if (code == 404 || code >= 500) continue;
            throw new Ex("bad");
        }
        throw new Ex(quota ? "quota" : "net");
    }

    private static String read(InputStream in) throws IOException {
        if (in == null) return "";
        try (InputStream i = in) {
            ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n;
            while ((n = i.read(buf)) > 0) b.write(buf, 0, n);
            return b.toString("UTF-8");
        }
    }
}
