package io.github.ahmedamgod.mishwari;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Steps recorded OUTSIDE the page (lock-screen bar, widget): prefs "widget".
 *   state = {next, day, done, times:{ride:"07:10"…}, photo, front, lockbar}  (the page sends the truth through
 *           MishwariWidget.state(); a quick press updates it here until the page is opened)
 *   queue = [{k, t, photo:"q<t>.jpg"|null}]  → the page imports them into IndexedDB (MishwariApp.takeQueue / photoData / doneQueue)
 * Photos wait in filesDir/quick/.
 */
final class Steps {
    static final String[] K = {"ride", "in", "out", "home"};
    static final String[] LBL = {"ركبت العربية", "دخلت الموقع", "طلعت من الموقع", "وصلت البيت"};
    static final String[] IC = {"🚐", "🏗️", "🚪", "🏠"};
    static final String[] STATE = {"في الطريق للموقع", "جوّه الموقع", "راجع من الموقع", "خلّصت اليوم 👏"};

    private Steps() { }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("widget", Context.MODE_PRIVATE); }
    static int idx(String k) { for (int i = 0; i < 4; i++) if (K[i].equals(k)) return i; return -1; }
    static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }
    static String hhmm(long t) { return new SimpleDateFormat("HH:mm", Locale.US).format(new Date(t)); }

    static synchronized JSONObject state(Context c) {
        try { return new JSONObject(prefs(c).getString("state", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    /** A finished day from before today = start fresh. */
    static boolean stale(JSONObject st) { return st.optBoolean("done") && !today().equals(st.optString("day")); }

    /** true = pressing k now begins a new day. */
    static boolean fresh(JSONObject st, String k) {
        return st.optString("day").isEmpty() || stale(st) || ("ride".equals(k) && (st.optBoolean("done") || !today().equals(st.optString("day"))));
    }

    static JSONObject times(JSONObject st) { JSONObject t = st.optJSONObject("times"); return t == null ? new JSONObject() : t; }

    /** null = ok to record k now, else why not. */
    static String check(Context c, String k) {
        int i = idx(k); if (i < 0) return "خطوة مش معروفة";
        JSONObject st = state(c);
        if (fresh(st, k)) return null;
        String t = times(st).optString(k, "");
        if (!t.isEmpty()) return "«" + LBL[i] + "» متسجلة الساعة " + t;
        if (i < idx(st.optString("next", "ride"))) return "سجلت خطوة بعد «" + LBL[i] + "» خلاص";
        return null;
    }

    static synchronized void add(Context c, String k, long t, String photo) {
        try {
            JSONArray q = new JSONArray(prefs(c).getString("queue", "[]"));
            q.put(new JSONObject().put("k", k).put("t", t).put("photo", photo == null ? JSONObject.NULL : photo));
            JSONObject st = state(c);
            JSONObject times = fresh(st, k) ? new JSONObject() : times(st);
            if (fresh(st, k)) st.put("day", new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(t)));
            times.put(k, hhmm(t));
            int i = idx(k);
            st.put("times", times).put("next", i < 3 ? K[i + 1] : "ride").put("done", i == 3).put("lastT", t).put("lastK", k);
            prefs(c).edit().putString("queue", q.toString()).putString("state", st.toString()).apply();
        } catch (Exception ignored) { }
        StepsWidget.refresh(c);
        LockBar.refresh(c);
    }

    /** Fix the time of a step already recorded (✓ in the bubble): queued as {k, t, at, edit:true}; the page moves that step to t. */
    static synchronized void edit(Context c, String k, long t) {
        try {
            JSONArray q = new JSONArray(prefs(c).getString("queue", "[]"));
            q.put(new JSONObject().put("k", k).put("t", t).put("at", System.currentTimeMillis()).put("edit", true).put("photo", JSONObject.NULL));
            JSONObject st = state(c), times = times(st);
            times.put(k, hhmm(t)); st.put("times", times);
            prefs(c).edit().putString("queue", q.toString()).putString("state", st.toString()).apply();
        } catch (Exception ignored) { }
        StepsWidget.refresh(c);
        LockBar.refresh(c);
    }

    /** Absolute times of today's recorded steps (from state.day + "HH:mm", past midnight = next day); 0 = not recorded. */
    static long[] absTimes(JSONObject st) {
        long[] out = new long[4];
        try {
            long base = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(st.optString("day", today())).getTime(), prev = 0;
            JSONObject t = times(st);
            for (int i = 0; i < 4; i++) {
                String v = t.optString(K[i], ""); if (v.isEmpty()) continue;
                long x = base + (Integer.parseInt(v.substring(0, 2)) * 60L + Integer.parseInt(v.substring(3, 5))) * 60000L;
                if (prev != 0 && x < prev) x += 86400000L;
                out[i] = prev = x;
            }
        } catch (Exception ignored) { }
        return out;
    }

    static synchronized String queue(Context c) { return prefs(c).getString("queue", "[]"); }

    /** The page imported these (by time): drop them and their photos. */
    static synchronized void done(Context c, String timesJson) {
        try {
            JSONArray ts = new JSONArray(timesJson), q = new JSONArray(queue(c)), keep = new JSONArray();
            for (int i = 0; i < q.length(); i++) {
                JSONObject e = q.getJSONObject(i); boolean gone = false;
                for (int j = 0; j < ts.length(); j++) if (ts.getLong(j) == e.optLong("at", e.getLong("t"))) gone = true;
                if (!gone) keep.put(e);
                else if (!e.isNull("photo")) new File(dir(c), e.getString("photo")).delete();
            }
            prefs(c).edit().putString("queue", keep.toString()).apply();
        } catch (Exception ignored) { }
    }

    static File dir(Context c) { File d = new File(c.getFilesDir(), "quick"); d.mkdirs(); return d; }

    /** Tap → StepService records k in the background (lock screen / widget). */
    static PendingIntent press(Context c, String k) {
        Intent i = new Intent(c, StepService.class).setAction("step." + k).putExtra("k", k);
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return Build.VERSION.SDK_INT >= 26 ? PendingIntent.getForegroundService(c, 200 + idx(k), i, fl) : PendingIntent.getService(c, 200 + idx(k), i, fl);
    }
}
