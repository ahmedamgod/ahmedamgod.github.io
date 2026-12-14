package io.github.ahmedamgod.tawasol;

import android.content.Context;
import android.util.Base64;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.net.ssl.HttpsURLConnection;

/**
 * Call set-up messages between this phone and Ahmed's call page, through a secret ntfy.sh topic.
 * Only connection details pass here (SDP); the voice/video itself goes phone ↔ phone.
 * Each message is JSON → base64 → split in ≤2800-char parts {from,k,i,n,d} (ntfy keeps messages < 4 KB).
 */
final class Signal {

    interface Listener { void on(JSONObject msg); }

    static final String HOST = "https://ntfy.sh/";
    static final String PAGE = "https://ahmedamgod.github.io/tawasol/call.html#";

    private final Context ctx;
    private final String topic;
    private final Listener listener;
    private volatile boolean running = true;
    private volatile HttpsURLConnection con;
    private final ExecutorService out = Executors.newSingleThreadExecutor();
    private final Map<String, String[]> parts = new HashMap<>();
    private final Set<String> seen = new HashSet<>();

    Signal(Context c, String topic, Listener l) {
        this.ctx = c.getApplicationContext();
        this.topic = topic;
        this.listener = l;
        new Thread(this::listen, "signal").start();
    }

    static String newTopic() {
        String abc = "abcdefghijkmnpqrstuvwxyz23456789";
        SecureRandom r = new SecureRandom();
        StringBuilder sb = new StringBuilder("tw");
        for (int i = 0; i < 22; i++) sb.append(abc.charAt(r.nextInt(abc.length())));
        return sb.toString();
    }

    void send(final JSONObject m) {
        out.execute(() -> {
            try {
                String b64 = Base64.encodeToString(m.toString().getBytes("UTF-8"), Base64.NO_WRAP);
                String key = Long.toString(System.nanoTime(), 36);
                int n = (b64.length() + 2799) / 2800;
                for (int i = 0; i < n; i++) {
                    JSONObject w = new JSONObject();
                    w.put("from", "phone");
                    w.put("k", key);
                    w.put("i", i);
                    w.put("n", n);
                    w.put("d", b64.substring(i * 2800, Math.min(b64.length(), (i + 1) * 2800)));
                    for (int tryNo = 0; tryNo < 3; tryNo++) {
                        try { Net.postRaw(HOST + topic, w.toString()); break; } catch (Throwable t) {
                            if (tryNo == 2) throw t;
                            Thread.sleep(1500);
                        }
                    }
                }
            } catch (Throwable ignored) { }
        });
    }

    void close() {
        running = false;
        try { if (con != null) con.disconnect(); } catch (Throwable ignored) { }
        out.shutdown();
    }

    private void listen() {
        Net.init(ctx);
        long since = System.currentTimeMillis() / 1000 - 90;
        String sinceId = null;
        while (running) {
            try {
                con = Net.openGet(HOST + topic + "/json?since=" + (sinceId != null ? sinceId : String.valueOf(since)), 70000);
                BufferedReader r = new BufferedReader(new InputStreamReader(con.getInputStream(), "UTF-8"));
                String line;
                while (running && (line = r.readLine()) != null) {
                    JSONObject o = new JSONObject(line);
                    if (!"message".equals(o.optString("event"))) continue;
                    sinceId = o.optString("id", sinceId);
                    if (!seen.add(o.optString("id"))) continue;
                    handle(o.optString("message"));
                }
            } catch (Throwable t) {
                if (!running) return;
                try { Thread.sleep(2000); } catch (InterruptedException ignored) { }
            } finally {
                try { if (con != null) con.disconnect(); } catch (Throwable ignored) { }
            }
        }
    }

    private void handle(String raw) {
        try {
            JSONObject w = new JSONObject(raw);
            if (!"web".equals(w.optString("from"))) return;
            String k = w.optString("k");
            int n = w.optInt("n", 1), i = w.optInt("i");
            if (n < 1 || n > 20 || i < 0 || i >= n) return;
            String[] p = parts.get(k);
            if (p == null) { p = new String[n]; parts.put(k, p); }
            p[i] = w.optString("d");
            StringBuilder sb = new StringBuilder();
            for (String s : p) { if (s == null) return; sb.append(s); }
            parts.remove(k);
            JSONObject m = new JSONObject(new String(Base64.decode(sb.toString(), Base64.DEFAULT), "UTF-8"));
            if (running) listener.on(m);
        } catch (Throwable ignored) { }
    }
}
