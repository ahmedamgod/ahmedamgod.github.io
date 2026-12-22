package io.github.ahmedamgod.dawarli;

import android.content.Context;
import android.database.Cursor;
import android.provider.MediaStore;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;

/** Groups photos that look the same (copies, resized/WhatsApp versions, burst shots) so the extra ones can be deleted. */
final class Dupes {

    private Dupes() { }

    /**
     * fingerprint distance = differing bits of both fingerprints (out of 128). Tested on real photos:
     * WhatsApp-quality copies ≤ 12 (most ≤ 6), two certificates on the same template 20, different photos ≥ 38.
     */
    static final int EXACT = 8, SIMILAR = 20;

    static final class Photo {
        final Db.Item item;
        long size; int w, h;
        boolean keep;      // the best one of its group
        Photo(Db.Item i) { item = i; }
    }

    static final class Group {
        final ArrayList<Photo> photos = new ArrayList<>();
        boolean exact = true;
        long extraBytes;   // what deleting all but the best frees
    }

    static final class Result {
        final ArrayList<Group> groups = new ArrayList<>();
        int extra;         // photos that would be deleted
        long extraBytes;
    }

    private static boolean blank(long h) {
        int b = Long.bitCount(h);
        return b < 5 || b > 59;   // plain black/white/one-color pictures: everything would match them
    }

    /** background thread. Uses the date/source filters of the query (e.g. «المكررة في الواتس»). */
    static Result find(Context c, Query q, boolean strict) {
        Db db = Db.get(c);
        db.load();
        int t = strict ? EXACT : SIMILAR;
        Calendar cal = Calendar.getInstance();
        ArrayList<Db.Item> list = new ArrayList<>();
        for (Db.Item it : db.all()) {
            if (it.kind != 0 || !it.hashed || it.failed || blank(it.h1) || blank(it.h2)) continue;
            if (q.from > 0 && it.taken < q.from) continue;
            if (q.to > 0 && it.taken >= q.to) continue;
            if (q.months != 0) {
                cal.setTimeInMillis(it.taken);
                if ((q.months & (1 << cal.get(Calendar.MONTH))) == 0) continue;
            }
            if (q.source != null && !Search.fromSource(it, q.source)) continue;
            list.add(it);
        }
        int n = list.size();
        long[] a = new long[n], b = new long[n];
        for (int i = 0; i < n; i++) { a[i] = list.get(i).h1; b[i] = list.get(i).h2; }

        // union-find over every close pair
        int[] parent = new int[n];
        for (int i = 0; i < n; i++) parent[i] = i;
        ArrayList<Integer> loose = new ArrayList<>();   // photos in a pair that is only "looks like", not a copy
        for (int i = 0; i < n; i++) {
            long ai = a[i], bi = b[i];
            for (int j = i + 1; j < n; j++) {
                int d1 = Long.bitCount(ai ^ a[j]);
                if (d1 > t || d1 > 15) continue;
                int d2 = Long.bitCount(bi ^ b[j]);
                if (d2 > 15 || d1 + d2 > t) continue;
                if (d1 + d2 > EXACT) loose.add(i);
                int ri = root(parent, i), rj = root(parent, j);
                if (ri != rj) parent[rj] = ri;
            }
        }
        HashMap<Integer, Group> byRoot = new HashMap<>();
        for (int i = 0; i < n; i++) {
            int r = root(parent, i);
            Group g = byRoot.get(r);
            if (g == null) { g = new Group(); byRoot.put(r, g); }
            g.photos.add(new Photo(list.get(i)));
        }
        for (int i : loose) byRoot.get(root(parent, i)).exact = false;

        // sizes and resolution to choose the best copy
        HashMap<Long, long[]> info = new HashMap<>();
        String[] cols = {MediaStore.Images.Media._ID, MediaStore.Images.Media.SIZE, MediaStore.Images.Media.WIDTH, MediaStore.Images.Media.HEIGHT};
        try (Cursor cu = c.getContentResolver().query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cols, null, null, null)) {
            if (cu != null) while (cu.moveToNext()) info.put(cu.getLong(0), new long[]{cu.getLong(1), cu.getLong(2), cu.getLong(3)});
        } catch (Throwable ignored) { }

        Result r = new Result();
        for (Group g : byRoot.values()) {
            if (g.photos.size() < 2) continue;
            for (Photo p : g.photos) {
                long[] in = info.get(p.item.id);
                if (in != null) { p.size = in[0]; p.w = (int) in[1]; p.h = (int) in[2]; }
            }
            Photo best = null;
            for (Photo p : g.photos) if (best == null || better(p, best)) best = p;
            best.keep = true;
            // best first, then newest
            g.photos.sort((x, y) -> x.keep != y.keep ? (x.keep ? -1 : 1) : Long.compare(y.item.taken, x.item.taken));
            for (Photo p : g.photos) if (!p.keep) g.extraBytes += p.size;
            r.groups.add(g);
            r.extra += g.photos.size() - 1;
            r.extraBytes += g.extraBytes;
        }
        // exact copies first, then the groups that free the most space
        r.groups.sort((x, y) -> x.exact != y.exact ? (x.exact ? -1 : 1) : Long.compare(y.extraBytes, x.extraBytes));
        return r;
    }

    /** sharper (more pixels), then the original over a WhatsApp/Telegram copy, then bigger file, then older */
    private static boolean better(Photo p, Photo q) {
        long ap = (long) p.w * p.h, bq = (long) q.w * q.h;
        if (ap != bq) return ap > bq;
        boolean pc = copy(p.item), qc = copy(q.item);
        if (pc != qc) return !pc;
        if (p.size != q.size) return p.size > q.size;
        return p.item.taken < q.item.taken;
    }

    private static boolean copy(Db.Item it) {
        String s = (it.path + "/" + it.bucket).toLowerCase(Locale.ROOT);
        return s.contains("whatsapp") || s.contains("telegram") || s.contains("messenger") || s.contains("download") || s.contains("screenshot");
    }

    private static int root(int[] p, int i) {
        while (p[i] != i) { p[i] = p[p[i]]; i = p[i]; }
        return i;
    }

    static List<Long> ids(List<Photo> ps) {
        ArrayList<Long> out = new ArrayList<>();
        for (Photo p : ps) out.add(p.item.id);
        return out;
    }
}
