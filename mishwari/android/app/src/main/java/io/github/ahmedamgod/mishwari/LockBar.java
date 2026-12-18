package io.github.ahmedamgod.mishwari;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;

import org.json.JSONObject;

/**
 * The small bar on the lock screen: an ongoing notification with 4 round buttons (🚐 🏗️ 🚪 🏠).
 * A tap runs StepService (no unlock, no screen). Done steps turn green with their time, the next one is in colour.
 * Shown while state.lockbar is on (default); re-posted when the app opens and after a reboot (Boot).
 */
final class LockBar {
    static final String CH = "lockbar";
    static final int ID = 55;
    static final int[] CELL = {R.id.b_ride, R.id.b_in, R.id.b_out, R.id.b_home};
    static final int[] TIME = {R.id.t_ride, R.id.t_in, R.id.t_out, R.id.t_home};
    static final int[] ICON = {R.id.e_ride, R.id.e_in, R.id.e_out, R.id.e_home};
    static final int[] BG = {R.drawable.n_ride, R.drawable.n_in, R.drawable.n_out, R.drawable.n_home};

    private LockBar() { }

    static void refresh(Context c) {
        Bubble.refresh(); // the side bubble shows the same state
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        JSONObject st = Steps.state(c);
        if (!st.optBoolean("lockbar", true)) { nm.cancel(ID); return; }
        if (nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "زراير شاشة القفل", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setSound(null, null); ch.enableVibration(false); ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        boolean old = Steps.stale(st);
        String next = old ? "ride" : st.optString("next", "ride");
        JSONObject times = old ? new JSONObject() : Steps.times(st);
        RemoteViews small = row(c, R.layout.notif_small, next, times), big = row(c, R.layout.notif_big, next, times);
        int lastI = -1; for (int i = 0; i < 4; i++) if (times.has(Steps.K[i])) lastI = i;
        String sub = VoiceService.recKind != null ? "🎙️ بيسمعك… قول المبلغ والسبب" : lastI < 0 || (st.optBoolean("done") && old) ? "دوس الخطوة وهتتسجل على طول" : Steps.STATE[lastI] + " من " + times.optString(Steps.K[lastI]);
        big.setTextViewText(R.id.n_status, sub);
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification n = new Notification.Builder(c, CH)
                .setSmallIcon(R.drawable.n_icon)
                .setSubText(sub)
                .setStyle(new Notification.DecoratedCustomViewStyle())
                .setCustomContentView(small)
                .setCustomBigContentView(big)
                .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setColor(0xFFFFB020)
                .setContentIntent(PendingIntent.getActivity(c, 9, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                .build();
        try { nm.notify(ID, n); } catch (Throwable ignored) { } // no notification permission yet
    }

    private static RemoteViews row(Context c, int layout, String next, JSONObject times) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        for (int i = 0; i < 4; i++) {
            String t = times.optString(Steps.K[i], "");
            boolean done = !t.isEmpty(), isNext = Steps.K[i].equals(next);
            v.setInt(ICON[i], "setBackgroundResource", done ? R.drawable.n_done : isNext ? BG[i] : R.drawable.n_off);
            v.setTextViewText(ICON[i], done ? "✓" : Steps.IC[i]);
            v.setTextColor(ICON[i], 0xFF16A34A);
            v.setTextViewText(TIME[i], done ? t : Steps.LBL[i].split(" ")[0]);
            v.setOnClickPendingIntent(CELL[i], Steps.press(c, Steps.K[i]));
        }
        // money by voice: 💸 خرجت / 💰 دخلت → VoiceService (tap = record, stops by itself when you stop talking; tap again = stop)
        String rec = VoiceService.recKind;
        for (String[] m : new String[][]{{"out", "💸", "خرجت"}, {"in", "💰", "دخلت"}}) {
            boolean on = m[0].equals(rec);
            int cell = m[0].equals("out") ? R.id.b_mout : R.id.b_min, ic = m[0].equals("out") ? R.id.e_mout : R.id.e_min, tx = m[0].equals("out") ? R.id.t_mout : R.id.t_min;
            v.setInt(ic, "setBackgroundResource", on ? R.drawable.n_rec : R.drawable.n_money);
            v.setTextViewText(ic, on ? "⏹" : m[1]);
            v.setTextViewText(tx, on ? "وقّف" : m[2]);
            v.setOnClickPendingIntent(cell, Voice.pressIntent(c, m[0]));
        }
        return v;
    }
}
