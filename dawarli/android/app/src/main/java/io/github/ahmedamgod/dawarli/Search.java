package io.github.ahmedamgod.dawarli;

import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Environment;
import android.provider.ContactsContract;
import android.provider.MediaStore;

import java.io.File;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Finds things on the phone for a {@link Query}. Call from a background thread. */
final class Search {

    private Search() { }

    // ───────────────────────── photos & videos ─────────────────────────

    static final class Hit {
        final Db.Item item; final int matched; final float score;
        Hit(Db.Item i, int m, float s) { item = i; matched = m; score = s; }
    }

    static final class MediaResult {
        final ArrayList<Hit> exact = new ArrayList<>();
        final ArrayList<Hit> close = new ArrayList<>();
        int needed;
    }

    static MediaResult media(Context c, Query q) {
        Db db = Db.get(c);
        db.load();
        MediaResult r = new MediaResult();
        ArrayList<String> hardWords = new ArrayList<>();   // English words/numbers: text in the photo, file names
        ArrayList<String> softWords = new ArrayList<>();   // Arabic words we don't know: album/file names only
        for (String w : q.words) (w.matches(".*[a-z0-9].*") ? hardWords : softWords).add(w);
        int needed = q.concepts.size() + q.colors.size() + hardWords.size();
        r.needed = needed;
        Calendar cal = Calendar.getInstance();

        for (Db.Item it : db.all()) {
            if (q.kind >= 0 && it.kind != q.kind) continue;
            if (q.from > 0 && it.taken < q.from) continue;
            if (q.to > 0 && it.taken >= q.to) continue;
            if (q.months != 0) {
                cal.setTimeInMillis(it.taken);
                if ((q.months & (1 << cal.get(Calendar.MONTH))) == 0) continue;
            }
            if (q.faceMin >= 0 && it.faces < q.faceMin) continue;
            if (q.faceMax >= 0 && it.faces > q.faceMax) continue;
            if (q.source != null && !fromSource(it, q.source)) continue;

            int m = 0; float s = 0;
            for (Ar.Concept k : q.concepts) {
                float best = 0;
                for (String l : k.labels) { Float f = it.labels.get(l); if (f != null && f > best) best = f; }
                if (best == 0 && k.document && it.ocr.length() >= 40) best = 0.6f;
                if (k.night && (it.hour >= 20 || it.hour >= 0 && it.hour < 5)) best = Math.max(best, 0.5f);
                if (k.selfie && it.faces >= 1 && it.faces <= 2 && it.path.toLowerCase(Locale.ROOT).contains("dcim")) best = Math.max(best, 0.5f);
                if (best > 0) { m++; s += best; }
            }
            for (String col : q.colors) {
                Float f = it.colors.get(col);
                if (f != null) { m++; s += 0.4f + f; }
            }
            String hay = null;
            for (String w : hardWords) {
                if (hay == null) hay = (it.ocr + " " + it.name + " " + it.bucket + " " + String.join(" ", it.labels.keySet())).toLowerCase(Locale.ROOT);
                if (hay.contains(w)) { m++; s += 0.8f; }
            }
            for (String w : softWords) {
                String nb = Ar.norm(it.bucket + " " + it.name + " " + it.path);
                for (String f : Ar.forms(w)) if (f.length() >= 3 && nb.contains(f)) { s += 0.7f; break; }
            }
            if (q.faceMin >= 1) s += 0.1f;

            if (needed == 0) {
                if (softWords.isEmpty() || s > 0) r.exact.add(new Hit(it, 0, s));
            } else if (m >= needed) r.exact.add(new Hit(it, m, s));
            else if (m > 0) r.close.add(new Hit(it, m, s));
        }
        Collections.sort(r.exact, (a, b) -> needed == 0 && a.score == b.score ? Long.compare(b.item.taken, a.item.taken)
                : a.score != b.score ? Float.compare(b.score, a.score) : Long.compare(b.item.taken, a.item.taken));
        Collections.sort(r.close, (a, b) -> a.matched != b.matched ? b.matched - a.matched
                : a.score != b.score ? Float.compare(b.score, a.score) : Long.compare(b.item.taken, a.item.taken));
        if (needed == 0 && softWords.isEmpty()) Collections.sort(r.exact, (a, b) -> Long.compare(b.item.taken, a.item.taken));
        return r;
    }

