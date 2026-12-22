package io.github.ahmedamgod.khafeef;

import android.content.Context;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.provider.MediaStore;

import androidx.exifinterface.media.ExifInterface;

import java.io.File;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Keeps the original's date/time on a compressed copy, so it stays at the same place in the Gallery:
 *  - photos (JPEG/PNG/WebP): the original's EXIF is copied (date taken, time zone, camera, GPS…), orientation reset to normal
 *    because the pixels are already turned upright,
 *  - MP4/MOV/3GP/M4A: creation/modification time in the mvhd/tkhd/mdhd boxes patched in place,
 *  - every file: its "last modified" time and MediaStore DATE_TAKEN (done by the caller with time()).
 */
final class Meta {
    private Meta() { }

    static final String[] EXIF_TAGS = {
            ExifInterface.TAG_DATETIME, ExifInterface.TAG_DATETIME_ORIGINAL, ExifInterface.TAG_DATETIME_DIGITIZED,
            ExifInterface.TAG_OFFSET_TIME, ExifInterface.TAG_OFFSET_TIME_ORIGINAL, ExifInterface.TAG_OFFSET_TIME_DIGITIZED,
            ExifInterface.TAG_SUBSEC_TIME, ExifInterface.TAG_SUBSEC_TIME_ORIGINAL, ExifInterface.TAG_SUBSEC_TIME_DIGITIZED,
            ExifInterface.TAG_MAKE, ExifInterface.TAG_MODEL, ExifInterface.TAG_SOFTWARE, ExifInterface.TAG_ARTIST, ExifInterface.TAG_COPYRIGHT,
            ExifInterface.TAG_IMAGE_DESCRIPTION, ExifInterface.TAG_USER_COMMENT,
            ExifInterface.TAG_EXPOSURE_TIME, ExifInterface.TAG_F_NUMBER, ExifInterface.TAG_PHOTOGRAPHIC_SENSITIVITY, ExifInterface.TAG_FOCAL_LENGTH,
            ExifInterface.TAG_FOCAL_LENGTH_IN_35MM_FILM, ExifInterface.TAG_FLASH, ExifInterface.TAG_WHITE_BALANCE, ExifInterface.TAG_EXPOSURE_BIAS_VALUE,
            ExifInterface.TAG_LENS_MAKE, ExifInterface.TAG_LENS_MODEL,
            ExifInterface.TAG_GPS_LATITUDE, ExifInterface.TAG_GPS_LATITUDE_REF, ExifInterface.TAG_GPS_LONGITUDE, ExifInterface.TAG_GPS_LONGITUDE_REF,
            ExifInterface.TAG_GPS_ALTITUDE, ExifInterface.TAG_GPS_ALTITUDE_REF, ExifInterface.TAG_GPS_TIMESTAMP, ExifInterface.TAG_GPS_DATESTAMP,
            ExifInterface.TAG_GPS_PROCESSING_METHOD, ExifInterface.TAG_GPS_IMG_DIRECTION, ExifInterface.TAG_GPS_IMG_DIRECTION_REF,
    };

    /** When the original was taken/recorded (ms since 1970), 0 = unknown. */
    static long time(Context c, Uri src, Uri media, String mime) {
        long t = 0;
        if (media != null && Build.VERSION.SDK_INT >= 29) {
            try (Cursor q = c.getContentResolver().query(media, new String[]{MediaStore.MediaColumns.DATE_TAKEN}, null, null, null)) {
                if (q != null && q.moveToFirst() && !q.isNull(0)) t = q.getLong(0);
            } catch (Exception ignored) { }
        }
        if (t <= 0 && mime.startsWith("image/")) t = exifTime(c, src);
        if (t <= 0 && (mime.startsWith("video/") || mime.startsWith("audio/"))) t = mediaTime(c, src);
        if (t <= 0) t = lastModified(c, src, media);
        return t > 0 ? t : 0;
    }

