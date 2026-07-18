package cn.jiujiu.personalplayer;

public final class PlaybackServicePolicy {
    private PlaybackServicePolicy() {}

    public static boolean shouldHandleAudioFocus() {
        return false;
    }

    public static boolean shouldHandleBecomingNoisy() {
        return true;
    }
}
