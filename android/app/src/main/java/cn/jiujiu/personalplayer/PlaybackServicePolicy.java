package cn.jiujiu.personalplayer;

import androidx.media3.common.C;

public final class PlaybackServicePolicy {
    private PlaybackServicePolicy() {}

    public static boolean shouldHandleAudioFocus() {
        return false;
    }

    public static boolean shouldHandleBecomingNoisy() {
        return true;
    }

    public static int wakeMode() {
        return C.WAKE_MODE_NETWORK;
    }
}
