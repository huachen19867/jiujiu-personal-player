package cn.jiujiu.personalplayer;

import android.content.Context;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;

public final class ApePlaybackCache {
    private static final String CACHE_DIRECTORY = "ape-playback";

    private ApePlaybackCache() {}

    public static boolean isApeSource(String uri, String mimeType) {
        String normalizedMimeType = mimeType == null ? "" : mimeType.trim().toLowerCase(Locale.ROOT);
        if (
            normalizedMimeType.equals("audio/ape") ||
            normalizedMimeType.equals("audio/x-ape") ||
            normalizedMimeType.equals("application/x-ape")
        ) {
            return true;
        }

        String normalizedUri = uri == null ? "" : uri.toLowerCase(Locale.ROOT);
        int queryIndex = normalizedUri.indexOf('?');
        String path = queryIndex >= 0 ? normalizedUri.substring(0, queryIndex) : normalizedUri;
        return path.endsWith(".ape");
    }

    public static String cacheFileNameForUri(String uri) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(uri.getBytes(StandardCharsets.UTF_8));
            StringBuilder name = new StringBuilder(hash.length * 2 + 4);
            for (byte value : hash) {
                name.append(String.format(Locale.ROOT, "%02x", value));
            }
            return name.append(".wav").toString();
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    public static File cacheFileForUri(Context context, String uri) {
        return new File(new File(context.getCacheDir(), CACHE_DIRECTORY), cacheFileNameForUri(uri));
    }

    public static synchronized File materialize(File output, Decoder decoder) throws ApeDecodeException {
        if (output == null) {
            throw new ApeDecodeException("APE cache output is unavailable");
        }
        if (output.isFile() && output.length() > 0L) {
            return output;
        }

        deletePartialOutput(output);
        File parent = output.getParentFile();
        if (parent != null && !parent.exists() && !parent.mkdirs()) {
            throw new ApeDecodeException("Unable to create APE playback cache");
        }

        try {
            decoder.decode(output);
            if (!output.isFile() || output.length() == 0L) {
                throw new IllegalStateException("APE decoder did not create audio output");
            }
            return output;
        } catch (Exception error) {
            deletePartialOutput(output);
            throw new ApeDecodeException("APE decoding failed", error);
        }
    }

    public static void deletePartialOutput(File output) {
        if (output != null && output.exists()) {
            output.delete();
        }
    }

    public interface Decoder {
        void decode(File output) throws Exception;
    }
}
