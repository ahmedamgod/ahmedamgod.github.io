package io.github.ahmedamgod.touchlock;

import io.github.ahmedamgod.shared.Gate;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.widget.ImageView;
import android.widget.Toast;

/**
 * Draws (1) a small floating lock button and (2), while locked, a transparent
 * full-screen layer that swallows every touch. Accessibility overlays need no
 * "draw over other apps" permission, and the same service receives the volume keys.
 */
public class TouchLockService extends AccessibilityService {

    static final String PREFS = "touchlock";
    static final String KEY_BUBBLE = "bubble";
    static final String KEY_VOLUME = "volume";
    private static final String KEY_X = "x", KEY_Y = "y";
    private static final long UNLOCK_HOLD_MS = 800;

    private static TouchLockService instance;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private SharedPreferences prefs;
    private View blocker;
    private ImageView bubble;
    private WindowManager.LayoutParams bubbleLp;
    private boolean locked;

    // volume-key combo state
    private boolean upHeld, downHeld, comboActive;
    private final boolean[] passedDown = new boolean[2]; // [0]=up, [1]=down

    static boolean isRunning() { return instance != null; }

    /** Called by the settings screen after a switch changes. */
    static void refresh() { if (instance != null) instance.applyPrefs(); }

    @Override
    protected void onServiceConnected() {
        if (Gate.guard(this)) return; // stopped from gate.json
        instance = this;
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        applyPrefs();
    }

    @Override public void onAccessibilityEvent(AccessibilityEvent event) { }
    @Override public void onInterrupt() { }

    @Override
    public void onDestroy() {
        setLocked(false, false);
        removeBubble();
        instance = null;
        super.onDestroy();
    }

    private void applyPrefs() {
        if (prefs.getBoolean(KEY_BUBBLE, true)) showBubble(); else removeBubble();
    }

    // ---------------------------------------------------------------- lock

    private void toggle() { setLocked(!locked, true); }

