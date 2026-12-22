package io.github.ahmedamgod.dawarli;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** What Ahmed asked for, understood from Egyptian Arabic (or English). Pure Java so it is easy to test. */
final class Query {

    enum Type { MEDIA, MUSIC, FILM, FILE, APP, SETTING, CALL, WHATSAPP, ALARM, TIMER, TORCH, VOLUME, WEB, MAPS, YOUTUBE, CAMERA, DUPES }

    final String raw;
    final String text;              // normalized
    Type type = Type.MEDIA;

    // media
    final ArrayList<Ar.Concept> concepts = new ArrayList<>();
    final ArrayList<String> colors = new ArrayList<>();
    final ArrayList<String> words = new ArrayList<>();   // leftover words: names, English text in photos, album names
    int kind = -1;                  // -1 any, 0 photo, 1 video
    long from = 0, to = 0;          // date taken window (ms), 0 = open
    int months = 0;                 // bit mask of months (0 = any)
    int faceMin = -1, faceMax = -1;
    String source;                  // screenshot, whatsapp, camera, ...
    final ArrayList<String> understood = new ArrayList<>();

    // other actions
    String setting;                 // key in Actions
    int torch;                      // 1 on, 0 off, -1 toggle
    int volume;                     // 1 up, -1 down, 2 silent/vibrate, 3 normal
    int hour = -1, minute = 0;      // alarm
    int seconds;                    // timer
    String rest = "";               // the words left after the command words, for names/titles
    final HashSet<String> exts = new HashSet<>();
    String pathHint;                // for files: "call" recordings etc.
    boolean strict;                 // duplicates: exact copies only

    private final long now;

    Query(String raw) { this(raw, System.currentTimeMillis()); }

    Query(String raw, long now) {
        this.raw = raw == null ? "" : raw.trim();
        this.text = Ar.norm(this.raw);
        this.now = now;
        parse();
    }

    private boolean has(String words) { return Ar.any(text, words); }

    /** a command word on its own (or with و before it), not «الشغل» (work) */
    private boolean verb(String words) {
        HashSet<String> set = new HashSet<>();
        for (String w : words.split("\\|")) set.add(Ar.norm(w));
        for (String t : Ar.tokens(text)) if (set.contains(t) || t.startsWith("و") && set.contains(t.substring(1))) return true;
        for (String w : set) if (w.contains(" ") && (" " + text + " ").contains(" " + w + " ")) return true;
        return false;
    }

    private static final String OPEN = "افتح|افتحلي|افتحي|افتحيلي|ادخل|ادخلي|ادخللي|روح|روحلي|اعرض|شغل|شغلي|شغلى|شغللي|شغليلي|ولع|فعل|open|launch|start|run";
    private static final String CLOSE = "اقفل|قفل|اطفي|طفي|اطفى|وقف|الغي|عطل|سكر|close|off|turn off|disable";

