package io.github.ahmedamgod.studio;

import io.github.ahmedamgod.shared.Gate;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.audiofx.BassBoost;
import android.media.audiofx.Equalizer;
import android.media.audiofx.Virtualizer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.PowerManager;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** Plays the songs (keeps playing with the screen off), shows the notification with ⏮ ▶ ⏭, holds the sound effects. */
public class PlayerService extends Service implements MediaPlayer.OnCompletionListener, MediaPlayer.OnErrorListener,
        MediaPlayer.OnPreparedListener, AudioManager.OnAudioFocusChangeListener {

    static final String PLAY = "play", TOGGLE = "toggle", NEXT = "next", PREV = "prev", STOP = "stop";

    static PlayerService I;
    static List<Library.Song> queue = new ArrayList<>();
    static int idx = -1;
    static boolean shuffle;
    static int repeat = 1;            // 0 off, 1 all, 2 one
    static long sleepAt;              // 0 = no sleep timer
    static int startAt;               // resume position for the first song

    MediaPlayer mp;
    Equalizer eq;
    BassBoost bass;
    Virtualizer virt;
    private boolean prepared, wantPlay, noisyOn, pausedByFocus;
    private final Handler h = new Handler();
    private final Random rnd = new Random();
    private int errors;

    static void start(Context c, String action) {
        Intent i = new Intent(c, PlayerService.class).setAction(action);
        try {
            if (Build.VERSION.SDK_INT >= 26 && (PLAY.equals(action) || I == null)) c.startForegroundService(i);
            else c.startService(i);
        } catch (Throwable ignored) { }
    }

    static void playList(Context c, List<Library.Song> q, int i, int at) {
        queue = new ArrayList<>(q);
        idx = i;
        startAt = at;
        start(c, PLAY);
    }

    static Library.Song current() { return idx >= 0 && idx < queue.size() ? queue.get(idx) : null; }

    static boolean playing() { return I != null && I.mp != null && I.prepared && I.mp.isPlaying(); }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        I = this;
        mp = new MediaPlayer();
        mp.setAudioStreamType(AudioManager.STREAM_MUSIC);
        mp.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
        mp.setOnCompletionListener(this);
        mp.setOnErrorListener(this);
        mp.setOnPreparedListener(this);
        Effects.attach(this);
        try {
            ((AudioManager) getSystemService(AUDIO_SERVICE)).registerMediaButtonEventReceiver(new ComponentName(this, MediaButtons.class));
        } catch (Throwable ignored) { }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? null : intent.getAction();
        showNotification(true);      // Android 8+: must go foreground quickly
        if (Gate.guard(this)) { pause(); stopForeground(true); return START_NOT_STICKY; } // stopped from gate.json
        if (PLAY.equals(a)) playCurrent();
        else if (TOGGLE.equals(a)) toggle();
        else if (NEXT.equals(a)) next(false);
        else if (PREV.equals(a)) prev();
        else if (STOP.equals(a)) { pause(); stopForeground(true); stopSelf(); return START_NOT_STICKY; }
        if (current() == null) { stopForeground(true); stopSelf(); }
        else if (!wantPlay) detach();
        return START_NOT_STICKY;
    }

    // ------------------------------------------------------------------ playing

    void playCurrent() {
        Library.Song s = current();
        if (s == null) return;
        prepared = false;
        wantPlay = true;
        try {
            mp.reset();
            mp.setDataSource(this, s.uri());
            mp.prepareAsync();
            MainActivity.prefs(this).edit().putString("last", s.path).putInt("lastPos", 0).apply();
        } catch (Throwable t) {
            onError(mp, 0, 0);
        }
        changed();
    }

    @Override
    public void onPrepared(MediaPlayer m) {
        prepared = true;
        errors = 0;
        if (startAt > 0) { try { m.seekTo(startAt); } catch (Throwable ignored) { } startAt = 0; }
        if (wantPlay) resume();
        changed();
    }

    void resume() {
        if (!prepared) { if (current() != null) playCurrent(); return; }
        AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
        am.requestAudioFocus(this, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        mp.setVolume(1f, 1f);
        mp.start();
        wantPlay = true;
        pausedByFocus = false;
        if (!noisyOn) { registerReceiver(noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)); noisyOn = true; }
        showNotification(false);
        changed();
        h.removeCallbacks(saver);
        h.postDelayed(saver, 5000);
    }

    void pause() {
        wantPlay = false;
        try { if (prepared && mp.isPlaying()) mp.pause(); } catch (Throwable ignored) { }
        savePos();
        if (noisyOn) { try { unregisterReceiver(noisy); } catch (Throwable ignored) { } noisyOn = false; }
        showNotification(false);
        detach();
        changed();
    }

    @SuppressWarnings("deprecation")
    private void detach() {
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_DETACH); else stopForeground(false);
    }

    void toggle() {
        if (current() == null) return;
        if (playing()) pause(); else resume();
    }

    void next(boolean auto) {
        if (queue.isEmpty()) return;
        if (shuffle && queue.size() > 1) {
            int n;
            do { n = rnd.nextInt(queue.size()); } while (n == idx);
            idx = n;
        } else if (idx + 1 < queue.size()) idx++;
        else if (auto && repeat == 0) { pause(); try { mp.seekTo(0); } catch (Throwable ignored) { } return; }
        else idx = 0;
        playCurrent();
    }

    void prev() {
        if (queue.isEmpty()) return;
        if (prepared && mp.getCurrentPosition() > 3000) { mp.seekTo(0); changed(); return; }
        idx = idx > 0 ? idx - 1 : queue.size() - 1;
        playCurrent();
    }

    void seek(int ms) { if (prepared) { mp.seekTo(ms); changed(); } }

    int pos() { try { return prepared ? mp.getCurrentPosition() : startAt; } catch (Throwable t) { return 0; } }

    int dur() { try { return prepared ? mp.getDuration() : 0; } catch (Throwable t) { return 0; } }

    @Override
    public void onCompletion(MediaPlayer m) {
        if (!prepared) return;
        if (repeat == 2) { m.seekTo(0); m.start(); return; }
        next(true);
    }

    @Override
    public boolean onError(MediaPlayer m, int what, int extra) {
        prepared = false;
        errors++;
        MainActivity.toast(this, "⚠️ الأغنية دي مش راضية تشتغل: " + (current() != null ? current().title : ""));
        if (errors < 4 && queue.size() > 1) h.postDelayed(() -> next(false), 800);
        else { wantPlay = false; changed(); }
        return true;
    }

    @Override
    public void onAudioFocusChange(int f) {
        if (f == AudioManager.AUDIOFOCUS_LOSS) pause();
        else if (f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) { if (playing()) { pause(); pausedByFocus = true; } }
        else if (f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) { if (playing()) mp.setVolume(0.2f, 0.2f); }
        else if (f == AudioManager.AUDIOFOCUS_GAIN) {
            mp.setVolume(1f, 1f);
            if (pausedByFocus) resume();        // after a phone call
        }
    }

    // Headphones pulled out: pause instead of blasting the speaker.
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { pause(); }
    };

    private final Runnable saver = new Runnable() {
        @Override public void run() {
            savePos();
            if (sleepAt > 0 && System.currentTimeMillis() >= sleepAt) {
                sleepAt = 0;
                pause();
                MainActivity.toast(PlayerService.this, "😴 المؤقت خلص — الأغاني وقفت");
            }
            if (playing() || sleepAt > 0) h.postDelayed(this, sleepAt > 0 ? 1000 : 5000);
        }
    };

    static void setSleep(int minutes) {
        sleepAt = minutes > 0 ? System.currentTimeMillis() + minutes * 60000L : 0;
        if (I != null) { I.h.removeCallbacks(I.saver); I.h.post(I.saver); }
    }

    private void savePos() {
        Library.Song s = current();
        if (s != null) MainActivity.prefs(this).edit().putString("last", s.path).putInt("lastPos", pos()).apply();
    }

    private void changed() {
        MainActivity a = MainActivity.visible;
        if (a != null) a.runOnUiThread(a::refreshPlayer);
    }

    // ------------------------------------------------------------------ notification

    private PendingIntent pi(String action, int code) {
        return PendingIntent.getService(this, code, new Intent(this, PlayerService.class).setAction(action),
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
    }

    @SuppressWarnings("deprecation")
    private void showNotification(boolean fg) {
        Library.Song s = current();
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel("play", "الأغنية اللي شغالة", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        boolean on = playing() || (wantPlay && !prepared);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "play") : new Notification.Builder(this);
        b.setSmallIcon(on ? android.R.drawable.ic_media_play : android.R.drawable.ic_media_pause)
                .setContentTitle(s != null ? "🎵 " + s.title : "ستوديو الأغاني")
                .setContentText(s != null && !s.artist.isEmpty() ? s.artist : "ستوديو الأغاني")
                .setContentIntent(open)
                .setOngoing(on)
                .setDeleteIntent(pi(STOP, 9))
                .addAction(android.R.drawable.ic_media_previous, "", pi(PREV, 1))
                .addAction(on ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, "", pi(TOGGLE, 2))
                .addAction(android.R.drawable.ic_media_next, "", pi(NEXT, 3));
        if (Build.VERSION.SDK_INT >= 21) {
            b.setStyle(new Notification.MediaStyle().setShowActionsInCompactView(0, 1, 2));
            b.setVisibility(Notification.VISIBILITY_PUBLIC);
        }
        Notification n = b.build();
        try {
            if (on || fg) {
                if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                else startForeground(1, n);
            } else nm.notify(1, n);
        } catch (Throwable t) {
            nm.notify(1, n);
        }
    }

    @Override
    public void onDestroy() {
        savePos();
        h.removeCallbacksAndMessages(null);
        if (noisyOn) { try { unregisterReceiver(noisy); } catch (Throwable ignored) { } }
        try { ((AudioManager) getSystemService(AUDIO_SERVICE)).abandonAudioFocus(this); } catch (Throwable ignored) { }
        Effects.release(this);
        try { mp.release(); } catch (Throwable ignored) { }
        I = null;
        changed();
        super.onDestroy();
    }

    // ------------------------------------------------------------------ sound effects (the "studio")

    static final class Effects {
        static void attach(PlayerService s) {
            int sid = s.mp.getAudioSessionId();
            try { s.eq = new Equalizer(0, sid); } catch (Throwable t) { s.eq = null; }
            try { s.bass = new BassBoost(0, sid); } catch (Throwable t) { s.bass = null; }
            try { s.virt = new Virtualizer(0, sid); } catch (Throwable t) { s.virt = null; }
            apply(s);
        }

        static void apply(PlayerService s) {
            SharedPreferences p = MainActivity.prefs(s);
            boolean on = p.getBoolean("fx", false);
            try {
                if (s.eq != null) {
                    s.eq.setEnabled(on);
                    int preset = p.getInt("preset", -1);
                    if (preset >= 0 && preset < s.eq.getNumberOfPresets()) s.eq.usePreset((short) preset);
                    else for (short b = 0; b < s.eq.getNumberOfBands(); b++) s.eq.setBandLevel(b, (short) p.getInt("band" + b, 0));
                }
            } catch (Throwable ignored) { }
            try {
                if (s.bass != null) { s.bass.setEnabled(on && p.getInt("bass", 0) > 0); s.bass.setStrength((short) p.getInt("bass", 0)); }
            } catch (Throwable ignored) { }
            try {
                if (s.virt != null) { s.virt.setEnabled(on && p.getInt("virt", 0) > 0); s.virt.setStrength((short) p.getInt("virt", 0)); }
            } catch (Throwable ignored) { }
        }

        static void release(PlayerService s) {
            try { if (s.eq != null) s.eq.release(); } catch (Throwable ignored) { }
            try { if (s.bass != null) s.bass.release(); } catch (Throwable ignored) { }
            try { if (s.virt != null) s.virt.release(); } catch (Throwable ignored) { }
        }
    }
}
