package cn.jiujiu.personalplayer;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.After;
import org.junit.Test;

public class ApeSourceRegistryTest {
    @After
    public void clearRegistry() {
        ApeSourceRegistry.clear();
    }

    @Test
    public void remembersApeContentUrisEvenWhenTheUriHasNoFileExtension() {
        String uri = "content://media/external/audio/42";

        ApeSourceRegistry.register(uri, "application/octet-stream", "blue-and-white.ape");

        assertTrue(ApeSourceRegistry.isApeSource(uri, "application/octet-stream"));
        assertFalse(ApeSourceRegistry.isApeSource("content://media/external/audio/43", "audio/flac"));
    }
}