    private void parse() {
        if (text.isEmpty()) return;

        // ── quick phone actions ──
        if (has("كشاف|الكشاف|فلاش|الفلاش|flashlight|torch|نور الموبايل|نور التليفون|اللمبه بتاعه الموبايل")) {
            type = Type.TORCH;
            torch = verb(CLOSE) ? 0 : verb("شغل|ولع|افتح|on|نور|نورلي|شغلي") ? 1 : -1;
            return;
        }
        if (has("تايمر|مؤقت|عداد|timer|ستوب واتش")) {
            type = Type.TIMER;
            seconds = parseDuration();
            return;
        }
        if (has("صحيني|صحيني|صحيبي|منبه|المنبه|منبة|alarm|فوقني|نبهني|اضبط منبه")) {
            type = Type.ALARM;
            parseTime();
            return;
        }
        if (has("علي الصوت|ارفع الصوت|عللي الصوت|زود الصوت|علي صوت|volume up|اعلي الصوت")) { type = Type.VOLUME; volume = 1; return; }
        if (has("وطي الصوت|اخفض الصوت|قلل الصوت|وطي صوت|volume down|نزل الصوت|واطي الصوت")) { type = Type.VOLUME; volume = -1; return; }
        if (has("صامت|سايلنت|silent|اكتم|كتم|هزاز|فايبريشن|فيبريشن|vibrate")) { type = Type.VOLUME; volume = 2; return; }
        if (has("رجع الصوت|شغل الصوت|عادي الصوت|الوضع العادي|رجع الرنه")) { type = Type.VOLUME; volume = 3; return; }

        if (has("اتصل|اتصلي|اتصللي|كلم|كلملي|كلمي|رن|رنلي|رني|call|dial|اضرب|اضربلي")) {
            type = has("واتس|واتساب|الواتس|whatsapp") ? Type.WHATSAPP : Type.CALL;
            rest = strip("اتصل|اتصلي|اتصللي|كلم|كلملي|كلمي|رن|رنلي|رني|call|dial|اضرب|اضربلي|على|علي|ب|واتس|واتساب|الواتس|whatsapp|فون|مكالمه|فيديو|كول|ب|مع|ل|بتاع|رقم|عايز|عاوز|ممكن|لو سمحت");
            return;
        }
        if (has("ابعت|ابعتي|اكتب|راسل|شات|رساله") && has("واتس|واتساب|الواتس|whatsapp")) {
            type = Type.WHATSAPP;
            rest = strip("ابعت|ابعتي|اكتب|راسل|شات|رساله|واتس|واتساب|الواتس|whatsapp|ل|على|علي|افتح|مع|عايز|عاوز|ممكن|لو سمحت");
            return;
        }
        if (has("يوتيوب|اليوتيوب|youtube") && has("شغل|شغلي|دور|ابحث|هات|عايز|فيديو|اغنيه") && strip("يوتيوب|اليوتيوب|youtube|شغل|شغلي|دور|دورلي|ابحث|هات|هاتلي|عايز|عاوز|على|علي|في|من|فيديو|اغنيه|افتح").length() > 1) {
            type = Type.YOUTUBE;
            rest = strip("يوتيوب|اليوتيوب|youtube|شغل|شغلي|دور|دورلي|ابحث|هات|هاتلي|عايز|عاوز|على|علي|في|من|افتح");
            return;
        }
        if (has("وديني|خدني|اتجاهات|خريطه|الخريطه|لوكيشن|navigate|directions|اروح ازاي|الطريق ل|ازاي اروح")) {
            type = Type.MAPS;
            rest = strip("وديني|خدني|اتجاهات|خريطه|الخريطه|على|علي|لوكيشن|navigate|directions|اروح|ازاي|الطريق|ل|عايز|عاوز|افتح|في|ممكن|لو سمحت");
            return;
        }
        if (has("جوجل|google|على النت|في النت|النت|الانترنت|ويكيبيديا|wikipedia") && has("دور|دورلي|ابحث|بحث|search|اعرف|ايه هو|ايه هي|مين|يعني ايه|معني")
                && !has("جوجل ماب|جوجل كروم|جوجل درايف|جوجل فوتوز")) {
            type = Type.WEB;
            rest = strip("جوجل|google|على|علي|النت|في|الانترنت|ويكيبيديا|wikipedia|دور|دورلي|ابحث|بحث|search|عايز|عاوز|اعرف|ممكن|لو سمحت|عن");
            return;
        }
        boolean openVerb = verb(OPEN) || verb(CLOSE) || has("اعدادات|الاعدادات|ظبط|ظبطلي|غير|settings");
        if (has("كاميرا|الكاميرا|camera") && (openVerb || has("صورني|اتصور")) || has("صورني")) {
            type = Type.CAMERA;
            return;
        }

        // ── settings ──
        String s = Actions.settingFor(text, openVerb);
        if (s != null) { type = Type.SETTING; setting = s; return; }

        // ── open an app ──
        if (verb(OPEN) && !has("اغنيه|اغاني|مزيكا|فيلم|ملف|صوره|صور|فيديو")) {
            type = Type.APP;
            rest = strip(OPEN + "|تطبيق|ابلكيشن|برنامج|اب|app|عايز|عاوز|ممكن|لو سمحت|لي|ليا|عشان");
            return;
        }

        // ── duplicate / look-alike photos ──
        if (has("مكرر|مكرره|مكررين|متكرر|متكرره|متكررين|مكررات|التكرار|شبه بعض|شبه بعضها|شبه بعضهم|زي بعض|زي بعضها|نفس بعض|تشبه بعض|متشابهه|متشابه|متشابهين|المتشابهه|نسخ|نسختين|اكتر من نسخه|duplicate|duplicates|dupes|similar|المتكرر")) {
            parseMedia();
            type = Type.DUPES;
            strict = has("طبق الاصل|بالظبط|بالضبط|exact|نسخه طبق|نفس الصوره بالظبط");
            concepts.clear(); colors.clear(); words.clear(); faceMin = faceMax = -1; kind = 0;
            understood.removeIf(u -> !(u.startsWith("📅") || u.startsWith("🗓") || u.startsWith("☀") || u.startsWith("❄") || u.startsWith("🌼")
                    || u.startsWith("🍂") || u.startsWith("📱") || u.startsWith("💬") || u.startsWith("✈") || u.startsWith("⬇") || u.startsWith("📷")));
            return;
        }

        // ── files ──
        parseExts();
        if (!exts.isEmpty() || has("ملف|ملفات|الملف|الملفات|فايل|فايلات|file|files|مستند|مستندات|document")) {
            type = Type.FILE;
            rest = strip("ملف|ملفات|الملف|الملفات|فايل|فايلات|file|files|مستند|مستندات|document|pdf|بي دي اف|ورد|word|اكسل|excel|شيت|باوربوينت|بوربوينت|powerpoint|برزنتيشن|apk|zip|rar|مضغوط|زيب|ريكورد|ريكوردات|تسجيل|تسجيلات|فويس|فويسات|ريكورده|مكالمه|مكالمات|بتاع|بتاعه|اسمه|اسمها|عن|عايز|عاوز|هات|هاتلي|دور|دورلي|على|علي|فين|ممكن|لو سمحت|اللي|نوت|txt");
            return;
        }

        // ── songs / films ──
        if (has("اغنيه|اغنية|اغاني|الاغنيه|الاغاني|مزيكا|موسيقي|موسيقى|سمعني|سمعيني|سمعنى|ترنيمه|قران|القران|سوره|مهرجان|song|songs|music|البوم|المطرب|المطربه|اسمع")) {
            type = Type.MUSIC;
            rest = strip("اغنيه|اغنية|اغاني|الاغنيه|الاغاني|مزيكا|موسيقي|موسيقى|سمعني|سمعيني|سمعنى|ترنيمه|مهرجان|song|songs|music|play|البوم|المطرب|المطربه|اسمع|شغل|شغلي|شغللي|عايز|عاوز|هات|هاتلي|دور|دورلي|بتاعه|بتاعت|اسمها|ل|لـ|ممكن|لو سمحت|حاجه|حلوه");
            return;
        }
        if (has("فيلم|افلام|الفيلم|الافلام|مسلسل|مسلسلات|حلقه|حلقات|movie|movies|film|episode")) {
            type = Type.FILM;
            rest = strip("فيلم|افلام|الفيلم|الافلام|مسلسل|مسلسلات|حلقه|حلقات|movie|movies|film|episode|شغل|شغلي|عايز|عاوز|هات|هاتلي|دور|دورلي|اسمه|بتاع|ممكن|لو سمحت");
            return;
        }

        // ── photos & videos (the main thing) ──
        parseMedia();
    }

