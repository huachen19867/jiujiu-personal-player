package cn.jiujiu.personalplayer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.junit.Test;

public class ApePlaybackCacheTest {
    @Test
    public void recognizesApeByFileExtensionOrMimeType() {
        assertTrue(ApePlaybackCache.isApeSource("content://picker/青花瓷.ape", "application/octet-stream"));
        assertTrue(ApePlaybackCache.isApeSource("content://media/external/audio/42", "audio/x-ape"));
        assertFalse(ApePlaybackCache.isApeSource("content://media/external/audio/43", "audio/flac"));
    }

    @Test
    public void producesStableDistinctCacheFileNames() {
        String first = ApePlaybackCache.cacheFileNameForUri("content://media/external/audio/42");
        String duplicate = ApePlaybackCache.cacheFileNameForUri("content://media/external/audio/42");
        String second = ApePlaybackCache.cacheFileNameForUri("content://media/external/audio/43");

        assertEquals(first, duplicate);
        assertNotEquals(first, second);
        assertTrue(first.endsWith(".wav"));
    }

    @Test
    public void removesPartialOutputAfterADecodeFailure() throws IOException {
        File partial = File.createTempFile("ape-playback", ".wav");
        Files.write(partial.toPath(), "partial wav".getBytes(StandardCharsets.UTF_8));

        ApePlaybackCache.deletePartialOutput(partial);

        assertFalse(partial.exists());
    }

    @Test
    public void materializesAnApeOnlyOnceAndKeepsTheCompletedCacheFile() throws Exception {
        File output = File.createTempFile("ape-playback", ".wav");
        output.delete();
        int[] decodeCalls = { 0 };

        File first = ApePlaybackCache.materialize(output, cacheFile -> {
            decodeCalls[0] += 1;
            Files.write(cacheFile.toPath(), "decoded wav".getBytes(StandardCharsets.UTF_8));
        });
        File second = ApePlaybackCache.materialize(output, cacheFile -> {
            decodeCalls[0] += 1;
            Files.write(cacheFile.toPath(), "should not decode twice".getBytes(StandardCharsets.UTF_8));
        });

        assertSame(output, first);
        assertSame(output, second);
        assertEquals(1, decodeCalls[0]);
        assertTrue(output.length() > 0L);
        output.delete();
    }

    @Test
    public void removesIncompleteCacheWhenApeDecodingFails() throws Exception {
        File output = File.createTempFile("ape-playback", ".wav");
        output.delete();

        try {
            ApePlaybackCache.materialize(output, cacheFile -> {
                Files.write(cacheFile.toPath(), "partial wav".getBytes(StandardCharsets.UTF_8));
                throw new IOException("decoder failed");
            });
            fail("Expected APE decoding to fail");
        } catch (ApeDecodeException expected) {
            assertTrue(expected.getMessage().contains("APE"));
        }

        assertFalse(output.exists());
    }
}
