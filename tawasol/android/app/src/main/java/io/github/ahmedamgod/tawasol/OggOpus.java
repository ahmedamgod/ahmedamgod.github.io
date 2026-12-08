package io.github.ahmedamgod.tawasol;

import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;

import io.github.jaredmdobson.concentus.OpusApplication;
import io.github.jaredmdobson.concentus.OpusDecoder;
import io.github.jaredmdobson.concentus.OpusEncoder;
import io.github.jaredmdobson.concentus.OpusSignal;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Telegram voice notes are OGG files with Opus audio. Android 4.4 can neither make nor play those, so we do it
 * ourselves with Concentus (Opus in plain Java):
 *  - Rec: microphone → raw 16 kHz PCM file while recording; then encode() turns it into a real voice note
 *    (sent with sendVoice it plays in Telegram like any voice message, with the waveform).
 *  - Player: plays a Telegram .ogg voice note through AudioTrack.
 */
final class OggOpus {

    static final int RATE = 16000;          // our recordings: 16 kHz mono
    private static final int FRAME = 320;   // 20 ms at 16 kHz

    private OggOpus() { }

    // ------------------------------------------------------------------ recording (raw PCM)

    static final class Rec {
        private final File pcm;
        private volatile boolean on = true;
        private Thread thread;
        private AudioRecord ar;

        Rec(File pcm) { this.pcm = pcm; }

        void start() throws Exception {
            int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (min <= 0) throw new IOException("no mic");
            ar = new AudioRecord(MediaRecorder.AudioSource.MIC, RATE, AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE));
            if (ar.getState() != AudioRecord.STATE_INITIALIZED) { ar.release(); throw new IOException("mic busy"); }
            final OutputStream out = new BufferedOutputStream(new FileOutputStream(pcm), 32768);
            ar.startRecording();
            thread = new Thread(() -> {
                byte[] buf = new byte[4096];
                try {
                    while (on) {
                        int n = ar.read(buf, 0, buf.length);
                        if (n > 0) out.write(buf, 0, n);
                    }
                } catch (Throwable ignored) {
                } finally {
                    try { out.close(); } catch (Throwable ignored) { }
                }
            }, "rec");
            thread.start();
        }