    /** text without the given command words (and without stop words of the media search) */
    private String strip(String words) {
        HashSet<String> drop = new HashSet<>();
        for (String w : words.split("\\|")) drop.add(Ar.norm(w));
        StringBuilder b = new StringBuilder();
        for (String t : Ar.tokens(text)) {
            boolean skip = drop.contains(t);
            if (!skip && t.length() > 2) for (String f : Ar.forms(t)) if (!f.equals(t) && drop.contains(f) && t.length() - f.length() <= 1) { skip = true; break; }
            if (!skip) b.append(t).append(' ');
        }
        return b.toString().trim();
    }

    private void parseExts() {
        if (has("pdf|بي دي اف|بدف")) exts.add("pdf");
        if (has("word|وورد|ملف ورد|docx") || has("ملف|ملفات") && has("ورد")) { exts.add("doc"); exts.add("docx"); }
        if (has("اكسل|excel|شيت|xlsx|csv")) { exts.add("xls"); exts.add("xlsx"); exts.add("csv"); }
        if (has("باوربوينت|بوربوينت|powerpoint|برزنتيشن|بريزنتيشن|pptx|عرض تقديمي")) { exts.add("ppt"); exts.add("pptx"); }
        if (has("apk")) exts.add("apk");
        if (has("zip|rar|مضغوط|زيب")) { exts.add("zip"); exts.add("rar"); exts.add("7z"); }
        if (has("ريكورد|ريكوردات|تسجيل|تسجيلات|فويس|فويسات|ريكورده|تسجيل صوتي|مكالمه مسجله|تسجيل مكالمه")) {
            for (String e : "m4a|mp3|amr|aac|ogg|opus|wav|3gp|3ga".split("\\|")) exts.add(e);
            if (has("مكالمه|مكالمات|call")) pathHint = "call";
        }
        if (has("txt|ملف نص|نوت|notes")) exts.add("txt");
    }

