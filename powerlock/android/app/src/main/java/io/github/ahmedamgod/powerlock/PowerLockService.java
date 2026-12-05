package io.github.ahmedamgod.powerlock;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.security.MessageDigest;
import java.util.List;
import java.util.Locale;

/**
 * Watches for the system power menu (Power off / Restart). When it opens, closes it at once
 * and shows a PIN pad on top of everything (lock screen included). The right PIN reopens the
 * power menu and leaves it alone for a short while, so the owner can turn the phone off.
 */
public class PowerLockService extends AccessibilityService {

    static final String PREFS = "powerlock";
    static final String KEY_PIN = "pinHash";
    static final String KEY_ON = "on";
    private static final long GRACE_MS = 60_000;     // after the right PIN, menu is allowed for 1 minute
    private static final long PIN_TIMEOUT_MS = 45_000;

    private static final String[] OFF_WORDS = {
            "power off", "turn off", "shut down", "shutdown", "switch off",
            "إيقاف التشغيل", "ايقاف التشغيل", "إيقاف تشغيل", "ايقاف تشغيل", "إطفاء", "اطفاء", "قفل الجهاز"};
    private static final String[] RESTART_WORDS = {
            "restart", "reboot", "إعادة التشغيل", "اعادة التشغيل", "إعادة تشغيل", "اعادة تشغيل"};
    private static final String[] CLASS_WORDS = {"globalaction", "powermenu", "poweroff", "shutdown", "powerdialog"};

    private static PowerLockService instance;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private SharedPreferences prefs;
    private long allowUntil;
    private View pinView;
    private TextView pinDots, pinMsg;
    private final StringBuilder entered = new StringBuilder();
    private int wrong;
    private long lockedOutUntil;

    static boolean isRunning() { return instance != null; }

    /** Settings screen: owner just changed the PIN or switch, let them use the menu freely for a moment. */
    static void allowBriefly() { if (instance != null) instance.allowUntil = SystemClock.elapsedRealtime() + GRACE_MS; }

