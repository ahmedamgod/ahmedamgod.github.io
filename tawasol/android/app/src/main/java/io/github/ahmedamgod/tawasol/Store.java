package io.github.ahmedamgod.tawasol;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;

/** Settings (bot token, linked chat) and the message list, saved in filesDir/messages.json. */
final class Store {

    static final int MAX = 400;

    static final String ME = "me", THEM = "them";
    static final String PENDING = "pending", SENT = "sent";

    private static JSONArray msgs;
    private static Runnable listener;
    private static final Handler main = new Handler(Looper.getMainLooper());

    private Store() { }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("tawasol", Context.MODE_PRIVATE);
    }

    static String token(Context c) { return prefs(c).getString("token", null); }
    static long chat(Context c) { return prefs(c).getLong("chat", 0); }
    static String chatName(Context c) { return prefs(c).getString("chatName", ""); }

    // ------------------------------------------------------------------ status line

    static volatile String status = "";
    static volatile boolean online;

    static void setStatus(boolean ok, String s) {
        online = ok;
        status = s;
        changed();
    }

    // ------------------------------------------------------------------ messages

    static synchronized JSONArray all(Context c) {
        if (msgs == null) {
            msgs = new JSONArray();
            try {
                File f = file(c);
                if (f.exists()) {
                    byte[] b = new byte[(int) f.length()];
                    FileInputStream in = new FileInputStream(f);
                    int off = 0, n;
                    while (off < b.length && (n = in.read(b, off, b.length - off)) > 0) off += n;
                    in.close();
                    msgs = new JSONArray(new String(b, 0, off, "UTF-8"));
                }
            } catch (Exception ignored) { }
        }
        return msgs;
    }

    static synchronized JSONObject add(Context c, String who, String text, String state) {
        JSONArray a = all(c);
        JSONObject m = new JSONObject();
        try {
            m.put("id", System.currentTimeMillis() * 10 + (a.length() % 10));
            m.put("who", who);
            m.put("text", text);
            m.put("time", System.currentTimeMillis());
            m.put("state", state);
        } catch (Exception ignored) { }
        a.put(m);
        if (a.length() > MAX) {
            JSONArray b = new JSONArray();
            for (int i = a.length() - MAX; i < a.length(); i++) b.put(a.opt(i));
            msgs = b;
        }
        save(c);
        changed();
        return m;
    }

    /** Oldest of my messages not yet delivered to Telegram, or null. */
    static synchronized JSONObject nextPending(Context c) {
        JSONArray a = all(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject m = a.optJSONObject(i);
            if (m != null && ME.equals(m.optString("who")) && PENDING.equals(m.optString("state"))) return m;
        }
        return null;
    }

    static synchronized void markSent(Context c, long id) {
        JSONArray a = all(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject m = a.optJSONObject(i);
            if (m != null && m.optLong("id") == id) {
                try { m.put("state", SENT); } catch (Exception ignored) { }
            }
        }
        save(c);
        changed();
    }

    static synchronized void clear(Context c) {
        msgs = new JSONArray();
        save(c);
        changed();
    }

    private static File file(Context c) { return new File(c.getFilesDir(), "messages.json"); }

    private static void save(Context c) {
        try {
            File tmp = new File(c.getFilesDir(), "messages.tmp");
            FileOutputStream out = new FileOutputStream(tmp);
            out.write(msgs.toString().getBytes("UTF-8"));
            out.close();
            tmp.renameTo(file(c));
        } catch (Exception ignored) { }
    }

    // ------------------------------------------------------------------ screen refresh

    static void setListener(Runnable r) { listener = r; }

    static void changed() {
        main.post(() -> { if (listener != null) listener.run(); });
    }

    static boolean screenOpen() { return listener != null; }
}