    // ───────────────────────── media ─────────────────────────

    private void parseMedia() {
        type = Type.MEDIA;
        ArrayList<String> toks = new ArrayList<>(Ar.tokens(text));
        boolean[] used = new boolean[toks.size()];

        // kind
        if (has("فيديو|فيديوهات|الفيديو|الفيديوهات|مقطع|ريلز|ريل|video|videos|clip|متصور فيديو")) { kind = 1; understood.add("🎬 فيديو"); }
        else if (has("صوره|صور|الصوره|الصور|صورتي|صوري|photo|photos|picture|pic|image")) kind = 0;

        // source
        String[][] src = {
                {"سكرين|سكرينه|سكرينات|اسكرين|سكرين شوت|سكرينشوت|اسكرينشوت|لقطه شاشه|لقطات الشاشه|screenshot|screenshots", "screenshot", "📱 لقطة شاشة"},
                {"واتس|واتساب|الواتس|whatsapp", "whatsapp", "💬 واتساب"},
                {"تليجرام|تلجرام|telegram", "telegram", "✈️ تليجرام"},
                {"فيس|فيسبوك|ماسنجر|facebook|messenger", "facebook", "فيسبوك"},
                {"انستا|انستجرام|instagram", "instagram", "إنستجرام"},
                {"تحميل|داونلود|نزلتها|حملتها|download|downloads|التحميلات", "download", "⬇️ التحميلات"},
                {"بلوتوث|bluetooth", "bluetooth", "بلوتوث"},
                {"سناب|snapchat", "snapchat", "سناب"},
                {"تواصل", "tawasol", "تواصل"},
                {"كاميرا|الكاميرا|camera", "camera", "📷 الكاميرا"},
        };
        for (String[] r : src) if (has(r[0])) { source = r[1]; understood.add(r[2]); markUsed(toks, used, r[0]); break; }

        // faces
        if (has("من غير ناس|مفيهاش ناس|مفيش ناس|من غير حد|مفيهاش حد|مفيش حد|من غير اشخاص|no people")) {
            faceMin = 0; faceMax = 0; understood.add("🚫👤 من غير ناس");
            markUsed(toks, used, "غير|مفيهاش|مفيش|ناس|حد|اشخاص|no|people");
        } else if (has("جماعه|جماعيه|ناس كتير|صحابي|اصحابي|اصحابنا|صحابنا|العيله|عيلتي|العيله كلها|شله|الشله|شلتي|زمايلي|زملائي|زملايي|الفريق كله|group|friends|family|كلنا|اللمه")) {
            faceMin = 3; understood.add("👨‍👩‍👧 جماعة");
            markUsed(toks, used, "جماعه|جماعيه|ناس|كتير|صحابي|اصحابي|اصحابنا|صحابنا|العيله|عيلتي|كلها|شله|الشله|شلتي|زمايلي|زملائي|زملايي|الفريق|كله|group|friends|family|كلنا|اللمه");
        } else if (has("لوحدي|لوحده|لوحدها|شخص واحد|بس انا|alone")) {
            faceMin = 1; faceMax = 1; understood.add("👤 شخص واحد");
            markUsed(toks, used, "لوحدي|لوحده|لوحدها|شخص|واحد|alone");
        } else if (has("شخصين|احنا الاتنين|انا وهو|انا وهي|انا ومراتي|انا وجوزي|انا وصاحبي|انا وصحبتي|انا واخويا|انا واختي|انا وابني|انا وبنتي|انا وماما|انا وبابا|انا وخطيبتي|انا وخطيبي|انا وابويا|انا وامي")) {
            faceMin = 2; understood.add("👥 أكتر من شخص");
            markUsed(toks, used, "شخصين|الاتنين|وهو|وهي|ومراتي|وجوزي|وصاحبي|وصحبتي|واخويا|واختي|وابني|وبنتي|وماما|وبابا|وخطيبتي|وخطيبي|وابويا|وامي");
        } else if (has("ناس|اشخاص|حد|بني ادمين|بنادمين|وشوش|وش|people|person|face|faces|وشي|وشه|راجل|رجاله|ست|ستات|بنت|بنات|شاب|شباب")) {
            faceMin = 1; understood.add("👤 فيها ناس");
            markUsed(toks, used, "ناس|اشخاص|حد|بني|ادمين|بنادمين|وشوش|وش|people|person|face|faces|وشي|وشه|راجل|رجاله|ست|ستات|بنت|بنات|شاب|شباب");
        }

        parseDates(toks, used);

        // concepts: 2-word phrases first, then single words
        for (int i = 0; i + 1 < toks.size(); i++) {
            if (used[i] || used[i + 1]) continue;
            String two = toks.get(i) + " " + toks.get(i + 1);
            Ar.Concept k = Ar.CONCEPTS.get(two);
            if (k == null) outer: for (String f : Ar.forms(toks.get(i))) for (String g : Ar.forms(toks.get(i + 1))) { k = Ar.CONCEPTS.get(f + " " + g); if (k != null) break outer; }
            if (k != null) { addConcept(k); used[i] = used[i + 1] = true; }
        }
        for (int i = 0; i < toks.size(); i++) {
            if (used[i]) continue;
            String t = toks.get(i);
            String color = null;
            Ar.Concept k = null;
            for (String f : Ar.forms(t)) {
                if (color == null) color = Ar.COLORS.get(f);
                if (k == null) k = Ar.CONCEPTS.get(f);
                if (k == null && f.matches("[a-z][a-z -]*")) k = Ar.BY_LABEL.get(f);
            }
            if (color != null && !Ar.STOP.contains(t)) {
                if (!colors.contains(color)) { colors.add(color); understood.add("🎨 " + Ar.COLOR_AR.get(color)); }
                used[i] = true;
            } else if (k != null && !Ar.STOP.contains(t)) {
                addConcept(k);
                used[i] = true;
            }
        }
        for (int i = 0; i < toks.size(); i++) {
            if (used[i]) continue;
            String t = toks.get(i);
            boolean stop = false;
            for (String f : Ar.forms(t)) if (Ar.STOP.contains(f)) { stop = true; break; }
            if (stop || t.length() < 2) continue;
            words.add(t);
        }
        if (!words.isEmpty()) understood.add("🔤 " + String.join(" ", words));
    }

