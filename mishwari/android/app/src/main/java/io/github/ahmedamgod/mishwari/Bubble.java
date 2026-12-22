package io.github.ahmedamgod.mishwari;

import android.animation.ValueAnimator;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.OvershootInterpolator;
import android.widget.Toast;

import org.json.JSONObject;

import io.github.ahmedamgod.shared.Gate;

/**
 * The side bubble («العلامة الجانبية»): a small see-through circle stuck to the screen edge, over any app.
 * Tap = 6 small circles pop out around it (🚐 🏗️ 🚪 🏠 + 💸 💰): tap a step = recorded now with a silent photo (StepService),
 * hold 💸/💰 = talk, lift = stop (VoiceService, auto=false). Drag = move it up/down or to the other side; long press = open the app.
 * Needs "Display over other apps" (Settings.canDrawOverlays). On/off + place in prefs "bubble"; started by the page
 * (MishwariApp.bubble), MainActivity.onResume and Boot. Overlays can't show on the lock screen, so with prefs bubble.lock on,
 * the screen turning on while locked opens LockFace (an activity allowed over the lock screen) with the same Face inside.
 */
public class Bubble extends Service {
    static final int NID = 79;
    private static volatile Bubble running;
    private WindowManager wm;
    private Face face;
    private android.content.BroadcastReceiver screen;