    private void setLocked(boolean lock, boolean feedback) {
        if (lock == locked) return;
        locked = lock;
        if (lock) {
            blocker = new View(this);
            blocker.setBackgroundColor(0x01000000); // practically invisible
            blocker.setOnTouchListener((v, e) -> {
                if (e.getActionMasked() == MotionEvent.ACTION_DOWN) pulseBubble();
                return true; // swallow every touch
            });
            WindowManager.LayoutParams lp = overlayParams(
                    WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                            | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                            | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                            | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            wm.addView(blocker, lp);
            // keep the bubble above the blocker so it can still unlock
            if (bubble != null) { wm.removeView(bubble); wm.addView(bubble, bubbleLp); }
        } else if (blocker != null) {
            wm.removeView(blocker);
            blocker = null;
        }
        updateBubbleLook();
        if (feedback) {
            vibrate(lock ? 60 : 30);
            Toast.makeText(this, lock ? "🔒 تم قفل اللمس" : "🔓 تم فتح اللمس", Toast.LENGTH_SHORT).show();
        }
    }

    // ---------------------------------------------------------------- bubble

    private void showBubble() {
        if (bubble != null) return;
        int size = dp(52);
        bubble = new ImageView(this);
        bubble.setPadding(dp(13), dp(13), dp(13), dp(13));
        bubbleLp = overlayParams(size, size,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN);
        bubbleLp.gravity = Gravity.TOP | Gravity.START;
        bubbleLp.x = prefs.getInt(KEY_X, dp(8));
        bubbleLp.y = prefs.getInt(KEY_Y, dp(200));
        bubble.setOnTouchListener(new BubbleTouch());
        updateBubbleLook();
        wm.addView(bubble, bubbleLp);
    }

    private void removeBubble() {
        if (bubble == null) return;
        wm.removeView(bubble);
        bubble = null;
    }

    private void updateBubbleLook() {
        if (bubble == null) return;
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        bg.setColor(locked ? 0xFFC62828 : 0xFF1565C0);
        bg.setStroke(dp(2), 0xFFFFFFFF);
        bubble.setBackground(bg);
        bubble.setImageResource(locked ? R.drawable.ic_lock : R.drawable.ic_lock_open);
        bubble.setAlpha(locked ? 0.45f : 0.85f);
        bubble.setScaleX(1f);
        bubble.setScaleY(1f);
    }

    /** A touch on the locked screen briefly lights the bubble to show where to unlock. */
    private void pulseBubble() {
        if (bubble == null) return;
        bubble.animate().cancel();
        bubble.setAlpha(1f);
        bubble.animate().alpha(0.45f).setStartDelay(600).setDuration(400).start();
    }

    private class BubbleTouch implements View.OnTouchListener {
        private float startRawX, startRawY;
        private int startX, startY;
        private boolean dragging, longFired;
        private final Runnable unlockHold = () -> {
            longFired = true;
            setLocked(false, true);
        };

        @Override
        public boolean onTouch(View v, MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    startRawX = e.getRawX(); startRawY = e.getRawY();
                    startX = bubbleLp.x; startY = bubbleLp.y;
                    dragging = false; longFired = false;
                    v.animate().cancel();
                    v.setAlpha(1f);
                    if (locked) {
                        v.animate().scaleX(1.3f).scaleY(1.3f).setDuration(UNLOCK_HOLD_MS).start();
                        handler.postDelayed(unlockHold, UNLOCK_HOLD_MS);
                    }
                    return true;
                case MotionEvent.ACTION_MOVE:
                    float dx = e.getRawX() - startRawX, dy = e.getRawY() - startRawY;
                    if (!dragging && Math.hypot(dx, dy) > dp(10)) {
                        dragging = true;
                        handler.removeCallbacks(unlockHold);
                        v.animate().cancel();
                        v.setScaleX(1f); v.setScaleY(1f);
                    }
                    if (dragging) {
                        bubbleLp.x = startX + (int) dx;
                        bubbleLp.y = startY + (int) dy;
                        wm.updateViewLayout(v, bubbleLp);
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    handler.removeCallbacks(unlockHold);
                    if (dragging) {
                        prefs.edit().putInt(KEY_X, bubbleLp.x).putInt(KEY_Y, bubbleLp.y).apply();
                    } else if (!longFired && e.getActionMasked() == MotionEvent.ACTION_UP) {
                        if (locked) {
                            Toast.makeText(TouchLockService.this,
                                    "اضغط مطولاً على القفل عشان تفتح", Toast.LENGTH_SHORT).show();
                        } else {
                            setLocked(true, true);
                        }
                    }
                    updateBubbleLook();
                    return true;
            }
            return false;
        }
    }

    // ---------------------------------------------------------------- volume keys

    /**
     * Volume Up + Volume Down pressed together toggles the lock.
     * While locked, single volume presses are blocked too.
     */
    @Override
    protected boolean onKeyEvent(KeyEvent e) {
        int code = e.getKeyCode();
        if (code != KeyEvent.KEYCODE_VOLUME_UP && code != KeyEvent.KEYCODE_VOLUME_DOWN) return false;
        if (!prefs.getBoolean(KEY_VOLUME, true)) return false;

        int idx = code == KeyEvent.KEYCODE_VOLUME_UP ? 0 : 1;
        boolean down = e.getAction() == KeyEvent.ACTION_DOWN;
        if (idx == 0) upHeld = down; else downHeld = down;

        if (down) {
            if (e.getRepeatCount() == 0 && upHeld && downHeld && !comboActive) {
                comboActive = true;
                toggle();
                return true;
            }
            if (comboActive || locked) return true;
            passedDown[idx] = true;
            return false; // normal volume change
        }

        // key up: whatever DOWN reached the system must get its UP too
        boolean passUp = passedDown[idx];
        passedDown[idx] = false;
        if (!upHeld && !downHeld) comboActive = false;
        return !passUp;
    }

    // ---------------------------------------------------------------- helpers

    private WindowManager.LayoutParams overlayParams(int w, int h, int flags) {
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                w, h, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, flags, PixelFormat.TRANSLUCENT);
        if (Build.VERSION.SDK_INT >= 28) {
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        return lp;
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    @SuppressWarnings("deprecation")
    private void vibrate(long ms) {
        Vibrator vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vib == null || !vib.hasVibrator()) return;
        if (Build.VERSION.SDK_INT >= 26) vib.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
        else vib.vibrate(ms);
    }
}
