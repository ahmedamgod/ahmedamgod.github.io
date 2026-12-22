package io.github.ahmedamgod.studio;

import io.github.ahmedamgod.shared.About;
import io.github.ahmedamgod.shared.Gate;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioManager;
import android.media.audiofx.Equalizer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.InputMethodManager;
import android.widget.BaseAdapter;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** One screen: the song list (all / favorites, search) and the player at the bottom. UI built in code. */
public class MainActivity extends Activity {

    static volatile MainActivity visible;
    private static final int BG = 0xFF1A1033, CARD = 0xFF2A1B4D, PINK = 0xFFE91E63, SOFT = 0xFFB39DDB;

    private List<Library.Song> all = new ArrayList<>(), shown = new ArrayList<>();
    private Set<String> favs;
    private boolean favTab;
    private String query = "";
    private final Adapter adapter = new Adapter();
    private ListView list;
    private TextView tabAll, tabFav, empty, nowTitle, nowSub, tPos, tDur, playBtn, shufBtn, repBtn, sleepBtn;
    private EditText search;
    private SeekBar seek;
    private boolean dragging;
    private final Handler h = new Handler();

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("studio", MODE_PRIVATE); }

    static void toast(final Context c, final String t) {
        new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(c.getApplicationContext(), t, Toast.LENGTH_LONG).show());
    }

    private int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    private TextView tv(String text, float sp, int color) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(sp);
        t.setTextColor(color);
        return t;
    }

    private GradientDrawable round(int color, float r) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(r));
        return g;
    }

    private TextView button(String text, float sp, int bg) {
        TextView b = tv(text, sp, Color.WHITE);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(10), dp(8), dp(10), dp(8));
        if (bg != 0) b.setBackgroundDrawable(round(bg, 22));
        return b;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Gate.attach(this, "studio"); // remote update/stop switch (gate.json)
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        PlayerService.shuffle = prefs(this).getBoolean("shuffle", false);
        PlayerService.repeat = prefs(this).getInt("repeat", 1);
        favs = Library.favs(this);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);

        // header
        LinearLayout head = new LinearLayout(this);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setPadding(dp(14), dp(10), dp(8), dp(10));
        head.setBackgroundColor(0xFF4A148C);
        TextView title = tv("🎵 ستوديو الأغاني", 23, Color.WHITE);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        head.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        TextView find = button("🔍", 22, 0);
        find.setOnClickListener(v -> toggleSearch());
        head.addView(find);
        TextView menu = button("⋮", 26, 0);
        menu.setOnClickListener(v -> menu());
        head.addView(menu);
        root.addView(head);

        search = new EditText(this);
        search.setHint("اكتب اسم الأغنية أو المطرب...");
        search.setTextSize(19);
        search.setSingleLine(true);
        search.setTextColor(Color.BLACK);
        search.setHintTextColor(0xFF888888);
        search.setBackgroundDrawable(round(Color.WHITE, 20));
        search.setPadding(dp(14), dp(8), dp(14), dp(8));
        search.setVisibility(View.GONE);
        search.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable e) { query = e.toString().trim().toLowerCase(Locale.getDefault()); filter(); }
        });
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(-1, -2);
        slp.setMargins(dp(10), dp(8), dp(10), 0);
        root.addView(search, slp);

        // tabs
        LinearLayout tabs = new LinearLayout(this);
        tabs.setPadding(dp(8), dp(8), dp(8), dp(4));
        tabAll = button("", 18, 0);
        tabFav = button("", 18, 0);
        tabAll.setOnClickListener(v -> { favTab = false; filter(); });
        tabFav.setOnClickListener(v -> { favTab = true; filter(); });
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, -2, 1);
        tlp.setMargins(dp(4), 0, dp(4), 0);
        tabs.addView(tabAll, tlp);
        tabs.addView(tabFav, new LinearLayout.LayoutParams(tlp));
        root.addView(tabs);

        // list
        LinearLayout mid = new LinearLayout(this);
        mid.setOrientation(LinearLayout.VERTICAL);
        list = new ListView(this);
        list.setAdapter(adapter);
        list.setDivider(null);
        list.setCacheColorHint(Color.TRANSPARENT);
        list.setOnItemClickListener((p, v, pos, id) -> play(pos));
        list.setOnItemLongClickListener((p, v, pos, id) -> { songMenu(shown.get(pos)); return true; });
        empty = tv("", 19, SOFT);
        empty.setGravity(Gravity.CENTER);
        empty.setPadding(dp(24), dp(40), dp(24), dp(24));
        mid.addView(empty, new LinearLayout.LayoutParams(-1, -2));
        mid.addView(list, new LinearLayout.LayoutParams(-1, -1));
        root.addView(mid, new LinearLayout.LayoutParams(-1, 0, 1));

        // player
        LinearLayout pl = new LinearLayout(this);
        pl.setOrientation(LinearLayout.VERTICAL);
        pl.setPadding(dp(12), dp(10), dp(12), dp(10));
        pl.setBackgroundColor(0xFF311B92);
        nowTitle = tv("اختار أغنية 🎶", 20, Color.WHITE);
        nowTitle.setTypeface(Typeface.DEFAULT_BOLD);
        nowTitle.setSingleLine(true);
        nowTitle.setEllipsize(TextUtils.TruncateAt.MARQUEE);
        nowTitle.setMarqueeRepeatLimit(-1);
        nowTitle.setSelected(true);
        nowTitle.setGravity(Gravity.CENTER);
        pl.addView(nowTitle, new LinearLayout.LayoutParams(-1, -2));
        nowSub = tv("", 15, SOFT);
        nowSub.setGravity(Gravity.CENTER);
        nowSub.setSingleLine(true);
        pl.addView(nowSub, new LinearLayout.LayoutParams(-1, -2));
        LinearLayout sr = new LinearLayout(this);
        sr.setGravity(Gravity.CENTER_VERTICAL);
        tPos = tv("0:00", 14, SOFT);
        tDur = tv("0:00", 14, SOFT);
        seek = new SeekBar(this);
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar s, int p, boolean user) { if (user) tPos.setText(Library.time(p)); }
            @Override public void onStartTrackingTouch(SeekBar s) { dragging = true; }
            @Override public void onStopTrackingTouch(SeekBar s) {
                dragging = false;
                if (PlayerService.I != null) PlayerService.I.seek(s.getProgress());
            }
        });
        sr.addView(tPos);
        sr.addView(seek, new LinearLayout.LayoutParams(0, -2, 1));
        sr.addView(tDur);
        sr.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        pl.addView(sr, new LinearLayout.LayoutParams(-1, -2));

        LinearLayout ctl = new LinearLayout(this);
        ctl.setGravity(Gravity.CENTER);
        ctl.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        shufBtn = button("🔀", 24, 0);
        TextView prev = button("⏮", 30, 0);
        playBtn = button("▶", 34, PINK);
        TextView next = button("⏭", 30, 0);
        repBtn = button("🔁", 24, 0);
        shufBtn.setOnClickListener(v -> {
            PlayerService.shuffle = !PlayerService.shuffle;
            prefs(this).edit().putBoolean("shuffle", PlayerService.shuffle).apply();
            Toast.makeText(this, PlayerService.shuffle ? "🔀 عشوائي" : "➡ بالترتيب", Toast.LENGTH_SHORT).show();
            refreshPlayer();
        });
        repBtn.setOnClickListener(v -> {
            PlayerService.repeat = (PlayerService.repeat + 1) % 3;
            prefs(this).edit().putInt("repeat", PlayerService.repeat).apply();
            Toast.makeText(this, PlayerService.repeat == 0 ? "تقف في آخر القايمة" : PlayerService.repeat == 1 ? "🔁 تعيد القايمة كلها" : "🔂 تعيد الأغنية دي بس", Toast.LENGTH_SHORT).show();
            refreshPlayer();
        });
        prev.setOnClickListener(v -> PlayerService.start(this, PlayerService.PREV));
        next.setOnClickListener(v -> PlayerService.start(this, PlayerService.NEXT));
        playBtn.setOnClickListener(v -> playPause());
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(dp(58), dp(58));
        clp.setMargins(dp(6), 0, dp(6), 0);
        ctl.addView(shufBtn, new LinearLayout.LayoutParams(clp));
        ctl.addView(prev, new LinearLayout.LayoutParams(clp));
        LinearLayout.LayoutParams big = new LinearLayout.LayoutParams(dp(74), dp(74));
        big.setMargins(dp(8), 0, dp(8), 0);
        ctl.addView(playBtn, big);
        ctl.addView(next, new LinearLayout.LayoutParams(clp));
        ctl.addView(repBtn, new LinearLayout.LayoutParams(clp));
        pl.addView(ctl, new LinearLayout.LayoutParams(-1, -2));

        LinearLayout extra = new LinearLayout(this);
        extra.setGravity(Gravity.CENTER);
        extra.setPadding(0, dp(8), 0, 0);
        TextView studio = button("🎧 الستوديو (الصوت)", 17, 0xFF5E35B1);
        studio.setOnClickListener(v -> studio());
        sleepBtn = button("⏰ مؤقت", 17, 0xFF5E35B1);
        sleepBtn.setOnClickListener(v -> sleep());
        LinearLayout.LayoutParams elp = new LinearLayout.LayoutParams(-2, -2);
        elp.setMargins(dp(6), 0, dp(6), 0);
        extra.addView(studio, elp);
        extra.addView(sleepBtn, new LinearLayout.LayoutParams(elp));
        pl.addView(extra);
        root.addView(pl);

        setContentView(root);
        askPermissions();
        reload();
        handleOpen(getIntent());
        new Thread(() -> Updater.check(this, false)).start();
    }

    // ------------------------------------------------------------------ library

    private void askPermissions() {
        if (Build.VERSION.SDK_INT >= 33) {
            requestPermissions(new String[]{"android.permission.READ_MEDIA_AUDIO", "android.permission.POST_NOTIFICATIONS"}, 1);
        } else if (Build.VERSION.SDK_INT >= 23) {
            requestPermissions(new String[]{"android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE"}, 1);
        }
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] p, int[] r) { reload(); }

    private void reload() {
        empty.setText("⏳ بيدوّر على الأغاني...");
        new Thread(() -> {
            final List<Library.Song> songs = Library.load(this);
            runOnUiThread(() -> {
                all = songs;
                filter();
            });
        }).start();
    }

    private void filter() {
        List<Library.Song> out = new ArrayList<>();
        int nFav = 0;
        for (Library.Song s : all) {
            boolean fav = favs.contains(s.path);
            if (fav) nFav++;
            if (favTab && !fav) continue;
            if (!query.isEmpty() && !(s.title + " " + s.artist + " " + s.path).toLowerCase(Locale.getDefault()).contains(query)) continue;
            out.add(s);
        }
        shown = out;
        tabAll.setText("🎵 كل الأغاني (" + all.size() + ")");
        tabFav.setText("❤ المفضلة (" + nFav + ")");
        tabAll.setBackgroundDrawable(round(favTab ? CARD : PINK, 20));
        tabFav.setBackgroundDrawable(round(favTab ? PINK : CARD, 20));
        if (!shown.isEmpty()) empty.setVisibility(View.GONE);
        else {
            empty.setVisibility(View.VISIBLE);
            empty.setText(!query.isEmpty() ? "مفيش أغنية بالاسم ده 🔍"
                    : favTab ? "لسه مفيش أغاني في المفضلة.\nدوس على ♡ جنب أي أغنية تحبها ❤"
                    : "مفيش أغاني على التليفون لسه 🎶\n\nأي أغنية توصلك في «تواصل» أو تنزل على التليفون هتظهر هنا لوحدها.\n\nلو لسه مظهرتش دوس ⋮ ← «دوّر على الأغاني تاني».");
        }
        adapter.notifyDataSetChanged();
    }

    private void play(int pos) {
        Library.Song s = shown.get(pos);
        Library.Song cur = PlayerService.current();
        if (cur != null && cur.path.equals(s.path) && PlayerService.I != null) { playPause(); return; }
        PlayerService.playList(this, shown, pos, 0);
        refreshPlayer();
    }

    private void playPause() {
        if (PlayerService.I != null && PlayerService.current() != null) { PlayerService.start(this, PlayerService.TOGGLE); return; }
        // nothing loaded: continue the last song, or start the list
        if (shown.isEmpty()) { Toast.makeText(this, "مفيش أغاني لسه 🎶", Toast.LENGTH_SHORT).show(); return; }
        String last = prefs(this).getString("last", "");
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).path.equals(last)) { PlayerService.playList(this, all, i, prefs(this).getInt("lastPos", 0)); return; }
        }
        PlayerService.playList(this, shown, 0, 0);
    }

    /** Opened from another app ("open with" an audio file). */
    private void handleOpen(Intent i) {
        if (i == null || !Intent.ACTION_VIEW.equals(i.getAction()) || i.getData() == null) return;
        Uri u = i.getData();
        Library.Song s = new Library.Song();
        s.path = "file".equals(u.getScheme()) ? u.getPath() : u.toString();
        String name = u.getLastPathSegment() == null ? "أغنية" : u.getLastPathSegment();
        s.title = name.replaceAll("\\.[A-Za-z0-9]+$", "");
        s.artist = "";
        if (!"file".equals(u.getScheme())) {
            // content:// → play through a one-song queue using the uri itself
            s.id = 0;
            s.path = u.toString();
        }
        List<Library.Song> q = new ArrayList<>();
        q.add(s);
        PlayerService.playList(this, q, 0, 0);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        handleOpen(i);
    }

    private void toggleSearch() {
        InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (search.getVisibility() == View.VISIBLE) {
            search.setText("");
            search.setVisibility(View.GONE);
            im.hideSoftInputFromWindow(search.getWindowToken(), 0);
        } else {
            search.setVisibility(View.VISIBLE);
            search.requestFocus();
            im.showSoftInput(search, 0);
        }
    }

    private void toggleFav(Library.Song s) {
        if (favs.contains(s.path)) favs.remove(s.path); else favs.add(s.path);
        Library.saveFavs(this, favs);
        filter();
    }

    private void songMenu(final Library.Song s) {
        final boolean fav = favs.contains(s.path);
        String[] items = {fav ? "💔 شيلها من المفضلة" : "❤ ضيفها للمفضلة", "▶ شغّلها", "❌ امسحها من التليفون"};
        new AlertDialog.Builder(this).setTitle(s.title).setItems(items, (d, w) -> {
            if (w == 0) toggleFav(s);
            else if (w == 1) { int i = shown.indexOf(s); if (i >= 0) play(i); }
            else confirmDelete(s);
        }).show();
    }

    private void confirmDelete(final Library.Song s) {
        new AlertDialog.Builder(this).setTitle("تمسح الأغنية دي؟").setMessage(s.title + "\n\nهتتمسح من التليفون خالص.")
                .setPositiveButton("امسح", (d, w) -> {
                    boolean ok = new File(s.path).delete();
                    try { if (s.id > 0) getContentResolver().delete(s.uri(), null, null); ok = ok || !new File(s.path).exists(); } catch (Throwable ignored) { }
                    Toast.makeText(this, ok ? "اتمسحت" : "⚠️ معرفش يمسحها", Toast.LENGTH_SHORT).show();
                    if (ok) { all.remove(s); favs.remove(s.path); Library.saveFavs(this, favs); filter(); }
                })
                .setNegativeButton("لأ", null).show();
    }

    // ------------------------------------------------------------------ player panel

    void refreshPlayer() {
        Library.Song s = PlayerService.current();
        if (s == null) {
            String last = prefs(this).getString("last", "");
            Library.Song l = null;
            for (Library.Song x : all) if (x.path.equals(last)) l = x;
            nowTitle.setText(l != null ? l.title : "اختار أغنية 🎶");
            nowSub.setText(l != null ? "دوس ▶ تكمّل من مكان ما وقفت" : "");
        } else {
            if (!nowTitle.getText().toString().equals(s.title)) nowTitle.setText(s.title);
            nowSub.setText(s.artist.isEmpty() ? (PlayerService.idx + 1) + " من " + PlayerService.queue.size() : s.artist);
        }
        boolean on = PlayerService.playing();
        playBtn.setText(on ? "❚❚" : "▶");
        shufBtn.setAlpha(PlayerService.shuffle ? 1f : 0.35f);
        repBtn.setText(PlayerService.repeat == 2 ? "🔂" : "🔁");
        repBtn.setAlpha(PlayerService.repeat == 0 ? 0.35f : 1f);
        long left = PlayerService.sleepAt - System.currentTimeMillis();
        sleepBtn.setText(PlayerService.sleepAt > 0 && left > 0 ? "⏰ " + Library.time((int) left) : "⏰ مؤقت");
        PlayerService p = PlayerService.I;
        int dur = p != null ? p.dur() : 0, pos = p != null ? p.pos() : 0;
        seek.setMax(Math.max(1, dur));
        if (!dragging) { seek.setProgress(pos); tPos.setText(Library.time(pos)); }
        tDur.setText(Library.time(dur));
        adapter.notifyDataSetChanged();
    }

    private final Runnable ticker = new Runnable() {
        @Override public void run() {
            refreshPlayerLight();
            h.postDelayed(this, 500);
        }
    };

    private void refreshPlayerLight() {
        PlayerService p = PlayerService.I;
        if (p == null) return;
        int dur = p.dur(), pos = p.pos();
        seek.setMax(Math.max(1, dur));
        if (!dragging) { seek.setProgress(pos); tPos.setText(Library.time(pos)); }
        tDur.setText(Library.time(dur));
        if (PlayerService.sleepAt > 0) {
            long left = PlayerService.sleepAt - System.currentTimeMillis();
            sleepBtn.setText(left > 0 ? "⏰ " + Library.time((int) left) : "⏰ مؤقت");
        }
    }

    private void sleep() {
        final int[] mins = {0, 15, 30, 45, 60, 90};
        String[] items = {"❌ من غير مؤقت", "ربع ساعة", "نص ساعة", "45 دقيقة", "ساعة", "ساعة ونص"};
        new AlertDialog.Builder(this).setTitle("⏰ الأغاني تقف بعد قد إيه؟").setItems(items, (d, w) -> {
            PlayerService.setSleep(mins[w]);
            if (mins[w] > 0) Toast.makeText(this, "😴 الأغاني هتقف بعد " + items[w], Toast.LENGTH_SHORT).show();
            refreshPlayer();
        }).show();
    }

    // ------------------------------------------------------------------ the "studio": sound effects

    private static String presetName(String en) {
        String[][] m = {{"Normal", "عادي"}, {"Classical", "كلاسيك"}, {"Dance", "رقص"}, {"Flat", "مسطّح"}, {"Folk", "شعبي"},
                {"Heavy Metal", "ميتال"}, {"Hip Hop", "هيب هوب"}, {"Jazz", "جاز"}, {"Pop", "بوب"}, {"Rock", "روك"}};
        for (String[] x : m) if (x[0].equalsIgnoreCase(en)) return x[1];
        return en;
    }

    private void studio() {
        final PlayerService p = PlayerService.I;
        if (p == null || p.eq == null && p.bass == null) {
            Toast.makeText(this, p == null ? "شغّل أغنية الأول 🎶" : "التليفون ده مفيهوش تحكم في الصوت 😕", Toast.LENGTH_LONG).show();
            return;
        }
        final SharedPreferences sp = prefs(this);
        ScrollView sv = new ScrollView(this);
        final LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(16), dp(10), dp(16), dp(10));
        sv.addView(box);

        final TextView onOff = button("", 18, 0);
        box.addView(onOff, new LinearLayout.LayoutParams(-1, -2));
        final List<SeekBar> bands = new ArrayList<>();
        final List<TextView> presets = new ArrayList<>();
        final Runnable paint = () -> {
            boolean on = sp.getBoolean("fx", false);
            onOff.setText(on ? "✅ الستوديو شغال — دوس تقفله" : "⭕ الستوديو مقفول — دوس تشغّله");
            onOff.setBackgroundDrawable(round(on ? 0xFF43A047 : 0xFF757575, 20));
            int pr = sp.getInt("preset", -1);
            for (int i = 0; i < presets.size(); i++) presets.get(i).setBackgroundDrawable(round(i == pr ? PINK : 0xFF5E35B1, 16));
            if (p.eq != null) {
                for (short b = 0; b < bands.size(); b++) {
                    try { bands.get(b).setProgress(p.eq.getBandLevel(b) - p.eq.getBandLevelRange()[0]); } catch (Throwable ignored) { }
                }
            }
        };
        onOff.setOnClickListener(v -> {
            sp.edit().putBoolean("fx", !sp.getBoolean("fx", false)).apply();
            PlayerService.Effects.apply(p);
            paint.run();
        });

        if (p.eq != null) {
            try {
                Equalizer eq = p.eq;
                box.addView(label("🎼 اختار ستايل:"));
                LinearLayout row = null;
                for (short i = 0; i < eq.getNumberOfPresets(); i++) {
                    if (i % 3 == 0) { row = new LinearLayout(this); box.addView(row); }
                    final short ii = i;
                    TextView b = button(presetName(eq.getPresetName(i)), 16, 0xFF5E35B1);
                    b.setOnClickListener(v -> {
                        sp.edit().putInt("preset", ii).putBoolean("fx", true).apply();
                        PlayerService.Effects.apply(p);
                        paint.run();
                    });
                    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, -2, 1);
                    lp.setMargins(dp(3), dp(3), dp(3), dp(3));
                    row.addView(b, lp);
                    presets.add(b);
                }
                box.addView(label("🎵 أو ظبطه بإيدك (الصوت التخين ← الرفيع):"));
                final short lo = eq.getBandLevelRange()[0], hi = eq.getBandLevelRange()[1];
                for (short b = 0; b < eq.getNumberOfBands(); b++) {
                    final short bb = b;
                    int hz = eq.getCenterFreq(b) / 1000;
                    LinearLayout r = new LinearLayout(this);
                    r.setGravity(Gravity.CENTER_VERTICAL);
                    TextView f = tv(hz >= 1000 ? (hz / 1000) + " kHz" : hz + " Hz", 14, Color.DKGRAY);
                    f.setMinWidth(dp(64));
                    r.addView(f);
                    SeekBar s = new SeekBar(this);
                    s.setMax(hi - lo);
                    s.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                        @Override public void onProgressChanged(SeekBar sb, int v, boolean user) {
                            if (!user) return;
                            try {
                                SharedPreferences.Editor e = sp.edit().putInt("preset", -1).putBoolean("fx", true);
                                for (short k = 0; k < p.eq.getNumberOfBands(); k++) e.putInt("band" + k, p.eq.getBandLevel(k));
                                e.putInt("band" + bb, v + lo).apply();
                                PlayerService.Effects.apply(p);
                                onOff.setText("✅ الستوديو شغال — دوس تقفله");
                                onOff.setBackgroundDrawable(round(0xFF43A047, 20));
                                for (TextView t : presets) t.setBackgroundDrawable(round(0xFF5E35B1, 16));
                            } catch (Throwable ignored) { }
                        }
                        @Override public void onStartTrackingTouch(SeekBar sb) { }
                        @Override public void onStopTrackingTouch(SeekBar sb) { }
                    });
                    r.addView(s, new LinearLayout.LayoutParams(0, -2, 1));
                    bands.add(s);
                    box.addView(r);
                }
            } catch (Throwable ignored) { }
        }
        if (p.bass != null) box.addView(effectBar("🔊 البيز (الدُم دُم):", "bass", p, onOff));
        if (p.virt != null) box.addView(effectBar("🎧 صوت محيطي (أحلى في السماعة):", "virt", p, onOff));
        paint.run();
        new AlertDialog.Builder(this).setTitle("🎧 الستوديو").setView(sv).setPositiveButton("تمام", null).show();
    }

    private TextView label(String t) {
        TextView l = tv(t, 16, Color.BLACK);
        l.setPadding(0, dp(12), 0, dp(4));
        l.setTypeface(Typeface.DEFAULT_BOLD);
        return l;
    }

    private View effectBar(String title, final String key, final PlayerService p, final TextView onOff) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.addView(label(title));
        SeekBar s = new SeekBar(this);
        s.setMax(1000);
        s.setProgress(prefs(this).getInt(key, 0));
        s.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar sb, int v, boolean user) {
                if (!user) return;
                prefs(MainActivity.this).edit().putInt(key, v).putBoolean("fx", true).apply();
                PlayerService.Effects.apply(p);
                onOff.setText("✅ الستوديو شغال — دوس تقفله");
                onOff.setBackgroundDrawable(round(0xFF43A047, 20));
            }
            @Override public void onStartTrackingTouch(SeekBar sb) { }
            @Override public void onStopTrackingTouch(SeekBar sb) { }
        });
        c.addView(s);
        return c;
    }

    // ------------------------------------------------------------------ menu

    private void menu() {
        String[] items = {"🔄 دوّر على الأغاني تاني", "⬆ تحديث البرنامج", "ℹ عن البرنامج", "📞 كلّم المطوّر (مشكلة أو اقتراح)"};
        new AlertDialog.Builder(this).setItems(items, (d, w) -> {
            if (w == 0) reload();
            else if (w == 1) {
                Toast.makeText(this, "🔎 بيدوّر على تحديث...", Toast.LENGTH_SHORT).show();
                new Thread(() -> {
                    String r = Updater.check(this, true);
                    runOnUiThread(() -> {
                        if ("ready".equals(r)) Updater.offer(this);
                        else Toast.makeText(this, "latest".equals(r) ? "✅ عندك آخر نسخة" : "⚠️ " + r, Toast.LENGTH_LONG).show();
                    });
                }).start();
            } else if (w == 3) {
                About.show(this, "ستوديو الأغاني"); // who made it + contact (shared/About.java)
            } else {
                new AlertDialog.Builder(this).setTitle("🎵 ستوديو الأغاني")
                        .setMessage("نسخة " + Updater.myName(this) + "\n\n• دوس على أغنية تشتغل.\n• ضغطة طويلة على أغنية: مفضلة أو مسح.\n"
                                + "• 🎧 الستوديو: تظبط الصوت والبيز.\n• ⏰ المؤقت: الأغاني تقف لوحدها لو هتنامي.\n"
                                + "• الأغاني اللي توصلك في «تواصل» بتظهر هنا لوحدها.")
                        .setPositiveButton("تمام", null).show();
            }
        }).show();
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = this;
        favs = Library.favs(this);
        refreshPlayer();
        h.post(ticker);
        if (Updater.ready(this) != null) Updater.offer(this);
    }

    @Override
    protected void onPause() {
        if (visible == this) visible = null;
        h.removeCallbacks(ticker);
        super.onPause();
    }

    @Override
    public void onBackPressed() {
        if (search.getVisibility() == View.VISIBLE) { toggleSearch(); return; }
        moveTaskToBack(true);     // keep the music playing
    }

    // ------------------------------------------------------------------ list rows

    private class Adapter extends BaseAdapter {
        @Override public int getCount() { return shown.size(); }
        @Override public Object getItem(int i) { return shown.get(i); }
        @Override public long getItemId(int i) { return i; }

        @Override
        public View getView(int i, View v, ViewGroup parent) {
            Holder hd;
            if (v == null) {
                LinearLayout row = new LinearLayout(MainActivity.this);
                row.setGravity(Gravity.CENTER_VERTICAL);
                row.setPadding(dp(12), dp(10), dp(6), dp(10));
                hd = new Holder();
                hd.icon = tv("🎵", 24, Color.WHITE);
                row.addView(hd.icon);
                LinearLayout txt = new LinearLayout(MainActivity.this);
                txt.setOrientation(LinearLayout.VERTICAL);
                txt.setPadding(dp(12), 0, dp(8), 0);
                hd.title = tv("", 18, Color.WHITE);
                hd.title.setSingleLine(true);
                hd.title.setEllipsize(TextUtils.TruncateAt.END);
                hd.sub = tv("", 14, SOFT);
                hd.sub.setSingleLine(true);
                txt.addView(hd.title);
                txt.addView(hd.sub);
                row.addView(txt, new LinearLayout.LayoutParams(0, -2, 1));
                hd.fav = tv("♡", 28, PINK);
                hd.fav.setPadding(dp(12), 0, dp(12), 0);
                hd.fav.setFocusable(false);
                row.addView(hd.fav);
                row.setTag(hd);
                v = row;
            } else hd = (Holder) v.getTag();
            final Library.Song s = shown.get(i);
            Library.Song cur = PlayerService.current();
            boolean now = cur != null && cur.path.equals(s.path);
            v.setBackgroundDrawable(round(now ? 0xFF4A2D7A : (i % 2 == 0 ? BG : 0xFF20143D), 0));
            hd.icon.setText(now ? (PlayerService.playing() ? "🔊" : "❚❚") : "🎵");
            hd.title.setText(s.title);
            hd.title.setTextColor(now ? 0xFFFF80AB : Color.WHITE);
            String sub = s.artist;
            if (s.dur > 0) sub = (sub.isEmpty() ? "" : sub + "  •  ") + Library.time(s.dur);
            hd.sub.setText(sub.isEmpty() ? "🎶" : sub);
            boolean fav = favs.contains(s.path);
            hd.fav.setText(fav ? "❤" : "♡");
            hd.fav.setOnClickListener(x -> toggleFav(s));
            return v;
        }
    }

    private static class Holder { TextView icon, title, sub, fav; }
}
