package io.github.ahmedamgod.powerlock;

import io.github.ahmedamgod.shared.About;
import io.github.ahmedamgod.shared.Gate;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Scanner;

/** Settings screen: turn the service on, set the PIN, switch protection on/off (PIN needed). */
public class MainActivity extends Activity {

    static final String SITE = "https://ahmedamgod.github.io/powerlock/";
    static final String APK = "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/powerlock-latest/PowerLock.apk";

    private TextView status;
    private Button enableBtn, pinBtn, updateBtn;
    private Switch onSwitch, photoSwitch;
    private Button tgBtn;
    private Switch locSwitch;
    private SharedPreferences prefs;
    private boolean ignoreSwitch;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Gate.attach(this, "aman"); // remote update/stop switch (gate.json)
        prefs = getSharedPreferences(PowerLockService.PREFS, MODE_PRIVATE);
        if (android.os.Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(0xFF0B3D91);
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setBackgroundColor(BG);

        // ---- header
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.VERTICAL);
        header.setGravity(Gravity.CENTER_HORIZONTAL);
        GradientDrawable hbg = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{0xFF0B3D91, 0xFF1E88E5});
        hbg.setCornerRadii(new float[]{0, 0, 0, 0, dp(28), dp(28), dp(28), dp(28)});
        header.setBackground(hbg);
        header.setPadding(dp(20), dp(26), dp(20), dp(26));
        TextView logo = new TextView(this);
        logo.setText("🛡️");
        logo.setTextSize(44);
        logo.setGravity(Gravity.CENTER);
        header.addView(logo);
        TextView title = new TextView(this);
        title.setText("أمان");
        title.setTextSize(30);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(Color.WHITE);
        title.setGravity(Gravity.CENTER);
        header.addView(title);
        TextView sub = new TextView(this);
        sub.setText("Aman · حماية التليفون من الإطفاء والسرقة");
        sub.setTextSize(14);
        sub.setTextColor(0xCCFFFFFF);
        sub.setGravity(Gravity.CENTER);
        header.addView(sub);
        root.addView(header);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(14), dp(14), dp(14), dp(24));
        root.addView(col);

        // ---- status
        statusCard = card();
        status = text("", 16);
        status.setTypeface(Typeface.DEFAULT_BOLD);
        statusCard.addView(status);
        enableBtn = button("تشغيل الخدمة من إعدادات Accessibility", ACCENT, Color.WHITE);
        enableBtn.setOnClickListener(v -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        statusCard.addView(enableBtn);
        col.addView(statusCard);

        updateBtn = button("", 0xFF2E7D32, Color.WHITE);
        updateBtn.setVisibility(View.GONE);
        updateBtn.setOnClickListener(v -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APK))));
        col.addView(updateBtn);

        trackBtn = button("🛰️ التتبع شغال دلوقتي — دوس هنا عشان توقّفه", 0xFFD32F2F, Color.WHITE);
        trackBtn.setVisibility(View.GONE);
        trackBtn.setOnClickListener(v -> askPin("اكتب الرقم السري عشان توقّف التتبع", () -> {
            Tracker.stopByOwner();
            trackBtn.setVisibility(View.GONE);
            Toast.makeText(this, "⏹️ التتبع وقف", Toast.LENGTH_LONG).show();
        }));
        col.addView(trackBtn);

        // ---- protection
        LinearLayout prot = card();
        prot.addView(sectionTitle("🔐 الحماية"));
        onSwitch = toggle("الإطفاء وإعادة التشغيل بالرقم السري بس");
        onSwitch.setOnCheckedChangeListener((v, checked) -> {
            if (ignoreSwitch) return;
            if (checked) {
                prefs.edit().putBoolean(PowerLockService.KEY_ON, true).apply();
                refresh();
            } else {
                // Turning protection off needs the PIN.
                setSwitch(true);
                askPin("اكتب الرقم السري عشان تقفل الحماية", () -> {
                    prefs.edit().putBoolean(PowerLockService.KEY_ON, false).apply();
                    refresh();
                });
            }
        });
        prot.addView(onSwitch);
        pinBtn = button("", SOFT, ACCENT);
        pinBtn.setOnClickListener(v -> changePin());
        prot.addView(pinBtn);
        Button test = button("🧪 جرّب الحماية دلوقتي", SOFT, ACCENT);
        test.setOnClickListener(v -> {
            if (!PowerLockService.isRunning()) { Toast.makeText(this, "شغّل الخدمة الأول", Toast.LENGTH_LONG).show(); return; }
            if (!hasPin() || !prefs.getBoolean(PowerLockService.KEY_ON, true)) { Toast.makeText(this, "اعمل رقم سري وشغّل الحماية الأول", Toast.LENGTH_LONG).show(); return; }
            PowerLockService.test();
        });
        prot.addView(test);
        col.addView(prot);

        // ---- if someone tries
        LinearLayout thief = card();
        thief.addView(sectionTitle("🚨 لو حد حاول يقفل التليفون"));
        photoSwitch = toggle("📸 صوّره (أمامي على طول + كل ثانيتين)");
        photoSwitch.setChecked(prefs.getBoolean(PowerLockService.KEY_PHOTO, false));
        photoSwitch.setOnCheckedChangeListener((v, checked) -> {
            if (ignoreSwitch) return;
            if (checked && checkSelfPermission(android.Manifest.permission.CAMERA)
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{android.Manifest.permission.CAMERA}, 2);
                return;   // saved when the permission answer comes back
            }
            prefs.edit().putBoolean(PowerLockService.KEY_PHOTO, checked).apply();
        });
        thief.addView(photoSwitch);
        locSwitch = toggle("📍 ابعت المكان + رابط تتبع خط السير");
        locSwitch.setChecked(prefs.getBoolean(PowerLockService.KEY_LOC, false));
        locSwitch.setOnCheckedChangeListener((v, checked) -> {
            if (ignoreSwitch) return;
            if (checked && checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{android.Manifest.permission.ACCESS_FINE_LOCATION,
                        android.Manifest.permission.ACCESS_COARSE_LOCATION}, 3);
                return;   // saved when the permission answer comes back
            }
            prefs.edit().putBoolean(PowerLockService.KEY_LOC, checked).apply();
            if (checked) askBackgroundLocation();
        });
        thief.addView(locSwitch);
        TextView hint = text("الصور بتتحفظ في ألبوم PowerLock، وكل حاجة بتوصلك على تيليجرام لو مربوط.", 13);
        hint.setTextColor(MUTED);
        hint.setPadding(0, dp(4), 0, 0);
        thief.addView(hint);
        col.addView(thief);

        // ---- telegram
        LinearLayout tg = card();
        tg.addView(sectionTitle("📨 تيليجرام"));
        tgBtn = button("", 0xFF229ED9, Color.WHITE);
        tgBtn.setOnClickListener(v -> {
            if (TelegramSender.linked(this)) telegramMenu(); else linkTelegram();
        });
        tg.addView(tgBtn);
        TextView tgHint = text("في البوت: ابعت /stop عشان توقّف التتبع، و /where عشان تجيب آخر مكان.", 13);
        tgHint.setTextColor(MUTED);
        tgHint.setPadding(0, dp(4), 0, 0);
        tg.addView(tgHint);
        col.addView(tg);

        // ---- help & tools
        LinearLayout tools = card();
        tools.addView(sectionTitle("🛠️ مساعدة"));
        TextView how = text(HOW, 14);
        how.setLineSpacing(0, 1.3f);
        how.setVisibility(View.GONE);
        Button howBtn = button("📖 طريقة الاستخدام والإعدادات المهمة", SOFT, ACCENT);
        howBtn.setOnClickListener(v -> how.setVisibility(how.getVisibility() == View.GONE ? View.VISIBLE : View.GONE));
        tools.addView(howBtn);
        tools.addView(how);
        Button diag = button("📋 سجل التشخيص", SOFT, ACCENT);
        diag.setOnClickListener(v -> showLog());
        tools.addView(diag);
        Button info = button("⚙️ معلومات التطبيق (App info)", SOFT, ACCENT);
        info.setOnClickListener(v -> startActivity(new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))));
        tools.addView(info);
        col.addView(tools);

        col.addView(About.card(this, "أمان", false)); // who made it + contact (shared/About.java)

        TextView ver = text("أمان · الإصدار " + versionName(), 12);
        ver.setTextColor(MUTED);
        ver.setGravity(Gravity.CENTER);
        ver.setPadding(0, dp(6), 0, 0);
        col.addView(ver);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(BG);
        scroll.addView(root);
        setContentView(scroll);
    }

    private static final int BG = 0xFFF2F5FA, ACCENT = 0xFF0D47A1, SOFT = 0xFFE8EEF8, MUTED = 0xFF66707D;

    private static final String HOW =
            "١. اعمل رقم سري، وشغّل الخدمة «أمان» من Accessibility.\n"
            + "٢. أي حد يفتح قايمة الإطفاء، القايمة بتتقفل ويطلع له شاشة الرقم السري. "
            + "الرقم الصح بيفتح القايمة مرة واحدة بس.\n"
            + "٣. لو التصوير شغال: صورة أمامية على طول، وبعدين كل ثانيتين، وتتحفظ في ألبوم PowerLock.\n"
            + "٤. لو اللوكيشن شغال وتيليجرام مربوط: بيوصلك المكان ورابط تتبع بيتحدّث كل ٣٠ ثانية لمدة ساعتين "
            + "(أو لحد ما تبعت /stop أو تكتب الرقم الصح).\n"
            + "٥. لو انت اللي كتبت الرقم الصح: الصور والرسايل بتاعة المحاولة دي بتتمسح.\n\n"
            + "إعدادات شاومي المهمة (Settings ← Apps ← Manage apps ← أمان):\n"
            + "• Autostart ← On\n"
            + "• Battery saver ← No restrictions\n"
            + "• Other permissions ← Show on Lock screen + Display pop-up windows while running in the background\n"
            + "• Location ← Allow all the time\n"
            + "• وفي Recents: دوس مطوّلاً على كارت «أمان» واختار القفل 🔒.\n\n"
            + "مهم تعرفه:\n"
            + "• الضغط على زرار الباور ١٠ ثواني بيعمل إعادة تشغيل إجبارية من الهاردوير، ودي مفيش تطبيق يمنعها.\n"
            + "• خلي على التليفون قفل شاشة (رقم أو بصمة) عشان محدش يوصل للإعدادات.\n"
            + "• لو أندرويد قالك «Restricted setting»: App info ← النقط التلاتة ← Allow restricted settings.";

    private LinearLayout statusCard;
    private Button trackBtn;

    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.WHITE);
        bg.setCornerRadius(dp(20));
        c.setBackground(bg);
        c.setElevation(dp(2));
        c.setPadding(dp(16), dp(14), dp(16), dp(14));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(6), 0, dp(8));
        c.setLayoutParams(lp);
        return c;
    }

    private TextView sectionTitle(String s) {
        TextView t = text(s, 17);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(0xFF15202B);
        t.setPadding(0, 0, 0, dp(6));
        return t;
    }

    private Button button(String label, int bgColor, int textColor) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setAllCaps(false);
        btn.setTextSize(15);
        btn.setTextColor(textColor);
        btn.setStateListAnimator(null);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(bgColor);
        bg.setCornerRadius(dp(14));
        btn.setBackground(bg);
        btn.setPadding(dp(12), dp(12), dp(12), dp(12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(5), 0, dp(5));
        btn.setLayoutParams(lp);
        return btn;
    }

    private Switch toggle(String label) {
        Switch sw = new Switch(this);
        sw.setText(label);
        sw.setTextSize(15.5f);
        sw.setTextColor(0xFF15202B);
        sw.setPadding(0, dp(10), 0, dp(10));
        return sw;
    }

    @Override
    protected void onResume() {
        super.onResume();
        refresh();
        refreshTelegram();
        // The app is on screen now, so the protection is allowed to turn itself into a foreground service.
        PowerLockService.keepAliveNow();
        if (android.os.Build.VERSION.SDK_INT >= 33
                && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED
                && !prefs.getBoolean("askedNotif", false)) {
            prefs.edit().putBoolean("askedNotif", true).apply();
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
        }
        if (!hasPin() && !prefs.getBoolean("askedPin", false)) {
            prefs.edit().putBoolean("askedPin", true).apply();
            changePin();
        }
        checkForUpdate();
    }

    /** Shows what the service saw lately, with a share button so it can be sent for a fix. */
    private void showLog() {
        String log = PowerLockService.logText(this);
        if (log.isEmpty()) log = "السجل فاضي. افتح قايمة الإطفاء (زرار الباور مطوّلاً) وارجع هنا تاني.";
        String info = android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL + " — Android "
                + android.os.Build.VERSION.RELEASE + " — v" + versionName()
                + " — service " + (PowerLockService.isRunning() ? "ON" : "OFF") + "\n\n";
        String all = info + log;
        TextView t = new TextView(this);
        t.setText(all);
        t.setTextSize(12);
        t.setTextIsSelectable(true);
        t.setPadding(dp(16), dp(8), dp(16), dp(8));
        ScrollView sv = new ScrollView(this);
        sv.addView(t);
        new AlertDialog.Builder(this)
                .setTitle("سجل التشخيص")
                .setView(sv)
                .setPositiveButton("مشاركة", (d, w) -> {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType("text/plain");
                    i.putExtra(Intent.EXTRA_TEXT, all);
                    startActivity(Intent.createChooser(i, "ابعت السجل"));
                })
                .setNegativeButton("قفل", null)
                .show();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == 3) {
            boolean ok = results.length > 0 && results[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
            prefs.edit().putBoolean(PowerLockService.KEY_LOC, ok).apply();
            ignoreSwitch = true;
            locSwitch.setChecked(ok);
            ignoreSwitch = false;
            if (ok) askBackgroundLocation();
            else Toast.makeText(this, "لازم توافق على اللوكيشن عشان الميزة تشتغل", Toast.LENGTH_LONG).show();
            return;
        }
        if (code != 2) return;
        boolean ok = results.length > 0 && results[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
        prefs.edit().putBoolean(PowerLockService.KEY_PHOTO, ok).apply();
        ignoreSwitch = true;
        photoSwitch.setChecked(ok);
        ignoreSwitch = false;
        Toast.makeText(this, ok ? "✅ التصوير شغال" : "لازم توافق على الكاميرا عشان التصوير يشتغل", Toast.LENGTH_LONG).show();
    }

    /** The phone is usually locked when it matters, so location must be allowed "all the time". */
    private void askBackgroundLocation() {
        if (android.os.Build.VERSION.SDK_INT < 29 || checkSelfPermission("android.permission.ACCESS_BACKGROUND_LOCATION")
                == android.content.pm.PackageManager.PERMISSION_GRANTED) return;
        new AlertDialog.Builder(this)
                .setTitle("📍 آخر خطوة للوكيشن")
                .setMessage("عشان المكان يتبعت والتليفون مقفول، لازم تختار «Allow all the time».\n\n"
                        + "دوس «تمام» ← هيفتحلك صفحة Location ← اختار Allow all the time ← وارجع.")
                .setPositiveButton("تمام", (d, w) -> requestPermissions(
                        new String[]{"android.permission.ACCESS_BACKGROUND_LOCATION"}, 4))
                .setNegativeButton("بعدين", null)
                .show();
    }

    // ------------------------------------------------------------------ Telegram

    private void refreshTelegram() {
        tgBtn.setText(TelegramSender.linked(this)
                ? "تيليجرام مربوط ✅ (دوس للتجربة أو الفصل)"
                : "اربط تيليجرام عشان الصور والمكان يوصلوك");
    }

    /** Step 1: paste the token BotFather gave. */
    private void linkTelegram() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(24), dp(8), dp(24), 0);
        TextView t = text("١. افتح تيليجرام وادخل على @BotFather\n٢. ابعتله /newbot\n"
                + "٣. اكتب أي اسم، وبعدين اسم إنجليزي آخره bot (مثلاً ahmed_lock_bot)\n"
                + "٤. هيبعتلك كود طويل (Token) — انسخه وحطه هنا:", 14);
        box.addView(t);
        EditText f = new EditText(this);
        f.setHint("123456789:ABC...");
        f.setSingleLine(true);
        box.addView(f);
        AlertDialog d = new AlertDialog.Builder(this)
                .setTitle("ربط تيليجرام")
                .setView(box)
                .setPositiveButton("التالي", null)
                .setNeutralButton("افتح BotFather", null)
                .setNegativeButton("إلغاء", null)
                .create();
        d.setOnShowListener(x -> {
            d.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(v ->
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://t.me/BotFather"))));
            d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
                String token = f.getText().toString().trim().replaceAll("\\s", "");
                if (!token.contains(":")) { f.setError("ده مش الكود — انسخ الكود اللي BotFather بعته"); return; }
                Toast.makeText(this, "بتأكد من الكود...", Toast.LENGTH_SHORT).show();
                Handler main = new Handler(Looper.getMainLooper());
                new Thread(() -> {
                    try {
                        String bot = TelegramSender.botName(token);
                        main.post(() -> { d.dismiss(); pressStart(token, bot); });
                    } catch (Exception e) {
                        main.post(() -> f.setError("الكود غلط أو مفيش نت"));
                    }
                }).start();
            });
        });
        d.show();
    }

    /** Step 2: owner presses Start in his bot, then we find his chat and send a test message. */
    private void pressStart(String token, String bot) {
        AlertDialog d = new AlertDialog.Builder(this)
                .setTitle("آخر خطوة")
                .setMessage("دوس «افتح البوت» ← في تيليجرام دوس Start (أو ابعت أي رسالة) ← ارجع هنا ودوس «تم».\n\nالبوت: @" + bot)
                .setPositiveButton("تم", null)
                .setNeutralButton("افتح البوت", null)
                .setNegativeButton("إلغاء", null)
                .create();
        d.setOnShowListener(x -> {
            d.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(v ->
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://t.me/" + bot))));
            d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
                Handler main = new Handler(Looper.getMainLooper());
                new Thread(() -> {
                    try {
                        String chat = TelegramSender.findChat(token);
                        if (chat == null) throw new IllegalStateException("no chat");
                        TelegramSender.sendNow(token, chat, "✅ أمان اتربط بتيليجرام.\n"
                                + "أي حد يحاول يقفل التليفون، صوره هتوصلك هنا على طول.");
                        main.post(() -> {
                            prefs.edit().putString(TelegramSender.KEY_TOKEN, token)
                                    .putString(TelegramSender.KEY_CHAT, chat).apply();
                            d.dismiss();
                            refreshTelegram();
                            Toast.makeText(this, "✅ اتربط! بص على تيليجرام، هتلاقي رسالة تجربة", Toast.LENGTH_LONG).show();
                        });
                    } catch (Exception e) {
                        main.post(() -> Toast.makeText(this,
                                "لسه مش لاقي رسالتك — افتح البوت ودوس Start، وبعدين دوس «تم» تاني", Toast.LENGTH_LONG).show());
                    }
                }).start();
            });
        });
        d.show();
    }

    private void telegramMenu() {
        new AlertDialog.Builder(this)
                .setTitle("تيليجرام")
                .setItems(new String[]{"ابعت رسالة تجربة", "فصل تيليجرام"}, (dlg, which) -> {
                    if (which == 0) {
                        String token = prefs.getString(TelegramSender.KEY_TOKEN, "");
                        String chat = prefs.getString(TelegramSender.KEY_CHAT, "");
                        Handler main = new Handler(Looper.getMainLooper());
                        new Thread(() -> {
                            try {
                                TelegramSender.sendNow(token, chat, "🧪 تجربة من أمان — كله شغال ✅");
                                main.post(() -> Toast.makeText(this, "اتبعتت ✅ بص على تيليجرام", Toast.LENGTH_LONG).show());
                            } catch (Exception e) {
                                main.post(() -> Toast.makeText(this, "مبعتتش — اتأكد من النت", Toast.LENGTH_LONG).show());
                            }
                        }).start();
                    } else {
                        askPin("اكتب الرقم السري عشان تفصل تيليجرام", () -> {
                            prefs.edit().remove(TelegramSender.KEY_TOKEN).remove(TelegramSender.KEY_CHAT).apply();
                            refreshTelegram();
                        });
                    }
                })
                .show();
    }

    private boolean hasPin() { return prefs.getString(PowerLockService.KEY_PIN, null) != null; }

    private void refresh() {
        boolean running = PowerLockService.isRunning();
        boolean pin = hasPin();
        boolean on = prefs.getBoolean(PowerLockService.KEY_ON, true);
        String s;
        int color = 0xFFC62828;
        if (!pin) s = "⚠️ لسه معملتش رقم سري. دوس «اعمل رقم سري».";
        else if (!running) s = "⚠️ الخدمة مش شغالة. دوس الزرار اللي تحت ← «أمان» ← اقفل «Use» وافتحه تاني.";
        else if (!on) s = "⏸️ الحماية مقفولة — التليفون يتقفل عادي.";
        else { s = "✅ التليفون محمي — مش هيتقفل ولا هيعيد تشغيل غير بالرقم السري."; color = 0xFF2E7D32; }
        status.setText(s);
        status.setTextColor(color);
        GradientDrawable sbg = new GradientDrawable();
        sbg.setColor(color == 0xFF2E7D32 ? 0xFFE8F5E9 : 0xFFFDECEA);
        sbg.setCornerRadius(dp(20));
        statusCard.setBackground(sbg);
        trackBtn.setVisibility(Tracker.active ? View.VISIBLE : View.GONE);
        enableBtn.setVisibility(running ? View.GONE : View.VISIBLE);
        pinBtn.setText(pin ? "🔑 تغيير الرقم السري" : "🔑 اعمل رقم سري");
        onSwitch.setVisibility(pin ? View.VISIBLE : View.GONE);
        setSwitch(on);
    }

    private void setSwitch(boolean v) {
        ignoreSwitch = true;
        onSwitch.setChecked(v);
        ignoreSwitch = false;
    }

    /** New PIN (old one first, if there is one). */
    private void changePin() {
        if (hasPin()) askPin("اكتب الرقم السري القديم", this::newPin);
        else newPin();
    }

    private void newPin() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(24), dp(8), dp(24), 0);
        EditText a = pinField("الرقم السري الجديد (٤ أرقام أو أكتر)");
        EditText c = pinField("اكتبه تاني للتأكيد");
        box.addView(a);
        box.addView(c);
        AlertDialog d = new AlertDialog.Builder(this)
                .setTitle("رقم سري جديد")
                .setView(box)
                .setPositiveButton("حفظ", null)
                .setNegativeButton("إلغاء", null)
                .create();
        d.setOnShowListener(x -> d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String p1 = a.getText().toString(), p2 = c.getText().toString();
            if (p1.length() < 4) { a.setError("لازم ٤ أرقام على الأقل"); return; }
            if (!p1.equals(p2)) { c.setError("الرقمين مش زي بعض"); return; }
            prefs.edit().putString(PowerLockService.KEY_PIN, PowerLockService.hash(p1)).apply();
            Toast.makeText(this, "✅ اتحفظ الرقم السري — متنساهوش!", Toast.LENGTH_LONG).show();
            d.dismiss();
            refresh();
            if (!PowerLockService.isRunning()) startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        }));
        d.show();
    }

    private void askPin(String title, Runnable ok) {
        LinearLayout box = new LinearLayout(this);
        box.setPadding(dp(24), dp(8), dp(24), 0);
        EditText f = pinField("الرقم السري");
        box.addView(f, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        AlertDialog d = new AlertDialog.Builder(this)
                .setTitle(title)
                .setView(box)
                .setPositiveButton("تمام", null)
                .setNegativeButton("إلغاء", null)
                .create();
        d.setOnShowListener(x -> d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String saved = prefs.getString(PowerLockService.KEY_PIN, "");
            if (!saved.equals(PowerLockService.hash(f.getText().toString()))) {
                f.setText("");
                f.setError("الرقم السري غلط");
                return;
            }
            d.dismiss();
            ok.run();
        }));
        d.show();
    }

    private EditText pinField(String hint) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        e.setGravity(Gravity.CENTER);
        return e;
    }

    /** Reads version.json from the site; if it is newer than this build, shows the green update button. */
    private void checkForUpdate() {
        Handler main = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(SITE + "version.json?t=" + System.currentTimeMillis()).openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(8000);
                c.setUseCaches(false);
                try (InputStream in = c.getInputStream(); Scanner sc = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
                    JSONObject j = new JSONObject(sc.hasNext() ? sc.next() : "{}");
                    int latest = j.optInt("versionCode", 0);
                    String name = j.optString("versionName", "");
                    if (latest > versionCode()) main.post(() -> {
                        updateBtn.setText("⬆️ فيه تحديث جديد (" + name + ") — دوس هنا تحمّله وتثبّته");
                        updateBtn.setVisibility(View.VISIBLE);
                    });
                }
            } catch (Exception ignored) { /* offline: try again next time */ }
        }).start();
    }

    @SuppressWarnings("deprecation")
    private int versionCode() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; }
        catch (Exception e) { return 0; }
    }

    private String versionName() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
        catch (Exception e) { return "?"; }
    }

    private TextView text(String s, int sp) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(0xFF212121);
        t.setGravity(Gravity.START);
        return t;
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
