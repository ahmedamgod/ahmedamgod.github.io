package io.github.ahmedamgod.powerlock;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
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
        prefs = getSharedPreferences(PowerLockService.PREFS, MODE_PRIVATE);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        int p = dp(20);
        col.setPadding(p, dp(32), p, p);

        TextView title = text("🔐 قفل الإطفاء", 26);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        col.addView(title);

        status = text("", 17);
        status.setPadding(0, dp(12), 0, dp(8));
        col.addView(status);

        updateBtn = new Button(this);
        updateBtn.setVisibility(View.GONE);
        updateBtn.setBackgroundColor(0xFF2E7D32);
        updateBtn.setTextColor(0xFFFFFFFF);
        updateBtn.setOnClickListener(v -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APK))));
        col.addView(updateBtn);

        pinBtn = new Button(this);
        pinBtn.setOnClickListener(v -> changePin());
        col.addView(pinBtn);

        enableBtn = new Button(this);
        enableBtn.setText("تشغيل الخدمة من إعدادات إمكانية الوصول");
        enableBtn.setOnClickListener(v -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        col.addView(enableBtn);

        onSwitch = new Switch(this);
        onSwitch.setText("الحماية شغالة (الإطفاء وإعادة التشغيل بالرقم السري)");
        onSwitch.setTextSize(16);
        onSwitch.setPadding(0, dp(14), 0, dp(14));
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
        col.addView(onSwitch);

        photoSwitch = new Switch(this);
        photoSwitch.setText("📸 صوّر اللي بيحاول يقفل التليفون (أمامي + خلفي) وتتحفظ في صور جوجل");
        photoSwitch.setTextSize(16);
        photoSwitch.setPadding(0, dp(14), 0, dp(14));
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
        col.addView(photoSwitch);

        locSwitch = new Switch(this);
        locSwitch.setText("📍 ابعت مكان التليفون على تيليجرام لما حد يحاول يقفله");
        locSwitch.setTextSize(16);
        locSwitch.setPadding(0, dp(14), 0, dp(14));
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
        col.addView(locSwitch);

        tgBtn = new Button(this);
        tgBtn.setOnClickListener(v -> {
            if (TelegramSender.linked(this)) telegramMenu(); else linkTelegram();
        });
        col.addView(tgBtn);

        Button test = new Button(this);
        test.setText("🧪 جرّب الحماية دلوقتي");
        test.setOnClickListener(v -> {
            if (!PowerLockService.isRunning()) { Toast.makeText(this, "شغّل الخدمة الأول", Toast.LENGTH_LONG).show(); return; }
            if (!hasPin() || !prefs.getBoolean(PowerLockService.KEY_ON, true)) { Toast.makeText(this, "اعمل رقم سري وشغّل الحماية الأول", Toast.LENGTH_LONG).show(); return; }
            PowerLockService.test();
        });
        col.addView(test);

        Button diag = new Button(this);
        diag.setText("📋 سجل التشخيص (لو الحماية مش شغالة)");
        diag.setOnClickListener(v -> showLog());
        col.addView(diag);

        TextView how = text(
                "طريقة الاستخدام:\n"
                + "١. اعمل رقم سري من الزرار اللي فوق.\n"
                + "٢. شغّل الخدمة «قفل الإطفاء» من إعدادات إمكانية الوصول.\n"
                + "٣. خلاص! أي حد يدوس مطولاً على زرار الباور ويختار «إيقاف التشغيل» أو «إعادة التشغيل» "
                + "القايمة هتتقفل فوراً ويطلع له شاشة الرقم السري.\n"
                + "جرّب بالزرار «🧪 جرّب الحماية دلوقتي»: لازم تطلع شاشة الرقم السري.\n"
                + "٤. لو كتبت الرقم الصح، قايمة الإطفاء ترجع تفتح وتقدر تقفل التليفون عادي — مرة واحدة بس، وأول ما القايمة تتقفل الرقم السري يتطلب تاني.\n\n"
                + "مهم تعرفه:\n"
                + "• 📸 التصوير: طول ما شاشة الرقم السري ظاهرة، بيتصوّر على طول (أمامي وخلفي) وبعدين الكاميرا الأمامية تصوّر كل ثانيتين من غير صوت ويتحفظوا "
                + "في فولدر لوحدهم اسمه PowerLock (Pictures/PowerLock — في الجاليري ألبوم PowerLock). "
                + "ولو ربطت تيليجرام (الزرار اللي فوق)، الصور ورسالة تنبيه بيوصلوك على طول في البوت بتاعك. "
                + "لو انت كتبت الرقم الصح، الصور بتتمسح. في شاومي لازم تسمح للتطبيق: Settings ← Apps ← Manage apps ← "
                + "قفل الإطفاء ← Other permissions ← فعّل «Show on Lock screen» و«Display pop-up windows while running in the background».\n"
                + "• مهم جداً في شاومي: افتح «Recents» (التطبيقات الأخيرة)، دوس مطوّلاً على كارت «قفل الإطفاء» "
                + "واختار القفل 🔒. كده «امسح الكل» مش هيقفل الحماية. "
                + "لو قفلت التطبيق بالإجبار (Force stop)، الحماية بتقف ولازم تشغّل الخدمة تاني.\n"
                + "• بيشتغل كمان والتليفون مقفول (شاشة القفل).\n"
                + "• لو حد داس على زرار الباور (أو الباور + الصوت الواطي) ١٠ ثواني متواصلة، أغلب التليفونات بتعمل "
                + "إعادة تشغيل إجبارية من الهاردوير نفسه، ودي مفيش أي تطبيق يقدر يمنعها.\n"
                + "• عشان محدش يقفل الخدمة من الإعدادات، خلي على التليفون قفل شاشة (رقم أو بصمة).\n"
                + "• شاومي/ريدمي/أوبو/ريلمي: فعّل «التشغيل التلقائي» للتطبيق وخلي البطارية «بلا قيود» "
                + "عشان النظام ميوقفش الخدمة.\n\n"
                + "لو أندرويد 13 أو أحدث وقالك «إعداد مقيد / Restricted setting» وانت بتشغّل الخدمة:\n"
                + "ادخل «معلومات التطبيق» من الزرار اللي تحت ← النقط التلاتة فوق ← «السماح بالإعدادات المقيدة»، وبعدين شغّل الخدمة تاني.",
                15);
        how.setPadding(0, dp(20), 0, dp(12));
        how.setLineSpacing(0, 1.25f);
        col.addView(how);

        TextView ver = text("الإصدار " + versionName(), 13);
        ver.setTextColor(0xFF757575);
        ver.setPadding(0, 0, 0, dp(8));
        col.addView(ver);

        Button info = new Button(this);
        info.setText("معلومات التطبيق");
        info.setOnClickListener(v -> startActivity(new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))));
        col.addView(info);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(col);
        setContentView(scroll);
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
                ? "📨 تيليجرام مربوط ✅ — الصور بتوصلك على طول"
                : "📨 اربط تيليجرام عشان الصور توصلك على طول");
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
                        TelegramSender.sendNow(token, chat, "✅ قفل الإطفاء اتربط بتيليجرام.\n"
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
                                TelegramSender.sendNow(token, chat, "🧪 تجربة من قفل الإطفاء — كله شغال ✅");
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
        else if (!running) s = "⚠️ الخدمة مش شغالة. دوس الزرار اللي تحت ← «قفل الإطفاء» ← اقفل «Use» وافتحه تاني.";
        else if (!on) s = "⏸️ الحماية مقفولة — التليفون يتقفل عادي.";
        else { s = "✅ التليفون محمي — مش هيتقفل ولا هيعيد تشغيل غير بالرقم السري."; color = 0xFF2E7D32; }
        status.setText(s);
        status.setTextColor(color);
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
