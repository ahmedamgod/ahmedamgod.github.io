package io.github.ahmedamgod.studio;

import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;

import org.json.JSONArray;

import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Finds the songs on the phone: Android's media list + the folders where songs usually arrive (Tawasol, Download...). */
final class Library {

    static final class Song {
        long id;          // MediaStore id, 0 if Android hasn't indexed the file yet
        String path, title, artist;
        int dur;          // ms, 0 if unknown
        long added;       // seconds

        Uri uri() {
            if (path.startsWith("content://")) return Uri.parse(path);
            return id > 0 ? ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id) : Uri.fromFile(new File(path));
        }
    }

    private static final String[] EXT = {".mp3", ".m4a", ".aac", ".wav", ".flac", ".ogg", ".amr", ".3gp", ".opus", ".wma", ".mid"};

    private Library() { }

    static boolean isAudio(String name) {
        String n = name.toLowerCase(Locale.US);
        for (String e : EXT) if (n.endsWith(e)) return true;
        return false;
    }

    private static boolean skip(String path, int dur) {
        String p = path.toLowerCase(Locale.US);
        if (p.contains("/notifications/") || p.contains("/ringtones/") || p.contains("/alarms/") || p.contains("/ui/")) return true;
        String name = p.substring(p.lastIndexOf('/') + 1);
        if (name.startsWith("voice_") || name.startsWith("voice.") || name.startsWith("rec_")) return true;   // Tawasol voice notes
        return dur > 0 && dur < 15000;      // sounds, not songs
    }

    static List<Song> load(Context c) {
        Map<String, Song> map = new LinkedHashMap<>();
        Cursor cur = null;
        try {
            cur = c.getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                    new String[]{MediaStore.Audio.Media._ID, MediaStore.Audio.Media.DATA, MediaStore.Audio.Media.TITLE,
                            MediaStore.Audio.Media.ARTIST, MediaStore.Audio.Media.DURATION, MediaStore.Audio.Media.DATE_ADDED},
                    null, null, null);
            while (cur != null && cur.moveToNext()) {
                String path = cur.getString(1);
                if (path == null) continue;
                int dur = cur.getInt(4);
                if (skip(path, dur)) continue;
                Song s = new Song();
                s.id = cur.getLong(0);
                s.path = path;
                s.title = clean(cur.getString(2), path);
                String ar = cur.getString(3);
                s.artist = ar == null || ar.startsWith("<") ? "" : ar;
                s.dur = dur;
                s.added = cur.getLong(5);
                map.put(path, s);
            }
        } catch (Throwable ignored) {
        } finally {
            if (cur != null) cur.close();
        }
        // Files Android hasn't listed yet (e.g. just received in Tawasol): add them, and ask Android to index them.
        List<String> fresh = new ArrayList<>();
        File ext = Environment.getExternalStorageDirectory();
        File[] dirs = {
                new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Tawasol"),
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC),
                new File(ext, "bluetooth"), new File(ext, "Bluetooth"),
                new File(ext, "WhatsApp/Media/WhatsApp Audio"),
                new File(ext, "Telegram/Telegram Audio"),
        };
        Set<String> seenDirs = new HashSet<>();
        for (File d : dirs) scan(d, 2, map, fresh, seenDirs);
        if (!fresh.isEmpty()) {
            try { MediaScannerConnection.scanFile(c, fresh.toArray(new String[0]), null, null); } catch (Throwable ignored) { }
        }
        List<Song> out = new ArrayList<>(map.values());
        Collections.sort(out, (a, b) -> Long.compare(b.added, a.added));
        return out;
    }

    private static void scan(File d, int depth, Map<String, Song> map, List<String> fresh, Set<String> seen) {
        try {
            if (d == null || !d.isDirectory() || !seen.add(d.getCanonicalPath())) return;
            File[] fs = d.listFiles();
            if (fs == null) return;
            for (File f : fs) {
                if (f.isDirectory()) { if (depth > 0 && !f.getName().startsWith(".")) scan(f, depth - 1, map, fresh, seen); continue; }
                if (!isAudio(f.getName()) || map.containsKey(f.getPath()) || f.length() < 150_000) continue;
                if (skip(f.getPath(), 0)) continue;
                Song s = new Song();
                s.path = f.getPath();
                s.title = clean(null, s.path);
                s.artist = "";
                s.added = f.lastModified() / 1000;
                map.put(s.path, s);
                fresh.add(s.path);
            }
        } catch (Throwable ignored) { }
    }

    private static String clean(String title, String path) {
        if (title != null && !title.trim().isEmpty()) return title.trim();
        String n = path.substring(path.lastIndexOf('/') + 1);
        int dot = n.lastIndexOf('.');
        return (dot > 0 ? n.substring(0, dot) : n).replace('_', ' ');
    }

    // ------------------------------------------------------------------ favorites (by file path)

    static Set<String> favs(Context c) {
        Set<String> s = new HashSet<>();
        try {
            JSONArray a = new JSONArray(MainActivity.prefs(c).getString("favs", "[]"));
            for (int i = 0; i < a.length(); i++) s.add(a.getString(i));
        } catch (Throwable ignored) { }
        return s;
    }

    static void saveFavs(Context c, Set<String> s) {
        JSONArray a = new JSONArray();
        for (String p : s) a.put(p);
        MainActivity.prefs(c).edit().putString("favs", a.toString()).apply();
    }

    static String time(int ms) {
        int s = Math.max(0, ms / 1000);
        return String.format(Locale.US, "%d:%02d", s / 60, s % 60);
    }
}
