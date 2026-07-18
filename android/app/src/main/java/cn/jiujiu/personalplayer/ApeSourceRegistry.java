package cn.jiujiu.personalplayer;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

public final class ApeSourceRegistry {
    private static final Set<String> APE_SOURCE_URIS = ConcurrentHashMap.newKeySet();

    private ApeSourceRegistry() {}

    public static void register(String uri, String mimeType, String displayName) {
        if (
            ApePlaybackCache.isApeSource(uri, mimeType) ||
            ApePlaybackCache.isApeSource(displayName, mimeType)
        ) {
            APE_SOURCE_URIS.add(uri);
        }
    }

    public static boolean isApeSource(String uri, String mimeType) {
        return APE_SOURCE_URIS.contains(uri) || ApePlaybackCache.isApeSource(uri, mimeType);
    }

    static void clear() {
        APE_SOURCE_URIS.clear();
    }
}
