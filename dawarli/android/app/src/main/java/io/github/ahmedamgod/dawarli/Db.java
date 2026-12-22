package io.github.ahmedamgod.dawarli;

import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.net.Uri;
import android.provider.MediaStore;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

/** What the AI saw in every photo/video, kept on the phone (SQLite) and in memory for instant search. */
final class Db extends SQLiteOpenHelper {

    static final class Item {
        long id;
        int kind;                 // 0 photo, 1 video
        String mime, path, bucket, name;
        long taken;               // ms
        int hour = -1;            // hour of day taken
        final HashMap<String, Float> labels = new HashMap<>();
        final HashMap<String, Float> colors = new HashMap<>();
        String ocr = "";
        int faces;
        boolean failed;
        long h1, h2;              // look-alike fingerprints (dHash across / down), for duplicate photos
        boolean hashed;

        Uri uri() {
            return ContentUris.withAppendedId(kind == 1 ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id);
        }

        String labelsText() { return enc(labels); }
        String colorsText() { return enc(colors); }
    }

    private static Db inst;
    private static final Object LOCK = new Object();
    /** id → item, in memory */
    private static final HashMap<Long, Item> ITEMS = new HashMap<>();
    private static boolean loaded;

    static Db get(Context c) {
        synchronized (LOCK) {
            if (inst == null) inst = new Db(c.getApplicationContext());
            return inst;
        }
    }

    private Db(Context c) { super(c, "dawarli.db", null, 2); }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE media (_id INTEGER PRIMARY KEY, kind INTEGER, mime TEXT, path TEXT, bucket TEXT, name TEXT, "
                + "taken INTEGER, hour INTEGER, labels TEXT, colors TEXT, ocr TEXT, faces INTEGER, failed INTEGER, "
                + "h1 INTEGER DEFAULT 0, h2 INTEGER DEFAULT 0, hashed INTEGER DEFAULT 0)");
    }

    @Override public void onUpgrade(SQLiteDatabase db, int o, int n) {
        if (o < 2) {   // 1.3: fingerprints for duplicate photos (old rows get them in the background)
            db.execSQL("ALTER TABLE media ADD COLUMN h1 INTEGER DEFAULT 0");
            db.execSQL("ALTER TABLE media ADD COLUMN h2 INTEGER DEFAULT 0");
            db.execSQL("ALTER TABLE media ADD COLUMN hashed INTEGER DEFAULT 0");
        }
    }

    void load() {
        synchronized (LOCK) {
            if (loaded) return;
            try (Cursor c = getReadableDatabase().rawQuery("SELECT _id,kind,mime,path,bucket,name,taken,hour,labels,colors,ocr,faces,failed,h1,h2,hashed FROM media", null)) {
                while (c.moveToNext()) {
                    Item it = new Item();
                    it.id = c.getLong(0); it.kind = c.getInt(1); it.mime = c.getString(2); it.path = nz(c.getString(3));
                    it.bucket = nz(c.getString(4)); it.name = nz(c.getString(5)); it.taken = c.getLong(6); it.hour = c.getInt(7);
                    dec(c.getString(8), it.labels); dec(c.getString(9), it.colors);
                    it.ocr = nz(c.getString(10)); it.faces = c.getInt(11); it.failed = c.getInt(12) != 0;
                    it.h1 = c.getLong(13); it.h2 = c.getLong(14); it.hashed = c.getInt(15) != 0;
                    ITEMS.put(it.id, it);
                }
            }
            loaded = true;
        }
    }

    void put(Item it) {
        ContentValues v = new ContentValues();
        v.put("_id", it.id); v.put("kind", it.kind); v.put("mime", it.mime); v.put("path", it.path); v.put("bucket", it.bucket);
        v.put("name", it.name); v.put("taken", it.taken); v.put("hour", it.hour); v.put("labels", it.labelsText());
        v.put("colors", it.colorsText()); v.put("ocr", it.ocr); v.put("faces", it.faces); v.put("failed", it.failed ? 1 : 0);
        v.put("h1", it.h1); v.put("h2", it.h2); v.put("hashed", it.hashed ? 1 : 0);
        getWritableDatabase().insertWithOnConflict("media", null, v, SQLiteDatabase.CONFLICT_REPLACE);
        synchronized (LOCK) { ITEMS.put(it.id, it); }
    }

    /** keep only these ids (the rest were deleted from the phone) */
    void retain(Collection<Long> alive) {
        java.util.HashSet<Long> keep = new java.util.HashSet<>(alive);
        ArrayList<Long> gone = new ArrayList<>();
        synchronized (LOCK) {
            for (Iterator<Map.Entry<Long, Item>> i = ITEMS.entrySet().iterator(); i.hasNext(); ) {
                long id = i.next().getKey();
                if (!keep.contains(id)) { gone.add(id); i.remove(); }
            }
        }
        if (gone.isEmpty()) return;
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            for (long id : gone) db.delete("media", "_id=?", new String[]{String.valueOf(id)});
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }

    void putHash(Item it) {
        ContentValues v = new ContentValues();
        v.put("h1", it.h1); v.put("h2", it.h2); v.put("hashed", it.hashed ? 1 : 0);
        getWritableDatabase().update("media", v, "_id=?", new String[]{String.valueOf(it.id)});
    }

    /** forget these (they were moved to the trash) */
    void remove(Collection<Long> ids) {
        synchronized (LOCK) { for (long id : ids) ITEMS.remove(id); }
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            for (long id : ids) db.delete("media", "_id=?", new String[]{String.valueOf(id)});
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }

    void clear() {
        getWritableDatabase().delete("media", null, null);
        synchronized (LOCK) { ITEMS.clear(); }
    }

    boolean has(long id) { synchronized (LOCK) { return ITEMS.containsKey(id); } }

    int count() { synchronized (LOCK) { return ITEMS.size(); } }

    ArrayList<Item> all() { synchronized (LOCK) { return new ArrayList<>(ITEMS.values()); } }

    private static String nz(String s) { return s == null ? "" : s; }

    static String enc(Map<String, Float> m) {
        StringBuilder b = new StringBuilder();
        for (Map.Entry<String, Float> e : m.entrySet()) {
            if (b.length() > 0) b.append('|');
            b.append(e.getKey()).append('=').append(Math.round(e.getValue() * 100));
        }
        return b.toString();
    }

    static void dec(String s, Map<String, Float> out) {
        if (s == null || s.isEmpty()) return;
        for (String p : s.split("\\|")) {
            int i = p.lastIndexOf('=');
            if (i <= 0) continue;
            try { out.put(p.substring(0, i), Integer.parseInt(p.substring(i + 1)) / 100f); } catch (NumberFormatException ignored) { }
        }
    }
}
