package io.github.ahmedamgod.powerlock;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;

/**
 * Sends the alert and the intruder photos to the owner's own Telegram bot chat.
 * Everything goes through a folder queue (filesDir/tg), so nothing is lost without internet or if the
 * app is restarted: a worker thread keeps retrying. If the owner then types the right PIN, the queued
 * items of that attempt are dropped and the ones already sent are deleted from the chat.
 */
final class TelegramSender {

    static final String KEY_TOKEN = "tgToken";
    static final String KEY_CHAT = "tgChat";
    private static final String API = "https://api.telegram.org/bot";

    private static Thread worker;
    private static final HashMap<Long, List<Long>> sent = new HashMap<>();   // session → message ids

    private TelegramSender() { }

    static boolean linked(Context c) {
        SharedPreferences p = prefs(c);
        return p.getString(KEY_TOKEN, null) != null && p.getString(KEY_CHAT, null) != null;
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PowerLockService.PREFS, Context.MODE_PRIVATE);
    }

    private static File dir(Context c) {
        File d = new File(c.getFilesDir(), "tg");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    // ------------------------------------------------------------------ queue

    static void enqueuePhoto(Context c, long session, String which, byte[] jpeg) {
        if (!linked(c)) return;
        write(new File(dir(c), session + "_" + System.currentTimeMillis() + "_" + which + ".jpg"), jpeg);
        kick(c);
    }

    static void enqueueText(Context c, long session, String text) {
        if (!linked(c)) return;
        try {
            write(new File(dir(c), session + "_" + System.currentTimeMillis() + "_msg.txt"), text.getBytes("UTF-8"));
        } catch (Exception ignored) { }
        kick(c);
    }

    /** A location fix: saved as "lat,lon,accuracy,fixTimeMillis,label". */
    static void enqueueLocation(Context c, long session, android.location.Location l, String label) {
        if (!linked(c)) return;
        String line = l.getLatitude() + "," + l.getLongitude() + "," + Math.round(l.getAccuracy()) + ","
                + l.getTime() + "," + label.replace(',', ' ');
        try {
            write(new File(dir(c), session + "_" + System.currentTimeMillis() + "_loc.txt"), line.getBytes("UTF-8"));
        } catch (Exception ignored) { }
        kick(c);
    }

    private static void write(File f, byte[] data) {
        try (FileOutputStream out = new FileOutputStream(f)) { out.write(data); } catch (Exception ignored) { }
    }

    /** Starts the sending thread if it isn't running. */
    static synchronized void kick(Context c) {
        if (worker != null && worker.isAlive()) return;
        Context app = c.getApplicationContext();
        worker = new Thread(() -> work(app), "telegram");
        worker.start();
    }

    private static void work(Context c) {
        int failures = 0;
        while (true) {
            File[] files = dir(c).listFiles();
            if (files == null || files.length == 0 || !linked(c)) return;
            Arrays.sort(files, (a, b) -> a.getName().compareTo(b.getName()));
            File f = files[0];
            try {
                long session = Long.parseLong(f.getName().substring(0, f.getName().indexOf('_')));
                List<Long> msgIds = new ArrayList<>();
                if (f.getName().endsWith("_loc.txt")) sendLocation(c, read(f), msgIds);
                else if (f.getName().endsWith(".txt")) msgIds.add(sendText(c, read(f)));
                else msgIds.add(sendPhoto(c, f));
                synchronized (TelegramSender.class) {
                    List<Long> ids = sent.get(session);
                    if (ids == null) { ids = new ArrayList<>(); sent.put(session, ids); }
                    ids.addAll(msgIds);
                }
                f.delete();
                failures = 0;
            } catch (NumberFormatException e) {
                f.delete();
            } catch (Exception e) {
                // No internet (or Telegram busy): wait and try again, longer each time (max 1 minute).
                if (failures++ == 0) PowerLockService.logStatic("📨 تيليجرام: مستني النت عشان أبعت");
                try { Thread.sleep(Math.min(60_000, 5_000L * failures)); } catch (InterruptedException ie) { return; }
            }
        }
    }

    /** Right PIN: this attempt was the owner. Drop what wasn't sent and delete what was. */
    static void ownerConfirmed(Context c, long session) {
        File[] files = dir(c).listFiles();
        if (files != null) for (File f : files) if (f.getName().startsWith(session + "_")) f.delete();
        List<Long> ids;
        synchronized (TelegramSender.class) { ids = sent.remove(session); }
        if (ids == null || ids.isEmpty() || !linked(c)) return;
        new Thread(() -> {
            for (long id : ids) {
                try { call(c, "deleteMessage", "message_id=" + id); } catch (Exception ignored) { }
            }
        }).start();
    }

    // ------------------------------------------------------------------ Telegram API

    private static String token(Context c) { return prefs(c).getString(KEY_TOKEN, ""); }
    private static String chat(Context c) { return prefs(c).getString(KEY_CHAT, ""); }

    static String caption(String which) {
        String t = new SimpleDateFormat("dd/MM/yyyy hh:mm:ss a", Locale.US).format(new Date());
        return "🚨 حد بيحاول يقفل التليفون\n🕒 " + t + "\n📸 " + (which.equals("front") ? "الكاميرا الأمامية" : "الكاميرا الخلفية");
    }

    /** A map pin plus a message with a Google Maps link, the accuracy and when the fix was taken. */
    private static void sendLocation(Context c, String line, List<Long> ids) throws Exception {
        String[] p = line.split(",", 5);
        String lat = p[0], lon = p[1];
        String when = new SimpleDateFormat("dd/MM/yyyy hh:mm:ss a", Locale.US).format(new Date(Long.parseLong(p[3])));
        String label = p.length > 4 ? p[4] : "";
        JSONObject r = call(c, "sendLocation", "latitude=" + lat + "&longitude=" + lon
                + "&horizontal_accuracy=" + Math.min(1500, Math.max(0, Integer.parseInt(p[2]))));
        ids.add(r.getJSONObject("result").getLong("message_id"));
        ids.add(sendText(c, "📍 " + label + "\nhttps://maps.google.com/?q=" + lat + "," + lon
                + "\n🎯 الدقة: حوالي " + p[2] + " متر\n🕒 " + when));
    }

    private static long sendText(Context c, String text) throws Exception {
        JSONObject r = call(c, "sendMessage", "text=" + URLEncoder.encode(text, "UTF-8"));
        return r.getJSONObject("result").getLong("message_id");
    }

    private static long sendPhoto(Context c, File f) throws Exception {
        String which = f.getName().contains("_front") ? "front" : "back";
        String boundary = "----powerlock" + System.nanoTime();
        HttpURLConnection con = (HttpURLConnection) new URL(API + token(c) + "/sendPhoto").openConnection();
        con.setConnectTimeout(15_000);
        con.setReadTimeout(60_000);
        con.setDoOutput(true);
        con.setRequestMethod("POST");
        con.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + boundary);
        try (DataOutputStream out = new DataOutputStream(con.getOutputStream())) {
            field(out, boundary, "chat_id", chat(c));
            field(out, boundary, "caption", caption(which));
            out.writeBytes("--" + boundary + "\r\n");
            out.writeBytes("Content-Disposition: form-data; name=\"photo\"; filename=\"photo.jpg\"\r\n");
            out.writeBytes("Content-Type: image/jpeg\r\n\r\n");
            try (FileInputStream in = new FileInputStream(f)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            }
            out.writeBytes("\r\n--" + boundary + "--\r\n");
        }
        JSONObject r = new JSONObject(readAll(con));
        if (!r.optBoolean("ok")) throw new IllegalStateException(r.optString("description"));
        return r.getJSONObject("result").getLong("message_id");
    }

    private static void field(DataOutputStream out, String boundary, String name, String value) throws Exception {
        out.writeBytes("--" + boundary + "\r\n");
        out.writeBytes("Content-Disposition: form-data; name=\"" + name + "\"\r\n\r\n");
        out.write(value.getBytes("UTF-8"));
        out.writeBytes("\r\n");
    }

    /** For the tracker: any Bot API method on the owner's chat. Throws if Telegram says no. */
    static JSONObject api(Context c, String method, String form) throws Exception { return call(c, method, form); }

    static String chatId(Context c) { return chat(c); }

    /** Remember a message sent for this attempt, so it is deleted if the owner types the right PIN. */
    static synchronized void remember(long session, long msgId) {
        List<Long> ids = sent.get(session);
        if (ids == null) { ids = new ArrayList<>(); sent.put(session, ids); }
        ids.add(msgId);
    }

    /** POST with form fields; chat_id is added automatically. */
    private static JSONObject call(Context c, String method, String form) throws Exception {
        return post(token(c), method, "chat_id=" + URLEncoder.encode(chat(c), "UTF-8") + "&" + form);
    }

    static JSONObject post(String token, String method, String form) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(API + token + "/" + method).openConnection();
        con.setConnectTimeout(15_000);
        con.setReadTimeout(30_000);
        con.setDoOutput(true);
        con.setRequestMethod("POST");
        con.setRequestProperty("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
        try (java.io.OutputStream out = con.getOutputStream()) { out.write(form.getBytes("UTF-8")); }
        JSONObject r = new JSONObject(readAll(con));
        if (!r.optBoolean("ok")) throw new IllegalStateException(r.optString("description"));
        return r;
    }

    private static String readAll(HttpURLConnection con) throws Exception {
        InputStream in = con.getResponseCode() >= 400 ? con.getErrorStream() : con.getInputStream();
        if (in == null) throw new IllegalStateException("HTTP " + con.getResponseCode());
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close();
        return b.toString("UTF-8");
    }

    private static String read(File f) throws Exception {
        try (FileInputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            return b.toString("UTF-8");
        }
    }

    // ------------------------------------------------------------------ linking (settings screen)

    /** Checks the token; returns the bot's @username. Network: call off the main thread. */
    static String botName(String token) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(API + token + "/getMe").openConnection();
        con.setConnectTimeout(15_000);
        con.setReadTimeout(15_000);
        JSONObject r = new JSONObject(readAll(con));
        if (!r.optBoolean("ok")) throw new IllegalStateException(r.optString("description"));
        return r.getJSONObject("result").getString("username");
    }

    /** The chat of whoever last wrote to the bot (the owner just pressed Start), or null. */
    static String findChat(String token) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(API + token + "/getUpdates").openConnection();
        con.setConnectTimeout(15_000);
        con.setReadTimeout(15_000);
        JSONObject r = new JSONObject(readAll(con));
        JSONArray a = r.optJSONArray("result");
        if (a == null) return null;
        for (int i = a.length() - 1; i >= 0; i--) {
            JSONObject m = a.getJSONObject(i).optJSONObject("message");
            if (m != null && m.optJSONObject("chat") != null) return String.valueOf(m.getJSONObject("chat").getLong("id"));
        }
        return null;
    }

    static void sendNow(String token, String chat, String text) throws Exception {
        post(token, "sendMessage", "chat_id=" + URLEncoder.encode(chat, "UTF-8") + "&text=" + URLEncoder.encode(text, "UTF-8"));
    }
}
