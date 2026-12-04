package io.github.ahmedamgod.touchlock;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

/** Settings screen: turn the service on, choose bubble / volume-key triggers, read how-to. */
public class MainActivity extends Activity {

    private TextView status;
    private Button enableBtn;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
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
        boolean on = TouchLockService.isRunning();
        status.setText(on ? "✅ الخدمة شغالة — جاهز تقفل اللمس" : "⚠️ الخدمة مش شغالة. دوس الزرار اللي تحت وشغّل «قفل اللمس».");
        status.setTextColor(on ? 0xFF2E7D32 : 0xFFC62828);
        enableBtn.setVisibility(on ? View.GONE : View.VISIBLE);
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