    private void addConcept(Ar.Concept k) {
        if (concepts.contains(k)) return;
        concepts.add(k);
        understood.add(k.ar);
    }

    private static void markUsed(List<String> toks, boolean[] used, String words) {
        HashSet<String> set = new HashSet<>();
        for (String w : words.split("\\|")) for (String p : Ar.norm(w).split(" ")) set.add(p);
        for (int i = 0; i < toks.size(); i++) for (String f : Ar.forms(toks.get(i))) if (set.contains(f)) { used[i] = true; break; }
    }

    // ───────────────────────── dates ─────────────────────────

    private static final long DAY = 24L * 3600 * 1000;

    private Calendar cal() { Calendar c = Calendar.getInstance(); c.setTimeInMillis(now); return c; }

    private static void dayStart(Calendar c) {
        c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
    }

    private void parseDates(List<String> toks, boolean[] used) {
        Calendar c = cal();
        dayStart(c);
        long today = c.getTimeInMillis();
        if (has("اول امبارح|اول امس")) { from = today - 2 * DAY; to = today - DAY; understood.add("📅 أول امبارح"); markUsed(toks, used, "اول|امبارح|امس"); }
        else if (has("امبارح|امس|yesterday")) { from = today - DAY; to = today; understood.add("📅 امبارح"); markUsed(toks, used, "امبارح|امس|yesterday"); }
        else if (has("النهارده|انهارده|النهاردا|انهارده|today|دلوقتي")) { from = today; understood.add("📅 النهارده"); markUsed(toks, used, "النهارده|انهارده|النهاردا|اليوم|today|دلوقتي"); }
        else if (has("الاسبوع ده|الاسبوع دا|الاسبوع دة|this week|الاسبوع الحالي")) { from = now - 7 * DAY; understood.add("📅 الأسبوع ده"); markUsed(toks, used, "الاسبوع|ده|دا|this|week|الحالي"); }
        else if (has("الاسبوع اللي فات|الاسبوع الي فات|الاسبوع الماضي|last week|الاسبوع اللى فات")) { from = now - 16 * DAY; to = now - 5 * DAY; understood.add("📅 الأسبوع اللي فات"); markUsed(toks, used, "الاسبوع|اللي|الي|اللى|فات|الماضي|last|week"); }
        else if (has("الشهر ده|الشهر دا|this month|الشهر الحالي")) { c.set(Calendar.DAY_OF_MONTH, 1); from = c.getTimeInMillis(); understood.add("📅 الشهر ده"); markUsed(toks, used, "الشهر|ده|دا|this|month|الحالي"); }
        else if (has("الشهر اللي فات|الشهر الي فات|الشهر الماضي|last month|الشهر اللى فات")) {
            c.set(Calendar.DAY_OF_MONTH, 1); to = c.getTimeInMillis(); c.add(Calendar.MONTH, -1); from = c.getTimeInMillis();
            understood.add("📅 الشهر اللي فات"); markUsed(toks, used, "الشهر|اللي|الي|اللى|فات|الماضي|last|month");
        } else if (has("السنه دي|السنادي|السنه ده|this year|السنه الحاليه|العام ده")) {
            c.set(Calendar.DAY_OF_YEAR, 1); from = c.getTimeInMillis(); understood.add("📅 السنة دي"); markUsed(toks, used, "السنه|السنادي|دي|ده|this|year|الحاليه|العام");
        } else if (has("السنه اللي فاتت|السنه الي فاتت|السنه الماضيه|العام الماضي|last year|السنه اللى فاتت|السنه اللي فات")) {
            c.set(Calendar.DAY_OF_YEAR, 1); to = c.getTimeInMillis(); c.add(Calendar.YEAR, -1); from = c.getTimeInMillis();
            understood.add("📅 السنة اللي فاتت"); markUsed(toks, used, "السنه|اللي|الي|اللى|فاتت|فات|الماضيه|الماضي|العام|last|year");
        } else {
            parseAgo(toks, used);
        }

        // year
        for (int i = 0; i < toks.size(); i++) {
            String t = toks.get(i);
            if (t.matches("(19[89]|20[0-3])[0-9]")) {
                int y = Integer.parseInt(t);
                Calendar a = cal(); a.set(y, Calendar.JANUARY, 1); dayStart(a);
                from = a.getTimeInMillis(); a.add(Calendar.YEAR, 1); to = a.getTimeInMillis();
                used[i] = true;
                if (i > 0 && Ar.forms(toks.get(i - 1)).contains("سنه")) used[i - 1] = true;
                understood.add("📅 " + y);
            }
        }
        // months and seasons
        for (int i = 0; i < toks.size(); i++) {
            for (String f : Ar.forms(toks.get(i))) {
                Integer m = Ar.MONTHS.get(f);
                if (m != null && !f.equals("may")) {
                    months |= 1 << m; used[i] = true; understood.add("🗓 " + toks.get(i));
                    if (i > 0 && Ar.forms(toks.get(i - 1)).contains("شهر")) used[i - 1] = true;
                    break;
                }
            }
        }
        String[][] seasons = {{"صيف|الصيف|summer|صيفي", "5|6|7|8", "☀️ الصيف"}, {"شتا|الشتا|الشتاء|الشتوي|winter", "11|0|1", "❄️ الشتا"},
                {"ربيع|الربيع|شم النسيم|spring", "2|3|4", "🌼 الربيع"}, {"خريف|الخريف|autumn|fall", "8|9|10", "🍂 الخريف"}};
        for (String[] s : seasons) if (has(s[0])) {
            for (String m : s[1].split("\\|")) months |= 1 << Integer.parseInt(m);
            understood.add(s[2]); markUsed(toks, used, s[0]);
        }
    }