        void stop() {
            on = false;
            try { ar.stop(); } catch (Throwable ignored) { }
            try { thread.join(2000); } catch (Throwable ignored) { }
            try { ar.release(); } catch (Throwable ignored) { }
        }
    }

    // ------------------------------------------------------------------ PCM → OGG/Opus

    /** Encode a 16 kHz mono 16-bit PCM file into an OGG Opus voice note. Returns the length in seconds. */
    static int encode(File pcm, File ogg) throws Exception {
        OpusEncoder enc = new OpusEncoder(RATE, 1, OpusApplication.OPUS_APPLICATION_VOIP);
        enc.setBitrate(24000);
        enc.setComplexity(1);                 // light: the old phone has to do this
        enc.setSignalType(OpusSignal.OPUS_SIGNAL_VOICE);
        int serial = (int) System.nanoTime();
        OggWriter w = new OggWriter(new BufferedOutputStream(new FileOutputStream(ogg)), serial);
        try {
            // OpusHead
            ByteArrayOutputStream h = new ByteArrayOutputStream();
            h.write("OpusHead".getBytes("US-ASCII"));
            h.write(1);                    // version
            h.write(1);                    // channels
            le16(h, 312);                  // pre-skip (48 kHz samples)
            le32(h, RATE);                 // original rate
            le16(h, 0);                    // gain
            h.write(0);                    // mapping family
            w.page(new byte[][]{h.toByteArray()}, 0, 2);
            ByteArrayOutputStream t = new ByteArrayOutputStream();
            t.write("OpusTags".getBytes("US-ASCII"));
            byte[] vendor = "Tawasol".getBytes("US-ASCII");
            le32(t, vendor.length);
            t.write(vendor);
            le32(t, 0);
            w.page(new byte[][]{t.toByteArray()}, 0, 0);

            InputStream in = new BufferedInputStream(new FileInputStream(pcm), 32768);
            byte[] raw = new byte[FRAME * 2];
            short[] pcmBuf = new short[FRAME];
            byte[] pkt = new byte[1500];
            List<byte[]> page = new ArrayList<>();
            long granule = 0;
            int frames = 0;
            try {
                while (true) {
                    int got = 0;
                    while (got < raw.length) {
                        int n = in.read(raw, got, raw.length - got);
                        if (n < 0) break;
                        got += n;
                    }
                    if (got == 0) break;
                    for (int i = 0; i < FRAME; i++) {
                        pcmBuf[i] = i * 2 + 1 < got ? (short) ((raw[i * 2] & 0xff) | (raw[i * 2 + 1] << 8)) : 0;
                    }
                    int len = enc.encode(pcmBuf, 0, FRAME, pkt, 0, pkt.length);
                    byte[] p = new byte[len];
                    System.arraycopy(pkt, 0, p, 0, len);
                    page.add(p);
                    granule += 960;            // 20 ms in 48 kHz units
                    frames++;
                    if (page.size() >= 50) {   // one page per second
                        w.page(page.toArray(new byte[0][]), granule, 0);
                        page.clear();
                    }
                    if (got < raw.length) break;
                }
            } finally {
                in.close();
            }
            if (page.isEmpty()) {                 // the last page must exist to carry the end flag
                enc.encode(new short[FRAME], 0, FRAME, pkt, 0, pkt.length);
                page.add(new byte[]{pkt[0]});
                granule += 960;
            }
            w.page(page.toArray(new byte[0][]), granule, 4);
            return Math.max(1, Math.round(frames / 50f));
        } finally {
            w.close();
        }
    }

    private static void le16(OutputStream o, int v) throws IOException { o.write(v & 0xff); o.write((v >> 8) & 0xff); }

    private static void le32(OutputStream o, int v) throws IOException {
        o.write(v & 0xff); o.write((v >> 8) & 0xff); o.write((v >> 16) & 0xff); o.write((v >> 24) & 0xff);
    }

    /** Writes OGG pages (RFC 3533). */
    private static final class OggWriter {
        private final OutputStream out;
        private final int serial;
        private int seq;

        OggWriter(OutputStream out, int serial) { this.out = out; this.serial = serial; }

        /** flags: 2 = first page, 4 = last page. Each packet must be < 255*255 bytes (ours are tiny). */
        void page(byte[][] packets, long granule, int flags) throws IOException {
            ByteArrayOutputStream lace = new ByteArrayOutputStream();
            int body = 0;
            for (byte[] p : packets) {
                int n = p.length;
                while (n >= 255) { lace.write(255); n -= 255; }
                lace.write(n);
                body += p.length;
            }
            byte[] l = lace.toByteArray();
            byte[] pg = new byte[27 + l.length + body];
            pg[0] = 'O'; pg[1] = 'g'; pg[2] = 'g'; pg[3] = 'S';
            pg[4] = 0;
            pg[5] = (byte) flags;
            for (int i = 0; i < 8; i++) pg[6 + i] = (byte) (granule >>> (8 * i));
            for (int i = 0; i < 4; i++) pg[14 + i] = (byte) (serial >>> (8 * i));
            for (int i = 0; i < 4; i++) pg[18 + i] = (byte) (seq >>> (8 * i));
            pg[26] = (byte) l.length;
            System.arraycopy(l, 0, pg, 27, l.length);
            int at = 27 + l.length;
            for (byte[] p : packets) { System.arraycopy(p, 0, pg, at, p.length); at += p.length; }
            int crc = crc(pg);
            for (int i = 0; i < 4; i++) pg[22 + i] = (byte) (crc >>> (8 * i));
            out.write(pg);
            seq++;
        }

        void close() { try { out.close(); } catch (Throwable ignored) { } }
    }

    private static int[] TABLE;

    private static int crc(byte[] d) {
        if (TABLE == null) {
            int[] t = new int[256];
            for (int i = 0; i < 256; i++) {
                int r = i << 24;
                for (int k = 0; k < 8; k++) r = (r & 0x80000000) != 0 ? (r << 1) ^ 0x04c11db7 : r << 1;
                t[i] = r;
            }
            TABLE = t;
        }
        int c = 0;
        for (byte b : d) c = (c << 8) ^ TABLE[((c >>> 24) ^ (b & 0xff)) & 0xff];
        return c;
    }

    // ------------------------------------------------------------------ OGG/Opus → speaker

    static boolean isOgg(File f) {
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] h = new byte[4];
            return in.read(h) == 4 && h[0] == 'O' && h[1] == 'g' && h[2] == 'g' && h[3] == 'S';
        } catch (Throwable t) { return false; }
    }

    interface Done { void done(boolean ok); }

    /** Plays an OGG Opus file in the background. stop() ends it early. */
    static final class Player {
        private volatile boolean on = true;
        private AudioTrack track;

        Player(final File f, final Done done) {
            new Thread(() -> {
                boolean ok = false;
                try { run(f); ok = true; } catch (Throwable ignored) { }
                if (done != null) done.done(ok || !on);
            }, "ogg").start();
        }

        void stop() {
            on = false;
            try { if (track != null) { track.pause(); track.flush(); } } catch (Throwable ignored) { }
        }

        private void run(File f) throws Exception {
            final int out = 24000;     // decode straight to 24 kHz mono: less work for the old phone
            OpusDecoder dec = new OpusDecoder(out, 1);
            int min = AudioTrack.getMinBufferSize(out, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
            track = new AudioTrack(AudioManager.STREAM_MUSIC, out, AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, Math.max(min, out), AudioTrack.MODE_STREAM);
            short[] pcm = new short[out * 120 / 1000];     // the longest Opus packet: 120 ms
            int skip = -1;                                 // pre-skip, in output samples
            int packetNo = 0;
            boolean started = false;
            long written = 0;
            DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(f), 16384));
            try {
                ByteArrayOutputStream partial = new ByteArrayOutputStream();
                byte[] hdr = new byte[27];
                while (on) {
                    try { in.readFully(hdr); } catch (EOFException e) { break; }
                    if (hdr[0] != 'O' || hdr[1] != 'g' || hdr[2] != 'g' || hdr[3] != 'S') throw new IOException("not ogg");
                    int segs = hdr[26] & 0xff;
                    byte[] lace = new byte[segs];
                    in.readFully(lace);
                    for (int i = 0; i < segs && on; i++) {
                        int n = lace[i] & 0xff;
                        byte[] part = new byte[n];
                        in.readFully(part);
                        partial.write(part);
                        if (n == 255) continue;                    // packet continues
                        byte[] pkt = partial.toByteArray();
                        partial.reset();
                        packetNo++;
                        if (packetNo == 1) {                         // OpusHead
                            if (pkt.length >= 12) skip = ((pkt[10] & 0xff) | ((pkt[11] & 0xff) << 8)) * out / 48000;
                            continue;
                        }
                        if (packetNo == 2) continue;                 // OpusTags
                        int got = dec.decode(pkt, 0, pkt.length, pcm, 0, pcm.length, false);
                        int from = 0;
                        if (skip > 0) { from = Math.min(skip, got); skip -= from; }
                        if (got - from > 0) {
                            track.write(pcm, from, got - from);
                            written += got - from;
                            if (!started) { track.play(); started = true; }
                        }
                    }
                }
                if (on && started) {
                    // let the end of the buffer play out
                    if (written < min / 2) { track.write(new short[min], 0, min); }   // short clip: push it through
                    long until = System.currentTimeMillis() + 3000;
                    while (on && (track.getPlaybackHeadPosition() & 0xffffffffL) < written && System.currentTimeMillis() < until) Thread.sleep(50);
                }
            } finally {
                in.close();
                try { track.stop(); } catch (Throwable ignored) { }
                track.release();
            }
        }
    }
}
