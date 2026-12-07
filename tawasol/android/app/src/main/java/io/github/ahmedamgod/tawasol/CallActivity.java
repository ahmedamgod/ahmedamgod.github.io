package io.github.ahmedamgod.tawasol;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;
import org.webrtc.AudioSource;
import org.webrtc.AudioTrack;
import org.webrtc.Camera1Enumerator;
import org.webrtc.CameraVideoCapturer;
import org.webrtc.DataChannel;
import org.webrtc.EglBase;
import org.webrtc.IceCandidate;
import org.webrtc.MediaConstraints;
import org.webrtc.MediaStream;
import org.webrtc.MediaStreamTrack;
import org.webrtc.PeerConnection;
import org.webrtc.PeerConnectionFactory;
import org.webrtc.RendererCommon;
import org.webrtc.RtpParameters;
import org.webrtc.RtpReceiver;
import org.webrtc.RtpSender;
import org.webrtc.SdpObserver;
import org.webrtc.SessionDescription;
import org.webrtc.SoftwareVideoDecoderFactory;
import org.webrtc.SoftwareVideoEncoderFactory;
import org.webrtc.SurfaceTextureHelper;
import org.webrtc.SurfaceViewRenderer;
import org.webrtc.VideoSource;
import org.webrtc.VideoTrack;
import org.webrtc.audio.JavaAudioDeviceModule;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Video call with Ahmed's call page (WebRTC 1.0.30039, the last build for Android 4.4).
 * This phone always makes the offer; the page answers. Set-up messages go through {@link Signal}.
 * incoming = Ahmed called (/video): ring until "رد". outgoing = this phone called: connect at once.
 */
public class CallActivity extends Activity {

    static final String EXTRA_TOPIC = "topic", EXTRA_INCOMING = "incoming";
    static volatile boolean active;

    private final Handler ui = new Handler();
    private String topic;
    private Signal signal;
    private boolean accepted, ended, connected;
    private long lastOffer, started, lastHello, connectedAt;
    private String offerId = "";

    private TextView status, info;
    private LinearLayout ringRow, callRow;
    private SurfaceViewRenderer remoteView, localView;
    private Ringtone ringtone;

    private EglBase egl;
    private PeerConnectionFactory factory;
    private PeerConnection pc;
    private CameraVideoCapturer capturer;
    private SurfaceTextureHelper texHelper;
    private VideoSource videoSource;
    private AudioSource audioSource;
    private VideoTrack videoTrack;
    private AudioTrack audioTrack;
    private boolean micOn = true;
    private int oldAudioMode;
    private boolean oldSpeaker;