    static String hash(String pin) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(("powerlock:" + pin).getBytes("UTF-8"));
            StringBuilder sb = new StringBuilder();
            for (byte x : d) sb.append(String.format(Locale.US, "%02x", x));
            return sb.toString();
        } catch (Exception e) { return pin; }
    }

    @Override
    protected void onServiceConnected() {
        instance = this;
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    @Override public void onInterrupt() { }

    @Override
    public void onDestroy() {
        hidePin();
        instance = null;
        super.onDestroy();
    }

    private boolean armed() {
        return prefs != null && prefs.getBoolean(KEY_ON, true) && prefs.getString(KEY_PIN, null) != null
                && SystemClock.elapsedRealtime() > allowUntil;
    }

    // ---------------------------------------------------------------- detection

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        if (!armed()) return;
        CharSequence pkg = e.getPackageName();
        if (pkg != null && getPackageName().contentEquals(pkg)) return;

        boolean hit = false;
        if (e.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            if (classLooksLikePowerMenu(e.getClassName()) && systemPackage(pkg)) hit = true;
            else if (systemPackage(pkg)) {
                StringBuilder sb = new StringBuilder();
                for (CharSequence t : e.getText()) sb.append(' ').append(t);
                AccessibilityNodeInfo src = e.getSource();
                if (src != null) collect(src, sb, 0, new int[]{0});
                hit = hasPowerWords(sb) || powerMenuOnScreen();
            }
        } else if (e.getEventType() == AccessibilityEvent.TYPE_WINDOWS_CHANGED) {
            hit = powerMenuOnScreen();
        }
        if (hit) block();
    }

    private static boolean systemPackage(CharSequence pkg) {
        if (pkg == null) return true;
        String p = pkg.toString().toLowerCase(Locale.US);
        return p.equals("android") || p.contains("systemui") || p.contains("globalaction")
                || p.contains("powermenu") || p.contains("shutdown") || p.startsWith("com.android.internal");
    }

    private static boolean classLooksLikePowerMenu(CharSequence cls) {
        if (cls == null) return false;
        String c = cls.toString().toLowerCase(Locale.US);
        for (String w : CLASS_WORDS) if (c.contains(w)) return true;
        return false;
    }

    /** The power menu always offers both "power off" and "restart". */
    private static boolean hasPowerWords(CharSequence all) {
        String s = all.toString().toLowerCase(Locale.ROOT);
        boolean off = false, re = false;
        for (String w : OFF_WORDS) if (s.contains(w)) { off = true; break; }
        for (String w : RESTART_WORDS) if (s.contains(w)) { re = true; break; }
        return off && re;
    }

    private boolean powerMenuOnScreen() {
        List<AccessibilityWindowInfo> windows;
        try { windows = getWindows(); } catch (Exception ex) { return false; }
        for (AccessibilityWindowInfo w : windows) {
            int type = w.getType();
            if (type == AccessibilityWindowInfo.TYPE_INPUT_METHOD
                    || type == AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY) continue;
            AccessibilityNodeInfo root = w.getRoot();
            if (root == null) continue;
            CharSequence pkg = root.getPackageName();
            if (!systemPackage(pkg)) continue;
            if (classLooksLikePowerMenu(root.getClassName())) return true;
            StringBuilder sb = new StringBuilder();
            collect(root, sb, 0, new int[]{0});
            if (hasPowerWords(sb)) return true;
        }
        return false;
    }

    private static void collect(AccessibilityNodeInfo n, StringBuilder sb, int depth, int[] count) {
        if (n == null || depth > 25 || count[0]++ > 400) return;
        if (n.getText() != null) sb.append(' ').append(n.getText());
        if (n.getContentDescription() != null) sb.append(' ').append(n.getContentDescription());
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo c = n.getChild(i);
            if (c != null) collect(c, sb, depth + 1, count);
        }
    }

    // ---------------------------------------------------------------- blocking

    @SuppressWarnings("deprecation")
    private void block() {
        closeMenu();
        // Check again a few times: some phones need more than one "back" to close it.
        for (int i = 1; i <= 4; i++) {
            handler.postDelayed(() -> { if (armed() && powerMenuOnScreen()) closeMenu(); }, i * 200L);
        }
        showPin();
    }

    @SuppressWarnings("deprecation")
    private void closeMenu() {
        performGlobalAction(GLOBAL_ACTION_BACK);
        if (Build.VERSION.SDK_INT < 31) {
            try { sendBroadcast(new Intent(Intent.ACTION_CLOSE_SYSTEM_DIALOGS)); } catch (Exception ignored) { }
        }
    }

    // ---------------------------------------------------------------- PIN pad

    private void showPin() {
        if (pinView != null) { resetPinTimeout(); return; }
        entered.setLength(0);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        col.setBackgroundColor(0xF2101418);
        col.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        int p = dp(24);
        col.setPadding(p, p, p, p);

        TextView icon = label("⏻", 54, 0xFFEF5350);
        col.addView(icon);
        TextView title = label("التليفون محمي\nاكتب الرقم السري عشان تقفله أو تعيد تشغيله", 18, 0xFFFFFFFF);
        title.setPadding(0, dp(8), 0, dp(16));
        col.addView(title);

        pinDots = label("", 30, 0xFFFFFFFF);
        pinDots.setLetterSpacing(0.3f);
        pinDots.setMinHeight(dp(44));
        col.addView(pinDots);
        pinMsg = label("", 15, 0xFFEF9A9A);
        pinMsg.setMinHeight(dp(28));
        col.addView(pinMsg);

        String[][] keys = {{"1", "2", "3"}, {"4", "5", "6"}, {"7", "8", "9"}, {"⌫", "0", "✓"}};
        for (String[] row : keys) {
            LinearLayout r = new LinearLayout(this);
            r.setGravity(Gravity.CENTER);
            for (String k : row) r.addView(key(k));
            col.addView(r);
        }

        Button cancel = new Button(this);
        cancel.setText("إلغاء");
        cancel.setTextSize(17);
        cancel.setTextColor(0xFFB0BEC5);
        cancel.setBackgroundColor(0x00000000);
        cancel.setOnClickListener(v -> hidePin());
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        clp.topMargin = dp(16);
        col.addView(cancel, clp);

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE      // "back" must not close it
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.CENTER;
        try {
            wm.addView(col, lp);
            pinView = col;
            updateDots();
            resetPinTimeout();
        } catch (Exception ignored) { pinView = null; }
    }

    private final Runnable pinTimeout = this::hidePin;

    private void resetPinTimeout() {
        handler.removeCallbacks(pinTimeout);
        handler.postDelayed(pinTimeout, PIN_TIMEOUT_MS);
    }

    private void hidePin() {
        handler.removeCallbacks(pinTimeout);
        if (pinView != null) {
            try { wm.removeView(pinView); } catch (Exception ignored) { }
            pinView = null;
        }
        entered.setLength(0);
    }

    private Button key(String k) {
        Button b = new Button(this);
        b.setText(k);
        b.setTextSize(26);
        b.setTextColor(0xFFFFFFFF);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        bg.setColor(k.equals("✓") ? 0xFF2E7D32 : 0x33FFFFFF);
        b.setBackground(bg);
        int s = dp(76);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(s, s);
        lp.setMargins(dp(10), dp(8), dp(10), dp(8));
        b.setLayoutParams(lp);
        b.setOnClickListener(v -> onKey(k));
        return b;
    }

    private void onKey(String k) {
        resetPinTimeout();
        if (k.equals("⌫")) {
            if (entered.length() > 0) entered.setLength(entered.length() - 1);
        } else if (k.equals("✓")) {
            checkPin();
            return;
        } else if (entered.length() < 12) {
            entered.append(k);
            pinMsg.setText("");
        }
        updateDots();
    }

    private void checkPin() {
        long now = SystemClock.elapsedRealtime();
        if (now < lockedOutUntil) {
            pinMsg.setText("استنى " + ((lockedOutUntil - now) / 1000 + 1) + " ثانية وجرّب تاني");
            return;
        }
        String saved = prefs.getString(KEY_PIN, null);
        if (saved != null && saved.equals(hash(entered.toString()))) {
            wrong = 0;
            hidePin();
            allowUntil = SystemClock.elapsedRealtime() + GRACE_MS;
            handler.postDelayed(() -> performGlobalAction(GLOBAL_ACTION_POWER_DIALOG), 250);
        } else {
            wrong++;
            entered.setLength(0);
            updateDots();
            vibrate();
            if (wrong % 5 == 0) {
                lockedOutUntil = now + 30_000;
                pinMsg.setText("❌ غلط كتير — استنى ٣٠ ثانية");
            } else {
                pinMsg.setText("❌ الرقم السري غلط");
            }
        }
    }

    private void updateDots() {
        if (pinDots == null) return;
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < entered.length(); i++) sb.append('●');
        pinDots.setText(sb.length() == 0 ? "– – – –" : sb.toString());
    }

    @SuppressWarnings("deprecation")
    private void vibrate() {
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null) return;
        if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(250, VibrationEffect.DEFAULT_AMPLITUDE));
        else v.vibrate(250);
    }

    private TextView label(String s, int sp, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        return t;
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