    private static long exifTime(Context c, Uri src) {
        try (InputStream in = c.getContentResolver().openInputStream(src)) {
            ExifInterface e = new ExifInterface(in);
            String v = e.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL);
            if (v == null) v = e.getAttribute(ExifInterface.TAG_DATETIME);
            if (v == null) return 0;
            SimpleDateFormat f = new SimpleDateFormat("yyyy:MM:dd HH:mm:ss", Locale.US); // EXIF time = phone's local time
            Date d = f.parse(v.trim());
            return d == null ? 0 : d.getTime();
        } catch (Throwable e) { return 0; }
    }

    private static long mediaTime(Context c, Uri src) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(c, src);
            String d = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DATE); // e.g. 20261211T022453.000Z
            if (d == null) return 0;
            for (String f : new String[]{"yyyyMMdd'T'HHmmss.SSS'Z'", "yyyyMMdd'T'HHmmss'Z'", "yyyyMMdd'T'HHmmss"}) {
                try {
                    SimpleDateFormat p = new SimpleDateFormat(f, Locale.US);
                    p.setTimeZone(TimeZone.getTimeZone("UTC"));
                    Date dt = p.parse(d);
                    // 1904/1970 = "no date" written by some encoders
                    if (dt != null && dt.getTime() > 86400000L * 365 * 2) return dt.getTime();
                } catch (Exception ignored) { }
            }
            return 0;
        } catch (Throwable e) {
            return 0;
        } finally {
            try { r.release(); } catch (Throwable ignored) { }
        }
    }

    private static long lastModified(Context c, Uri src, Uri media) {
        if (media != null) {
            try (Cursor q = c.getContentResolver().query(media, new String[]{MediaStore.MediaColumns.DATE_MODIFIED}, null, null, null)) {
                if (q != null && q.moveToFirst() && !q.isNull(0) && q.getLong(0) > 0) return q.getLong(0) * 1000;
            } catch (Exception ignored) { }
        }
        try {
            if (DocumentsContract.isDocumentUri(c, src)) {
                try (Cursor q = c.getContentResolver().query(src, new String[]{DocumentsContract.Document.COLUMN_LAST_MODIFIED}, null, null, null)) {
                    if (q != null && q.moveToFirst() && !q.isNull(0)) return q.getLong(0);
                }
            }
        } catch (Exception ignored) { }
        return 0;
    }

    /** Write the original's date (and photo EXIF) into the compressed file before it's published. */
    static void fix(Context c, File out, String mime, Uri src, long time) {
        try {
            if (mime.equals("image/jpeg") || mime.equals("image/png") || mime.equals("image/webp")) exif(c, out, src, time);
            else if (mime.equals("video/mp4") || mime.equals("video/quicktime") || mime.equals("video/3gpp")
                    || mime.equals("audio/mp4") || mime.equals("audio/x-m4a") || mime.equals("audio/m4a")) {
                if (time > 0) mp4Time(out, time);
            }
        } catch (Throwable ignored) { } // never lose a save over metadata
        if (time > 0) out.setLastModified(time);
    }

    private static void exif(Context c, File out, Uri src, long time) throws Exception {
        ExifInterface dst = new ExifInterface(out.getAbsolutePath());
        boolean any = false;
        if (src != null) {
            try (InputStream in = c.getContentResolver().openInputStream(src)) {
                ExifInterface s = new ExifInterface(in);
                for (String tag : EXIF_TAGS) {
                    String v = s.getAttribute(tag);
                    if (v != null) { dst.setAttribute(tag, v); any = true; }
                }
            } catch (Throwable ignored) { }
        }
        if (dst.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL) == null && time > 0) {
            SimpleDateFormat f = new SimpleDateFormat("yyyy:MM:dd HH:mm:ss", Locale.US); // EXIF = local time
            String v = f.format(new Date(time));
            dst.setAttribute(ExifInterface.TAG_DATETIME_ORIGINAL, v);
            dst.setAttribute(ExifInterface.TAG_DATETIME_DIGITIZED, v);
            dst.setAttribute(ExifInterface.TAG_DATETIME, v);
            any = true;
        }
        if (!any) return;
        dst.setAttribute(ExifInterface.TAG_ORIENTATION, String.valueOf(ExifInterface.ORIENTATION_NORMAL));
        dst.saveAttributes();
    }

    // ---------- MP4/MOV: patch creation/modification times (seconds since 1904) in mvhd, tkhd, mdhd ----------
    private static final long EPOCH_1904 = 2082844800L;

    static void mp4Time(File f, long timeMs) throws Exception {
        long t = timeMs / 1000 + EPOCH_1904;
        try (RandomAccessFile raf = new RandomAccessFile(f, "rw")) {
            long pos = 0, len = raf.length();
            while (pos + 8 <= len) {
                raf.seek(pos);
                long size = raf.readInt() & 0xFFFFFFFFL;
                int type = raf.readInt();
                int hdr = 8;
                if (size == 1) { size = raf.readLong(); hdr = 16; } else if (size == 0) size = len - pos;
                if (size < hdr) return;
                if (type == fourcc("moov")) { walk(raf, pos + hdr, pos + size, t); return; }
                pos += size;
            }
        }
    }

    private static void walk(RandomAccessFile raf, long start, long end, long t) throws Exception {
        long pos = start;
        while (pos + 8 <= end) {
            raf.seek(pos);
            long size = raf.readInt() & 0xFFFFFFFFL;
            int type = raf.readInt();
            int hdr = 8;
            if (size == 1) { size = raf.readLong(); hdr = 16; } else if (size == 0) size = end - pos;
            if (size < hdr || pos + size > end) return;
            if (type == fourcc("trak") || type == fourcc("mdia")) walk(raf, pos + hdr, pos + size, t);
            else if (type == fourcc("mvhd") || type == fourcc("tkhd") || type == fourcc("mdhd")) {
                raf.seek(pos + hdr);
                int version = raf.read();
                raf.seek(pos + hdr + 4); // after version + flags
                if (version == 1) { raf.writeLong(t); raf.writeLong(t); }
                else if (t <= 0xFFFFFFFFL) { raf.writeInt((int) t); raf.writeInt((int) t); }
            }
            pos += size;
        }
    }

    private static int fourcc(String s) {
        return (s.charAt(0) << 24) | (s.charAt(1) << 16) | (s.charAt(2) << 8) | s.charAt(3);
    }
}
