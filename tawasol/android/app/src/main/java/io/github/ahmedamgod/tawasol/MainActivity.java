package io.github.ahmedamgod.tawasol;

import io.github.ahmedamgod.shared.About;
import io.github.ahmedamgod.shared.Gate;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaPlayer;
import android.media.MediaRecorder;
import android.media.ThumbnailUtils;
import android.net.Uri;
import android.os.Environment;
import android.os.StrictMode;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.LruCache;
import android.webkit.MimeTypeMap;
import android.widget.ImageView;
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

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** One screen: first the bot setup, then a big, simple chat with the linked Telegram user. */
public class MainActivity extends Activity {

    private static final int TEAL = 0xFF00897B, TEAL_DARK = 0xFF00695C, BG = 0xFFECE5DD;
    private static final String[] QUICK = {"👍 تمام", "📞 كلمني", "حاضر", "أنا كويس", "❤️"};

    private ListView list;
    private LinearLayout people;              // one chip per person (when there's more than one)
    private final java.util.List<JSONObject> view = new java.util.ArrayList<>();
    private boolean asking;
    private TextView status, title;
    private EditText input;
    private final Adapter adapter = new Adapter();
    private File capture;              // where the camera writes the photo/video we asked for
    private MediaPlayer player;
    private OggOpus.Player oggPlayer;
    private long playingId;
    private final LruCache<String, Bitmap> thumbs = new LruCache<>(24);
    private final java.util.Set<String> loading = new java.util.HashSet<>();

