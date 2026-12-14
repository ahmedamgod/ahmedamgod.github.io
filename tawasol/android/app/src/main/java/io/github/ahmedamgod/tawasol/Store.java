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

    // ------------------------------------------------------------------ people (v3.4)
    // The first person (Ahmed) is `chat`. Others ask by messaging the bot; this phone approves them.
    // contacts = [{id, name, ok}] (ok false = waiting for approval). Every message has "chat" (0/absent = Ahmed).

    static synchronized JSONArray contacts(Context c) {
        try { return new JSONArray(prefs(c).getString("contacts", "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    static synchronized void saveContacts(Context c, JSONArray a) { prefs(c).edit().putString("contacts", a.toString()).apply(); changed(); }

    static synchronized JSONObject contact(Context c, long id) {
        JSONArray a = contacts(c);
        for (int i = 0; i < a.length(); i++) if (a.optJSONObject(i).optLong("id") == id) return a.optJSONObject(i);
        return null;
    }

    static synchronized void putContact(Context c, long id, String name, boolean ok) {
        JSONArray a = contacts(c), b = new JSONArray();
        boolean found = false;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o.optLong("id") == id) {
                found = true;
                try { o.put("ok", ok); if (!name.isEmpty()) o.put("name", name); } catch (Exception ignored) { }
            }
            b.put(o);
        }
        if (!found) {
            JSONObject o = new JSONObject();
            try { o.put("id", id); o.put("name", name.isEmpty() ? "صاحبة" : name); o.put("ok", ok); } catch (Exception ignored) { }
            b.put(o);
        }
        saveContacts(c, b);
    }

    static synchronized void removeContact(Context c, long id) {
        JSONArray a = contacts(c), b = new JSONArray();
        for (int i = 0; i < a.length(); i++) if (a.optJSONObject(i).optLong("id") != id) b.put(a.optJSONObject(i));
        saveContacts(c, b);
        if (cur(c) == id) prefs(c).edit().remove("cur").apply();
    }

    static boolean approved(Context c, long id) {
        if (id == chat(c)) return true;
        JSONObject o = contact(c, id);
        return o != null && o.optBoolean("ok");
    }

    static String nameOf(Context c, long id) {
        if (id == 0 || id == chat(c)) { String n = chatName(c); return n.isEmpty() ? "صاحب البوت" : n; }
        JSONObject o = contact(c, id);
        return o == null ? "؟" : o.optString("name");
    }

    /** The person whose chat is on the screen. */
    static long cur(Context c) {
        long v = prefs(c).getLong("cur", 0);
        return v != 0 && approved(c, v) ? v : chat(c);
    }

    static long chatOf(Context c, JSONObject m) {
        long v = m.optLong("chat", 0);
        return v == 0 ? chat(c) : v;
    }

    static int unread(Context c, long id) { return prefs(c).getInt("unread_" + id, 0); }

    static void bumpUnread(Context c, long id) { prefs(c).edit().putInt("unread_" + id, unread(c, id) + 1).apply(); }

    static void clearUnread(Context c, long id) { if (unread(c, id) > 0) prefs(c).edit().remove("unread_" + id).apply(); }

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

    static JSONObject add(Context c, String who, String text, String state) {
        JSONObject m = new JSONObject();
        try {
            m.put("who", who);
            m.put("kind", "text");
            m.put("text", text);
            m.put("state", state);
        } catch (Exception ignored) { }
        return add(c, m);
    }

    /** Append a message (who, kind, text, state, + file fields); gives it an id and a time. */
    static synchronized JSONObject add(Context c, JSONObject m) {
        JSONArray a = all(c);
        try {
            if (!m.has("chat")) m.put("chat", cur(c));
            m.put("id", System.currentTimeMillis() * 10 + (a.length() % 10));
            m.put("time", System.currentTimeMillis());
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

    static void markSent(Context c, long id) { update(c, id, "state", SENT); }

    static synchronized void update(Context c, long id, String key, Object value) {
        JSONArray a = all(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject m = a.optJSONObject(i);
            if (m != null && m.optLong("id") == id) {
                try { m.put(key, value); } catch (Exception ignored) { }
            }
        }
        save(c);
        changed();
    }

    /** Oldest received file still waiting to be downloaded, or null. */
    static synchronized JSONObject nextDownload(Context c) {
        JSONArray a = all(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject m = a.optJSONObject(i);
            if (m != null && "wait".equals(m.optString("dl"))) return m;
        }
        return null;
    }

    /** Where photos, videos and files are kept: Download/Tawasol (other apps can open them from there). */
    static java.io.File mediaDir(Context c) {
        java.io.File d = null;
        try {
            d = new java.io.File(android.os.Environment.getExternalStoragePublicDirectory(
                    android.os.Environment.DIRECTORY_DOWNLOADS), "Tawasol");
            d.mkdirs();
            if (!d.canWrite()) d = null;
        } catch (Throwable ignored) { d = null; }
        if (d == null) d = c.getExternalFilesDir(null);
        if (d == null) d = c.getFilesDir();
        d.mkdirs();
        return d;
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
