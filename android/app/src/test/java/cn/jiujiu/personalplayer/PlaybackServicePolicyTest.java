package cn.jiujiu.personalplayer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import androidx.media3.common.C;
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

    @Test
    public void holdsNetworkWakeModeForRadioAndPodcasts() {
        assertEquals(C.WAKE_MODE_NETWORK, PlaybackServicePolicy.wakeMode());
    }
}
