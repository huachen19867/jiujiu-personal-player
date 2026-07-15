package cn.jiujiu.personalplayer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import androidx.media3.common.Player;
import org.junit.Test;

public class PlaybackModeMapperTest {
    @Test
    public void sequenceStopsAtQueueEnd() {
        PlaybackModeMapper.Configuration value = PlaybackModeMapper.from("sequence");

        assertEquals(Player.REPEAT_MODE_OFF, value.repeatMode);
        assertFalse(value.shuffleEnabled);
    }

    @Test
    public void repeatAllWrapsTheQueue() {
        PlaybackModeMapper.Configuration value = PlaybackModeMapper.from("repeat-all");

        assertEquals(Player.REPEAT_MODE_ALL, value.repeatMode);
        assertFalse(value.shuffleEnabled);
    }

    @Test
    public void repeatOneRepeatsTheCurrentTrack() {
        PlaybackModeMapper.Configuration value = PlaybackModeMapper.from("repeat-one");

        assertEquals(Player.REPEAT_MODE_ONE, value.repeatMode);
        assertFalse(value.shuffleEnabled);
    }

    @Test
    public void shuffleUsesOneRepeatingShuffledQueue() {
        PlaybackModeMapper.Configuration value = PlaybackModeMapper.from("shuffle");

        assertEquals(Player.REPEAT_MODE_ALL, value.repeatMode);
        assertTrue(value.shuffleEnabled);
    }
}