    private void parseAgo(List<String> toks, boolean[] used) {
        // "من شهرين"، "من 3 سنين"، "من كام يوم"
        for (int i = 0; i < toks.size(); i++) {
            List<String> fs = Ar.forms(toks.get(i));
            if (!fs.contains("من") && !fs.contains("قبل") && !toks.get(i).equals("ago")) continue;
            int n = -1; int j = i + 1;
            if (j < toks.size()) {
                String t = toks.get(j);
                if (t.matches("[0-9]{1,2}")) { n = Integer.parseInt(t); j++; }
                else if (Ar.NUMBERS.containsKey(t)) { n = Ar.NUMBERS.get(t); j++; }
                else if (t.equals("كام") || t.equals("كذا")) { n = 3; j++; }
            }
            if (j >= toks.size()) continue;
            String u = toks.get(j);
            long unit = 0; int count = n < 0 ? 1 : n;
            if (u.matches("يوم|ايام|يومين|days?")) { unit = DAY; if (u.equals("يومين")) count = 2; }
            else if (u.matches("اسبوع|اسابيع|اسبوعين|اسبوعين|جمعه|weeks?")) { unit = 7 * DAY; if (u.equals("اسبوعين")) count = 2; }
            else if (u.matches("شهر|شهور|اشهر|شهرين|months?")) { unit = 30 * DAY; if (u.equals("شهرين")) count = 2; }
            else if (u.matches("سنه|سنين|سنوات|سنتين|years?|عام|اعوام")) { unit = 365 * DAY; if (u.equals("سنتين")) count = 2; }
            if (unit == 0) continue;
            long center = now - count * unit;
            long half = Math.max(unit / 2, (long) (count * unit * 0.35));
            from = center - half; to = Math.min(now, center + half);
            for (int k = i; k <= j; k++) used[k] = true;
            understood.add("📅 من " + toks.get(i + 1) + (n >= 0 ? " " + u : ""));
            return;
        }
    }