    private static final int REQ_PHOTO = 10, REQ_GALLERY = 11, REQ_VIDEO = 12, REQ_VIDEO_PICK = 13, REQ_FILE = 14;
    private final SimpleDateFormat timeFmt = new SimpleDateFormat("h:mm a", new Locale("ar"));
    private final SimpleDateFormat dayFmt = new SimpleDateFormat("d/M h:mm a", new Locale("ar"));

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Gate.attach(this, "tawasol"); // remote update/stop switch (gate.json)
        StrictMode.setVmPolicy(new StrictMode.VmPolicy.Builder().build());
        if (b != null) {
            String p = b.getString("capture");
            if (p != null) capture = new File(p);
        }
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
        show();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (capture != null) out.putString("capture", capture.getPath());
    }

    private void show() {
        if (Store.token(this) == null) setupScreen(); else chatScreen();
    }

    @Override
    protected void onResume() {
        super.onResume();
        Store.setListener(this::refresh);
        openChatFrom(getIntent());
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancelAll();
        if (Store.token(this) != null) ChatService.kick(this);
        refresh();
        offerUpdate(getIntent().getBooleanExtra("install", false));
        getIntent().removeExtra("install");
        new Thread(() -> Updater.check(this, false), "update").start();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        openChatFrom(i);
    }

    /** A notification was tapped: show that person's chat. */
    private void openChatFrom(Intent i) {
        long id = i == null ? 0 : i.getLongExtra("chat", 0);
        if (id != 0 && Store.approved(this, id)) Store.prefs(this).edit().putLong("cur", id).apply();
        if (i != null) i.removeExtra("chat");
    }

    private boolean updateShown;

    /** A new version is downloaded: ask once per app opening (or always when the notification was tapped). */
    private void offerUpdate(boolean force) {
        if (Updater.ready(this) == null || (updateShown && !force)) return;
        updateShown = true;
        String notes = Updater.readyNotes(this);
        new AlertDialog.Builder(this).setTitle("🔄 تحديث جديد")
                .setMessage("نسخة " + Updater.readyName(this) + " جاهزة." + (notes.isEmpty() ? "" : "\n\n" + notes)
                        + "\n\nدوس «تحديث» وبعدين «Install».")
                .setPositiveButton("تحديث", (d, w) -> {
                    try { Updater.install(this); } catch (Throwable t) {
                        Toast.makeText(this, "❌ " + t, Toast.LENGTH_LONG).show();
                    }
                })
                .setNegativeButton("بعدين", null).show();
    }

    private void manualUpdate() {
        Toast.makeText(this, "🔎 بيدوّر على تحديث...", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            String r = Updater.check(this, true);
            runOnUiThread(() -> {
                if (r.equals("ready")) offerUpdate(true);
                else Toast.makeText(this, r.equals("latest") ? "✅ عندك آخر نسخة (" + Updater.myName(this) + ")"
                        : r.equals("busy") ? "⏳ لسه بينزل..." : "⚠️ " + r, Toast.LENGTH_LONG).show();
            });
        }).start();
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
        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        TextView callBtn = new TextView(this);
        callBtn.setText("📞 اتصال");
        callBtn.setTextSize(18);
        callBtn.setTextColor(TEAL_DARK);
        callBtn.setPadding(dp(14), dp(6), dp(14), dp(6));
        callBtn.setBackgroundDrawable(round(Color.WHITE, 20));
        callBtn.setOnClickListener(v -> callPhone());
        top.addView(callBtn);
        TextView videoBtn = new TextView(this);
        videoBtn.setText("📹 فيديو");
        videoBtn.setTextSize(18);
        videoBtn.setTextColor(TEAL_DARK);
        videoBtn.setPadding(dp(14), dp(6), dp(14), dp(6));
        videoBtn.setBackgroundDrawable(round(Color.WHITE, 20));
        videoBtn.setOnClickListener(v -> {
            if (Store.chat(this) == 0) { Toast.makeText(this, "لسه مفيش حد مربوط", Toast.LENGTH_LONG).show(); return; }
            confirm("تكلّم " + Store.nameOf(this, Store.cur(this)) + " فيديو؟",
                    () -> ChatService.startVideoCall(this));
        });
        LinearLayout.LayoutParams vl = new LinearLayout.LayoutParams(-2, -2);
        vl.leftMargin = dp(6);
        top.addView(videoBtn, vl);
        bar.addView(top);
        bar.addView(status);
        HorizontalScrollView ps = new HorizontalScrollView(this);
        ps.setHorizontalScrollBarEnabled(false);
        people = new LinearLayout(this);
        people.setPadding(0, dp(6), 0, 0);
        ps.addView(people);
        bar.addView(ps);
        bar.setOnLongClickListener(v -> { settings(); return true; });
        title.setOnLongClickListener(v -> { settings(); return true; });
        root.addView(bar);

        list = new ListView(this);
        list.setDivider(null);
        list.setTranscriptMode(ListView.TRANSCRIPT_MODE_ALWAYS_SCROLL);
        list.setStackFromBottom(true);
        list.setPadding(dp(8), dp(6), dp(8), dp(6));
        list.setClipToPadding(false);
        list.setCacheColorHint(Color.TRANSPARENT);
        list.setAdapter(adapter);
        list.setOnItemClickListener((p, v, pos, id) -> {
            JSONObject m = (JSONObject) adapter.getItem(pos);
            if (m != null && !"text".equals(m.optString("kind", "text"))) open(m);
        });
        list.setOnItemLongClickListener((p, v, pos, id) -> {
            JSONObject m = (JSONObject) adapter.getItem(pos);
            if (m != null) messageMenu(m);
            return true;
        });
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
        TextView attach = new TextView(this);
        attach.setText("📎");
        attach.setTextSize(26);
        attach.setPadding(dp(8), 0, dp(8), 0);
        attach.setOnClickListener(v -> attachMenu());
        row.addView(attach);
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
        TextView mic = new TextView(this);
        mic.setText("🎤");
        mic.setTextSize(26);
        mic.setPadding(dp(4), 0, dp(6), 0);
        mic.setOnClickListener(v -> recordVoice());
        row.addView(mic);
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
        long cur = Store.cur(this);
        Store.clearUnread(this, cur);
        title.setText(Store.chat(this) == 0 ? "💬 تواصل" : "💬 " + Store.nameOf(this, cur));
        view.clear();
        org.json.JSONArray all = Store.all(this);
        for (int i = 0; i < all.length(); i++) {
            JSONObject m = all.optJSONObject(i);
            if (m != null && Store.chatOf(this, m) == cur) view.add(m);
        }
        drawPeople(cur);
        askApproval();
        String s = Store.status;
        if (s.isEmpty()) s = "⏳ بيتصل...";
        if (Store.chat(this) == 0 && Store.online) {
            s = "⏳ مستني الربط: من تليجرام افتح ‎@" + Store.prefs(this).getString("botUser", "") + "‎ واضغط Start";
        }
        if (Updater.ready(this) != null) s = "🔄 في تحديث جاهز — اضغط مطولاً هنا ← تحديث التطبيق\n" + s;
        status.setText(s);
        adapter.notifyDataSetChanged();
    }

    // ------------------------------------------------------------------ people (v3.4)

    private void drawPeople(long cur) {
        people.removeAllViews();
        org.json.JSONArray cs = Store.contacts(this);
        java.util.List<Long> ids = new java.util.ArrayList<>();
        ids.add(Store.chat(this));
        for (int i = 0; i < cs.length(); i++) if (cs.optJSONObject(i).optBoolean("ok")) ids.add(cs.optJSONObject(i).optLong("id"));
        if (ids.size() < 2) { ((View) people.getParent()).setVisibility(View.GONE); return; }
        ((View) people.getParent()).setVisibility(View.VISIBLE);
        for (final long id : ids) {
            int un = Store.unread(this, id);
            TextView chip = new TextView(this);
            chip.setText("👤 " + Store.nameOf(this, id) + (un > 0 ? "  🔴" + un : ""));
            chip.setTextSize(17);
            boolean on = id == cur;
            chip.setTextColor(on ? TEAL_DARK : Color.WHITE);
            chip.setPadding(dp(14), dp(6), dp(14), dp(6));
            chip.setBackgroundDrawable(round(on ? Color.WHITE : 0x33FFFFFF, 18));
            chip.setOnClickListener(v -> { Store.prefs(this).edit().putLong("cur", id).apply(); refresh(); });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
            lp.rightMargin = dp(6);
            people.addView(chip, lp);
        }
    }

    /** Someone new messaged the bot: ask here if she may chat with this phone. */
    private void askApproval() {
        if (asking) return;
        org.json.JSONArray cs = Store.contacts(this);
        for (int i = 0; i < cs.length(); i++) {
            final JSONObject o = cs.optJSONObject(i);
            if (o.optBoolean("ok")) continue;
            asking = true;
            final long id = o.optLong("id");
            final String name = o.optString("name");
            new AlertDialog.Builder(this).setTitle("👤 " + name)
                    .setMessage(name + " عايزة تكلّمك على «تواصل».\nتوافقي؟")
                    .setCancelable(false)
                    .setPositiveButton("✅ أيوه", (d, w) -> {
                        asking = false;
                        Store.putContact(this, id, name, true);
                        Store.prefs(this).edit().putLong("cur", id).apply();
                        tell(id, "✅ وافقت! اكتبي رسالتك هنا وهتوصلها على التليفون 💬");
                        refresh();
                    })
                    .setNegativeButton("لأ", (d, w) -> {
                        asking = false;
                        Store.removeContact(this, id);
                        String b = Store.prefs(this).getString("blocked", ",");
                        Store.prefs(this).edit().putString("blocked", b + id + ",").apply();
                        tell(id, "معلش، مش متاح دلوقتي.");
                        refresh();
                    }).show();
            return;
        }
    }

    private void tell(final long id, final String text) {
        new Thread(() -> {
            try { ChatService.call(this, "sendMessage", ChatService.f("chat_id", String.valueOf(id), "text", text), 20000); }
            catch (Throwable ignored) { }
        }).start();
    }

    private void peopleSettings() {
        final org.json.JSONArray cs = Store.contacts(this);
        if (cs.length() == 0) {
            new AlertDialog.Builder(this).setTitle("👥 الناس")
                    .setMessage("مفيش حد غير " + Store.nameOf(this, Store.chat(this)) + ".\n\nلو حد عايز يكلّمك: يفتح البوت ‎@"
                            + Store.prefs(this).getString("botUser", "") + "‎ في تليجرام ويبعت أي رسالة، وهيظهرلك هنا طلب توافقي عليه.")
                    .setPositiveButton("تمام", null).show();
            return;
        }
        String[] names = new String[cs.length()];
        for (int i = 0; i < cs.length(); i++) names[i] = "❌ شيل " + cs.optJSONObject(i).optString("name");
        new AlertDialog.Builder(this).setTitle("👥 الناس (دوسي على حد تشيليه)").setItems(names, (d, w) -> {
            final JSONObject o = cs.optJSONObject(w);
            confirm("تشيلي " + o.optString("name") + "؟ مش هتقدر تكلّمك تاني.", () -> {
                Store.removeContact(this, o.optLong("id"));
                String b = Store.prefs(this).getString("blocked", ",");
                Store.prefs(this).edit().putString("blocked", b + o.optLong("id") + ",").apply();
                refresh();
            });
        }).setNegativeButton("رجوع", null).show();
    }

    // ------------------------------------------------------------------ save / share a received photo

    private void messageMenu(final JSONObject m) {
        String path = m.optString("path");
        final File f = path.isEmpty() ? null : new File(path);
        String kind = m.optString("kind", "text");
        java.util.List<String> items = new java.util.ArrayList<>();
        final java.util.List<Runnable> acts = new java.util.ArrayList<>();
        if (f != null && f.exists() && (kind.equals("photo") || kind.equals("video"))) {
            items.add(kind.equals("photo") ? "💾 احفظ الصورة في المعرض" : "💾 احفظ الفيديو في المعرض");
            acts.add(() -> saveToGallery(f, kind.equals("photo")));
        }
        if (f != null && f.exists()) {
            items.add("📤 ابعتها لبرنامج تاني");
            acts.add(() -> share(f, m.optString("mime", "*/*")));
        }
        if (kind.equals("text") && !m.optString("text").isEmpty()) {
            items.add("📋 انسخ الكلام");
            acts.add(() -> {
                ((android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE))
                        .setPrimaryClip(android.content.ClipData.newPlainText("msg", m.optString("text")));
                Toast.makeText(this, "اتنسخ ✓", Toast.LENGTH_SHORT).show();
            });
        }
        if (items.isEmpty()) return;
        new AlertDialog.Builder(this).setItems(items.toArray(new String[0]), (d, w) -> acts.get(w).run()).show();
    }

    /** Copy to Pictures/Tawasol (or Movies/Tawasol) and tell the gallery about it. */
    private void saveToGallery(File f, boolean photo) {
        try {
            File dir = new File(android.os.Environment.getExternalStoragePublicDirectory(
                    photo ? android.os.Environment.DIRECTORY_PICTURES : android.os.Environment.DIRECTORY_MOVIES), "Tawasol");
            dir.mkdirs();
            File to = new File(dir, f.getName());
            if (!to.exists()) {
                java.io.InputStream in = new java.io.FileInputStream(f);
                java.io.OutputStream out = new java.io.FileOutputStream(to);
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                in.close();
                out.close();
            }
            android.media.MediaScannerConnection.scanFile(this, new String[]{to.getPath()}, null, null);
            Toast.makeText(this, "✅ اتحفظت في المعرض (Gallery) في فولدر Tawasol", Toast.LENGTH_LONG).show();
        } catch (Throwable t) {
            Toast.makeText(this, "⚠️ معرفش يحفظها", Toast.LENGTH_LONG).show();
        }
    }

    private void share(File f, String mime) {
        try {
            Intent i = new Intent(Intent.ACTION_SEND).setType(mime.isEmpty() ? "*/*" : mime)
                    .putExtra(Intent.EXTRA_STREAM, Uri.fromFile(f));
            startActivity(Intent.createChooser(i, "ابعتها بـ..."));
        } catch (Throwable t) {
            Toast.makeText(this, "⚠️ مفيش برنامج يستقبلها", Toast.LENGTH_LONG).show();
        }
    }

    private void settings() {
        final String[] items = {"🔠 تكبير الخط", "🔡 تصغير الخط", "🗑️ مسح الرسايل من الشاشة", "🔁 ربط بوت/شخص تاني", "📞 رقم الاتصال", "🔄 تحديث التطبيق (نسخة " + Updater.myName(this) + ")", "👥 الناس اللي بتكلّميهم", "💻 عن المطوّر (مشكلة أو اقتراح)"};
        new AlertDialog.Builder(this).setTitle("الإعدادات").setItems(items, (d, which) -> {
            if (which == 6) { peopleSettings(); return; }
            if (which == 7) { About.show(this, "تواصل"); return; } // who made it + contact (shared/About.java)
            if (which == 0 || which == 1) {
                int f = Math.max(14, Math.min(34, sp() + (which == 0 ? 3 : -3)));
                Store.prefs(this).edit().putInt("font", f).apply();
                input.setTextSize(f);
                adapter.notifyDataSetChanged();
            } else if (which == 2) {
                confirm("مسح كل الرسايل من التليفون ده؟", () -> Store.clear(this));
            } else if (which == 4) {
                askPhone();
            } else if (which == 5) {
                manualUpdate();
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

    // ------------------------------------------------------------------ call

    private void callPhone() {
        if (Store.cur(this) != Store.chat(this)) {
            Toast.makeText(this, "📞 الزرار ده بيتصل بـ" + Store.nameOf(this, Store.chat(this)) + " بس. اكتبيلها أو كلّميها 📹 فيديو.", Toast.LENGTH_LONG).show();
            return;
        }
        String num = Store.prefs(this).getString("phone", "");
        if (num.isEmpty()) { askPhone(); return; }
        Intent i = new Intent(Build.VERSION.SDK_INT >= 23 ? Intent.ACTION_DIAL : Intent.ACTION_CALL, Uri.parse("tel:" + num));
        try { startActivity(i); } catch (Throwable t) {
            try { startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + num))); } catch (Throwable ignored) { }
        }
        Store.add(this, Store.ME, "📞 بتصل بيك دلوقتي", Store.PENDING);
        ChatService.kick(this);
    }

    private void askPhone() {
        final EditText e = new EditText(this);
        e.setInputType(InputType.TYPE_CLASS_PHONE);
        e.setText(Store.prefs(this).getString("phone", ""));
        new AlertDialog.Builder(this).setTitle("رقم التليفون اللي زرار 📞 يتصل بيه")
                .setMessage("(أو صاحب البوت يبعت من تليجرام: ‎/phone 010...‎)")
                .setView(e)
                .setPositiveButton("حفظ", (d, w) -> Store.prefs(this).edit()
                        .putString("phone", e.getText().toString().replaceAll("[^0-9+]", "")).apply())
                .setNegativeButton("إلغاء", null).show();
    }

    // ------------------------------------------------------------------ attach

    private void attachMenu() {
        final String[] items = {"📷 صوّر صورة", "🖼️ صورة من المعرض", "🎬 صوّر فيديو", "🎞️ فيديو من المعرض", "📁 ملف"};
        new AlertDialog.Builder(this).setItems(items, (d, w) -> {
            try {
                Intent i;
                switch (w) {
                    case 0:
                        capture = new File(Store.mediaDir(this), "IMG_" + System.currentTimeMillis() + ".jpg");
                        i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, Uri.fromFile(capture));
                        startActivityForResult(i, REQ_PHOTO);
                        break;
                    case 1:
                        startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("image/*")
                                .addCategory(Intent.CATEGORY_OPENABLE), REQ_GALLERY);
                        break;
                    case 2:
                        capture = new File(Store.mediaDir(this), "VID_" + System.currentTimeMillis() + ".mp4");
                        i = new Intent(MediaStore.ACTION_VIDEO_CAPTURE)
                                .putExtra(MediaStore.EXTRA_OUTPUT, Uri.fromFile(capture))
                                .putExtra(MediaStore.EXTRA_VIDEO_QUALITY, 1)
                                .putExtra(MediaStore.EXTRA_DURATION_LIMIT, 180)
                                .putExtra(MediaStore.EXTRA_SIZE_LIMIT, 45_000_000L);
                        startActivityForResult(i, REQ_VIDEO);
                        break;
                    case 3:
                        startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("video/*")
                                .addCategory(Intent.CATEGORY_OPENABLE), REQ_VIDEO_PICK);
                        break;
                    default:
                        startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("*/*")
                                .addCategory(Intent.CATEGORY_OPENABLE), REQ_FILE);
                }
            } catch (Throwable t) {
                Toast.makeText(this, "مفيش برنامج على التليفون يعمل ده", Toast.LENGTH_LONG).show();
            }
        }).show();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (res != RESULT_OK) { if (capture != null && capture.length() == 0) capture.delete(); return; }
        final Uri uri = data != null ? data.getData() : null;
        final String kind = req == REQ_PHOTO || req == REQ_GALLERY ? "photo" : req == REQ_FILE ? "file" : "video";
        final File cap = capture;
        capture = null;
        Toast.makeText(this, "⏳ بيجهّز...", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            try {
                File f;
                if ((req == REQ_PHOTO || req == REQ_VIDEO) && cap != null && cap.exists() && cap.length() > 0) {
                    f = cap;
                } else if (uri != null) {
                    f = copyIn(uri);
                } else if (req == REQ_PHOTO && data != null && data.getExtras() != null
                        && data.getExtras().get("data") instanceof Bitmap) {
                    // Camera app ignored our file and returned only a small picture.
                    f = new File(Store.mediaDir(this), "IMG_" + System.currentTimeMillis() + ".jpg");
                    FileOutputStream out = new FileOutputStream(f);
                    ((Bitmap) data.getExtras().get("data")).compress(Bitmap.CompressFormat.JPEG, 92, out);
                    out.close();
                } else {
                    throw new Exception("no file");
                }
                String name = f.getName();
                if (uri != null && f != cap) name = displayName(uri, f.getName());
                String mime = mimeOf(name, uri);
                String k = kind;
                if (k.equals("file") && mime.startsWith("image/") && !mime.contains("gif")) k = "photo";
                else if (k.equals("file") && mime.startsWith("video/")) k = "video";
                if (k.equals("photo")) f = shrinkPhoto(f);
                JSONObject m = new JSONObject();
                m.put("who", Store.ME);
                m.put("kind", k);
                m.put("text", "");
                m.put("state", Store.PENDING);
                m.put("path", f.getPath());
                m.put("name", name);
                m.put("mime", mime);
                m.put("size", f.length());
                Store.add(this, m);
                ChatService.kick(this);
            } catch (Throwable t) {
                runOnUiThread(() -> Toast.makeText(this, "❌ معرفتش أجيب الملف", Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    /** Copy a picked file into our folder (the permission to read it can end when the picker closes). */
    private File copyIn(Uri uri) throws Exception {
        String name = displayName(uri, "file");
        File f = new File(Store.mediaDir(this), System.currentTimeMillis() % 100000 + "_" + name.replaceAll("[\\\\/:*?\"<>|]", "_"));
        InputStream in = getContentResolver().openInputStream(uri);
        FileOutputStream out = new FileOutputStream(f);
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        out.close();
        in.close();
        return f;
    }

    private String displayName(Uri uri, String def) {
        try (android.database.Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (Throwable ignored) { }
        String last = uri.getLastPathSegment();
        return last != null && last.contains(".") ? last : def;
    }

    private String mimeOf(String name, Uri uri) {
        String t = null;
        if (uri != null) try { t = getContentResolver().getType(uri); } catch (Throwable ignored) { }
        if (t == null && name.contains(".")) {
            t = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.US));
        }
        return t != null ? t : "application/octet-stream";
    }

    /** Big camera photos are cut down to ~1600 px so they go fast on a slow connection. */
    private File shrinkPhoto(File f) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getPath(), o);
            int big = Math.max(o.outWidth, o.outHeight);
            if (big <= 1800 && f.length() < 1_500_000) return f;
            o = new BitmapFactory.Options();
            o.inSampleSize = 1;
            while (big / (o.inSampleSize * 2) >= 1600) o.inSampleSize *= 2;
            Bitmap b = BitmapFactory.decodeFile(f.getPath(), o);
            if (b == null) return f;
            int w = b.getWidth(), h = b.getHeight(), mx = Math.max(w, h);
            if (mx > 1600) {
                Bitmap s = Bitmap.createScaledBitmap(b, w * 1600 / mx, h * 1600 / mx, true);
                if (s != b) b.recycle();
                b = s;
            }
            int rot = 0;
            try {
                int or = new android.media.ExifInterface(f.getPath()).getAttributeInt(
                        android.media.ExifInterface.TAG_ORIENTATION, 1);
                rot = or == 6 ? 90 : or == 3 ? 180 : or == 8 ? 270 : 0;
            } catch (Throwable ignored) { }
            if (rot != 0) {
                android.graphics.Matrix mtx = new android.graphics.Matrix();
                mtx.postRotate(rot);
                Bitmap r = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), mtx, true);
                if (r != b) b.recycle();
                b = r;
            }
            File out = new File(Store.mediaDir(this), "send_" + System.currentTimeMillis() + ".jpg");
            FileOutputStream os = new FileOutputStream(out);
            b.compress(Bitmap.CompressFormat.JPEG, 85, os);
            os.close();
            b.recycle();
            return out;
        } catch (Throwable t) {
            return f;
        }
    }

    // ------------------------------------------------------------------ voice

    private void recordVoice() {
        if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission("android.permission.RECORD_AUDIO") != 0) {
            requestPermissions(new String[]{"android.permission.RECORD_AUDIO"}, 2);
            return;
        }
        // Record raw sound, then turn it into a real Telegram voice note (OGG Opus) — m4a "voice" messages
        // don't play in Telegram.
        final File f = new File(getCacheDir(), "rec_" + System.currentTimeMillis() + ".pcm");
        final OggOpus.Rec rec = new OggOpus.Rec(f);
        try {
            rec.start();
        } catch (Throwable t) {
            f.delete();
            Toast.makeText(this, "❌ الميكروفون مش شغال", Toast.LENGTH_LONG).show();
            return;
        }
        final long start = System.currentTimeMillis();
        final TextView tv = new TextView(this);
        tv.setTextSize(30);
        tv.setGravity(Gravity.CENTER);
        tv.setPadding(0, dp(24), 0, dp(24));
        tv.setText("🔴 بيسجّل... 0:00");
        final android.os.Handler h = new android.os.Handler();
        final Runnable tick = new Runnable() {
            @Override public void run() {
                long sec = (System.currentTimeMillis() - start) / 1000;
                tv.setText(String.format(Locale.US, "🔴 بيسجّل... %d:%02d", sec / 60, sec % 60));
                if (sec < 300) h.postDelayed(this, 500);
            }
        };
        h.post(tick);
        final boolean[] done = {false};
        final AlertDialog dlg = new AlertDialog.Builder(this).setTitle("🎤 اتكلم دلوقتي").setView(tv)
                .setPositiveButton("✅ إرسال", null)
                .setNegativeButton("✖ إلغاء", null)
                .setCancelable(false).create();
        dlg.setOnShowListener(x -> {
            dlg.getButton(AlertDialog.BUTTON_POSITIVE).setTextSize(22);
            dlg.getButton(AlertDialog.BUTTON_NEGATIVE).setTextSize(22);
            dlg.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> finishVoice(dlg, rec, f, start, true, done, h, tick));
            dlg.getButton(AlertDialog.BUTTON_NEGATIVE).setOnClickListener(v -> finishVoice(dlg, rec, f, start, false, done, h, tick));
        });
        dlg.show();
    }

    private void finishVoice(AlertDialog dlg, OggOpus.Rec rec, File f, long start, boolean send,
                             boolean[] done, android.os.Handler h, Runnable tick) {
        if (done[0]) return;
        done[0] = true;
        h.removeCallbacks(tick);
        dlg.dismiss();
        rec.stop();
        if (!send || System.currentTimeMillis() - start < 800 || f.length() < 8000) {
            f.delete();
            if (send) Toast.makeText(this, "التسجيل قصير أوي", Toast.LENGTH_SHORT).show();
            return;
        }
        final Context app = getApplicationContext();
        Toast.makeText(this, "⏳ بيجهّز الرسالة الصوتية...", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            File ogg = new File(Store.mediaDir(app), "voice_" + System.currentTimeMillis() + ".ogg");
            try {
                int secs = OggOpus.encode(f, ogg);
                JSONObject m = new JSONObject();
                m.put("who", Store.ME);
                m.put("kind", "voice");
                m.put("text", "");
                m.put("state", Store.PENDING);
                m.put("path", ogg.getPath());
                m.put("name", ogg.getName());
                m.put("mime", "audio/ogg");
                m.put("size", ogg.length());
                m.put("secs", secs);
                Store.add(app, m);
                ChatService.kick(app);
            } catch (Throwable t) {
                ogg.delete();
                runOnUiThread(() -> Toast.makeText(app, "❌ معرفش يجهّز الصوت", Toast.LENGTH_LONG).show());
            } finally {
                f.delete();
            }
            runOnUiThread(() -> { if (adapter != null) adapter.notifyDataSetChanged(); });
        }).start();
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] p, int[] r) {
        if (req == 2 && r.length > 0 && r[0] == 0) recordVoice();
    }

    // ------------------------------------------------------------------ open / play

    private void open(JSONObject m) {
        String kind = m.optString("kind");
        if (kind.equals("ring")) { callPhone(); return; }
        String path = m.optString("path");
        if (path.isEmpty()) {
            String dl = m.optString("dl");
            Toast.makeText(this, dl.equals("big") ? "الملف كبير أوي (أكتر من 20 ميجا)"
                    : dl.equals("fail") ? "❌ معرفش ينزل الملف" : "⏳ لسه بينزل...", Toast.LENGTH_SHORT).show();
            return;
        }
        File f = new File(path);
        if (!f.exists()) { Toast.makeText(this, "الملف اتمسح", Toast.LENGTH_SHORT).show(); return; }
        if (kind.equals("voice") || kind.equals("audio")) { play(m, f); return; }
        if (Opener.isApk(f.getName())) {
            confirm("📲 تثبّت البرنامج ده؟\n" + m.optString("name") + "\n\nهتظهر شاشة التثبيت — دوس «Install».", () -> {
                try { Opener.install(this, f); } catch (Throwable t) {
                    Toast.makeText(this, "⚠️ لازم تشغّل Unknown sources من Settings ← Security", Toast.LENGTH_LONG).show();
                }
            });
            return;
        }
        Opener.open(this, f, m.optString("mime"));
    }

    private void play(JSONObject m, File f) {
        long id = m.optLong("id");
        boolean same = (player != null || oggPlayer != null) && playingId == id;
        stopPlayer();
        if (same) return;
        if (OggOpus.isOgg(f)) {
            // Telegram voice notes (OGG Opus): Android 4.4 can't play them itself, so we decode them.
            final OggOpus.Player[] me = new OggOpus.Player[1];
            me[0] = oggPlayer = new OggOpus.Player(f, ok -> runOnUiThread(() -> {
                if (oggPlayer == me[0]) stopPlayer();
                if (!ok) Toast.makeText(this, "❌ مش قادر يشغّل الصوت", Toast.LENGTH_LONG).show();
            }));
            playingId = id;
            adapter.notifyDataSetChanged();
            return;
        }
        try {
            player = new MediaPlayer();
            player.setDataSource(f.getPath());
            player.prepare();
            player.setOnCompletionListener(mp -> stopPlayer());
            player.start();
            playingId = id;
            adapter.notifyDataSetChanged();
        } catch (Throwable t) {
            stopPlayer();
            Toast.makeText(this, "❌ مش قادر يشغّل الصوت", Toast.LENGTH_LONG).show();
        }
    }

    private void stopPlayer() {
        if (player != null) {
            try { player.release(); } catch (Throwable ignored) { }
            player = null;
        }
        if (oggPlayer != null) {
            oggPlayer.stop();
            oggPlayer = null;
        }
        playingId = 0;
        adapter.notifyDataSetChanged();
    }

    @Override
    protected void onDestroy() {
        stopPlayer();
        super.onDestroy();
    }

    /** Small picture for a photo/video bubble, made in the background. */
    private Bitmap thumb(final String path, final boolean video) {
        Bitmap b = thumbs.get(path);
        if (b != null || loading.contains(path)) return b;
        loading.add(path);
        final int target = dp(220);
        new Thread(() -> {
            Bitmap r = null;
            try {
                if (video) {
                    r = ThumbnailUtils.createVideoThumbnail(path, MediaStore.Images.Thumbnails.MINI_KIND);
                } else {
                    BitmapFactory.Options o = new BitmapFactory.Options();
                    o.inJustDecodeBounds = true;
                    BitmapFactory.decodeFile(path, o);
                    o.inSampleSize = 1;
                    while (Math.max(o.outWidth, o.outHeight) / (o.inSampleSize * 2) >= target) o.inSampleSize *= 2;
                    o.inJustDecodeBounds = false;
                    r = BitmapFactory.decodeFile(path, o);
                }
            } catch (Throwable ignored) { }
            final Bitmap fr = r;
            runOnUiThread(() -> {
                if (fr != null) { thumbs.put(path, fr); loading.remove(path); }
                adapter.notifyDataSetChanged();
            });
        }).start();
        return null;
    }

    private static View bubble0(LinearLayout row) { return row.getChildAt(0); }

    private static String size(long b) {
        if (b <= 0) return "?";
        if (b < 1024 * 1024) return Math.max(1, b / 1024) + " ك.ب";
        return String.format(Locale.US, "%.1f م.ب", b / 1048576.0);
    }

    // ------------------------------------------------------------------ bubbles

    private class Adapter extends BaseAdapter {
        @Override public int getCount() { return view.size(); }
        @Override public Object getItem(int i) { return i < view.size() ? view.get(i) : null; }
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
                ImageView img = new ImageView(MainActivity.this);
                img.setAdjustViewBounds(true);
                img.setMaxWidth(dp(230));
                img.setMaxHeight(dp(260));
                img.setScaleType(ImageView.ScaleType.FIT_CENTER);
                bubble.addView(img, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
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
            String kind = m.optString("kind", "text");
            String text = m.optString("text");
            ImageView img = (ImageView) ((LinearLayout) row.getChildAt(0)).getChildAt(0);
            Bitmap bm = null;
            String path = m.optString("path");
            if ((kind.equals("photo") || kind.equals("video")) && !path.isEmpty()) bm = thumb(path, kind.equals("video"));
            img.setImageBitmap(bm);
            img.setVisibility(bm != null ? View.VISIBLE : View.GONE);
            if (!kind.equals("text")) {
                String dl = m.optString("dl");
                String label;
                switch (kind) {
                    case "photo": label = bm != null ? "" : "📷 صورة"; break;
                    case "video": label = "🎬 فيديو ▶️ (دوس عشان يشتغل)"; break;
                    case "voice": label = (playingId == m.optLong("id") ? "⏹️ وقف" : "▶️ رسالة صوتية")
                            + (m.has("secs") ? "  " + m.optLong("secs") + " ث" : ""); break;
                    case "audio": label = (playingId == m.optLong("id") ? "⏹️ " : "🎵 ") + m.optString("name"); break;
                    case "ring": label = ""; break;
                    default: label = (Opener.isApk(m.optString("name")) ? "📲 برنامج: " : "📁 ") + m.optString("name")
                            + "  (" + size(m.optLong("size")) + ")" + (Opener.isApk(m.optString("name")) && !path.isEmpty() ? "\nدوس هنا عشان تثبّته" : "");
                }
                if (!mine && path.isEmpty() && !kind.equals("ring")) {
                    label += dl.equals("big") ? "\n⚠️ كبير أوي ومينفعش ينزل" : dl.equals("fail") ? "\n❌ منزلش" : "\n⏳ بينزل...";
                }
                text = label + (label.isEmpty() || text.isEmpty() ? "" : "\n") + text;
            }
            body.setVisibility(text.isEmpty() ? View.GONE : View.VISIBLE);
            body.setText(text);
            body.setTextSize(sp());
            long t = m.optLong("time");
            boolean today = System.currentTimeMillis() - t < 20 * 3600 * 1000L;
            String when = (today ? timeFmt : dayFmt).format(new Date(t));
            String st = m.optString("state");
            meta.setText(mine ? when + (Store.SENT.equals(st) ? "  ✓ اتبعتت" : st.equals("big") ? "  ⚠️ كبير أوي (أكتر من 50 ميجا)"
                    : st.equals("fail") ? "  ❌ الملف اتمسح" : kind.equals("text") ? "  ⏳ لسه" : "  ⏳ بيترفع...") : when);
            bubble0(row).setBackgroundDrawable(round(kind.equals("ring") ? 0xFFFFE0B2 : mine ? 0xFFDCF8C6 : Color.WHITE, 14));
            View bubble = row.getChildAt(0);
            LinearLayout.LayoutParams lp = (LinearLayout.LayoutParams) bubble.getLayoutParams();
            lp.gravity = mine ? Gravity.RIGHT : Gravity.LEFT;
            if (mine) { lp.leftMargin = dp(40); lp.rightMargin = 0; } else { lp.rightMargin = dp(40); lp.leftMargin = 0; }
            bubble.setLayoutParams(lp);
            ((LinearLayout) bubble).setGravity(mine ? Gravity.RIGHT : Gravity.LEFT);
            return row;
        }
    }
}
