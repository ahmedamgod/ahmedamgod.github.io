package io.github.ahmedamgod.powerlock;

import io.github.ahmedamgod.shared.Gate;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.KeyEvent;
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
    static final String KEY_PHOTO = "photo";
    static final String KEY_LOC = "location";   // send the phone's location to Telegram   // take intruder photos when the PIN pad appears
    private static final long GRACE_MS = 30_000;     // right PIN: menu allowed ONCE (until it closes), at most 30 s
    private static final long PIN_TIMEOUT_MS = 45_000;

    // Compared after norm(): lower case, Arabic alef/taa-marbuta/yaa forms unified, marks removed.
    private static final String[] OFF_WORDS = {
            "power off", "poweroff", "turn off", "shut down", "shutdown", "switch off", "power down",
            "ايقاف", "اطفاء", "غلق الجهاز", "قفل الجهاز"};
    private static final String[] RESTART_WORDS = {
            "restart", "reboot", "اعاده التشغيل", "اعاده تشغيل", "اعاده البدء", "اعاده بدء"};
    private static final String[] CLASS_WORDS = {"globalaction", "powermenu", "poweroff", "shutdown", "powerdialog", "powerkey"};

    /** Last events seen from system apps, shown in the app's diagnostics screen. */
    private static final java.util.ArrayDeque<String> LOG = new java.util.ArrayDeque<>();

    private static java.io.File logFile;

    /** The log is also kept in a file, so it survives the phone killing the app. */
    static synchronized String logText(Context c) {
        if (LOG.isEmpty()) loadLog(c);
        StringBuilder sb = new StringBuilder();
        for (String l : LOG) sb.append(l).append('\n');
        return sb.toString();
    }

    private static synchronized void loadLog(Context c) {
        if (logFile == null) logFile = new java.io.File(c.getFilesDir(), "log.txt");
        if (!LOG.isEmpty() || !logFile.exists()) return;
        try (java.io.BufferedReader r = new java.io.BufferedReader(new java.io.InputStreamReader(
                new java.io.FileInputStream(logFile), "UTF-8"))) {
            String l;
            while ((l = r.readLine()) != null) { LOG.addLast(l); while (LOG.size() > 120) LOG.removeFirst(); }
        } catch (Exception ignored) { }
        if (logFile.length() > 64 * 1024) {      // keep the file small: rewrite it with the last lines only
            try (java.io.OutputStreamWriter w = new java.io.OutputStreamWriter(new java.io.FileOutputStream(logFile), "UTF-8")) {
                for (String l : LOG) w.write(l + "\n");
            } catch (Exception ignored) { }
        }
    }

    private static String lastLine = "";

    private static synchronized void log(String line) {
        line = line.replace('\n', ' ');
        if (line.equals(lastLine)) return;      // same thing again: no need to write it twice
        lastLine = line;
        String t = new java.text.SimpleDateFormat("dd/MM HH:mm:ss", Locale.US).format(new java.util.Date());
        String full = t + " " + line;
        LOG.addLast(full);
        while (LOG.size() > 120) LOG.removeFirst();
        if (logFile == null) return;
        try (java.io.OutputStreamWriter w = new java.io.OutputStreamWriter(new java.io.FileOutputStream(logFile, true), "UTF-8")) {
            w.write(full + "\n");
        } catch (Exception ignored) { }
    }

    static void logStatic(String line) { log(line); }

    // ---- intruder photos of one PIN-pad session; deleted if the owner types the right PIN
    private static long ownerSession = -1;
    private static final java.util.ArrayList<android.net.Uri> shots = new java.util.ArrayList<>();
    private static long shotsSession;

    static synchronized boolean isOwnerSession(long session) { return session == ownerSession; }

    static synchronized void addShot(long session, android.net.Uri uri, Context c) {
        if (session == ownerSession) {          // owner already confirmed: drop it straight away
            try { c.getContentResolver().delete(uri, null, null); } catch (Exception ignored) { }
            return;
        }
        if (session != shotsSession) { shots.clear(); shotsSession = session; }
        shots.add(uri);
    }

    private static synchronized void ownerConfirmed(long session, Context c) {
        ownerSession = session;
        TelegramSender.ownerConfirmed(c, session);
        Tracker.ownerConfirmed(session);
        if (session != shotsSession) return;
        int n = 0;
        for (android.net.Uri u : shots) {
            try { n += c.getContentResolver().delete(u, null, null); } catch (Exception ignored) { }
        }
        shots.clear();
        if (n > 0) log("🗑️ اتمسحت " + n + " صورة (انت صاحب التليفون)");
    }

    private long pinSession;
    private long lastCapture;

    private void startCapture() {
        if (!prefs.getBoolean(KEY_PHOTO, false)) return;
        if (checkSelfPermission(android.Manifest.permission.CAMERA) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            log("📸 التصوير مفعّل بس مفيش إذن كاميرا");
            return;
        }
        long now = SystemClock.elapsedRealtime();
        // The camera screen stays open for the whole PIN pad; only (re)start it if it isn't running.
        if (CaptureActivity.running && now - CaptureActivity.alive < 5_000) return;
        if (now - lastCapture < 2_500) return;
        lastCapture = now;
        try {
            startActivity(new Intent(this, CaptureActivity.class)
                    .putExtra(CaptureActivity.EXTRA_SESSION, pinSession)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION
                            | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS));
        } catch (Exception e) {
            log("📸 مقدرتش أفتح الكاميرا: " + e.getClass().getSimpleName());
        }
    }

    /** True while the PIN pad is on screen: the camera screen keeps shooting until it goes. */
    static volatile boolean pinShowing;
    static volatile long currentSession;

    /** Watchdog: if the camera screen got closed while the PIN pad is still up, open it again. */
    private final Runnable captureLoop = new Runnable() {
        @Override public void run() {
            if (pinView == null) return;
            startCapture();
            handler.postDelayed(this, 3_000);
        }
    };

    // ---- location: last known one at once, then a fresh fix (quick one first, then an accurate GPS one)

    private android.location.LocationListener locListener;

    private boolean hasLocPermission() {
        return checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    @SuppressWarnings("MissingPermission")
    private void sendLocation(long session) {
        if (!prefs.getBoolean(KEY_LOC, false) || !TelegramSender.linked(this)) return;
        if (!hasLocPermission()) { log("📍 مفيش إذن لوكيشن"); return; }
        android.location.LocationManager lm = getSystemService(android.location.LocationManager.class);
        if (lm == null) return;
        boolean on = Build.VERSION.SDK_INT < 28 || lm.isLocationEnabled();
        if (!on) {
            log("📍 اللوكيشن مقفول في التليفون");
            TelegramSender.enqueueText(this, session, "📍 اللوكيشن (GPS) مقفول في التليفون — هبعت آخر مكان معروف لو موجود");
        }
        try {
            android.location.Location best = null;
            for (String p : lm.getAllProviders()) {
                android.location.Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            }
            if (best != null) TelegramSender.enqueueLocation(this, session, best, "آخر مكان معروف للتليفون");
        } catch (Exception e) { log("📍 " + e.getClass().getSimpleName()); }
        if (!on) return;

        if (locListener != null) try { lm.removeUpdates(locListener); } catch (Exception ignored) { }
        final boolean[] sentQuick = {false};
        final android.location.Location[] bestFix = {null};
        android.location.LocationListener ll = new android.location.LocationListener() {
            @Override public void onLocationChanged(android.location.Location l) {
                if (isOwnerSession(session)) { stopLocation(lm, this); return; }   // it was the owner
                if (bestFix[0] == null || l.getAccuracy() < bestFix[0].getAccuracy()) bestFix[0] = l;
                if (l.getAccuracy() <= 30) {                     // accurate enough: send and stop
                    TelegramSender.enqueueLocation(PowerLockService.this, session, l, "مكان التليفون دلوقتي (دقيق)");
                    log("📍 اتبعت مكان دقيق (±" + Math.round(l.getAccuracy()) + " م)");
                    stopLocation(lm, this);
                } else if (!sentQuick[0]) {
                    sentQuick[0] = true;
                    TelegramSender.enqueueLocation(PowerLockService.this, session, l, "مكان التليفون دلوقتي (تقريبي)");
                    log("📍 اتبعت مكان تقريبي (±" + Math.round(l.getAccuracy()) + " م)");
                }
            }
            @Override public void onProviderEnabled(String p) { }
            @Override public void onProviderDisabled(String p) { }
            @Override public void onStatusChanged(String p, int status, Bundle extras) { }
        };
        locListener = ll;
        try {
            for (String p : new String[]{android.location.LocationManager.NETWORK_PROVIDER, android.location.LocationManager.GPS_PROVIDER}) {
                if (lm.isProviderEnabled(p)) lm.requestLocationUpdates(p, 1000, 0, ll, Looper.getMainLooper());
            }
        } catch (Exception e) { log("📍 " + e.getClass().getSimpleName()); }
        // Give GPS up to 2 minutes; then send the best fix we got (if better than the quick one) and stop.
        handler.postDelayed(() -> {
            if (locListener != ll) return;
            if (isOwnerSession(session)) { stopLocation(lm, ll); return; }
            android.location.Location b = bestFix[0];
            if (b != null && b.getAccuracy() > 30)
                TelegramSender.enqueueLocation(this, session, b, "أحسن مكان قدرت أحدده");
            stopLocation(lm, ll);
        }, 120_000);
    }

    private void stopLocation(android.location.LocationManager lm, android.location.LocationListener ll) {
        try { lm.removeUpdates(ll); } catch (Exception ignored) { }
        if (locListener == ll) locListener = null;
    }

    private static PowerLockService instance;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private SharedPreferences prefs;
    private long allowUntil;
    private boolean graceMenuSeen;   // the allowed menu has opened; when it closes, protection is back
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
        if (Gate.guard(this)) return; // stopped from gate.json
        instance = this;
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        loadLog(this);
        log("▶️ الخدمة اشتغلت");
        TelegramSender.kick(this);                 // send anything left from before (e.g. no internet then)
        keepAlive();
    }

    /**
     * A permanent notification makes the protection a "foreground" service: HyperOS's cleaners and
     * "Clear all" leave such apps alone far more often than plain background ones.
     */
    static void keepAliveNow() { if (instance != null) instance.keepAlive(); }

    private boolean foreground;

    private void keepAlive() {
        if (foreground) return;
        try {
            android.app.NotificationManager nm = getSystemService(android.app.NotificationManager.class);
            android.app.Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) {
                android.app.NotificationChannel ch = new android.app.NotificationChannel(
                        "guard", "الحماية شغالة", android.app.NotificationManager.IMPORTANCE_LOW);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
                b = new android.app.Notification.Builder(this, "guard");
            } else {
                b = new android.app.Notification.Builder(this);
            }
            android.app.PendingIntent open = android.app.PendingIntent.getActivity(this, 0,
                    new Intent(this, MainActivity.class), android.app.PendingIntent.FLAG_IMMUTABLE);
            android.app.Notification n = b.setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle("🛡️ أمان شغال")
                    .setContentText("التليفون مش هيتقفل ولا يعيد تشغيل غير بالرقم السري")
                    .setOngoing(true)
                    .setContentIntent(open)
                    .build();
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(1, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(1, n);
            }
            foreground = true;
            log("📌 إشعار الحماية الدائم شغال");
        } catch (Throwable t) {
            log("⚠️ مقدرتش أشغّل الإشعار الدائم: " + t.getClass().getSimpleName());
        }
    }

    /**
     * Volume keys reach accessibility services (the power key does not). On this phone the power
     * menu is opened with power + volume up, so after any volume press look hard for the menu.
     */
    @Override
    protected boolean onKeyEvent(KeyEvent k) {
        int code = k.getKeyCode();
        if (k.getAction() != KeyEvent.ACTION_DOWN || k.getRepeatCount() > 0) return false;
        if (code != KeyEvent.KEYCODE_VOLUME_UP && code != KeyEvent.KEYCODE_VOLUME_DOWN
                && code != KeyEvent.KEYCODE_POWER) return false;
        log("[زرار] " + KeyEvent.keyCodeToString(code));
        for (long d : new long[]{200, 600, 1200, 2000}) {
            handler.postDelayed(() -> { if (armed() && powerMenuOnScreen()) block("بعد زرار"); }, d);
        }
        handler.postDelayed(this::dumpWindows, 1000);
        return false;   // never swallow the key
    }

    /** Diagnostics: every window on screen with its type and the start of its text. */
    private void dumpWindows() {
        try {
            for (AccessibilityWindowInfo w : getWindows()) {
                AccessibilityNodeInfo r = w.getRoot();
                StringBuilder sb = new StringBuilder();
                if (r != null && !bigSystemUi(r.getPackageName(), w.getTitle())) collect(r, sb, 0, new int[]{0});
                String txt = sb.toString().trim();
                if (txt.length() > 140) txt = txt.substring(0, 140);
                log("   [نافذة] type=" + w.getType() + " layer=" + w.getLayer() + " "
                        + (r == null ? "?" : r.getPackageName() + " / " + r.getClassName())
                        + (w.getTitle() != null ? " «" + w.getTitle() + "»" : "") + " | " + txt);
            }
        } catch (Exception ex) { log("   [نافذة] خطأ: " + ex); }
    }

    @Override public void onInterrupt() { }

    @Override
    public void onDestroy() {
        log("⏹️ الخدمة وقفت");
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
        CharSequence pkg = e.getPackageName();
        if (pkg != null && getPackageName().contentEquals(pkg)) return;
        int type = e.getEventType();

        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && systemPackage(pkg)) {
            // Cheap first: class name and the event's own text (HyperOS puts the whole menu text here).
            StringBuilder sb = new StringBuilder();
            for (CharSequence t : e.getText()) sb.append(' ').append(t);
            boolean hit = classLooksLikePowerMenu(e.getClassName()) || hasPowerWords(sb);
            if (!hit && !bigSystemUi(pkg, null)) {
                AccessibilityNodeInfo src = e.getSource();      // small system window: look inside it
                if (src != null) { collect(src, sb, 0, new int[]{0}); hit = hasPowerWords(sb); }
            }
            String txt = sb.toString().trim();
            log("[شاشة] " + pkg + " | " + e.getClassName() + " | " + (txt.length() > 80 ? txt.substring(0, 80) : txt));
            if (hit && armed()) block("حدث شاشة");
            scheduleCheck();
        } else if (type == AccessibilityEvent.TYPE_WINDOWS_CHANGED) {
            scheduleCheck();
        }
    }

    /** Window changes come in bursts: look once, shortly after the burst. */
    private final Runnable windowCheck = () -> {
        if (SystemClock.elapsedRealtime() <= allowUntil) { endGraceWhenMenuCloses(); return; }
        if (armed() && powerMenuOnScreen()) block("تغيير نوافذ");
    };

    private void scheduleCheck() {
        if (!armed() && SystemClock.elapsedRealtime() > allowUntil) return;
        handler.removeCallbacks(windowCheck);
        handler.postDelayed(windowCheck, 120);
    }

    /** After the right PIN only one power menu is allowed: once it has opened and closed, ask again. */
    private void endGraceWhenMenuCloses() {
        if (SystemClock.elapsedRealtime() > allowUntil) { graceMenuSeen = false; return; }
        boolean open = powerMenuOnScreen();
        if (open) graceMenuSeen = true;
        else if (graceMenuSeen) {
            graceMenuSeen = false;
            allowUntil = 0;
            log("🔒 القايمة اتقفلت — الحماية رجعت");
        }
    }

    private final java.util.HashMap<String, Boolean> sysCache = new java.util.HashMap<>();

    /** System-owned windows only (the power menu is always one): never ordinary apps or Settings. */
    private boolean systemPackage(CharSequence pkg) {
        if (pkg == null) return true;
        String p = pkg.toString().toLowerCase(Locale.US);
        if (p.equals("android") || p.contains("systemui") || p.contains("globalaction")
                || p.contains("powermenu") || p.contains("shutdown") || p.startsWith("com.android.internal")) return true;
        if (p.contains("settings") || p.contains("launcher") || p.contains("keyboard") || p.contains("inputmethod")
                || p.contains("honeyboard") || p.contains("home")) return false;
        Boolean c = sysCache.get(p);
        if (c == null) {
            try {
                int flags = getPackageManager().getApplicationInfo(pkg.toString(), 0).flags;
                // System apps without a home-screen icon (services like the power menu).
                c = (flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0
                        && getPackageManager().getLaunchIntentForPackage(pkg.toString()) == null;
            } catch (Exception ex) { c = false; }
            sysCache.put(p, c);
        }
        return c;
    }

    private static boolean classLooksLikePowerMenu(CharSequence cls) {
        if (cls == null) return false;
        String c = cls.toString().toLowerCase(Locale.US);
        for (String w : CLASS_WORDS) if (c.contains(w)) return true;
        return false;
    }

    static String norm(CharSequence in) {
        String s = in.toString().toLowerCase(Locale.ROOT)
                .replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ٱ', 'ا')
                .replace('ة', 'ه').replace('ى', 'ي').replace('\u00A0', ' ').replace('\n', ' ');
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if ((ch >= '\u064B' && ch <= '\u065F') || ch == '\u0640' || ch == '\u0670'
                    || ch == '\u200F' || ch == '\u200E') continue;   // tashkeel, tatweel, direction marks
            sb.append(ch);
        }
        return sb.toString().replaceAll("\\s+", " ");
    }

    /** The power menu always offers both "power off" and "restart". */
    private static boolean hasPowerWords(CharSequence all) {
        String s = norm(all);
        boolean off = false, re = false;
        for (String w : OFF_WORDS) if (s.contains(w)) { off = true; break; }
        for (String w : RESTART_WORDS) if (s.contains(w)) { re = true; break; }
        return off && re;
    }

    /** Status bar, notification shade, lock screen...: big and always there, never the power menu itself. */
    private static boolean bigSystemUi(CharSequence pkg, CharSequence title) {
        if (pkg == null || !"com.android.systemui".contentEquals(pkg)) return false;
        if (title == null) return true;
        String t = title.toString().toLowerCase(Locale.US).replace(" ", "");
        return t.contains("notificationshade") || t.contains("statusbar") || t.contains("navigationbar")
                || t.contains("keyguard") || t.contains("screendecor") || t.contains("lockscreen") || t.isEmpty();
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
            if (classLooksLikePowerMenu(root.getClassName()) || classLooksLikePowerMenu(w.getTitle())) return true;
            if (bigSystemUi(pkg, w.getTitle())) continue;
            StringBuilder sb = new StringBuilder();
            if (w.getTitle() != null) sb.append(' ').append(w.getTitle());
            collect(root, sb, 0, new int[]{0});
            if (hasPowerWords(sb)) return true;
        }
        return false;
    }

    private static void collect(AccessibilityNodeInfo n, StringBuilder sb, int depth, int[] count) {
        if (n == null || depth > 15 || count[0]++ > 150) return;
        if (n.getText() != null) sb.append(' ').append(n.getText());
        if (n.getContentDescription() != null) sb.append(' ').append(n.getContentDescription());
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo c = n.getChild(i);
            if (c != null) collect(c, sb, depth + 1, count);
        }
    }

    /** Settings screen "test" button: opens the real power menu so the owner sees it get blocked. */
    static boolean test() {
        if (instance == null) return false;
        instance.allowUntil = 0;
        log("— تجربة: فتح قايمة الإطفاء —");
        return instance.performGlobalAction(GLOBAL_ACTION_POWER_DIALOG);
    }

    // ---------------------------------------------------------------- blocking

    @SuppressWarnings("deprecation")
    private void block(String why) {
        log("🛑 اتقفلت قايمة الإطفاء (" + why + ")");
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
        log("🔢 شاشة الرقم السري ظهرت");
        entered.setLength(0);
        pinSession = SystemClock.elapsedRealtime();
        currentSession = pinSession;
        sendLocation(pinSession);
        if (prefs.getBoolean(KEY_LOC, false) && hasLocPermission()) Tracker.start(this, pinSession);
        TelegramSender.enqueueText(this, pinSession, "🚨 حد فتح قايمة الإطفاء وبيحاول يقفل التليفون أو يعيد تشغيله\n🕒 "
                + new java.text.SimpleDateFormat("dd/MM/yyyy hh:mm:ss a", Locale.US).format(new java.util.Date()));
        pinShowing = true;
        lastCapture = 0;
        handler.removeCallbacks(captureLoop);
        startCapture();                              // camera first, before even drawing the PIN pad
        handler.postDelayed(captureLoop, 3_000);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        col.setBackgroundColor(0xF2101418);
        col.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        int p = dp(24);
        col.setPadding(p, p, p, p);

        TextView icon = label("🔐", 54, 0xFFEF5350);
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
        cancel.setOnClickListener(v -> { log("↩️ إلغاء من شاشة الرقم السري"); hidePin(); });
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
        handler.removeCallbacks(captureLoop);
        pinShowing = false;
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
            log("✅ رقم سري صح — القايمة مسموحة مرة واحدة");
            long sess = pinSession;
            new Thread(() -> ownerConfirmed(sess, getApplicationContext())).start();
            graceMenuSeen = false;
            allowUntil = SystemClock.elapsedRealtime() + GRACE_MS;
            handler.postDelayed(() -> performGlobalAction(GLOBAL_ACTION_POWER_DIALOG), 250);
        } else {
            wrong++;
            log("❌ رقم سري غلط (" + wrong + ")");
            TelegramSender.enqueueText(this, pinSession, "❌ اتكتب رقم سري غلط (المحاولة رقم " + wrong + ")");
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
