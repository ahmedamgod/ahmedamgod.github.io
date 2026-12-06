package io.github.ahmedamgod.tawasol;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** One screen: first the bot setup, then a big, simple chat with the linked Telegram user. */
public class MainActivity extends Activity {

    private static final int TEAL = 0xFF00897B, TEAL_DARK = 0xFF00695C, BG = 0xFFECE5DD;
    private static final String[] QUICK = {"👍 تمام", "📞 كلمني", "حاضر", "أنا كويس", "❤️"};

    private ListView list;
    private TextView status, title;
    private EditText input;
    private final Adapter adapter = new Adapter();
    private final SimpleDateFormat timeFmt = new SimpleDateFormat("h:mm a", new Locale("ar"));
    private final SimpleDateFormat dayFmt = new SimpleDateFormat("d/M h:mm a", new Locale("ar"));

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
        show();
    }

    private void show() {
        if (Store.token(this) == null) setupScreen(); else chatScreen();
    }

    @Override
    protected void onResume() {
        super.onResume();
        Store.setListener(this::refresh);
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancelAll();
        if (Store.token(this) != null) ChatService.kick(this);
        refresh();
    }

    @Override
    protected void onPause() {
        Store.setListener(null);
        super.onPause();
    }

    private int sp() { return Store.prefs(this).getInt("font", 20); }

    private int dp(float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private GradientDrawable round(int color, float r) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(r));
        return g;
    }

    // ------------------------------------------------------------------ setup

    private void setupScreen() {
        list = null;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(20), dp(24), dp(20), dp(24));

        TextView h = new TextView(this);
        h.setText("💬 تواصل — أول مرة بس");
        h.setTextSize(26);
        h.setTypeface(Typeface.DEFAULT_BOLD);
        h.setTextColor(TEAL_DARK);
        box.addView(h);

        TextView t = new TextView(this);
        t.setTextSize(17);
        t.setLineSpacing(0, 1.25f);
        t.setTextColor(0xFF333333);
        t.setPadding(0, dp(12), 0, dp(12));
        t.setText("الخطوات دي بيعملها صاحب الحساب على تليجرام من تليفونه:\n\n"
                + "1. افتح تليجرام ← ابحث عن ‎@BotFather‎ ← Start.\n"
                + "2. ابعتله ‎/newbot‎ واختار اسم للبوت، وبعده اسم مستخدم آخره bot.\n"
                + "3. هيبعتلك كود طويل (token) شكله كده:\n‎123456789:AAH...xyz‎\n"
                + "4. اكتب الكود ده هنا (أو ابعته رسالة للتليفون ده وانسخه):");
        box.addView(t);

        final EditText tok = new EditText(this);
        tok.setHint("123456789:AA...");
        tok.setSingleLine();
        tok.setTypeface(Typeface.MONOSPACE);
        tok.setTextSize(16);
        tok.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
        tok.setGravity(Gravity.LEFT);
        box.addView(tok);

        final Button save = new Button(this);
        save.setText("حفظ وتجربة");
        save.setTextSize(20);
        save.setTextColor(Color.WHITE);
        save.setBackgroundDrawable(round(TEAL, 10));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(56));
        lp.topMargin = dp(16);
        box.addView(save, lp);

        final TextView res = new TextView(this);
        res.setTextSize(17);
        res.setPadding(0, dp(16), 0, 0);
        box.addView(res);

        save.setOnClickListener(v -> {
            final String token = tok.getText().toString().replaceAll("\\s", "");
            if (!token.matches("\\d{5,}:[A-Za-z0-9_-]{20,}")) {
                res.setText("❌ الكود مش مكتمل. لازم يبقى أرقام وبعدها «:» وبعدها حروف كتير.");
                return;
            }
            save.setEnabled(false);
            res.setText("⏳ بجرّب الكود...");
            new Thread(() -> {
                String msg;
                boolean ok = false;
                try {
                    Store.prefs(this).edit().putString("token", token).apply();
                    JSONObject r = ChatService.call(this, "getMe", new java.util.HashMap<>(), 20000);
                    if (r.optBoolean("ok")) {
                        ok = true;
                        String user = r.optJSONObject("result").optString("username");
                        Store.prefs(this).edit().putString("botUser", user).putLong("chat", 0).putLong("offset", 0).apply();
                        msg = "✅ تمام! البوت: @" + user;
                    } else {
                        msg = "❌ الكود غلط: " + r.optString("description");
                    }
                } catch (Throwable e) {
                    msg = ChatService.why(e) + "\n(" + e + ")";
                }
                if (!ok) Store.prefs(this).edit().remove("token").apply();
                final String fm = msg;
                final boolean fok = ok;
                runOnUiThread(() -> {
                    res.setText(fm);
                    save.setEnabled(true);
                    if (fok) {
                        ChatService.kick(this);
                        Toast.makeText(this, fm, Toast.LENGTH_LONG).show();
                        show();
                    }
                });
            }).start();
        });

        ScrollView sv = new ScrollView(this);
        sv.addView(box);
        setContentView(sv);
    }

    // ------------------------------------------------------------------ chat

    private void chatScreen() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.VERTICAL);
        bar.setBackgroundColor(TEAL);
        bar.setPadding(dp(16), dp(10), dp(16), dp(10));
        title = new TextView(this);
        title.setTextColor(Color.WHITE);
        title.setTextSize(22);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        status = new TextView(this);
        status.setTextColor(0xFFE0F2F1);
        status.setTextSize(14);
        bar.addView(title);
        bar.addView(status);
        bar.setOnLongClickListener(v -> { settings(); return true; });
        root.addView(bar);

        list = new ListView(this);
        list.setDivider(null);
        list.setTranscriptMode(ListView.TRANSCRIPT_MODE_ALWAYS_SCROLL);
        list.setStackFromBottom(true);
        list.setPadding(dp(8), dp(6), dp(8), dp(6));
        list.setClipToPadding(false);
        list.setCacheColorHint(Color.TRANSPARENT);
        list.setAdapter(adapter);
        root.addView(list, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        // Quick replies: one tap sends.
        HorizontalScrollView hs = new HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        LinearLayout quick = new LinearLayout(this);
        quick.setPadding(dp(6), dp(4), dp(6), 0);
        for (final String q : QUICK) {
            TextView chip = new TextView(this);
            chip.setText(q);
            chip.setTextSize(18);
            chip.setTextColor(TEAL_DARK);
            chip.setPadding(dp(14), dp(8), dp(14), dp(8));
            chip.setBackgroundDrawable(round(Color.WHITE, 20));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.setMargins(dp(4), 0, dp(4), 0);
            chip.setOnClickListener(v -> send(q));
            quick.addView(chip, lp);
        }
        hs.addView(quick);
        root.addView(hs);

        LinearLayout row = new LinearLayout(this);
        row.setPadding(dp(6), dp(6), dp(6), dp(6));
        row.setGravity(Gravity.CENTER_VERTICAL);
        input = new EditText(this);
        input.setHint("اكتب رسالة...");
        input.setTextSize(sp());
        input.setMaxLines(4);
        input.setBackgroundDrawable(round(Color.WHITE, 24));
        input.setPadding(dp(16), dp(10), dp(16), dp(10));
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        row.addView(input, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        Button sendBtn = new Button(this);
        sendBtn.setText("إرسال");
        sendBtn.setTextSize(18);
        sendBtn.setTextColor(Color.WHITE);
        sendBtn.setBackgroundDrawable(round(TEAL, 24));
        LinearLayout.LayoutParams sl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(52));
        sl.leftMargin = dp(6);
        sl.rightMargin = dp(6);
        sendBtn.setOnClickListener(v -> {
            String s = input.getText().toString().trim();
            if (s.isEmpty()) return;
            input.setText("");
            send(s);
        });
        row.addView(sendBtn, sl);
        root.addView(row);

        setContentView(root);
        refresh();
    }

    private void send(String text) {
        Store.add(this, Store.ME, text, Store.PENDING);
        ChatService.kick(this);
    }

    private void refresh() {
        if (list == null) return;
        String who = Store.chatName(this);
        title.setText(Store.chat(this) == 0 ? "💬 تواصل" : "💬 " + (who.isEmpty() ? "تواصل" : who));
        String s = Store.status;
        if (s.isEmpty()) s = "⏳ بيتصل...";
        if (Store.chat(this) == 0 && Store.online) {
            s = "⏳ مستني الربط: من تليجرام افتح ‎@" + Store.prefs(this).getString("botUser", "") + "‎ واضغط Start";
        }
        status.setText(s);
        adapter.notifyDataSetChanged();
    }

    private void settings() {
        final String[] items = {"🔠 تكبير الخط", "🔡 تصغير الخط", "🗑️ مسح الرسايل من الشاشة", "🔁 ربط بوت/شخص تاني"};
        new AlertDialog.Builder(this).setTitle("الإعدادات").setItems(items, (d, which) -> {
            if (which == 0 || which == 1) {
                int f = Math.max(14, Math.min(34, sp() + (which == 0 ? 3 : -3)));
                Store.prefs(this).edit().putInt("font", f).apply();
                input.setTextSize(f);
                adapter.notifyDataSetChanged();
            } else if (which == 2) {
                confirm("مسح كل الرسايل من التليفون ده؟", () -> Store.clear(this));
            } else {
                confirm("هتحتاج تكتب كود البوت تاني. متأكد؟", () -> {
                    Store.prefs(this).edit().clear().apply();
                    Store.clear(this);
                    stopService(new android.content.Intent(this, ChatService.class));
                    Store.setStatus(false, "");
                    show();
                });
            }
        }).show();
    }

    private void confirm(String q, Runnable yes) {
        new AlertDialog.Builder(this).setMessage(q)
                .setPositiveButton("أيوه", (d, w) -> yes.run())
                .setNegativeButton("لأ", null).show();
    }

    // ------------------------------------------------------------------ bubbles

    private class Adapter extends BaseAdapter {
        @Override public int getCount() { return Store.all(MainActivity.this).length(); }
        @Override public Object getItem(int i) { return Store.all(MainActivity.this).optJSONObject(i); }
        @Override public long getItemId(int i) { return i; }

        @Override
        public View getView(int i, View convert, ViewGroup parent) {
            LinearLayout row;
            TextView body, meta;
            if (convert == null) {
                row = new LinearLayout(MainActivity.this);
                row.setOrientation(LinearLayout.VERTICAL);
                row.setPadding(0, dp(3), 0, dp(3));
                LinearLayout bubble = new LinearLayout(MainActivity.this);
                bubble.setOrientation(LinearLayout.VERTICAL);
                bubble.setPadding(dp(12), dp(8), dp(12), dp(6));
                body = new TextView(MainActivity.this);
                body.setTextColor(0xFF111111);
                body.setTextIsSelectable(false);
                meta = new TextView(MainActivity.this);
                meta.setTextSize(12);
                meta.setTextColor(0xFF777777);
                bubble.addView(body);
                bubble.addView(meta);
                row.addView(bubble, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                row.setTag(new TextView[]{body, meta});
            } else {
                row = (LinearLayout) convert;
                TextView[] v = (TextView[]) row.getTag();
                body = v[0];
                meta = v[1];
            }
            JSONObject m = (JSONObject) getItem(i);
            boolean mine = Store.ME.equals(m.optString("who"));
            body.setText(m.optString("text"));
            body.setTextSize(sp());
            long t = m.optLong("time");
            boolean today = System.currentTimeMillis() - t < 20 * 3600 * 1000L;
            String when = (today ? timeFmt : dayFmt).format(new Date(t));
            meta.setText(mine ? when + (Store.SENT.equals(m.optString("state")) ? "  ✓ اتبعتت" : "  ⏳ لسه") : when);
            View bubble = row.getChildAt(0);
            bubble.setBackgroundDrawable(round(mine ? 0xFFDCF8C6 : Color.WHITE, 14));
            LinearLayout.LayoutParams lp = (LinearLayout.LayoutParams) bubble.getLayoutParams();
            lp.gravity = mine ? Gravity.RIGHT : Gravity.LEFT;
            if (mine) { lp.leftMargin = dp(40); lp.rightMargin = 0; } else { lp.rightMargin = dp(40); lp.leftMargin = 0; }
            bubble.setLayoutParams(lp);
            ((LinearLayout) bubble).setGravity(mine ? Gravity.RIGHT : Gravity.LEFT);
            return row;
        }
    }
}
