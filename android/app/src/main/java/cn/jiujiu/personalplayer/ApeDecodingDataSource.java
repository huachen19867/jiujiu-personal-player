package cn.jiujiu.personalplayer;

import android.content.Context;
import android.net.Uri;
import androidx.media3.common.C;
import androidx.media3.datasource.DataSource;
import androidx.media3.datasource.DataSpec;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.datasource.TransferListener;
import com.arthenica.ffmpegkit.FFmpegKit;
import com.arthenica.ffmpegkit.FFmpegKitConfig;
import com.arthenica.ffmpegkit.FFmpegSession;
import com.arthenica.ffmpegkit.ReturnCode;
import java.io.File;
import java.io.IOException;
import java.util.Collections;
import java.util.List;
import java.util.Map;

public final class ApeDecodingDataSource implements DataSource {
    private final Context context;
    private final DataSource upstream;
    private DataSource activeDataSource;

    public ApeDecodingDataSource(Context context) {
        this.context = context.getApplicationContext();
        DefaultHttpDataSource.Factory httpFactory = new DefaultHttpDataSource.Factory()
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(10_000)
            .setReadTimeoutMs(15_000)
            .setUserAgent("JiujiuPersonalPlayer/1.1.1 (Android; Media3)");
        this.upstream = new DefaultDataSource.Factory(this.context, httpFactory).createDataSource();
    }

    @Override
    public long open(DataSpec dataSpec) throws IOException {
        activeDataSource = upstream;
        return activeDataSource.open(resolve(dataSpec));
    }

    @Override
    public int read(byte[] buffer, int offset, int length) throws IOException {
        if (activeDataSource == null) {
            return C.RESULT_END_OF_INPUT;
        }
        return activeDataSource.read(buffer, offset, length);
    }

    @Override
    public Uri getUri() {
        return activeDataSource == null ? null : activeDataSource.getUri();
    }

    @Override
    public Map<String, List<String>> getResponseHeaders() {
        return activeDataSource == null ? Collections.emptyMap() : activeDataSource.getResponseHeaders();
    }

    @Override
    public void close() throws IOException {
        if (activeDataSource == null) {
            return;
        }
        try {
            activeDataSource.close();
        } finally {
            activeDataSource = null;
        }
    }

    @Override
    public void addTransferListener(TransferListener transferListener) {
        upstream.addTransferListener(transferListener);
    }

    private DataSpec resolve(DataSpec dataSpec) throws IOException {
        Uri sourceUri = dataSpec.uri;
        String source = sourceUri.toString();
        if (!ApeSourceRegistry.isApeSource(source, resolveMimeType(sourceUri))) {
            return dataSpec;
        }

        File cacheFile = ApePlaybackCache.cacheFileForUri(context, source);
        File decodedFile = ApePlaybackCache.materialize(cacheFile, output -> decode(sourceUri, output));
        return dataSpec.buildUpon().setUri(Uri.fromFile(decodedFile)).build();
    }

    private String resolveMimeType(Uri uri) {
        String scheme = uri.getScheme();
        if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
            return "";
        }
        try {
            return context.getContentResolver().getType(uri);
        } catch (RuntimeException ignored) {
            return "";
        }
    }

    private void decode(Uri sourceUri, File output) throws IOException {
        String input = "content".equals(sourceUri.getScheme())
            ? FFmpegKitConfig.getSafParameterForRead(context, sourceUri)
            : sourceUri.toString();
        FFmpegSession session = FFmpegKit.executeWithArguments(
            new String[] {
                "-hide_banner",
                "-nostdin",
                "-y",
                "-i",
                input,
                "-vn",
                "-map",
                "0:a:0",
                "-c:a",
                "pcm_s16le",
                output.getAbsolutePath()
            }
        );
        if (!ReturnCode.isSuccess(session.getReturnCode())) {
            throw new IOException("FFmpeg could not decode this APE file");
        }
    }

    public static final class Factory implements DataSource.Factory {
        private final Context context;

        public Factory(Context context) {
            this.context = context.getApplicationContext();
        }

        @Override
        public DataSource createDataSource() {
            return new ApeDecodingDataSource(context);
        }
    }
}
