package io.github.ahmedamgod.souq;

import android.app.Activity;
import android.app.KeyguardManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.lang.ref.WeakReference;

/** Full-screen "new order" alarm, shown over the lock screen while the alarm rings. */
public class AlarmActivity extends Activity {
    private static WeakReference<AlarmActivity> current = new WeakReference<>(null);
    private TextView title, body;
    private String url = "#/merchant/orders";

    static void closeAll() {
        AlarmActivity a = current.get();
        if (a != null) a.runOnUiThread(a::finish);
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        current = new WeakReference<>(this);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(28), dp(40), dp(28), dp(40));
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{0xFF7F1D1D, 0xFF123C32});
        root.setBackground(bg);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);

        TextView bell = text("🔔", 72, true);
        title = text("", 28, true);
        body = text("", 19, false);
        body.setAlpha(.9f);
        TextView hint = text("الحق ردّ على الأوردر قبل ما وقت الرد يخلص", 15, false);
        hint.setAlpha(.75f);

        Button open = button("افتح الطلبات", 0xFFF59E0B, Color.BLACK);
        open.setOnClickListener(v -> {
            AlarmService.stopRinging(this);
            startActivity(new android.content.Intent(this, MainActivity.class).putExtra("url", url)
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK | android.content.Intent.FLAG_ACTIVITY_CLEAR_TOP));
            KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            if (Build.VERSION.SDK_INT >= 26 && km != null) km.requestDismissKeyguard(this, null);
            finish();
        });
        Button mute = button("إسكات", 0x33FFFFFF, Color.WHITE);
        mute.setOnClickListener(v -> { AlarmService.stopRinging(this); finish(); });

        root.addView(bell);
        root.addView(title, lp(dp(10)));
        root.addView(body, lp(dp(10)));
        root.addView(hint, lp(dp(18)));
        root.addView(open, lp(dp(36)));
        root.addView(mute, lp(dp(12)));
        setContentView(root);
        show(getIntent());
    }

    @Override protected void onNewIntent(android.content.Intent i) { super.onNewIntent(i); show(i); }

    private void show(android.content.Intent i) {
        String t = i.getStringExtra("title"), m = i.getStringExtra("body"), u = i.getStringExtra("url");
        title.setText(t == null || t.isEmpty() ? "طلب جديد!" : t);
        body.setText(m == null ? "" : m);
        if (u != null && !u.isEmpty()) url = u;
    }

    @Override public void onBackPressed() { AlarmService.stopRinging(this); super.onBackPressed(); }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }
    private Button button(String s, int bg, int fg) {
        Button b = new Button(this);
        b.setText(s);
        b.setTextSize(20);
        b.setTextColor(fg);
        b.setAllCaps(false);
        GradientDrawable d = new GradientDrawable();
        d.setColor(bg);
        d.setCornerRadius(dp(18));
        b.setBackground(d);
        b.setPadding(dp(16), dp(16), dp(16), dp(16));
        return b;
    }
    private LinearLayout.LayoutParams lp(int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        p.topMargin = top;
        return p;
    }
    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