    static boolean lockWanted(Context c) { return prefs(c).getBoolean("lock", false); }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("bubble", Context.MODE_PRIVATE); }
    static boolean wanted(Context c) { return prefs(c).getBoolean("on", false); }
    static boolean allowed(Context c) { return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c); }

    /** Start or stop it to match the setting + permission. */
    static void sync(Context c) {
        Intent i = new Intent(c, Bubble.class);
        if (wanted(c) && allowed(c)) {
            try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); } catch (Throwable ignored) { }
        } else if (running != null) c.stopService(i);
    }

    /** on/off from the page. "perm" = sent to the "Display over other apps" screen first. */
    static String set(Context c, boolean on) {
        prefs(c).edit().putBoolean("on", on).apply();
        if (on && !allowed(c)) {
            try {
                c.startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + c.getPackageName()))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Throwable ignored) { }
            return "perm";
        }
        sync(c);
        return on ? "on" : "off";
    }

    /** For the page: on | perm (wanted, waiting for the permission) | off. */
    static String state(Context c) { return !wanted(c) ? "off" : allowed(c) ? "on" : "perm"; }

    /** Lock-screen copy (LockFace) on/off from the page. Turning it on also turns the bubble on. */
    static String setLock(Context c, boolean on) {
        prefs(c).edit().putBoolean("lock", on).apply();
        return on ? set(c, true) : "off";
    }

    /** Xiaomi's "Other permissions" page (Show on Lock screen, pop-up windows); else the app's info page. */
    static void xiaomiPerms(Context c) {
        try {
            c.startActivity(new Intent("miui.intent.action.APP_PERM_EDITOR").putExtra("extra_pkgname", c.getPackageName())
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Throwable e) {
            try {
                c.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.getPackageName()))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Throwable ignored) { }
        }
    }

    /** The step state changed (StepService / page / voice): redraw. */
    static void refresh() {
        Bubble b = running;
        if (b != null && b.face != null) b.face.post(b.face::reload);
        LockFace.refresh();
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent in, int flags, int id) {
        foreground();
        if (Gate.guard(this)) return START_NOT_STICKY;
        if (!allowed(this) || !wanted(this)) { stopSelf(); return START_NOT_STICKY; }
        running = this;
        if (face == null) {
            wm = getSystemService(WindowManager.class);
            face = new Face(this);
            try { wm.addView(face, face.lp); } catch (Throwable e) { face = null; stopSelf(); return START_NOT_STICKY; }
            face.place();
        } else face.reload();
        if (screen == null) {
            screen = new android.content.BroadcastReceiver() {
                @Override public void onReceive(Context c, Intent i) { if (lockWanted(c)) LockFace.show(c); }
            };
            registerReceiver(screen, new android.content.IntentFilter(Intent.ACTION_SCREEN_ON));
        }
        return START_STICKY;
    }

    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (face != null) face.post(face::place);
    }

    @Override public void onDestroy() {
        running = null;
        if (screen != null) { try { unregisterReceiver(screen); } catch (Throwable ignored) { } screen = null; }
        if (face != null) { face.stopVoice(); try { wm.removeView(face); } catch (Throwable ignored) { } face = null; }
        super.onDestroy();
    }

    private void foreground() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("bubble") == null) {
            NotificationChannel ch = new NotificationChannel("bubble", "العلامة الجانبية", NotificationManager.IMPORTANCE_MIN);
            ch.setShowBadge(false); ch.setSound(null, null); nm.createNotificationChannel(ch);
        }
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "bubble") : new Notification.Builder(this);
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification n = b.setSmallIcon(R.drawable.n_icon).setContentTitle("العلامة الجانبية شغالة")
                .setContentText("تقفلها من إعدادات مشواري").setOngoing(true).setShowWhen(false)
                .setContentIntent(PendingIntent.getActivity(this, 11, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                .build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(NID, n);
        } catch (Throwable ignored) { }
    }

    // ------------------------------------------------------------------------------------------------------------

    /** Everything drawn by hand: closed = one small window at the edge; open = full screen (dim + circles). */
    static final class Face extends View {
        static final String[] SHORT = {"ركبت", "الموقع", "طلعت", "البيت", "خرجت", "دخلت"};
        static final String[] ICON = {"🚐", "🏗️", "🚪", "🏠", "💸", "💰"};
        static final float[] ANG = {-84, -50, -17, 17, 50, 84};
        final WindowManager.LayoutParams lp;
        final boolean embedded;         // true = inside LockFace (no window of its own)
        Runnable openApp;
        final float dp;
        final float fabR, r, R, pad;
        final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG), txt = new Paint(Paint.ANTI_ALIAS_FLAG);
        final RectF box = new RectF();
        final float[] cx = new float[6], cy = new float[6];
        int W, H;
        boolean right, open, dragging, longDone;
        float fy;                       // fab centre y on screen
        float t;                        // open animation, ms (0 = closed, 720 = all out)
        ValueAnimator anim;
        String next = "ride", title = "", sub = "", cash = "";
        JSONObject times = new JSONObject();
        int pressed = -1;
        String hold;                    // "out"/"in" while the finger holds a money circle
        long holdAt, breathUntil;
        float downX, downY; int startX, startY; long downAt;
        final int slop;
        final OvershootInterpolator pop = new OvershootInterpolator(1.6f);

        Face(Context c) { this(c, false); }

        Face(Context c, boolean embedded) {
            super(c);
            this.embedded = embedded;
            openApp = () -> getContext().startActivity(new Intent(getContext(), MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
            dp = c.getResources().getDisplayMetrics().density;
            fabR = 19 * dp; r = 17 * dp; R = 72 * dp; pad = 8 * dp;
            slop = ViewConfiguration.get(c).getScaledTouchSlop();
            txt.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
            txt.setTextAlign(Paint.Align.CENTER);
            line.setStyle(Paint.Style.STROKE);
            int type = Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
            lp = new WindowManager.LayoutParams(0, 0, type,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                            | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT);
            lp.gravity = Gravity.TOP | Gravity.LEFT;
            if (Build.VERSION.SDK_INT >= 28) lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            SharedPreferences p = prefs(c);
            right = p.getBoolean("right", true);
            measureScreen();
            fy = p.getFloat("y", 0.42f) * H;
            reload();
            breathUntil = SystemClock.uptimeMillis() + 6000;
        }

        void measureScreen() {
            DisplayMetrics m = new DisplayMetrics();
            getContext().getSystemService(WindowManager.class).getDefaultDisplay().getRealMetrics(m);
            W = m.widthPixels; H = m.heightPixels;
        }

        float minY() { return R + r + 40 * dp; }
        float maxY() { return H - R - r - 60 * dp; }

        /** Closed: a fab-sized window, 30% of it past the screen edge. */
        void place() {
            measureScreen();
            fy = Math.max(minY(), Math.min(maxY(), fy));
            if (embedded) { invalidate(); return; }
            if (open) { lp.width = WindowManager.LayoutParams.MATCH_PARENT; lp.height = WindowManager.LayoutParams.MATCH_PARENT; lp.x = 0; lp.y = 0; }
            else {
                int s = (int) (2 * (fabR + pad));
                lp.width = s; lp.height = s;
                lp.x = (int) (closedX() - s / 2f);
                lp.y = (int) (fy - s / 2f);
            }
            try { getContext().getSystemService(WindowManager.class).updateViewLayout(this, lp); } catch (Throwable ignored) { }
            invalidate();
        }

        /** Re-read what's done / next (Steps.state) for the circles and the status line. */
        void reload() {
            JSONObject st = Steps.state(getContext());
            boolean old = Steps.stale(st);
            next = old ? "ride" : st.optString("next", "ride");
            times = old ? new JSONObject() : Steps.times(st);
            int last = -1; for (int i = 0; i < 4; i++) if (times.has(Steps.K[i])) last = i;
            cash = cash(getContext(), st);
            if (last < 0) { title = "🚐 يوم جديد"; sub = "دوس الخطوة وهتتسجل على طول"; }
            else if (last == 3) { title = "🏠 خلّصت اليوم 👏"; sub = "وصلت " + times.optString("home"); }
            else {
                title = Steps.IC[last] + " " + Steps.STATE[last];
                String at = times.optString(Steps.K[last]);
                sub = "من " + at + ago(at);
            }
            invalidate();
        }

        /** Money in the pocket: what the page last computed (state.cash) ± voice notes it hasn't imported yet. "" = not set. */
        static String cash(Context c, JSONObject st) {
            if (st.isNull("cash") || !st.has("cash")) return "";
            double v = st.optDouble("cash", 0);
            org.json.JSONArray q = Voice.list(c, "money_q");
            for (int i = 0; i < q.length(); i++) {
                JSONObject e = q.optJSONObject(i); if (e == null) continue;
                boolean in = "in".equals(e.optString("kind")) || (e.optString("text") + e.optString("reason")).contains("سلف");
                v += (in ? 1 : -1) * e.optDouble("amount", 0);
            }
            return "💵 في جيبك " + java.text.NumberFormat.getIntegerInstance(java.util.Locale.US).format(Math.round(v)) + " جنيه";
        }

        static String ago(String hhmm) {
            try {
                String[] a = hhmm.split(":");
                java.util.Calendar c = java.util.Calendar.getInstance();
                int now = c.get(java.util.Calendar.HOUR_OF_DAY) * 60 + c.get(java.util.Calendar.MINUTE);
                int m = now - (Integer.parseInt(a[0]) * 60 + Integer.parseInt(a[1]));
                if (m < 0) m += 1440;
                return m < 1 ? "" : " • بقالك " + (m >= 60 ? (m / 60) + " س " : "") + (m % 60) + " د";
            } catch (Exception e) { return ""; }
        }

        // ---------- drawing ----------

        float closedX() { return right ? W - 0.4f * fabR : 0.4f * fabR; }

        float fabX() {
            if (!open && !embedded) return getWidth() / 2f;
            int[] o = new int[2]; getLocationOnScreen(o);
            float opened = right ? W - 8 * dp - fabR : 8 * dp + fabR;
            float k = Math.min(1, t / 300f);
            return closedX() + (opened - closedX()) * k - o[0];
        }

        float fabY() {
            if (!open && !embedded) return getHeight() / 2f;
            int[] o = new int[2]; getLocationOnScreen(o);
            return fy - o[1];
        }

        @Override protected void onDraw(Canvas c) {
            float fx = fabX(), fyv = fabY();
            float k = Math.min(1, t / 300f);
            if (open) c.drawColor(((int) (0x55 * k) << 24));
            if (open) drawCircles(c, fx, fyv, k);
            // the fab
            fill.setColor(open ? 0xD0121624 : 0x80121624);
            c.drawCircle(fx, fyv, fabR, fill);
            line.setStrokeWidth(1.5f * dp); line.setColor(0x73FFFFFF);
            c.drawCircle(fx, fyv, fabR, line);
            long now = SystemClock.uptimeMillis();
            if (!open && !dragging) {
                float b = now < breathUntil ? (float) (0.5 + 0.5 * Math.sin(now / 350.0)) : 0.45f;
                line.setColor(((int) (40 + 160 * b) << 24) | 0xFFB020);
                line.setStrokeWidth(1.5f * dp);
                c.drawCircle(fx, fyv, fabR + 3 * dp + 2 * dp * b, line);
                if (now < breathUntil) postInvalidateDelayed(50);
            }
            if (k < 0.5f) { // amber dot
                fill.setColor(0xFFFFB020);
                fill.setShadowLayer(6 * dp, 0, 0, 0xFFFFB020);
                c.drawCircle(fx, fyv, 5 * dp * (1 - 2 * k), fill);
                fill.clearShadowLayer();
            } else { // ✕
                line.setColor(0xFFFFFFFF); line.setStrokeWidth(2.5f * dp); line.setStrokeCap(Paint.Cap.ROUND);
                float a = 6 * dp * (2 * k - 1);
                c.drawLine(fx - a, fyv - a, fx + a, fyv + a, line); c.drawLine(fx - a, fyv + a, fx + a, fyv - a, line);
                line.setStrokeCap(Paint.Cap.BUTT);
            }
        }

        void drawCircles(Canvas c, float fx, float fyv, float k) {
            float dir = right ? -1 : 1;
            for (int i = 0; i < 6; i++) {
                float pi = Math.max(0, Math.min(1, (t - i * 55) / 420f));
                float e = pi <= 0 ? 0 : pop.getInterpolation(pi);
                double a = Math.toRadians(ANG[i]);
                float x = fx + dir * (float) Math.cos(a) * R * e, y = fyv + (float) Math.sin(a) * R * e;
                cx[i] = x; cy[i] = y;
                if (pi <= 0) continue;
                int alpha = (int) (255 * Math.min(1, pi * 1.6f));
                boolean rec = i >= 4 && ("out".equals(hold) && i == 4 || "in".equals(hold) && i == 5);
                float rr = r * (0.2f + 0.8f * Math.min(1.1f, e)) * (rec ? 1.25f : i == pressed ? 0.88f : 1f);
                String k0 = i < 4 ? Steps.K[i] : null, at = i < 4 ? times.optString(k0, "") : "";
                boolean done = i < 4 && !at.isEmpty(), isNext = i < 4 && !done && k0.equals(next);
                int bg, st;
                if (rec) { bg = 0xFFEF4444; st = 0xFFFFFFFF; }
                else if (done) { bg = 0x5922C55E; st = 0xFF4ADE80; }
                else if (isNext) { bg = 0xFF22C55E; st = 0xFFFFFFFF; }
                else if (i >= 4) { bg = 0x737C3AED; st = 0xFFC4B5FD; }
                else { bg = 0x9E121624; st = 0x59FFFFFF; }
                long now = SystemClock.uptimeMillis();
                if (rec || isNext) { // pulse ring
                    float ph = (now % (rec ? 1000 : 1300)) / (rec ? 1000f : 1300f);
                    fill.setColor(((int) ((1 - ph) * (rec ? 170 : 140) * alpha / 255) << 24) | (rec ? 0xEF4444 : 0x22C55E));
                    c.drawCircle(x, y, rr + ph * (rec ? 12 : 7) * dp, fill);
                }
                fill.setColor(withAlpha(bg, alpha)); c.drawCircle(x, y, rr, fill);
                line.setStrokeWidth(1.5f * dp); line.setColor(withAlpha(st, alpha)); c.drawCircle(x, y, rr, line);
                txt.setTextAlign(Paint.Align.CENTER); txt.setAlpha(255);
                String ic = rec ? "🎙️" : done ? "✓" : ICON[i];
                txt.setTextSize((done ? 15 : 16) * dp * rr / r); txt.setColor(withAlpha(done ? 0xFFBBF7D0 : 0xFFFFFFFF, alpha));
                c.drawText(ic, x, y - (txt.descent() + txt.ascent()) / 2, txt);
                // label: beside (inner side), first above, last below
                String lb = rec ? "شيل صباعك" : done ? at : SHORT[i];
                txt.setTextSize(10.5f * dp); txt.setColor(withAlpha(0xFFFFFFFF, alpha));
                txt.setShadowLayer(3 * dp, 0, 1 * dp, 0xAA000000);
                if (i == 0) { txt.setTextAlign(Paint.Align.CENTER); c.drawText(lb, x, y - rr - 5 * dp, txt); }
                else if (i == 5) { txt.setTextAlign(Paint.Align.CENTER); c.drawText(lb, x, y + rr + 13 * dp, txt); }
                else {
                    txt.setTextAlign(right ? Paint.Align.RIGHT : Paint.Align.LEFT);
                    c.drawText(lb, x + dir * (rr + 5 * dp), y + 4 * dp, txt);
                }
                txt.clearShadowLayer();
            }
            txt.setTextAlign(Paint.Align.CENTER);
            if (k >= 1) drawStatus(c, fx, fyv);
            if (hold != null) { drawRec(c, fx, fyv); postInvalidateDelayed(60); }
            else if (k >= 1) postInvalidateDelayed(60); // pulse of the next step
        }

        void drawStatus(Canvas c, float fx, float fyv) {
            txt.setTextSize(13 * dp); float w1 = txt.measureText(title);
            txt.setTextSize(11.5f * dp); float w2 = txt.measureText(sub);
            txt.setTextSize(13 * dp); float w3 = cash.isEmpty() ? 0 : txt.measureText(cash);
            float w = Math.max(Math.max(w1, w2), w3) + 24 * dp, h = (cash.isEmpty() ? 52 : 74) * dp;
            float top = fyv + R + r + 26 * dp;
            if (top + h > getHeight() - 24 * dp) top = fyv - R - r - 26 * dp - h;
            float l = right ? getWidth() - 12 * dp - w : 12 * dp;
            box.set(l, top, l + w, top + h);
            fill.setColor(0xC0121624); c.drawRoundRect(box, 14 * dp, 14 * dp, fill);
            txt.setColor(0xFF4ADE80); txt.setTextSize(13 * dp); c.drawText(title, box.centerX(), top + 21 * dp, txt);
            txt.setColor(0xFFFFFFFF); txt.setTextSize(11.5f * dp); c.drawText(sub, box.centerX(), top + 40 * dp, txt);
            if (!cash.isEmpty()) { txt.setColor(0xFFFFB020); txt.setTextSize(13 * dp); c.drawText(cash, box.centerX(), top + 63 * dp, txt); }
        }

        void drawRec(Canvas c, float fx, float fyv) {
            String say = "in".equals(hold) ? "💰 قول دخلت كام ومنين" : "💸 قول خرجت كام وفي إيه";
            long s = (SystemClock.uptimeMillis() - holdAt) / 1000;
            String tm = String.format(java.util.Locale.US, "%02d:%02d", s / 60, s % 60);
            txt.setTextSize(12.5f * dp); float w = Math.max(150 * dp, txt.measureText(say) + 24 * dp), h = 96 * dp;
            float l = right ? fx - R - r - 22 * dp - w : fx + R + r + 22 * dp;
            box.set(l, fyv - h / 2, l + w, fyv + h / 2);
            fill.setColor(0xD9121624); c.drawRoundRect(box, 18 * dp, 18 * dp, fill);
            txt.setColor(0xFFFFFFFF); c.drawText(say, box.centerX(), box.top + 24 * dp, txt);
            txt.setTextSize(22 * dp); c.drawText(tm, box.centerX(), box.top + 56 * dp, txt);
            fill.setColor(0xFFF87171);
            long now = SystemClock.uptimeMillis();
            for (int i = 0; i < 7; i++) {
                float bh = (4 + 16 * (float) Math.abs(Math.sin(now / 160.0 + i * 1.3))) * dp;
                float bx = box.centerX() + (i - 3) * 7 * dp;
                c.drawRoundRect(bx - 2 * dp, box.top + 78 * dp - bh / 2, bx + 2 * dp, box.top + 78 * dp + bh / 2, 2 * dp, 2 * dp, fill);
            }
        }

        static int withAlpha(int color, int alpha) { return (((color >>> 24) * alpha / 255) << 24) | (color & 0xFFFFFF); }

        // ---------- open / close ----------

        void setOpen(boolean o) {
            if (anim != null) anim.cancel();
            if (o) { reload(); open = true; place(); }
            float from = t, to = o ? 720 : 0;
            anim = ValueAnimator.ofFloat(from, to);
            anim.setDuration(o ? 720 : 320);
            anim.setInterpolator(o ? null : new DecelerateInterpolator());
            anim.addUpdateListener(a -> { t = (float) a.getAnimatedValue(); invalidate(); });
            anim.addListener(new android.animation.AnimatorListenerAdapter() {
                boolean cancelled;
                @Override public void onAnimationCancel(android.animation.Animator a) { cancelled = true; }
                @Override public void onAnimationEnd(android.animation.Animator a) {
                    if (!o && !cancelled) { open = false; pressed = -1; place(); }
                }
            });
            anim.start();
            buzz(15);
        }

        int hit(float x, float y) {
            for (int i = 0; i < 6; i++) {
                float dx = x - cx[i], dy = y - cy[i];
                if (dx * dx + dy * dy < (r + 9 * dp) * (r + 9 * dp)) return i;
            }
            return -1;
        }

        @Override public boolean onTouchEvent(MotionEvent e) {
            return open ? touchOpen(e) : touchClosed(e);
        }

        final Runnable longPress = () -> {
            if (dragging || open) return;
            longDone = true; buzz(30);
            openApp.run();
        };

        float startFy;

        boolean touchClosed(MotionEvent e) {
            if (embedded) return touchClosedEmbedded(e);
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    downX = e.getRawX(); downY = e.getRawY(); startX = lp.x; startY = lp.y;
                    dragging = false; longDone = false;
                    breathUntil = SystemClock.uptimeMillis() + 4000; invalidate();
                    postDelayed(longPress, 650);
                    return true;
                case MotionEvent.ACTION_MOVE: {
                    float dx = e.getRawX() - downX, dy = e.getRawY() - downY;
                    if (!dragging && dx * dx + dy * dy > slop * slop * 2) { dragging = true; removeCallbacks(longPress); }
                    if (dragging) {
                        lp.x = (int) (startX + dx); lp.y = (int) (startY + dy);
                        try { getContext().getSystemService(WindowManager.class).updateViewLayout(this, lp); } catch (Throwable ignored) { }
                    }
                    return true;
                }
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    removeCallbacks(longPress);
                    if (dragging) {
                        dragging = false;
                        right = lp.x + lp.width / 2f > W / 2f;
                        fy = lp.y + lp.height / 2f;
                        place();
                        prefs(getContext()).edit().putBoolean("right", right).putFloat("y", fy / H).apply();
                    } else if (!longDone && e.getActionMasked() == MotionEvent.ACTION_UP) setOpen(true);
                    return true;
            }
            return true;
        }

        /** In LockFace: only touches on the circle are ours (the rest = swipe up to unlock); drag = up/down + side. */
        boolean touchClosedEmbedded(MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN: {
                    float dx = e.getX() - fabX(), dy = e.getY() - fabY(), hr = fabR * 1.7f;
                    if (dx * dx + dy * dy > hr * hr) return false;
                    downX = e.getRawX(); downY = e.getRawY(); startFy = fy;
                    dragging = false; longDone = false;
                    breathUntil = SystemClock.uptimeMillis() + 4000; invalidate();
                    postDelayed(longPress, 650);
                    return true;
                }
                case MotionEvent.ACTION_MOVE: {
                    float dx = e.getRawX() - downX, dy = e.getRawY() - downY;
                    if (!dragging && dx * dx + dy * dy > slop * slop * 2) { dragging = true; removeCallbacks(longPress); }
                    if (dragging) { fy = Math.max(minY(), Math.min(maxY(), startFy + dy)); right = e.getRawX() > W / 2f; invalidate(); }
                    return true;
                }
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    removeCallbacks(longPress);
                    if (dragging) {
                        dragging = false; invalidate();
                        prefs(getContext()).edit().putBoolean("right", right).putFloat("y", fy / H).apply();
                    } else if (!longDone && e.getActionMasked() == MotionEvent.ACTION_UP) setOpen(true);
                    return true;
            }
            return true;
        }

        boolean touchOpen(MotionEvent e) {
            float x = e.getX(), y = e.getY();
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN: {
                    if (t < 300) return true;
                    int i = hit(x, y);
                    pressed = i;
                    if (i >= 4) startVoice(i == 4 ? "out" : "in");
                    invalidate();
                    return true;
                }
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL: {
                    int i = pressed; pressed = -1;
                    if (hold != null) {
                        long held = SystemClock.uptimeMillis() - holdAt;
                        stopVoice();
                        if (held < 700) toast("اضغط مطوّل على الدايرة واتكلم 🎙️");
                        postDelayed(() -> setOpen(false), 350);
                        return true;
                    }
                    if (e.getActionMasked() == MotionEvent.ACTION_CANCEL) { invalidate(); return true; }
                    if (i >= 0 && i < 4 && hit(x, y) == i) { if (times.optString(Steps.K[i], "").isEmpty()) step(i); else editTime(i); }
                    else if (i < 0) setOpen(false);
                    invalidate();
                    return true;
                }
            }
            return true;
        }

        void step(int i) {
            Context c = getContext();
            String k = Steps.K[i], err = Steps.check(c, k);
            if (err != null) { toast(err); buzz(30); return; }
            Intent in = new Intent(c, StepService.class).setAction("step." + k).putExtra("k", k);
            try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(in); else c.startService(in); }
            catch (Throwable ex) { // Android said no from here: open the page with ?do=
                c.startActivity(new Intent(c, MainActivity.class).setAction(Intent.ACTION_VIEW)
                        .putExtra("url", "https://ahmedamgod.github.io/mishwari/?do=" + k)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
            }
            try { // show it done right away (StepService confirms with its toast)
                times = new JSONObject(times.toString()).put(k, Steps.hhmm(System.currentTimeMillis()));
                next = i < 3 ? Steps.K[i + 1] : "ride";
            } catch (Exception ignored) { }
            invalidate();
            postDelayed(() -> setOpen(false), 750);
        }

        /** ✓ tapped: fix the time right here (time picker over any app), no need to open the app. */
        void editTime(int i) {
            Context c = getContext();
            String k = Steps.K[i], at = times.optString(k, "00:00");
            setOpen(false); buzz(15);
            android.app.TimePickerDialog d;
            try {
                d = new android.app.TimePickerDialog(c, android.R.style.Theme_DeviceDefault_Dialog_Alert, (v, h, m) -> {
                    JSONObject st = Steps.state(c);
                    long[] abs = Steps.absTimes(st);
                    java.util.Calendar cal = java.util.Calendar.getInstance();
                    cal.setTimeInMillis(abs[i] != 0 ? abs[i] : System.currentTimeMillis());
                    cal.set(java.util.Calendar.HOUR_OF_DAY, h); cal.set(java.util.Calendar.MINUTE, m);
                    cal.set(java.util.Calendar.SECOND, 0); cal.set(java.util.Calendar.MILLISECOND, 0);
                    long t = cal.getTimeInMillis(), old = abs[i];
                    // the nearest day to the old time (12:10 → 00:20 means after midnight)
                    if (old != 0 && t - old > 12 * 3600000L) t -= 86400000L;
                    if (old != 0 && old - t > 12 * 3600000L) t += 86400000L;
                    if (t > System.currentTimeMillis() + 60000) { toast("الوقت ده لسه مجاش ⏰"); return; }
                    for (int j = 0; j < 4; j++) {
                        if (abs[j] == 0 || j == i) continue;
                        if (j < i && t < abs[j]) { toast("لازم يبقى بعد «" + Steps.LBL[j] + "» (" + Steps.hhmm(abs[j]) + ")"); return; }
                        if (j > i && t > abs[j]) { toast("لازم يبقى قبل «" + Steps.LBL[j] + "» (" + Steps.hhmm(abs[j]) + ")"); return; }
                    }
                    Steps.edit(c, k, t);
                    MainActivity.ping();
                    reload(); invalidate();
                    toast("✏️ «" + Steps.LBL[i] + "» بقت " + Steps.hhmm(t));
                }, Integer.parseInt(at.substring(0, 2)), Integer.parseInt(at.substring(3, 5)), true);
                d.setTitle("✏️ عدّل وقت «" + Steps.LBL[i] + "»");
                if (!embedded && d.getWindow() != null)
                    d.getWindow().setType(Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE);
                d.show();
            } catch (Throwable ex) { toast("مش قادر أفتح الساعة من هنا، عدّلها من السجل"); }
        }

        void startVoice(String kind) {
            hold = kind; holdAt = SystemClock.uptimeMillis();
            Intent i = new Intent(getContext(), VoiceService.class).setAction("voice." + kind).putExtra("kind", kind).putExtra("auto", false);
            try { if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i); else getContext().startService(i); }
            catch (Throwable e) { hold = null; toast("مش قادر يفتح المايك من هنا، افتح مشواري"); }
        }

        void stopVoice() {
            if (hold == null) return;
            hold = null;
            Intent i = new Intent(getContext(), VoiceService.class).setAction("stop");
            try { if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i); else getContext().startService(i); } catch (Throwable ignored) { }
        }

        void toast(String m) { Toast.makeText(getContext().getApplicationContext(), m, Toast.LENGTH_SHORT).show(); }

        void buzz(int ms) {
            try {
                Vibrator v = getContext().getSystemService(Vibrator.class);
                if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE)); else v.vibrate(ms);
            } catch (Throwable ignored) { }
        }
    }
}