    static void start(Context c, String topic, boolean incoming) {
        c.startActivity(new Intent(c, CallActivity.class)
                .putExtra(EXTRA_TOPIC, topic).putExtra(EXTRA_INCOMING, incoming)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    private int dp(float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private TextView button(String text, int color, View.OnClickListener l) {
        TextView b = new TextView(this);
        b.setText(text);
        b.setTextSize(22);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(Color.WHITE);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(18), dp(14), dp(18), dp(14));
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(40));
        b.setBackgroundDrawable(g);
        b.setOnClickListener(l);
        return b;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
        setVolumeControlStream(AudioManager.STREAM_VOICE_CALL);
        active = true;
        started = System.currentTimeMillis();
        topic = getIntent().getStringExtra(EXTRA_TOPIC);
        boolean incoming = getIntent().getBooleanExtra(EXTRA_INCOMING, false);
        buildUi(incoming);

        if (Build.VERSION.SDK_INT >= 23 && (checkSelfPermission("android.permission.CAMERA") != 0
                || checkSelfPermission("android.permission.RECORD_AUDIO") != 0)) {
            requestPermissions(new String[]{"android.permission.CAMERA", "android.permission.RECORD_AUDIO"}, 5);
        }

        signal = new Signal(this, topic, m -> ui.post(() -> onSignal(m)));
        if (incoming) {
            status.setText("📹 " + who() + " عايز يكلّمك فيديو");
            ring();
        } else {
            status.setText("📞 بيتصل بـ" + who() + "...");
            info.setText("مستني يفتح اللينك اللي اتبعتله على تليجرام");
            accept();
        }
        ui.postDelayed(timeout, 90_000);
    }

    private String who() {
        String n = Store.chatName(this);
        return n.isEmpty() ? "صاحبك" : n;
    }

    private void buildUi(boolean incoming) {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF102027);

        remoteView = new SurfaceViewRenderer(this);
        root.addView(remoteView, new FrameLayout.LayoutParams(-1, -1));
        localView = new SurfaceViewRenderer(this);
        localView.setZOrderMediaOverlay(true);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(dp(110), dp(146), Gravity.TOP | Gravity.LEFT);
        lp.setMargins(dp(12), dp(12), 0, 0);
        root.addView(localView, lp);
        localView.setVisibility(View.INVISIBLE);

        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.VERTICAL);
        top.setGravity(Gravity.CENTER_HORIZONTAL);
        top.setPadding(dp(16), dp(170), dp(16), 0);
        status = new TextView(this);
        status.setTextColor(Color.WHITE);
        status.setTextSize(24);
        status.setGravity(Gravity.CENTER);
        status.setShadowLayer(4, 0, 0, Color.BLACK);
        info = new TextView(this);
        info.setTextColor(0xFFB0BEC5);
        info.setTextSize(16);
        info.setGravity(Gravity.CENTER);
        info.setShadowLayer(4, 0, 0, Color.BLACK);
        info.setPadding(0, dp(8), 0, 0);
        top.addView(status);
        top.addView(info);
        root.addView(top, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));

        ringRow = new LinearLayout(this);
        ringRow.setGravity(Gravity.CENTER);
        ringRow.setPadding(0, 0, 0, dp(40));
        LinearLayout.LayoutParams bl = new LinearLayout.LayoutParams(0, -2, 1);
        bl.setMargins(dp(14), 0, dp(14), 0);
        ringRow.addView(button("✖ رفض", 0xFFD32F2F, v -> decline()), bl);
        ringRow.addView(button("📹 رد", 0xFF2E7D32, v -> accept()), bl);
        root.addView(ringRow, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));

        callRow = new LinearLayout(this);
        callRow.setGravity(Gravity.CENTER);
        callRow.setPadding(dp(8), 0, dp(8), dp(28));
        LinearLayout.LayoutParams cl = new LinearLayout.LayoutParams(0, -2, 1);
        cl.setMargins(dp(6), 0, dp(6), 0);
        final TextView mic = button("🎤 صوتي", 0xFF455A64, null);
        mic.setTextSize(17);
        mic.setOnClickListener(v -> {
            micOn = !micOn;
            if (audioTrack != null) audioTrack.setEnabled(micOn);
            mic.setText(micOn ? "🎤 صوتي" : "🔇 مكتوم");
        });
        TextView flip = button("🔄 الكاميرا", 0xFF455A64, v -> { if (capturer != null) capturer.switchCamera(null); });
        flip.setTextSize(17);
        TextView end = button("📵 إنهاء", 0xFFD32F2F, v -> hangUp(true));
        end.setTextSize(17);
        callRow.addView(mic, cl);
        callRow.addView(flip, cl);
        callRow.addView(end, cl);
        root.addView(callRow, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));

        ringRow.setVisibility(incoming ? View.VISIBLE : View.GONE);
        callRow.setVisibility(incoming ? View.GONE : View.VISIBLE);
        setContentView(root);
    }

    // ------------------------------------------------------------------ ringing

    private void ring() {
        try {
            ringtone = RingtoneManager.getRingtone(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE));
            if (ringtone != null) ringtone.play();
        } catch (Throwable ignored) { }
        ui.postDelayed(new Runnable() {     // Ringtone doesn't loop on old Android: restart it.
            @Override public void run() {
                if (accepted || ended) return;
                try { if (ringtone != null && !ringtone.isPlaying()) ringtone.play(); } catch (Throwable ignored) { }
                ui.postDelayed(this, 2000);
            }
        }, 2000);
    }

    private void stopRing() {
        try { if (ringtone != null) ringtone.stop(); } catch (Throwable ignored) { }
    }

    private void decline() {
        stopRing();
        send("declined");
        finishCall("❌ اترفضت");
    }

    private void accept() {
        if (accepted) return;
        accepted = true;
        stopRing();
        ringRow.setVisibility(View.GONE);
        callRow.setVisibility(View.VISIBLE);
        if (getIntent().getBooleanExtra(EXTRA_INCOMING, false)) status.setText("⏳ بيوصّل...");
        try {
            setupMedia();
        } catch (Throwable t) {
            status.setText("⚠️ الكاميرا أو المكالمة مش شغالة على التليفون ده");
            info.setText(String.valueOf(t));
            send("error");
            return;
        }
        if (System.currentTimeMillis() - lastHello < 15000) makeOffer();
        else send("ready");
    }

    // ------------------------------------------------------------------ signaling

    private void send(String type) {
        try {
            JSONObject m = new JSONObject();
            m.put("t", type);
            signal.send(m);
        } catch (Throwable ignored) { }
    }

    private void onSignal(JSONObject m) {
        if (ended) return;
        String t = m.optString("t");
        switch (t) {
            case "hello":
                lastHello = System.currentTimeMillis();
                if (!accepted) { send("ringing"); return; }
                // (Re)send the offer if the page is new or the first offer got lost.
                if (!connected && System.currentTimeMillis() - lastOffer > 6000) makeOffer();
                break;
            case "answer":
                if (pc == null || !offerId.equals(m.optString("oid"))) return;
                pc.setRemoteDescription(new Sdp("answer"),
                        new SessionDescription(SessionDescription.Type.ANSWER, m.optString("sdp")));
                info.setText("⏳ بيربط الصوت والصورة...");
                break;
            case "bye":
                finishCall("📴 " + who() + " قفل المكالمة");
                break;
        }
    }

    // ------------------------------------------------------------------ WebRTC

    private void setupMedia() {
        AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
        oldAudioMode = am.getMode();
        oldSpeaker = am.isSpeakerphoneOn();
        am.setMode(AudioManager.MODE_IN_COMMUNICATION);
        am.setSpeakerphoneOn(true);

        PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(getApplicationContext())
                .createInitializationOptions());
        egl = EglBase.create();
        org.webrtc.audio.AudioDeviceModule adm = JavaAudioDeviceModule.builder(getApplicationContext()).createAudioDeviceModule();
        factory = PeerConnectionFactory.builder()
                .setAudioDeviceModule(adm)
                .setVideoEncoderFactory(new SoftwareVideoEncoderFactory())
                .setVideoDecoderFactory(new SoftwareVideoDecoderFactory())
                .createPeerConnectionFactory();
        adm.release();

        remoteView.init(egl.getEglBaseContext(), null);
        remoteView.setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FIT);
        localView.init(egl.getEglBaseContext(), null);
        localView.setMirror(true);
        localView.setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FILL);
        localView.setVisibility(View.VISIBLE);

        audioSource = factory.createAudioSource(new MediaConstraints());
        audioTrack = factory.createAudioTrack("a0", audioSource);

        Camera1Enumerator en = new Camera1Enumerator(false);
        String front = null, any = null;
        for (String n : en.getDeviceNames()) {
            if (any == null) any = n;
            if (front == null && en.isFrontFacing(n)) front = n;
        }
        String cam = front != null ? front : any;
        if (cam != null) {
            capturer = en.createCapturer(cam, null);
            texHelper = SurfaceTextureHelper.create("cam", egl.getEglBaseContext());
            videoSource = factory.createVideoSource(false);
            capturer.initialize(texHelper, getApplicationContext(), videoSource.getCapturerObserver());
            capturer.startCapture(320, 240, 15);
            videoTrack = factory.createVideoTrack("v0", videoSource);
            videoTrack.addSink(localView);
        }
    }

    private void makeOffer() {
        if (factory == null || ended) return;
        lastOffer = System.currentTimeMillis();
        if (pc != null) { try { pc.dispose(); } catch (Throwable ignored) { } pc = null; }

        List<PeerConnection.IceServer> ice = new ArrayList<>();
        ice.add(PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer());
        ice.add(PeerConnection.IceServer.builder("stun:stun1.l.google.com:19302").createIceServer());
        String turn = Store.prefs(this).getString("turn", "");          // "url|user|pass" from /turn
        String[] tp = turn.split("\\|");
        if (tp.length == 3) {
            ice.add(PeerConnection.IceServer.builder(tp[0]).setUsername(tp[1]).setPassword(tp[2]).createIceServer());
        }
        PeerConnection.RTCConfiguration rtc = new PeerConnection.RTCConfiguration(ice);
        rtc.sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN;
        rtc.continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_ONCE;
        pc = factory.createPeerConnection(rtc, new Obs());
        if (pc == null) { status.setText("⚠️ مش قادر يبدأ المكالمة"); return; }
        if (audioTrack != null) pc.addTrack(audioTrack, Collections.singletonList("s0"));
        if (videoTrack != null) pc.addTrack(videoTrack, Collections.singletonList("s0"));
        for (RtpSender s : pc.getSenders()) {
            if (s.track() != null && "video".equals(s.track().kind())) {
                RtpParameters p = s.getParameters();
                for (RtpParameters.Encoding e : p.encodings) e.maxBitrateBps = 300_000;
                s.setParameters(p);
            }
        }
        final PeerConnection mine = pc;
        final String id = Long.toString(System.currentTimeMillis(), 36);
        offerId = id;
        MediaConstraints mc = new MediaConstraints();
        mc.mandatory.add(new MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"));
        mc.mandatory.add(new MediaConstraints.KeyValuePair("OfferToReceiveVideo", "true"));
        info.setText("⏳ بيجهّز المكالمة...");
        mine.createOffer(new Sdp("create") {
            @Override public void onCreateSuccess(SessionDescription d) {
                mine.setLocalDescription(new Sdp("local"), d);
                // Send the offer when candidates are gathered (or after 4 s anyway).
                ui.postDelayed(new Runnable() {
                    int waited;
                    @Override public void run() {
                        if (mine != pc || ended) return;
                        if (mine.iceGatheringState() != PeerConnection.IceGatheringState.COMPLETE && waited < 4000) {
                            waited += 250;
                            ui.postDelayed(this, 250);
                            return;
                        }
                        SessionDescription l = mine.getLocalDescription();
                        if (l == null) return;
                        try {
                            JSONObject m = new JSONObject();
                            m.put("t", "offer");
                            m.put("oid", id);
                            m.put("sdp", l.description);
                            signal.send(m);
                            info.setText("⏳ مستني الرد...");
                        } catch (Throwable ignored) { }
                    }
                }, 250);
            }
        }, mc);
    }

    private class Sdp implements SdpObserver {
        final String what;
        Sdp(String what) { this.what = what; }
        @Override public void onCreateSuccess(SessionDescription d) { }
        @Override public void onSetSuccess() { }
        @Override public void onCreateFailure(String e) { ui.post(() -> info.setText("⚠️ " + what + ": " + e)); }
        @Override public void onSetFailure(String e) { ui.post(() -> info.setText("⚠️ " + what + ": " + e)); }
    }

    private class Obs implements PeerConnection.Observer {
        @Override public void onSignalingChange(PeerConnection.SignalingState s) { }
        @Override public void onIceConnectionChange(final PeerConnection.IceConnectionState s) {
            ui.post(() -> {
                if (ended) return;
                if (s == PeerConnection.IceConnectionState.CONNECTED || s == PeerConnection.IceConnectionState.COMPLETED) {
                    connected = true;
                    if (connectedAt == 0) connectedAt = System.currentTimeMillis();
                    ui.removeCallbacks(timeout);
                    status.setText("");
                    info.setText("");
                } else if (s == PeerConnection.IceConnectionState.DISCONNECTED) {
                    info.setText("📶 النت ضعيف... بيحاول يرجع");
                } else if (s == PeerConnection.IceConnectionState.FAILED) {
                    connected = false;
                    status.setText("⚠️ مقدرش يوصل للتليفون التاني");
                    info.setText("بيحاول تاني...");
                    lastOffer = 0;
                    send("retry");
                }
            });
        }
        @Override public void onIceConnectionReceivingChange(boolean b) { }
        @Override public void onIceGatheringChange(PeerConnection.IceGatheringState s) { }
        @Override public void onIceCandidate(IceCandidate c) { }
        @Override public void onIceCandidatesRemoved(IceCandidate[] c) { }
        @Override public void onAddStream(MediaStream s) { }
        @Override public void onRemoveStream(MediaStream s) { }
        @Override public void onDataChannel(DataChannel d) { }
        @Override public void onRenegotiationNeeded() { }
        @Override public void onAddTrack(RtpReceiver r, MediaStream[] streams) {
            MediaStreamTrack t = r.track();
            if (t instanceof VideoTrack) ui.post(() -> { if (!ended) ((VideoTrack) t).addSink(remoteView); });
        }
    }

    // ------------------------------------------------------------------ end

    private final Runnable timeout = () -> {
        if (connected || ended) return;
        if (!accepted) { send("missed"); finishCall("📵 مكالمة فايتة"); }
        else { send("bye"); finishCall("⚠️ المكالمة موصلتش. اتأكد من النت وجرّب تاني"); }
    };

    private void hangUp(boolean tell) {
        if (tell) send("bye");
        finishCall("📴 المكالمة خلصت");
    }

    private void finishCall(String why) {
        if (ended) return;
        ended = true;
        stopRing();
        status.setText(why);
        info.setText("");
        ringRow.setVisibility(View.GONE);
        callRow.setVisibility(View.GONE);
        release();
        String line = "📹 مكالمة فيديو";
        if (connectedAt > 0) {
            long secs = (System.currentTimeMillis() - connectedAt) / 1000;
            line += String.format(java.util.Locale.US, " — %d:%02d", secs / 60, secs % 60);
        } else {
            line += " — " + why;
        }
        Store.add(this, Store.THEM, line, Store.SENT);
        ui.postDelayed(this::finish, 2500);
    }

    private void release() {
        ui.removeCallbacks(timeout);
        try { if (capturer != null) { capturer.stopCapture(); capturer.dispose(); } } catch (Throwable ignored) { }
        capturer = null;
        try { if (pc != null) pc.dispose(); } catch (Throwable ignored) { }
        pc = null;
        try { if (videoSource != null) videoSource.dispose(); } catch (Throwable ignored) { }
        try { if (audioSource != null) audioSource.dispose(); } catch (Throwable ignored) { }
        try { if (texHelper != null) texHelper.dispose(); } catch (Throwable ignored) { }
        try { remoteView.release(); } catch (Throwable ignored) { }
        try { localView.release(); } catch (Throwable ignored) { }
        try { if (factory != null) factory.dispose(); } catch (Throwable ignored) { }
        try { if (egl != null) egl.release(); } catch (Throwable ignored) { }
        videoSource = null; audioSource = null; texHelper = null; factory = null; egl = null;
        videoTrack = null; audioTrack = null;
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            am.setMode(oldAudioMode);
            am.setSpeakerphoneOn(oldSpeaker);
        } catch (Throwable ignored) { }
        // Let the signal thread deliver the last message (bye/declined) before closing.
        final Signal s = signal;
        ui.postDelayed(() -> { if (s != null) s.close(); }, 4000);
    }

    @Override
    public void onBackPressed() {
        if (!accepted) decline(); else hangUp(true);
    }

    @Override
    protected void onDestroy() {
        if (!ended) { send("bye"); ended = true; stopRing(); release(); }
        active = false;
        super.onDestroy();
    }
}