    // ───────────────────────── alarm / timer ─────────────────────────

    private void parseTime() {
        Matcher m = Pattern.compile("([0-9]{1,2})(?:[:.]([0-9]{2}))?").matcher(text);
        int h = -1, min = 0;
        if (m.find()) { h = Integer.parseInt(m.group(1)); if (m.group(2) != null) min = Integer.parseInt(m.group(2)); }
        else for (String t : Ar.tokens(text)) {
            Integer n = Ar.NUMBERS.get(t);
            if (n == null) for (String f : Ar.forms(t)) { n = Ar.NUMBERS.get(f); if (n != null) break; }
            if (n != null) { h = n; break; }
        }
        if (h < 0 || h > 23) return;
        if (has("ونص|و نص|والنص")) min = 30;
        else if (has("وربع|و ربع")) min = 15;
        else if (has("وتلت|و تلت|وثلث")) min = 20;
        else if (has("الا ربع|إلا ربع")) { min = 45; h = h - 1 < 0 ? 23 : h - 1; }
        else if (has("الا تلت")) { min = 40; h = h - 1 < 0 ? 23 : h - 1; }
        if (h < 12 && has("بالليل|باليل|مساء|مساءا|بليل|العصر|المغرب|العشا|pm|بعد الضهر|بعد الظهر")) h += 12;
        if (h == 12 && has("الصبح|صباحا|am|بالليل")) h = has("بالليل") ? 0 : 12;
        hour = h; minute = min;
    }

