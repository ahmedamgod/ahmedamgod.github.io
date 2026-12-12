package io.github.ahmedamgod.touchlock;

import io.github.ahmedamgod.shared.About;
import io.github.ahmedamgod.shared.Gate;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Scanner;

/** Settings screen: turn the service on, choose bubble / volume-key triggers, read how-to. */
public class MainActivity extends Activity {

    static final String SITE = "https://ahmedamgod.github.io/touchlock/";
    static final String APK = "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/touchlock-latest/TouchLock.apk";

    private TextView status;
    private Button enableBtn, updateBtn;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Gate.attach(this, "touchlock"); // remote update/stop switch (gate.json)
        prefs = getSharedPreferences(TouchLockService.PREFS, MODE_PRIVATE);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        int p = dp(20);
        col.setPadding(p, dp(32), p, p);

        TextView title = text("🔒 قفل اللمس", 26);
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

        enableBtn = new Button(this);
        enableBtn.setText("تشغيل الخدمة من إعدادات إمكانية الوصول");
        enableBtn.setOnClickListener(v ->
                startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        col.addView(enableBtn);

        col.addView(toggle("إظهار الأيقونة العائمة 🔵", TouchLockService.KEY_BUBBLE));
        col.addView(toggle("زرار الصوت العالي + الواطي مع بعض يقفل/يفتح", TouchLockService.KEY_VOLUME));

        TextView how = text(
                "طريقة الاستخدام:\n"
                + "١. افتح الصورة أو الفيديو اللي عايز تعرضه.\n"
                + "٢. اقفل اللمس بطريقة من دول:\n"
                + "   • دوسة واحدة على الأيقونة الزرقا الصغيرة.\n"
                + "   • أو دوس على زرار الصوت العالي والواطي مع بعض.\n"
                + "٣. الشاشة تفضل شغالة ومفيش لمس بيأثر عليها (لا يمين ولا شمال ولا زووم).\n"
                + "٤. للفتح:\n"
                + "   • اضغط مطولاً (ثانية تقريباً) على الأيقونة الحمرا.\n"
                + "   • أو زرار الصوت العالي والواطي مع بعض تاني.\n\n"
                + "تقدر تسحب الأيقونة وتحطها في أي مكان على الشاشة.\n\n"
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

        col.addView(About.card(this, "قفل اللمس", false)); // who made it + contact (shared/About.java)

        ScrollView scroll = new ScrollView(this);
        scroll.addView(col);
        setContentView(scroll);
    }

    @Override
    protected void onResume() {
        super.onResume();
        boolean on = TouchLockService.isRunning();
        status.setText(on ? "✅ الخدمة شغالة — جاهز تقفل اللمس" : "⚠️ الخدمة مش شغالة. دوس الزرار اللي تحت وشغّل «قفل اللمس».");
        status.setTextColor(on ? 0xFF2E7D32 : 0xFFC62828);
        enableBtn.setVisibility(on ? View.GONE : View.VISIBLE);

        // First open: go straight to the one switch that must be turned on.
        if (!on && !prefs.getBoolean("askedOnce", false)) {
            prefs.edit().putBoolean("askedOnce", true).apply();
            startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        }
        checkForUpdate();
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

    private Switch toggle(String label, String key) {
        Switch s = new Switch(this);
        s.setText(label);
        s.setTextSize(16);
        s.setPadding(0, dp(14), 0, dp(14));
        s.setChecked(prefs.getBoolean(key, true));
        s.setOnCheckedChangeListener((v, checked) -> {
            prefs.edit().putBoolean(key, checked).apply();
            TouchLockService.refresh();
        });
        return s;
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
