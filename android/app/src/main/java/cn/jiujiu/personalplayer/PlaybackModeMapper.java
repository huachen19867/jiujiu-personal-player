package cn.jiujiu.personalplayer;

import androidx.media3.common.Player;

final class PlaybackModeMapper {
    static final class Configuration {
        final int repeatMode;
        final boolean shuffleEnabled;

        Configuration(int repeatMode, boolean shuffleEnabled) {
            this.repeatMode = repeatMode;
            this.shuffleEnabled = shuffleEnabled;
        }
    }

    static Configuration from(String mode) {
        if ("repeat-one".equals(mode)) {
            return new Configuration(Player.REPEAT_MODE_ONE, false);
        }
        if ("repeat-all".equals(mode)) {
            return new Configuration(Player.REPEAT_MODE_ALL, false);
        }
        if ("shuffle".equals(mode)) {
            return new Configuration(Player.REPEAT_MODE_ALL, true);
        }
        return new Configuration(Player.REPEAT_MODE_OFF, false);
    }

    private PlaybackModeMapper() {}
}
