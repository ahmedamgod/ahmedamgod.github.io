package io.github.ahmedamgod.studio;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.view.KeyEvent;

/** The button on wired headphones: one press = play/pause; next/previous keys work too. */
public class MediaButtons extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        KeyEvent e = i.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
        if (e == null || e.getAction() != KeyEvent.ACTION_DOWN) return;
        switch (e.getKeyCode()) {
            case KeyEvent.KEYCODE_HEADSETHOOK:
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_PLAY:
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
                if (PlayerService.I != null) PlayerService.start(c, PlayerService.TOGGLE);
                break;
            case KeyEvent.KEYCODE_MEDIA_NEXT: PlayerService.start(c, PlayerService.NEXT); break;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS: PlayerService.start(c, PlayerService.PREV); break;
            default: return;
        }
        if (isOrderedBroadcast()) abortBroadcast();
    }
}
