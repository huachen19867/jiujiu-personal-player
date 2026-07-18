package cn.jiujiu.personalplayer;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PlaybackServicePolicyTest {
    @Test
    public void keepsPlayingWhenAnotherMediaAppRequestsFocus() {
        assertFalse(PlaybackServicePolicy.shouldHandleAudioFocus());
    }

    @Test
    public void stillPausesForUnpluggedHeadphones() {
        assertTrue(PlaybackServicePolicy.shouldHandleBecomingNoisy());
    }
}
