package io.github.ahmedamgod.dawarli;

import io.github.ahmedamgod.shared.About;
import io.github.ahmedamgod.shared.Gate;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.text.InputType;
import android.util.LruCache;
import android.util.Size;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {

    private static final int REQ_VOICE = 1, REQ_PERMS = 2, REQ_CALL = 3, REQ_TRASH = 4, REQ_RESTORE = 5;
    static final int PURPLE = 0xFF5B3FD6, BG = 0xFFF4F5FB, INK = 0xFF1B1B1F, GRAY = 0xFF6B6F80;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final ExecutorService thumbs = Executors.newFixedThreadPool(3);
    private final LruCache<Long, Bitmap> cache = new LruCache<Long, Bitmap>(48 * 1024 * 1024) {
        @Override protected int sizeOf(Long k, Bitmap b) { return b.getByteCount(); }
    };

    private EditText input;
    private TextView status, understood;
    private LinearLayout results;
    private ScrollView scroll;
    private TextToSpeech tts;
    private boolean ttsReady;
    private int generation;
    private Query pendingCall;
    private List<Long> pendingTrash;
    private Query lastDupes;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("dawarli", MODE_PRIVATE); }

    private int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    // ───────────────────────── screen ─────────────────────────

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Gate.attach(this, "dawarli"); // remote update/stop switch (gate.json)
        getWindow().setStatusBarColor(BG);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        getWindow().setNavigationBarColor(BG);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(16), dp(14), dp(16), 0);
        root.addView(col, new FrameLayout.LayoutParams(-1, -1));

        // header
        LinearLayout head = new LinearLayout(this);
        head.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        TextView title = text("دوّرلي 🔎", 26, INK);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        titles.addView(title);
        status = text("", 13, GRAY);
        titles.addView(status);
        head.addView(titles, new LinearLayout.LayoutParams(0, -2, 1));
        TextView gear = text("⚙️", 24, INK);
        gear.setPadding(dp(10), dp(6), dp(10), dp(6));
        gear.setOnClickListener(v -> settings());
        head.addView(gear);
        col.addView(head);

        // search box
        LinearLayout box = new LinearLayout(this);
        box.setGravity(Gravity.CENTER_VERTICAL);
        box.setBackground(round(Color.WHITE, 28, 0xFFE0E2EE));
        box.setPadding(dp(16), dp(2), dp(6), dp(2));
        input = new EditText(this);
        input.setHint("قول أو اكتب اللي عايزه…");
        input.setBackground(null);
        input.setTextSize(17);
        input.setTextColor(INK);
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT);
        input.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        input.setOnEditorActionListener((v, id, e) -> {
            if (id == EditorInfo.IME_ACTION_SEARCH || e != null && e.getKeyCode() == KeyEvent.KEYCODE_ENTER) { go(input.getText().toString()); return true; }
            return false;
        });
        box.addView(input, new LinearLayout.LayoutParams(0, dp(52), 1));
        TextView find = text("🔍", 22, INK);
        find.setPadding(dp(10), dp(6), dp(10), dp(6));
        find.setOnClickListener(v -> go(input.getText().toString()));
        box.addView(find);
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-1, -2);
        bp.topMargin = dp(10);
        col.addView(box, bp);

        understood = text("", 14, PURPLE);
        understood.setPadding(dp(6), dp(8), dp(6), dp(2));
        col.addView(understood);

        scroll = new ScrollView(this);
        results = new LinearLayout(this);
        results.setOrientation(LinearLayout.VERTICAL);
        results.setPadding(0, dp(4), 0, dp(110));
        scroll.addView(results);
        col.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

        // big mic
        TextView mic = text("🎤", 34, Color.WHITE);
        mic.setGravity(Gravity.CENTER);
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        g.setColor(PURPLE);
        mic.setBackground(g);
        mic.setElevation(dp(8));
        mic.setOnClickListener(v -> listen());
        FrameLayout.LayoutParams mp = new FrameLayout.LayoutParams(dp(76), dp(76), Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        mp.bottomMargin = dp(22);
        root.addView(mic, mp);

        setContentView(root);

        tts = new TextToSpeech(this, st -> {
            if (st == TextToSpeech.SUCCESS) {
                int r = tts.setLanguage(new Locale("ar", "EG"));
                if (r < 0) r = tts.setLanguage(new Locale("ar"));
                ttsReady = r >= 0;
            }
        });

        Indexer.listener = (d, t) -> ui.post(this::showStatus);
        askPermissions();
        home();
        handle(getIntent());
        work.execute(() -> {
            JSONObject v = Updater.check(this);
            if (v != null) ui.post(() -> { if (!isFinishing()) Updater.offer(this, v); });
        });
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        handle(i);
    }

    private void handle(Intent i) {
        if (i == null) return;
        if (i.getBooleanExtra("listen", false) || "true".equals(i.getStringExtra("listen")) || Intent.ACTION_ASSIST.equals(i.getAction()) || "android.intent.action.VOICE_COMMAND".equals(i.getAction())) {
            ui.postDelayed(this::listen, 250);
        }
        String q = i.getStringExtra("q");
        if (q != null) go(q);
    }

    @Override protected void onResume() {
        super.onResume();
        showStatus();
        if (hasMedia()) {
            IndexJob.schedule(this);
            IndexService.start(this);
        }
    }

    @Override protected void onDestroy() {
        super.onDestroy();
        if (Indexer.listener != null) Indexer.listener = null;
        try { tts.shutdown(); } catch (Throwable ignored) { }
    }

    private void showStatus() {
        int n = Db.get(this).count();
        if (!hasMedia()) status.setText("محتاج إذن الصور عشان أدوّر فيها");
        else if (Indexer.RUNNING.get() && Indexer.total > 0 && Indexer.done < Indexer.total)
            status.setText("👀 بتفرّج على صورك: " + Indexer.done + " من " + Indexer.total);
        else if (Indexer.RUNNING.get() && Indexer.hashLeft > 0)
            status.setText("🧹 بحسب بصمات الصور عشان المكرر: فاضل " + Indexer.hashLeft);
        else status.setText("فاهم " + String.format(Locale.US, "%,d", n) + " صورة وفيديو ✅");
    }

    // ───────────────────────── permissions ─────────────────────────

    private boolean granted(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    private boolean hasMedia() {
        return Build.VERSION.SDK_INT >= 33 ? granted(Manifest.permission.READ_MEDIA_IMAGES) : granted(Manifest.permission.READ_EXTERNAL_STORAGE);
    }

    private void askPermissions() {
        ArrayList<String> want = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33) {
            for (String p : new String[]{Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO,
                    Manifest.permission.READ_MEDIA_AUDIO, Manifest.permission.POST_NOTIFICATIONS}) if (!granted(p)) want.add(p);
        } else if (!granted(Manifest.permission.READ_EXTERNAL_STORAGE)) want.add(Manifest.permission.READ_EXTERNAL_STORAGE);
        if (!granted(Manifest.permission.READ_CONTACTS)) want.add(Manifest.permission.READ_CONTACTS);
        if (!want.isEmpty() && !prefs(this).getBoolean("asked", false)) {
            prefs(this).edit().putBoolean("asked", true).apply();
            requestPermissions(want.toArray(new String[0]), REQ_PERMS);
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code == REQ_PERMS) {
            showStatus();
            if (hasMedia()) { IndexJob.schedule(this); IndexService.start(this); }
            home();
        } else if (code == REQ_CALL && pendingCall != null) {
            Query q = pendingCall; pendingCall = null;
            run(q);
        }
    }

    private void openAppSettings() {
        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
    }

    private void openAllFiles() {
        try {
            startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + getPackageName())));
        } catch (Throwable t) {
            startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
        }
    }

    // ───────────────────────── voice ─────────────────────────

    private void listen() {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-EG")
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "ar-EG")
                .putExtra(RecognizerIntent.EXTRA_PROMPT, "قول عايز إيه… 🎤")
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        try {
            if (tts != null) tts.stop();
            startActivityForResult(i, REQ_VOICE);
        } catch (ActivityNotFoundException e) {
            toast("مفيش خدمة تحويل كلام على التليفون — نزّل تطبيق Google من Play Store، أو اكتب بإيدك");
            input.requestFocus();
        }
    }

    @Override protected void onActivityResult(int code, int res, Intent data) {
        super.onActivityResult(code, res, data);
        if (code == REQ_TRASH) {
            if (res == RESULT_OK && pendingTrash != null) {
                List<Long> ids = pendingTrash;
                work.execute(() -> Db.get(this).remove(ids));
                String m = "اتنقلوا للسلة ✅ (" + ids.size() + ") — لو غلطت: ⚙️ ← «♻️ رجّع صور اتمسحت»";
                toast(m); say("تمام، مسحتهم");
                if (lastDupes != null) ui.postDelayed(() -> run(lastDupes), 400);
            }
            pendingTrash = null;
            return;
        }
        if (code == REQ_RESTORE) {
            if (res == RESULT_OK) { toast("رجعوا مكانهم ✅"); IndexService.start(this); ui.postDelayed(this::trashView, 400); }
            return;
        }
        if (code != REQ_VOICE || res != RESULT_OK || data == null) return;
        ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (r == null || r.isEmpty()) return;
        input.setText(r.get(0));
        go(r.get(0));
    }

    private void say(String s) {
        if (ttsReady && prefs(this).getBoolean("speak", true)) tts.speak(s, TextToSpeech.QUEUE_FLUSH, null, "d");
    }

    // ───────────────────────── doing what was asked ─────────────────────────

    private void go(String text) {
        if (text == null || text.trim().isEmpty()) { home(); return; }
        ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(input.getWindowToken(), 0);
        run(new Query(text));
    }

    private void run(Query q) {
        understood.setText(q.describe());
        int gen = ++generation;
        results.removeAllViews();
        scroll.scrollTo(0, 0);
        try {
            switch (q.type) {
                case TORCH: {
                    Boolean on = Actions.torch(this, q.torch);
                    String m = on == null ? "مش لاقي فلاش في التليفون" : on ? "شغّلت الكشاف 🔦" : "طفيت الكشاف";
                    note(m); say(m);
                    return;
                }
                case VOLUME: { String m = Actions.volume(this, q.volume); note(m); say(m); return; }
                case ALARM:
                    startActivity(Actions.alarm(q.hour, q.minute));
                    if (q.hour >= 0) { String m = String.format(Locale.US, "ظبطت المنبه الساعة %d:%02d ⏰", q.hour, q.minute); note(m); say("تمام، ظبطت المنبه"); }
                    return;
                case TIMER:
                    startActivity(Actions.timer(q.seconds));
                    if (q.seconds > 0) say("تمام");
                    return;
                case SETTING: startActivity(Actions.settingIntent(this, q.setting)); return;
                case CAMERA: startActivity(Actions.camera()); return;
                case WEB: startActivity(Actions.web(q.rest.isEmpty() ? q.raw : q.rest)); return;
                case MAPS: startActivity(Actions.maps(q.rest)); return;
                case YOUTUBE: startActivity(Actions.youtube(q.rest)); return;
                default: break;
            }
        } catch (Throwable t) {
            note("مقدرتش أفتحها على التليفون ده 😕");
            return;
        }
        loading();
        work.execute(() -> {
            Runnable show;
            try { show = find(q); } catch (Throwable t) { show = () -> note("حصلت مشكلة: " + t.getClass().getSimpleName()); }
            final Runnable s = show;
            ui.post(() -> { if (gen == generation) { results.removeAllViews(); s.run(); } });
        });
    }

    /** background: search, then return what to show */
    private Runnable find(Query q) {
        switch (q.type) {
            case DUPES: {
                if (!hasMedia()) return () -> permCard("محتاج إذن «الصور والفيديو» — واختار «Allow all» (مش «Limited»)", this::openAppSettings);
                Dupes.Result r = Dupes.find(this, q, q.strict);
                return () -> dupesView(r, q);
            }
            case CALL:
            case WHATSAPP: {
                if (!granted(Manifest.permission.READ_CONTACTS)) return () -> permCard("محتاج إذن جهات الاتصال عشان ألاقي الاسم", () -> requestPermissions(new String[]{Manifest.permission.READ_CONTACTS}, REQ_PERMS));
                String digits = q.rest.replaceAll("[^0-9+]", "");
                if (digits.length() >= 6) {
                    Search.Thing t = new Search.Thing(); t.title = digits; t.sub = "";
                    ArrayList<Search.Thing> one = new ArrayList<>(); one.add(t);
                    return () -> { contactsList(one, q.type == Query.Type.WHATSAPP); dial(t.title, q.type == Query.Type.WHATSAPP); };
                }
                ArrayList<Search.Thing> cs = Search.contacts(this, q.rest, 15);
                return () -> {
                    if (cs.isEmpty()) { note("مش لاقي «" + q.rest + "» في الأسماء"); say("مش لاقي الاسم ده"); return; }
                    contactsList(cs, q.type == Query.Type.WHATSAPP);
                    boolean clear = cs.size() == 1 || cs.get(0).score >= cs.get(1).score + 0.5f;
                    if (clear) {
                        say((q.type == Query.Type.WHATSAPP ? "بفتح واتساب " : "بتصل ب") + cs.get(0).title);
                        dial(cs.get(0).sub, q.type == Query.Type.WHATSAPP);
                    } else say("لقيت كذا حد، اختار");
                };
            }
            case APP: {
                ArrayList<Search.Thing> apps = Search.apps(this, q.rest, 8);
                if (!apps.isEmpty() && apps.get(0).score >= 3) {
                    Search.Thing top = apps.get(0);
                    return () -> { thingList("📲 تطبيقات", apps, this::openThing); openThing(top); };
                }
                // "شغّل عمرو دياب" → maybe a song or a film
                ArrayList<Search.Thing> songs = Search.audio(this, q.rest, 20);
                ArrayList<Search.Thing> vids = Search.videosByName(this, q.rest, 20);
                ArrayList<Search.Thing> fs = Search.filesByName(q.rest, 20);
                return () -> {
                    if (!apps.isEmpty()) thingList("📲 تطبيقات", apps, this::openThing);
                    if (!songs.isEmpty()) thingList("🎵 أغاني", songs, this::openThing);
                    if (!vids.isEmpty()) thingList("🎬 فيديوهات", vids, this::openThing);
                    if (!fs.isEmpty()) thingList("📄 ملفات", fs, this::openThing);
                    if (apps.isEmpty() && songs.isEmpty() && vids.isEmpty() && fs.isEmpty()) { note("مش لاقي تطبيق أو حاجة اسمها «" + q.rest + "»"); say("مش لاقيه"); }
                    else if (apps.isEmpty() && !songs.isEmpty() && songs.get(0).score >= Search.words(q.rest).size()) openThing(songs.get(0));
                };
            }
            case FILE: {
                if (!Search.allFiles()) return () -> permCard("عشان أدوّر في الملفات (PDF، وورد، تسجيلات…) محتاج إذن «All files access».\n\nدوس الزرار ← فعّل «Allow access to manage all files» ← ارجع.", this::openAllFiles);
                ArrayList<Search.Thing> fs = Search.files(this, q, 80);
                return () -> {
                    if (fs.isEmpty()) { note("مش لاقي ملفات كده 😕"); say("مش لاقي"); return; }
                    say("لقيت " + fs.size() + " ملف");
                    thingList("📄 ملفات (" + fs.size() + ")", fs, this::openThing);
                };
            }
            case MUSIC: {
                if (!hasAudio()) return () -> permCard("محتاج إذن الأغاني والصوت", () -> requestPermissions(new String[]{Manifest.permission.READ_MEDIA_AUDIO}, REQ_PERMS));
                ArrayList<Search.Thing> songs = Search.audio(this, q.rest, 60);
                ArrayList<Search.Thing> fs = Search.allFiles() && !q.rest.isEmpty() ? Search.filesByName(q.rest, 10) : new ArrayList<>();
                return () -> {
                    if (songs.isEmpty() && fs.isEmpty()) { note("مش لاقي أغاني كده على التليفون 😕"); say("مش لاقي الأغنية دي على التليفون"); return; }
                    if (!songs.isEmpty()) thingList("🎵 أغاني (" + songs.size() + ")", songs, this::openThing);
                    if (!fs.isEmpty()) thingList("📄 ملفات", fs, this::openThing);
                    if (!songs.isEmpty() && !q.rest.isEmpty() && songs.get(0).score >= Search.words(q.rest).size()) { say("بشغل " + songs.get(0).title); openThing(songs.get(0)); }
                };
            }
            case FILM: {
                ArrayList<Search.Thing> vids = Search.videosByName(this, q.rest, 60);
                return () -> {
                    if (vids.isEmpty()) { note("مش لاقي فيلم أو فيديو بالاسم ده"); say("مش لاقيه"); return; }
                    thingList("🎬 فيديوهات (" + vids.size() + ")", vids, this::openThing);
                };
            }
            default: {
                if (!hasMedia()) return () -> permCard("محتاج إذن «الصور والفيديو» — واختار «Allow all» (مش «Limited»)", this::openAppSettings);
                Search.MediaResult r = Search.media(this, q);
                ArrayList<Search.Thing> apps = new ArrayList<>(), songs = new ArrayList<>(), fs = new ArrayList<>();
                if (!q.words.isEmpty()) {
                    String w = String.join(" ", q.words);
                    apps = Search.apps(this, w, 3);
                    if (hasAudio()) songs = Search.audio(this, w, 5);
                    fs = Search.filesByName(w, 5);
                }
                final ArrayList<Search.Thing> a2 = apps, s2 = songs, f2 = fs;
                return () -> {
                    int n = r.exact.size();
                    boolean indexing = Indexer.RUNNING.get() && Indexer.done < Indexer.total;
                    if (n == 0 && r.close.isEmpty()) {
                        note(Db.get(this).count() == 0 ? "لسه بتفرّج على صورك… استنى شوية وجرّب تاني" : "مش لاقي صور كده 😕 جرّب كلمات تانية");
                        say("مش لاقي");
                    } else {
                        say(n > 0 ? "لقيت " + n + (q.kind == 1 ? " فيديو" : " صورة") : "مش لاقي بالظبط، بس فيه حاجات قريبة");
                        if (n > 0) grid((q.kind == 1 ? "🎬 " : "🖼 ") + n + (q.kind == 1 ? " فيديو" : " نتيجة"), r.exact, 90);
                        if (!r.close.isEmpty()) grid("🤏 قريبة من اللي قلته (" + r.close.size() + ")", r.close, n > 0 ? 30 : 90);
                    }
                    if (indexing) note("⏳ لسه بتفرّج على باقي الصور (" + Indexer.done + " من " + Indexer.total + ") — النتايج هتزيد");
                    if (!a2.isEmpty()) thingList("📲 تطبيقات", a2, this::openThing);
                    if (!s2.isEmpty()) thingList("🎵 أغاني", s2, this::openThing);
                    if (!f2.isEmpty()) thingList("📄 ملفات", f2, this::openThing);
                };
            }
        }
    }

    private boolean hasAudio() {
        return Build.VERSION.SDK_INT >= 33 ? granted(Manifest.permission.READ_MEDIA_AUDIO) : granted(Manifest.permission.READ_EXTERNAL_STORAGE);
    }

    private void dial(String number, boolean whatsapp) {
        try {
            if (whatsapp) {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/" + Actions.intl(number))));
            } else if (granted(Manifest.permission.CALL_PHONE)) {
                startActivity(new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + Uri.encode(number))));
            } else {
                startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(number))));
                if (!prefs(this).getBoolean("askedCall", false)) {
                    prefs(this).edit().putBoolean("askedCall", true).apply();
                    requestPermissions(new String[]{Manifest.permission.CALL_PHONE}, 99);
                }
            }
        } catch (Throwable t) {
            toast("مقدرتش أفتح الاتصال");
        }
    }

    private void openThing(Search.Thing t) {
        try {
            if (t.intent != null) { startActivity(t.intent); return; }
            Uri u = t.uri != null ? t.uri : FilesProvider.uriFor(t.file);
            String mime = t.mime != null && !t.mime.isEmpty() ? t.mime : t.file != null ? FilesProvider.mimeOf(t.file.getName()) : "*/*";
            Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(u, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(i, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, new android.content.ComponentName[]{new android.content.ComponentName(this, MainActivity.class)}));
        } catch (Throwable e) {
            toast("مفيش تطبيق يفتح الملف ده");
        }
    }

    private void shareThing(Search.Thing t) {
        Uri u = t.uri != null ? t.uri : FilesProvider.uriFor(t.file);
        String mime = t.mime != null && !t.mime.isEmpty() ? t.mime : t.file != null ? FilesProvider.mimeOf(t.file.getName()) : "*/*";
        Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri("", u));
        startActivity(Intent.createChooser(i, "ابعت"));
    }

    // ───────────────────────── result views ─────────────────────────

    private void home() {
        results.removeAllViews();
        understood.setText("");
        if (!hasMedia()) {
            permCard("أهلاً 👋 أنا «دوّرلي». بدوّر لك على أي حاجة في التليفون بالكلام.\n\nعشان أشتغل محتاج إذن «الصور والفيديو» — واختار «Allow all».", () -> {
                prefs(this).edit().putBoolean("asked", false).apply();
                if (shouldShowRequestPermissionRationale(Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_IMAGES : Manifest.permission.READ_EXTERNAL_STORAGE)
                        || !prefs(this).getBoolean("asked2", false)) {
                    prefs(this).edit().putBoolean("asked2", true).apply();
                    askPermissions();
                } else openAppSettings();
            });
        }
        if (!Search.allFiles()) {
            permCard("📄 عشان أدوّر كمان في ملفات PDF ووورد والتسجيلات: فعّل «All files access».", this::openAllFiles);
        }
        TextView dup = text("🧹 دوّر على الصور المكررة واللي شبه بعض", 16, Color.WHITE);
        dup.setTypeface(Typeface.DEFAULT_BOLD);
        dup.setGravity(Gravity.CENTER);
        dup.setPadding(dp(14), dp(14), dp(14), dp(14));
        dup.setBackground(round(PURPLE, 16, 0));
        dup.setOnClickListener(v -> { input.setText("الصور المكررة"); go("الصور المكررة"); });
        LinearLayout.LayoutParams dpp = new LinearLayout.LayoutParams(-1, -2);
        dpp.topMargin = dp(12);
        results.addView(dup, dpp);
        section("💡 جرّب تقول:");
        String[] ex = {"صورة فيها بحر وأنا لابس أزرق", "صور العربية السنة اللي فاتت", "سكرين شوت فيها كلام", "صوري مع صحابي في الصيف",
                "فيديوهات عيد الميلاد", "صور الأكل من الشهر اللي فات", "الصور المكررة في الواتس", "ملف PDF بتاع الشغل", "تسجيل مكالمة", "شغّل أغنية عمرو دياب",
                "افتح واتساب", "اتصل بماما", "شغّل الكشاف", "صحيني الساعة 7 الصبح", "افتح الواي فاي", "تايمر 10 دقايق"};
        for (String e : ex) {
            TextView t = text("«" + e + "»", 16, INK);
            t.setPadding(dp(14), dp(11), dp(14), dp(11));
            t.setBackground(round(Color.WHITE, 14, 0xFFE6E8F2));
            t.setOnClickListener(v -> { input.setText(e); go(e); });
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
            p.topMargin = dp(6);
            results.addView(t, p);
        }
        TextView tip = text("🎤 الزرار البنفسجي تحت = اتكلم.\n⚡ أسرع: اسحب الشريط من فوق ← Edit (القلم) ← اسحب مربع «دوّرلي» للتايلز ← بعد كده دوسة واحدة ويسمعك.\n🔒 كل حاجة بتحصل جوه التليفون — صورك مش بتطلع لأي حد.", 13, GRAY);
        tip.setPadding(dp(4), dp(14), dp(4), 0);
        results.addView(tip);
    }

    private void loading() {
        TextView t = text("⏳ بدوّر…", 16, GRAY);
        t.setPadding(dp(6), dp(20), dp(6), dp(20));
        results.addView(t);
    }

    private void note(String s) {
        TextView t = text(s, 16, INK);
        t.setPadding(dp(14), dp(12), dp(14), dp(12));
        t.setBackground(round(0xFFFFF7E0, 14, 0));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(8);
        results.addView(t, p);
    }

    private void permCard(String msg, Runnable action) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(14), dp(12), dp(14), dp(12));
        card.setBackground(round(0xFFEDE8FF, 14, 0));
        card.addView(text(msg, 15, INK));
        Button b = new Button(this);
        b.setText("اسمح ✅");
        b.setTextColor(Color.WHITE);
        b.setAllCaps(false);
        b.setBackground(round(PURPLE, 22, 0));
        b.setOnClickListener(v -> action.run());
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-2, dp(44));
        bp.topMargin = dp(8);
        card.addView(b, bp);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(8);
        results.addView(card, p);
    }

    private void section(String s) {
        TextView t = text(s, 15, GRAY);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(dp(4), dp(16), dp(4), dp(4));
        results.addView(t);
    }

    interface OnThing { void on(Search.Thing t); }

    private void thingList(String header, List<Search.Thing> list, OnThing click) {
        section(header);
        for (Search.Thing t : list) {
            LinearLayout row = new LinearLayout(this);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(dp(12), dp(10), dp(12), dp(10));
            row.setBackground(round(Color.WHITE, 14, 0xFFE6E8F2));
            if (t.icon != null) {
                ImageView iv = new ImageView(this);
                iv.setImageDrawable(t.icon);
                row.addView(iv, new LinearLayout.LayoutParams(dp(38), dp(38)));
            } else {
                String e = t.uri != null && t.mime != null && t.mime.startsWith("video") ? "🎬" : t.uri != null ? "🎵"
                        : t.file != null ? fileEmoji(t.file.getName()) : "👤";
                row.addView(text(e, 26, INK));
            }
            LinearLayout tx = new LinearLayout(this);
            tx.setOrientation(LinearLayout.VERTICAL);
            tx.setPadding(dp(12), 0, dp(4), 0);
            TextView a = text(t.title, 16, INK);
            a.setMaxLines(2);
            tx.addView(a);
            String sub = (t.sub == null ? "" : t.sub) + (t.date > 0 && t.intent == null ? "  •  " + new SimpleDateFormat("d MMM yyyy", new Locale("ar", "EG")).format(new Date(t.date)) : "");
            if (!sub.trim().isEmpty()) tx.addView(text(sub, 12, GRAY));
            row.addView(tx, new LinearLayout.LayoutParams(0, -2, 1));
            row.setOnClickListener(v -> click.on(t));
            if (t.intent == null && (t.uri != null || t.file != null)) {
                row.setOnLongClickListener(v -> { shareThing(t); return true; });
            }
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
            p.topMargin = dp(6);
            results.addView(row, p);
        }
    }

    private void contactsList(List<Search.Thing> list, boolean whatsapp) {
        section(whatsapp ? "💬 واتساب" : "📞 اتصال");
        for (Search.Thing t : list) {
            LinearLayout row = new LinearLayout(this);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(dp(12), dp(8), dp(12), dp(8));
            row.setBackground(round(Color.WHITE, 14, 0xFFE6E8F2));
            LinearLayout tx = new LinearLayout(this);
            tx.setOrientation(LinearLayout.VERTICAL);
            tx.addView(text("👤 " + t.title, 16, INK));
            if (t.sub != null && !t.sub.isEmpty()) tx.addView(text(t.sub, 12, GRAY));
            row.addView(tx, new LinearLayout.LayoutParams(0, -2, 1));
            String num = t.sub == null || t.sub.isEmpty() ? t.title : t.sub;
            TextView call = text("📞", 24, INK);
            call.setPadding(dp(10), dp(4), dp(10), dp(4));
            call.setOnClickListener(v -> dial(num, false));
            row.addView(call);
            TextView wa = text("💬", 24, INK);
            wa.setPadding(dp(10), dp(4), dp(10), dp(4));
            wa.setOnClickListener(v -> dial(num, true));
            row.addView(wa);
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
            p.topMargin = dp(6);
            results.addView(row, p);
        }
    }

    private static String fileEmoji(String n) {
        String l = n.toLowerCase(Locale.ROOT);
        if (l.endsWith(".pdf")) return "📕";
        if (l.matches(".*\\.(docx?|odt|rtf)")) return "📘";
        if (l.matches(".*\\.(xlsx?|csv|ods)")) return "📗";
        if (l.matches(".*\\.(pptx?|odp)")) return "📙";
        if (l.matches(".*\\.(m4a|mp3|amr|aac|ogg|opus|wav|3ga)")) return "🎙";
        if (l.endsWith(".apk")) return "📦";
        if (l.matches(".*\\.(zip|rar|7z)")) return "🗜";
        if (l.matches(".*\\.(mp4|mkv|avi|3gp|mov)")) return "🎬";
        if (l.matches(".*\\.(jpe?g|png|webp|heic|gif)")) return "🖼";
        return "📄";
    }

    /** photos/videos, 3 in a row, the first {@code limit} then a "more" button */
    private void grid(String header, List<Search.Hit> hits, int limit) {
        LinearLayout h = new LinearLayout(this);
        h.setGravity(Gravity.CENTER_VERTICAL);
        TextView ht = text(header, 15, GRAY);
        ht.setTypeface(Typeface.DEFAULT_BOLD);
        h.addView(ht, new LinearLayout.LayoutParams(0, -2, 1));
        TextView share = text("📤 ابعت الكل", 13, PURPLE);
        share.setPadding(dp(8), dp(6), dp(8), dp(6));
        share.setOnClickListener(v -> shareAll(hits));
        h.addView(share);
        h.setPadding(dp(4), dp(14), dp(4), dp(6));
        results.addView(h);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        results.addView(box);
        addCells(box, hits, 0, Math.min(limit, hits.size()));
    }

    private void addCells(LinearLayout box, List<Search.Hit> hits, int from, int to) {
        int w = (getResources().getDisplayMetrics().widthPixels - dp(32) - dp(8)) / 3;
        LinearLayout row = null;
        for (int i = from; i < to; i++) {
            if ((i - from) % 3 == 0) {
                row = new LinearLayout(this);
                LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(-1, w);
                rp.bottomMargin = dp(4);
                box.addView(row, rp);
            }
            Db.Item it = hits.get(i).item;
            FrameLayout cell = new FrameLayout(this);
            ImageView iv = new ImageView(this);
            iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
            iv.setBackgroundColor(0xFFDDE0EA);
            iv.setClipToOutline(true);
            iv.setBackground(round(0xFFDDE0EA, 10, 0));
            cell.addView(iv, new FrameLayout.LayoutParams(-1, -1));
            if (it.kind == 1) {
                TextView play = text("▶", 22, Color.WHITE);
                play.setShadowLayer(6, 0, 0, Color.BLACK);
                cell.addView(play, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));
            }
            LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(w, w);
            cp.setMarginStart(i % 3 == 0 ? 0 : dp(4));
            row.addView(cell, cp);
            thumb(iv, it);
            cell.setOnClickListener(v -> view(it));
            cell.setOnLongClickListener(v -> { itemMenu(it); return true; });
        }
        if (to < hits.size()) {
            TextView more = text("⬇️ عرض أكتر (" + (hits.size() - to) + ")", 15, PURPLE);
            more.setGravity(Gravity.CENTER);
            more.setPadding(0, dp(12), 0, dp(12));
            more.setOnClickListener(v -> { box.removeView(more); addCells(box, hits, to, Math.min(hits.size(), to + 90)); });
            box.addView(more);
        }
    }

    private void thumb(ImageView iv, Db.Item it) {
        Bitmap b = cache.get(it.id);
        iv.setTag(it.id);
        if (b != null) { iv.setImageBitmap(b); return; }
        thumbs.execute(() -> {
            try {
                if (!Long.valueOf(it.id).equals(iv.getTag())) return;
                Bitmap t = getContentResolver().loadThumbnail(it.uri(), new Size(320, 320), null);
                cache.put(it.id, t);
                ui.post(() -> { if (Long.valueOf(it.id).equals(iv.getTag())) iv.setImageBitmap(t); });
            } catch (Throwable ignored) { }
        });
    }

    private void view(Db.Item it) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(it.uri(), it.mime == null || it.mime.isEmpty() ? (it.kind == 1 ? "video/*" : "image/*") : it.mime)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(i);
        } catch (Throwable t) { toast("مقدرتش أفتحها"); }
    }

    private void itemMenu(Db.Item it) {
        String[] opts = {"📤 ابعتها", "👁 افتحها", "🤖 شايف فيها إيه؟"};
        new AlertDialog.Builder(this).setItems(opts, (d, w) -> {
            if (w == 0) {
                Intent i = new Intent(Intent.ACTION_SEND).setType(it.kind == 1 ? "video/*" : "image/*").putExtra(Intent.EXTRA_STREAM, it.uri()).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(i, "ابعت"));
            } else if (w == 1) view(it);
            else details(it);
        }).show();
    }

    private void details(Db.Item it) {
        StringBuilder b = new StringBuilder();
        b.append("📅 ").append(new SimpleDateFormat("EEEE d MMMM yyyy - h:mm a", new Locale("ar", "EG")).format(new Date(it.taken))).append('\n');
        b.append("📁 ").append(it.bucket).append('\n');
        b.append("👤 وشوش: ").append(it.faces).append("\n\n");
        if (it.failed) b.append("مقدرتش أفهم الصورة دي.\n");
        if (!it.labels.isEmpty()) {
            b.append("🤖 شايف فيها:\n");
            ArrayList<Map.Entry<String, Float>> ls = new ArrayList<>(it.labels.entrySet());
            ls.sort((x, y) -> Float.compare(y.getValue(), x.getValue()));
            for (Map.Entry<String, Float> e : ls) {
                Ar.Concept k = Ar.BY_LABEL.get(e.getKey());
                b.append("• ").append(e.getKey()).append(k != null ? " (" + k.ar + ")" : "").append("  ").append(Math.round(e.getValue() * 100)).append("%\n");
            }
        }
        if (!it.colors.isEmpty()) {
            b.append("\n🎨 ");
            for (Map.Entry<String, Float> e : it.colors.entrySet()) b.append(Ar.COLOR_AR.get(e.getKey())).append(' ').append(Math.round(e.getValue() * 100)).append("%  ");
            b.append('\n');
        }
        if (!it.ocr.isEmpty()) b.append("\n🔤 مكتوب فيها:\n").append(it.ocr.length() > 400 ? it.ocr.substring(0, 400) + "…" : it.ocr);
        new AlertDialog.Builder(this).setTitle("🤖 اللي فهمته").setMessage(b.toString()).setPositiveButton("تمام", null).show();
    }

    private void shareAll(List<Search.Hit> hits) {
        ArrayList<Uri> uris = new ArrayList<>();
        for (int i = 0; i < hits.size() && i < 100; i++) uris.add(hits.get(i).item.uri());
        if (uris.isEmpty()) return;
        Intent i = new Intent(Intent.ACTION_SEND_MULTIPLE).setType("*/*").putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        ClipData cd = ClipData.newRawUri("", uris.get(0));
        for (int k = 1; k < uris.size(); k++) cd.addItem(new ClipData.Item(uris.get(k)));
        i.setClipData(cd);
        startActivity(Intent.createChooser(i, "ابعت " + uris.size()));
    }

    // ───────────────────────── duplicates ─────────────────────────

    /** one photo in a pick-and-delete grid */
    static final class Sel {
        long id; Uri uri; long size; boolean on, keep; String mime = "image/*";
    }

    private void dupesView(Dupes.Result r, Query q) {
        lastDupes = q;
        if (Indexer.hashLeft > 0) note("⏳ لسه بحسب بصمة " + Indexer.hashLeft + " صورة قديمة — النتايج هتزيد لما يخلص");
        if (r.groups.isEmpty()) {
            note(Db.get(this).count() == 0 ? "لسه بتفرّج على صورك… استنى شوية وجرّب تاني" : "مفيش صور مكررة 🎉");
            say(Db.get(this).count() == 0 ? "لسه بتفرج على صورك" : "مفيش صور مكررة");
            return;
        }
        say("لقيت " + r.extra + " صورة زيادة في " + r.groups.size() + " مجموعة");
        ArrayList<Sel> all = new ArrayList<>();
        TextView del = text("", 16, Color.WHITE);
        TextView del2 = text("", 16, Color.WHITE);
        Runnable count = () -> {
            int n = 0; long b = 0;
            for (Sel s : all) if (s.on) { n++; b += s.size; }
            String t = n == 0 ? "اختار الصور اللي تتمسح" : "🗑 امسح المتعلم عليهم (" + n + ") — يوفّر " + Search.size(b);
            del.setText(t); del2.setText(t);
            del.setAlpha(n == 0 ? 0.5f : 1); del2.setAlpha(n == 0 ? 0.5f : 1);
        };
        for (TextView d : new TextView[]{del, del2}) {
            d.setTypeface(Typeface.DEFAULT_BOLD);
            d.setGravity(Gravity.CENTER);
            d.setPadding(dp(12), dp(14), dp(12), dp(14));
            d.setBackground(round(0xFFD32F2F, 16, 0));
            d.setOnClickListener(v -> trash(all));
        }

        note("لقيت " + r.groups.size() + " مجموعة فيها " + r.extra + " صورة زيادة (" + Search.size(r.extraBytes) + ").\n"
                + "📑 طبق الأصل: متعلّم عليها خلاص.  👯 شبه بعض: اختار إنت.\n"
                + "⭐ = أحسن نسخة.  ✅ = هتتمسح.  دوسة على أي صورة = علّم/شيل العلامة، دوسة طويلة = افتحها.");
        LinearLayout.LayoutParams dp1 = new LinearLayout.LayoutParams(-1, -2);
        dp1.topMargin = dp(8);
        results.addView(del, dp1);
        TextView mode = text(q.strict ? "🔍 وريني كمان اللي شبه بعض (مش طبق الأصل)" : "🎯 وريني المكرر طبق الأصل بس", 14, PURPLE);
        mode.setPadding(dp(6), dp(10), dp(6), dp(4));
        mode.setOnClickListener(v -> { q.strict = !q.strict; run(q); });
        results.addView(mode);

        int shown = 0;
        for (Dupes.Group g : r.groups) {
            if (shown++ >= 150) { note("…وفيه " + (r.groups.size() - 150) + " مجموعة كمان — امسح دول الأول وارجع تاني"); break; }
            section((g.exact ? "📑 نسخ طبق الأصل" : "👯 شبه بعض") + " • " + g.photos.size() + " صور");
            ArrayList<Sel> sels = new ArrayList<>();
            for (Dupes.Photo p : g.photos) {
                Sel s = new Sel();
                s.id = p.item.id; s.uri = p.item.uri(); s.size = p.size; s.keep = p.keep;
                s.on = !p.keep && g.exact;     // look-alikes: he chooses (burst shots may all be wanted)
                s.mime = p.item.mime == null || p.item.mime.isEmpty() ? "image/*" : p.item.mime;
                sels.add(s);
            }
            all.addAll(sels);
            LinearLayout box = new LinearLayout(this);
            box.setOrientation(LinearLayout.VERTICAL);
            if (!g.exact) {
                TextView pick = text("✅ علّم الكل ما عدا ⭐", 13, PURPLE);
                pick.setPadding(dp(6), 0, dp(6), dp(6));
                pick.setOnClickListener(v -> {
                    for (Sel x : sels) x.on = !x.keep;
                    box.removeAllViews();
                    selCells(box, sels, count);
                    count.run();
                });
                results.addView(pick);
            }
            results.addView(box);
            selCells(box, sels, count);
        }
        LinearLayout.LayoutParams dp2 = new LinearLayout.LayoutParams(-1, -2);
        dp2.topMargin = dp(14);
        results.addView(del2, dp2);
        count.run();
    }

    private void selCells(LinearLayout box, List<Sel> sels, Runnable changed) {
        int w = (getResources().getDisplayMetrics().widthPixels - dp(32) - dp(8)) / 3;
        LinearLayout row = null;
        for (int i = 0; i < sels.size(); i++) {
            if (i % 3 == 0) {
                row = new LinearLayout(this);
                LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(-1, w);
                rp.bottomMargin = dp(4);
                box.addView(row, rp);
            }
            Sel s = sels.get(i);
            FrameLayout cell = new FrameLayout(this);
            ImageView iv = new ImageView(this);
            iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
            iv.setClipToOutline(true);
            iv.setBackground(round(0xFFDDE0EA, 10, 0));
            cell.addView(iv, new FrameLayout.LayoutParams(-1, -1));
            TextView mark = text("", 22, Color.WHITE);
            mark.setShadowLayer(6, 0, 0, Color.BLACK);
            mark.setPadding(dp(4), dp(2), dp(4), dp(2));
            cell.addView(mark, new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.START));
            TextView tag = text(s.keep ? "⭐ هتفضل" : Search.size(s.size), 11, Color.WHITE);
            tag.setPadding(dp(5), dp(1), dp(5), dp(1));
            tag.setBackground(round(s.keep ? 0xCC2E7D32 : 0x99000000, 8, 0));
            FrameLayout.LayoutParams tp = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.END);
            tp.setMargins(dp(4), dp(4), dp(4), dp(4));
            if (s.keep || s.size > 0) cell.addView(tag, tp);
            Runnable paint = () -> {
                mark.setText(s.on ? "✅" : "⬜");
                iv.setAlpha(s.on ? 0.55f : 1f);
            };
            paint.run();
            cell.setOnClickListener(v -> { s.on = !s.on; paint.run(); changed.run(); });
            cell.setOnLongClickListener(v -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(s.uri, s.mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                } catch (Throwable t) { toast("مقدرتش أفتحها"); }
                return true;
            });
            LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(w, w);
            cp.setMarginStart(i % 3 == 0 ? 0 : dp(4));
            row.addView(cell, cp);
            thumbUri(iv, s.id, s.uri);
        }
    }

    private void thumbUri(ImageView iv, long id, Uri uri) {
        Bitmap b = cache.get(id);
        iv.setTag(id);
        if (b != null) { iv.setImageBitmap(b); return; }
        thumbs.execute(() -> {
            try {
                if (!Long.valueOf(id).equals(iv.getTag())) return;
                Bitmap t = getContentResolver().loadThumbnail(uri, new Size(320, 320), null);
                cache.put(id, t);
                ui.post(() -> { if (Long.valueOf(id).equals(iv.getTag())) iv.setImageBitmap(t); });
            } catch (Throwable ignored) { }
        });
    }

    /** to the system trash (the phone asks «Allow … to move N items to trash?»); can be brought back for 30 days */
    private void trash(List<Sel> all) {
        ArrayList<Uri> uris = new ArrayList<>();
        ArrayList<Long> ids = new ArrayList<>();
        for (Sel s : all) if (s.on) { uris.add(s.uri); ids.add(s.id); }
        if (uris.isEmpty()) { toast("علّم على الصور اللي عايز تمسحها الأول"); return; }
        if (Build.VERSION.SDK_INT < 30) { toast("المسح من جوه التطبيق محتاج Android 11 أو أحدث"); return; }
        try {
            android.app.PendingIntent pi = android.provider.MediaStore.createTrashRequest(getContentResolver(), uris, true);
            pendingTrash = ids;
            startIntentSenderForResult(pi.getIntentSender(), REQ_TRASH, null, 0, 0, 0);
        } catch (Throwable t) {
            toast("مقدرتش أمسح: " + t.getClass().getSimpleName());
        }
    }

    /** photos/videos in the system trash, to bring back */
    private void trashView() {
        if (Build.VERSION.SDK_INT < 30) { toast("محتاج Android 11 أو أحدث"); return; }
        understood.setText("♻️ الصور اللي اتمسحت (في السلة)");
        results.removeAllViews();
        loading();
        int gen = ++generation;
        work.execute(() -> {
            ArrayList<Sel> list = new ArrayList<>();
            android.net.Uri[] sources = {android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, android.provider.MediaStore.Video.Media.EXTERNAL_CONTENT_URI};
            for (int k = 0; k < 2; k++) {
                Bundle a = new Bundle();
                a.putInt(android.provider.MediaStore.QUERY_ARG_MATCH_TRASHED, android.provider.MediaStore.MATCH_ONLY);
                a.putString(android.content.ContentResolver.QUERY_ARG_SQL_SORT_ORDER, android.provider.MediaStore.MediaColumns.DATE_EXPIRES + " DESC");
                String[] cols = {android.provider.MediaStore.MediaColumns._ID, android.provider.MediaStore.MediaColumns.SIZE, android.provider.MediaStore.MediaColumns.MIME_TYPE};
                try (android.database.Cursor c = getContentResolver().query(sources[k], cols, a, null)) {
                    if (c != null) while (c.moveToNext()) {
                        Sel s = new Sel();
                        s.id = c.getLong(0); s.size = c.getLong(1);
                        s.uri = android.content.ContentUris.withAppendedId(sources[k], s.id);
                        if (c.getString(2) != null) s.mime = c.getString(2);
                        list.add(s);
                    }
                } catch (Throwable ignored) { }
            }
            ui.post(() -> {
                if (gen != generation) return;
                results.removeAllViews();
                if (list.isEmpty()) { note("السلة فاضية 👍"); return; }
                note("دول " + list.size() + " حاجة في سلة التليفون (بتتمسح نهائي بعد 30 يوم). علّم اللي عايز ترجّعه ✅ ودوس «رجّع».");
                TextView back = text("↩️ رجّع المتعلم عليهم", 16, Color.WHITE);
                back.setTypeface(Typeface.DEFAULT_BOLD);
                back.setGravity(Gravity.CENTER);
                back.setPadding(dp(12), dp(14), dp(12), dp(14));
                back.setBackground(round(0xFF2E7D32, 16, 0));
                back.setOnClickListener(v -> {
                    ArrayList<Uri> uris = new ArrayList<>();
                    for (Sel s : list) if (s.on) uris.add(s.uri);
                    if (uris.isEmpty()) { toast("علّم على اللي عايز ترجّعه الأول"); return; }
                    try {
                        android.app.PendingIntent pi = android.provider.MediaStore.createTrashRequest(getContentResolver(), uris, false);
                        startIntentSenderForResult(pi.getIntentSender(), REQ_RESTORE, null, 0, 0, 0);
                    } catch (Throwable t) { toast("مقدرتش: " + t.getClass().getSimpleName()); }
                });
                LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-1, -2);
                bp.topMargin = dp(8);
                results.addView(back, bp);
                LinearLayout box = new LinearLayout(this);
                box.setOrientation(LinearLayout.VERTICAL);
                LinearLayout.LayoutParams xp = new LinearLayout.LayoutParams(-1, -2);
                xp.topMargin = dp(10);
                results.addView(box, xp);
                selCells(box, list, () -> { });
            });
        });
    }

    // ───────────────────────── settings ─────────────────────────

    private void settings() {
        boolean speak = prefs(this).getBoolean("speak", true);
        String[] opts = {
                (speak ? "🔊 بيرد عليك بالصوت (دوس عشان تقفله)" : "🔇 مش بيرد بالصوت (دوس عشان تشغله)"),
                "🔄 اتفرّج على كل الصور من الأول",
                "⬆️ دوّر على تحديث",
                "📄 إذن الملفات (All files access)",
                "🔐 أذونات التطبيق",
                "👨‍💻 عن المطوّر (مشكلة أو اقتراح)",
                "♻️ رجّع صور اتمسحت",
        };
        new AlertDialog.Builder(this).setTitle("دوّرلي " + Updater.myName(this)).setItems(opts, (d, w) -> {
            switch (w) {
                case 0: prefs(this).edit().putBoolean("speak", !speak).apply(); break;
                case 1:
                    new AlertDialog.Builder(this).setMessage("هيمسح اللي فهمه ويتفرّج على كل الصور تاني. ده بياخد وقت.").setPositiveButton("ماشي", (x, y) -> {
                        Indexer.stop = true;
                        work.execute(() -> {
                            for (int k = 0; k < 50 && Indexer.RUNNING.get(); k++) try { Thread.sleep(200); } catch (InterruptedException ignored) { }
                            Db.get(this).clear();
                            ui.post(() -> { IndexService.start(this); showStatus(); });
                        });
                    }).setNegativeButton("لأ", null).show();
                    break;
                case 2:
                    toast("بدوّر…");
                    work.execute(() -> {
                        JSONObject v = Updater.check(this);
                        ui.post(() -> { if (v != null) Updater.offer(this, v); else toast("عندك آخر نسخة ✅"); });
                    });
                    break;
                case 3: openAllFiles(); break;
                case 6: trashView(); break;
                case 5: About.show(this, "دوّرلي"); break; // who made it + contact (shared/About.java)
                default: openAppSettings();
            }
        }).show();
    }

    // ───────────────────────── small helpers ─────────────────────────

    private TextView text(String s, float sp, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setTextDirection(View.TEXT_DIRECTION_ANY_RTL);
        return t;
    }

    private GradientDrawable round(int color, int radiusDp, int stroke) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(radiusDp));
        if (stroke != 0) g.setStroke(dp(1), stroke);
        return g;
    }

    private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
}