    private int parseDuration() {
        if (has("نص ساعه")) return 1800;
        if (has("ربع ساعه")) return 900;
        if (has("ساعه الا ربع")) return 2700;
        int n = -1;
        for (String t : Ar.tokens(text)) {
            if (t.matches("[0-9]{1,3}")) { n = Integer.parseInt(t); break; }
            Integer k = Ar.NUMBERS.get(t);
            if (k != null) { n = k; break; }
        }
        int unit = 60;
        if (has("ساعه|ساعات|hour|hours")) unit = 3600;
        else if (has("ثانيه|ثواني|ثانية|seconds|second")) unit = 1;
        if (has("ساعتين")) { n = n < 0 ? 2 : n; unit = 3600; }
        if (has("دقيقتين")) { n = n < 0 ? 2 : n; unit = 60; }
        if (n < 0) n = has("دقيقه|ساعه") ? 1 : 0;
        int s = n * unit;
        if (has("ونص") && unit > 1) s += unit / 2;
        return s;
    }

    /** One line in Arabic of what was understood, shown under the search box. */
    String describe() {
        switch (type) {
            case TORCH: return torch == 0 ? "🔦 أطفي الكشاف" : torch == 1 ? "🔦 أشغّل الكشاف" : "🔦 الكشاف";
            case TIMER: return "⏱ تايمر " + (seconds >= 60 ? seconds / 60 + " دقيقة" : seconds + " ثانية");
            case ALARM: return hour < 0 ? "⏰ المنبهات" : String.format(java.util.Locale.US, "⏰ منبه %d:%02d", hour, minute);
            case VOLUME: return volume == 1 ? "🔊 أعلّي الصوت" : volume == -1 ? "🔉 أوطّي الصوت" : volume == 2 ? "📳 صامت (هزاز)" : "🔔 الصوت العادي";
            case CALL: return "📞 أتصل بـ " + rest;
            case WHATSAPP: return "💬 واتساب " + rest;
            case YOUTUBE: return "▶️ يوتيوب: " + rest;
            case MAPS: return "🗺 الخريطة: " + rest;
            case WEB: return "🌐 جوجل: " + rest;
            case CAMERA: return "📷 الكاميرا";
            case SETTING: return "⚙️ " + Actions.settingName(setting);
            case APP: return "📲 أفتح: " + rest;
            case FILE: return "📄 ملفات" + (exts.isEmpty() ? "" : " (" + String.join("، ", new java.util.TreeSet<>(exts)) + ")") + (rest.isEmpty() ? "" : ": " + rest);
            case MUSIC: return "🎵 أغاني" + (rest.isEmpty() ? "" : ": " + rest);
            case DUPES: return "🧹 " + (strict ? "الصور المكررة (طبق الأصل)" : "الصور المكررة واللي شبه بعض") + (understood.isEmpty() ? "" : " — " + String.join(" + ", understood));
            case FILM: return "🎬 أفلام وفيديوهات" + (rest.isEmpty() ? "" : ": " + rest);
            default:
                if (understood.isEmpty()) return kind == 1 ? "🎬 كل الفيديوهات" : "🖼 أحدث الصور";
                return "🔎 فهمت: " + String.join(" + ", understood);
        }
    }

    boolean hasMediaFilter() {
        return !concepts.isEmpty() || !colors.isEmpty() || !words.isEmpty() || from > 0 || to > 0 || months != 0 || faceMin >= 0 || source != null;
    }

    // for app search
    static boolean matchesAlias(String normalizedText, String labelLower, String pkg) {
        for (Map.Entry<String, String> e : Ar.appAliasesIn(normalizedText)) {
            if (labelLower.contains(e.getValue()) || pkg.contains(e.getValue().replace(" ", ""))) return true;
        }
        return false;
    }
}
