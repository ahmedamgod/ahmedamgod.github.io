package io.github.ahmedamgod.mishwari;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * The side bubble on the LOCK screen (overlays can't show there). Opened by Bubble when the screen turns on while locked
 * (prefs bubble.lock). Android hides its own lock screen under this one, so it draws the clock + date + where you are
 * in the day, the same Face (Bubble.Face, embedded) on the edge, and "swipe up to open" → requestDismissKeyguard.
 * Closes itself when the phone is unlocked (USER_PRESENT). Xiaomi: needs "Show on Lock screen" + "Display pop-up windows
 * while running in the background" (Other permissions).
 */
public class LockFace extends Activity {
    private static java.lang.ref.WeakReference<LockFace> live = new java.lang.ref.WeakReference<>(null);
    private Bubble.Face face;
    private TextView clock, date, day, status;
    private BroadcastReceiver rx;
    private float downY = -1;

    /** Screen turned on: show it if the phone is locked. */
    static void show(Context c) {
        KeyguardManager km = c.getSystemService(KeyguardManager.class);
        if (km == null || !km.isKeyguardLocked()) return;
        try {
            c.startActivity(new Intent(c, LockFace.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION));
        } catch (Throwable ignored) { }
    }

    static void refresh() {
        LockFace a = live.get();
        if (a != null) a.runOnUiThread(a::tick);
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) setShowWhenLocked(true);
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
        Window w = getWindow();
        w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        if (Build.VERSION.SDK_INT >= 28) w.getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        float dp = getResources().getDisplayMetrics().density;

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0x40000000);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        clock = big(78, "sans-serif-light");
        LinearLayout row = new LinearLayout(this);
        row.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        date = big(58, "sans-serif-light");
        day = big(20, "sans-serif");
        day.setAlpha(0.8f);
        day.setPadding((int) (6 * dp), (int) (10 * dp), 0, 0);
        row.addView(date); row.addView(day);
        col.addView(clock); col.addView(row);
        status = new TextView(this);
        status.setTextColor(0xFFFFFFFF); status.setTextSize(14); status.setTypeface(Typeface.DEFAULT_BOLD);
        status.setPadding((int) (12 * dp), (int) (7 * dp), (int) (12 * dp), (int) (7 * dp));
        GradientDrawable sb = new GradientDrawable(); sb.setColor(0x66121624); sb.setCornerRadius(14 * dp);
        status.setBackground(sb);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(-2, -2); slp.topMargin = (int) (14 * dp);
        col.addView(status, slp);
        FrameLayout.LayoutParams clp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.LEFT);
        clp.leftMargin = (int) (28 * dp); clp.topMargin = (int) (110 * dp);
        root.addView(col, clp);

        TextView hint = new TextView(this);
        hint.setText("︿\nاسحب لفوق عشان تفتح");
        hint.setGravity(Gravity.CENTER); hint.setTextColor(0xCCFFFFFF); hint.setTextSize(13);
        FrameLayout.LayoutParams hlp = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        hlp.bottomMargin = (int) (60 * dp);
        root.addView(hint, hlp);

        face = new Bubble.Face(this, true);
        face.openApp = () -> unlock(true);
        root.addView(face, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        rx = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) {
                if (Intent.ACTION_USER_PRESENT.equals(i.getAction())) finish(); else tick();
            }
        };
        IntentFilter f = new IntentFilter(Intent.ACTION_USER_PRESENT);
        f.addAction(Intent.ACTION_TIME_TICK); f.addAction(Intent.ACTION_TIME_CHANGED); f.addAction(Intent.ACTION_TIMEZONE_CHANGED);
        registerReceiver(rx, f);
        live = new java.lang.ref.WeakReference<>(this);
    }

    private TextView big(int sp, String family) {
        TextView t = new TextView(this);
        t.setTextColor(0xFFFFFFFF); t.setTextSize(sp); t.setIncludeFontPadding(false);
        t.setTypeface(Typeface.create(family, Typeface.NORMAL));
        t.setShadowLayer(8, 0, 2, 0x55000000);
        return t;
    }

    void tick() {
        Date now = new Date();
        clock.setText(new SimpleDateFormat(android.text.format.DateFormat.is24HourFormat(this) ? "HH:mm" : "h:mm", Locale.US).format(now));
        date.setText(new SimpleDateFormat("dd/MM", Locale.US).format(now));
        day.setText(new SimpleDateFormat("EEE", Locale.US).format(now).toUpperCase(Locale.US));
        if (face != null) {
            face.reload();
            status.setText(face.title + "  •  " + face.sub + (face.cash.isEmpty() ? "" : "\n" + face.cash));
        }
    }

    @Override protected void onResume() {
        super.onResume();
        KeyguardManager km = getSystemService(KeyguardManager.class);
        if (km != null && !km.isKeyguardLocked()) { finish(); return; }
        live = new java.lang.ref.WeakReference<>(this);
        tick();
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); tick(); }

    /** Swipe up anywhere that isn't the bubble = unlock (fingerprint / PIN screen of the phone). */
    @Override public boolean onTouchEvent(MotionEvent e) {
        float dp = getResources().getDisplayMetrics().density;
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN: downY = e.getRawY(); return true;
            case MotionEvent.ACTION_UP:
                if (downY >= 0 && downY - e.getRawY() > 90 * dp) unlock(false);
                downY = -1;
                return true;
        }
        return true;
    }

    private void unlock(boolean thenApp) {
        KeyguardManager km = getSystemService(KeyguardManager.class);
        Runnable after = () -> {
            if (thenApp) startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
            finish();
        };
        if (Build.VERSION.SDK_INT >= 26 && km != null && km.isKeyguardLocked()) {
            km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override public void onDismissSucceeded() { after.run(); }
            });
        } else after.run();
    }

    @Override public void onBackPressed() { finish(); }

    @Override protected void onDestroy() {
        if (face != null) face.stopVoice();
        try { unregisterReceiver(rx); } catch (Throwable ignored) { }
        if (live.get() == this) live = new java.lang.ref.WeakReference<>(null);
        super.onDestroy();
    }
}