    static boolean fromSource(Db.Item it, String src) {
        String p = (it.path + "/" + it.bucket).toLowerCase(Locale.ROOT);
        switch (src) {
            case "screenshot": return p.contains("screenshot") || p.contains("screen_shot") || p.contains("screenrecord");
            case "camera": return p.contains("/dcim/camera") || it.bucket.equalsIgnoreCase("camera");
            case "facebook": return p.contains("facebook") || p.contains("messenger");
            default: return p.contains(src);
        }
    }

    // ───────────────────────── songs ─────────────────────────

    static final class Thing {
        String title, sub, mime;
        Uri uri;
        File file;
        Intent intent;
        long date;
        float score;
        android.graphics.drawable.Drawable icon;
    }

    static ArrayList<Thing> audio(Context c, String rest, int limit) {
        ArrayList<Thing> out = new ArrayList<>();
        List<String> toks = words(rest);
        String[] cols = {MediaStore.Audio.Media._ID, MediaStore.Audio.Media.TITLE, MediaStore.Audio.Media.ARTIST,
                MediaStore.Audio.Media.ALBUM, MediaStore.Audio.Media.DISPLAY_NAME, MediaStore.Audio.Media.DURATION,
                MediaStore.Audio.Media.DATE_ADDED, MediaStore.Audio.Media.MIME_TYPE, MediaStore.Audio.Media.DATA};
        try (Cursor cu = c.getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, cols, null, null, null)) {
            if (cu == null) return out;
            while (cu.moveToNext()) {
                long dur = cu.getLong(5);
                String path = nz(cu.getString(8)).toLowerCase(Locale.ROOT);
                if (dur > 0 && dur < 20_000 && !path.contains("record")) continue;     // ringtones, ui sounds
                String title = nz(cu.getString(1)), artist = nz(cu.getString(2)), album = nz(cu.getString(3)), name = nz(cu.getString(4));
                if (artist.equals("<unknown>")) artist = "";
                float sc = toks.isEmpty() ? 1 : score(toks, title + " " + artist + " " + album + " " + name);
                if (sc <= 0) continue;
                Thing t = new Thing();
                t.title = title.isEmpty() ? name : title;
                t.sub = artist + (dur > 0 ? (artist.isEmpty() ? "" : " • ") + dur / 60000 + ":" + String.format(Locale.US, "%02d", dur / 1000 % 60) : "");
                t.uri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, cu.getLong(0));
                t.mime = nz(cu.getString(7));
                t.date = cu.getLong(6) * 1000L;
                t.score = sc;
                out.add(t);
            }
        } catch (Throwable ignored) { }
        sortThings(out);
        return cut(out, limit);
    }

    /** videos by title / file name (films, episodes) */
    static ArrayList<Thing> videosByName(Context c, String rest, int limit) {
        ArrayList<Thing> out = new ArrayList<>();
        List<String> toks = words(rest);
        String[] cols = {MediaStore.Video.Media._ID, MediaStore.Video.Media.TITLE, MediaStore.Video.Media.DISPLAY_NAME,
                MediaStore.Video.Media.DURATION, MediaStore.Video.Media.DATE_ADDED, MediaStore.Video.Media.MIME_TYPE,
                MediaStore.Video.Media.BUCKET_DISPLAY_NAME};
        try (Cursor cu = c.getContentResolver().query(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, cols, null, null, null)) {
            if (cu == null) return out;
            while (cu.moveToNext()) {
                String title = nz(cu.getString(1)), name = nz(cu.getString(2)), bucket = nz(cu.getString(6));
                long dur = cu.getLong(3);
                float sc = toks.isEmpty() ? (dur > 20 * 60_000 ? 2 : 0) : score(toks, title + " " + name + " " + bucket);
                if (sc <= 0) continue;
                Thing t = new Thing();
                t.title = title.isEmpty() ? name : title;
                t.sub = bucket + (dur > 0 ? " • " + dur / 60000 + " دقيقة" : "");
                t.uri = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, cu.getLong(0));
                t.mime = nz(cu.getString(5));
                t.date = cu.getLong(4) * 1000L;
                t.score = sc;
                out.add(t);
            }
        } catch (Throwable ignored) { }
        sortThings(out);
        return cut(out, limit);
    }

    // ───────────────────────── files ─────────────────────────

    private static final class F { String path, norm, ext; long size, time; }
    private static ArrayList<F> files;
    private static long filesAt;

    static boolean allFiles() {
        return Environment.isExternalStorageManager();
    }

    /** Walks the phone storage once and keeps the list (refreshed every 10 minutes). */
    static synchronized void loadFiles() {
        if (files != null && System.currentTimeMillis() - filesAt < 10 * 60_000) return;
        ArrayList<F> list = new ArrayList<>();
        File root = Environment.getExternalStorageDirectory();
        ArrayDeque<File> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty() && list.size() < 300_000) {
            File d = stack.pop();
            File[] kids = d.listFiles();
            if (kids == null) continue;
            for (File k : kids) {
                String n = k.getName();
                if (n.startsWith(".") && !n.equals(".Statuses")) continue;
                if (k.isDirectory()) {
                    if (d.equals(root) && n.equals("Android")) continue;
                    stack.push(k);
                } else {
                    F f = new F();
                    f.path = k.getPath();
                    int dot = n.lastIndexOf('.');
                    f.ext = dot > 0 ? n.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
                    f.norm = Ar.norm((dot > 0 ? n.substring(0, dot) : n).replace('_', ' ').replace('-', ' ') + " " + d.getName());
                    f.size = k.length();
                    f.time = k.lastModified();
                    list.add(f);
                }
            }
        }
        files = list;
        filesAt = System.currentTimeMillis();
    }

    static ArrayList<Thing> files(Context c, Query q, int limit) {
        loadFiles();
        ArrayList<Thing> out = new ArrayList<>();
        List<String> toks = words(q.rest);
        for (F f : files) {
            if (!q.exts.isEmpty() && !q.exts.contains(f.ext)) continue;
            if (q.exts.isEmpty() && isMedia(f.ext) && toks.isEmpty()) continue;
            if (q.pathHint != null && !f.path.toLowerCase(Locale.ROOT).contains(q.pathHint)) continue;
            float sc = toks.isEmpty() ? 1 : score(toks, f.norm);
            if (sc <= 0) continue;
            out.add(fileThing(f, sc));
        }
        sortThings(out);
        return cut(out, limit);
    }

    /** any file whose name has these words (for "search everything") */
    static ArrayList<Thing> filesByName(String text, int limit) {
        if (!allFiles()) return new ArrayList<>();
        loadFiles();
        ArrayList<Thing> out = new ArrayList<>();
        List<String> toks = words(text);
        if (toks.isEmpty()) return out;
        for (F f : files) {
            float sc = score(toks, f.norm);
            if (sc >= Math.min(toks.size(), 2)) out.add(fileThing(f, sc));
        }
        sortThings(out);
        return cut(out, limit);
    }

    private static Thing fileThing(F f, float sc) {
        Thing t = new Thing();
        t.file = new File(f.path);
        t.title = t.file.getName();
        t.sub = size(f.size) + " • " + t.file.getParentFile().getName();
        t.date = f.time;
        t.score = sc;
        return t;
    }

    private static boolean isMedia(String e) {
        return e.matches("jpe?g|png|webp|heic|gif|mp4|3gp|mkv|thumb|nomedia|tmp|log|db|json|xml|dat|bin|cache");
    }

    static String size(long b) {
        if (b < 1024) return b + " B";
        if (b < 1024 * 1024) return b / 1024 + " KB";
        return String.format(Locale.US, "%.1f MB", b / 1048576f);
    }

    // ───────────────────────── apps ─────────────────────────

    static ArrayList<Thing> apps(Context c, String text, int limit) {
        PackageManager pm = c.getPackageManager();
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> ris = pm.queryIntentActivities(main, 0);
        ArrayList<Thing> out = new ArrayList<>();
        String nt = Ar.norm(text);
        List<String> toks = words(text);
        List<Map.Entry<String, String>> aliases = Ar.appAliasesIn(nt);
        for (ResolveInfo ri : ris) {
            String label = String.valueOf(ri.loadLabel(pm));
            String pkg = ri.activityInfo.packageName;
            String ll = label.toLowerCase(Locale.ROOT), nl = Ar.norm(label);
            float sc = 0;
            for (Map.Entry<String, String> e : aliases) {
                String en = e.getValue();
                if (ll.equals(en) || nl.equals(Ar.norm(en))) sc = Math.max(sc, 5 + e.getKey().length() / 10f);
                else if (ll.contains(en) || pkg.contains(en.replace(" ", ""))) sc = Math.max(sc, 3 + e.getKey().length() / 10f);
            }
            if (!nl.isEmpty() && (" " + nt + " ").contains(" " + nl + " ")) sc = Math.max(sc, 6);
            if (sc == 0 && !toks.isEmpty()) {
                float s = score(toks, nl + " " + pkg.replace('.', ' '));
                if (s >= toks.size()) sc = 2 + s / 10f;
            }
            if (sc <= 0) continue;
            // the Xiaomi gallery is the gallery
            if (pkg.equals("com.miui.gallery") && nt.matches(".*(استوديو|جاليري|معرض).*")) sc += 1;
            Thing t = new Thing();
            t.title = label;
            t.sub = pkg;
            t.intent = pm.getLaunchIntentForPackage(pkg);
            if (t.intent == null) continue;
            t.intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { t.icon = ri.loadIcon(pm); } catch (Throwable ignored) { }
            t.score = sc;
            out.add(t);
        }
        Collections.sort(out, (a, b) -> Float.compare(b.score, a.score));
        return cut(out, limit);
    }

    // ───────────────────────── contacts ─────────────────────────

    static ArrayList<Thing> contacts(Context c, String rest, int limit) {
        ArrayList<Thing> out = new ArrayList<>();
        List<String> toks = words(rest);
        if (toks.isEmpty()) return out;
        String[] cols = {ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER,
                ContactsContract.CommonDataKinds.Phone.TIMES_CONTACTED, ContactsContract.CommonDataKinds.Phone.STARRED};
        java.util.HashSet<String> seen = new java.util.HashSet<>();
        try (Cursor cu = c.getContentResolver().query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI, cols, null, null, null)) {
            if (cu == null) return out;
            while (cu.moveToNext()) {
                String name = nz(cu.getString(0)), num = nz(cu.getString(1));
                float sc = score(toks, name);
                if (sc <= 0) continue;
                String key = name + num.replaceAll("[^0-9]", "");
                if (!seen.add(key)) continue;
                Thing t = new Thing();
                t.title = name; t.sub = num;
                t.score = sc + (cu.getInt(3) == 1 ? 0.5f : 0) + Math.min(cu.getInt(2), 50) / 100f;
                out.add(t);
            }
        } catch (Throwable ignored) { }
        Collections.sort(out, (a, b) -> Float.compare(b.score, a.score));
        return cut(out, limit);
    }

    // ───────────────────────── helpers ─────────────────────────

    /** meaningful words (no stop words), normalized */
    static List<String> words(String s) {
        ArrayList<String> out = new ArrayList<>();
        for (String t : Ar.tokens(Ar.norm(s))) {
            boolean stop = Ar.STOP.contains(t);
            if (!stop && t.length() >= 2) out.add(t);
        }
        return out;
    }

    /** how many of the words are in the text (whole word, a word start, or without ال/و/ب) */
    static float score(List<String> toks, String text) {
        String h = " " + Ar.norm(text) + " ";
        float s = 0;
        for (String t : toks) {
            float best = 0;
            for (String f : Ar.forms(t)) {
                if (f.length() < 2) continue;
                if (h.contains(" " + f + " ") || h.contains(" ال" + f + " ")) { best = 1; break; }
                if (f.length() >= 3 && (h.contains(" " + f) || h.contains(" ال" + f))) best = Math.max(best, 0.8f);
                else if (f.length() >= 4 && h.contains(f)) best = Math.max(best, 0.6f);
            }
            s += best;
        }
        return s;
    }

    private static void sortThings(ArrayList<Thing> l) {
        Collections.sort(l, (a, b) -> a.score != b.score ? Float.compare(b.score, a.score) : Long.compare(b.date, a.date));
    }

    private static <T> ArrayList<T> cut(ArrayList<T> l, int n) {
        if (l.size() <= n) return l;
        return new ArrayList<>(l.subList(0, n));
    }

    private static String nz(String s) { return s == null ? "" : s; }
}
