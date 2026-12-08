package io.github.ahmedamgod.le3bna;

import android.content.Context;

import org.json.JSONObject;

import java.util.ArrayDeque;

/**
 * One queue, one thread: messages go out in order, one at a time. A failed message is retried (it is never
 * lost while the app runs), but there are never several retry loops hammering ntfy.sh at once — those used to
 * use up ntfy's per-phone request limit, so then EVERY send failed even on good internet.
 * Unimportant messages (presence / sync questions) are dropped if they pile up.
 */
final class Sender {

    private static final ArrayDeque<String> q = new ArrayDeque<>();
    private static Thread thread;
    private static Context app;

    private Sender() { }

    static void add(Context c, String raw) {
        synchronized (q) {
            app = c.getApplicationContext();
            if (q.size() > 30) dropUnimportant();
            if (q.size() > 60) q.pollFirst();
            q.addLast(raw);
            q.notifyAll();
            if (thread == null || !thread.isAlive()) {
                thread = new Thread(Sender::loop, "send");
                thread.start();
            }
        }
    }

    private static boolean unimportant(String raw) {
        try {
            String t = new JSONObject(raw).optString("t");
            return "hi".equals(t) || "yo".equals(t) || "sq".equals(t) || "e".equals(t);
        } catch (Throwable e) { return false; }
    }

    private static void dropUnimportant() {
        ArrayDeque<String> keep = new ArrayDeque<>();
        for (String r : q) if (!unimportant(r)) keep.addLast(r);
        q.clear();
        q.addAll(keep);
    }

    private static void loop() {
        long wait = 2000;
        int fails = 0;
        while (true) {
            String raw;
            synchronized (q) {
                while (q.isEmpty()) {
                    try { q.wait(); } catch (InterruptedException e) { return; }
                }
                raw = q.peekFirst();
            }
            String room = MainActivity.prefs(app).getString("room", null);
            if (room == null) { synchronized (q) { q.clear(); } continue; }
            MainActivity a;
            try {
                Net.postRaw(GameService.NTFY + "le3bna_" + room, raw);
                synchronized (q) { if (q.peekFirst() == raw) q.pollFirst(); }
                if (fails > 0 && (a = MainActivity.visible) != null) a.toast("✅ اتبعتت", false);
                fails = 0;
                wait = 2000;
                a = MainActivity.visible;
                if (a != null) a.status(true);
                try { Thread.sleep(250); } catch (InterruptedException e) { return; }   // stay well under ntfy's rate limit
            } catch (Throwable t) {
                fails++;
                String why = String.valueOf(t.getMessage());
                boolean limit = why.contains("429") || why.contains("limit");
                a = MainActivity.visible;
                if (a != null) {
                    a.status(false);
                    a.netError(why);
                    if (fails == 2) {
                        a.toast(limit ? "⏳ سيرفر اللعب بيقول استنى شوية (رسايل كتير)... هيبعت لوحده"
                                      : "📶 مش عارف يبعت (" + shortWhy(why) + ")... بيحاول تاني", true);
                    }
                }
                if (limit) wait = Math.max(wait, 30000);
                try { Thread.sleep(wait); } catch (InterruptedException e) { return; }
                wait = Math.min(wait * 2, 60000);
                synchronized (q) { if (q.size() > 1 && unimportant(raw) && q.peekFirst() == raw) q.pollFirst(); }
            }
        }
    }

    private static String shortWhy(String why) {
        return why.length() > 60 ? why.substring(0, 60) : why;
    }
}
