package cn.jiujiu.personalplayer;

import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutionException;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "NativeAudioPlayer")
public final class NativeAudioPlayerPlugin extends Plugin {
    private static final String EXTRA_PLAYLIST_ID = "playlistId";
    private static final String EXTRA_SONG_INDEX = "songIndex";
    private static final String EXTRA_SOURCE = "source";
    private static final String SOURCE_LOCAL = "local";
    private static final long PROGRESS_INTERVAL_MS = 500L;

    private final Handler progressHandler = new Handler(Looper.getMainLooper());
    private final Player.Listener playerListener = new Player.Listener() {
        @Override
        public void onIsPlayingChanged(boolean isPlaying) {
            if (isPlaying) {
                notifyPlaybackEvent("play");
            } else if (controller == null || !controller.getPlayWhenReady()) {
                notifyPlaybackEvent("pause");
            } else {
                notifyPlaybackEvent("progress");
            }
        }

        @Override
        public void onMediaItemTransition(MediaItem mediaItem, int reason) {
            notifyPlaybackEvent("trackChanged");
        }

        @Override
        public void onPlaybackStateChanged(int playbackState) {
            if (playbackState == Player.STATE_ENDED) {
                notifyPlaybackEvent("ended");
            }
            notifyPlaybackEvent("progress");
        }

        @Override
        public void onPlayerError(PlaybackException error) {
            JSObject event = createState(controller);
            boolean apeDecodeFailed = wasCausedByApeDecodeFailure(error);
            event.put("message", apeDecodeFailed ? "APE decoding failed" : error.getMessage());
            event.put("errorCode", apeDecodeFailed ? "ape-decode-failed" : error.errorCode);
            notifyListeners("error", event);
        }
    };
    private final Runnable progressRunnable = new Runnable() {
        @Override
        public void run() {
            if (controller == null) {
                return;
            }
            notifyPlaybackEvent("progress");
            progressHandler.postDelayed(this, PROGRESS_INTERVAL_MS);
        }
    };

    private ListenableFuture<MediaController> controllerFuture;
    private MediaController controller;
    private boolean listenerAttached;
    private boolean progressUpdatesEnabled = true;

    @Override
    public void load() {
        ensureController();
    }

    @Override
    protected void handleOnResume() {
        progressUpdatesEnabled = true;
        if (controller != null) {
            progressHandler.removeCallbacks(progressRunnable);
            progressHandler.post(progressRunnable);
        }
    }

    @Override
    protected void handleOnPause() {
        progressUpdatesEnabled = false;
        progressHandler.removeCallbacks(progressRunnable);
    }

    @PluginMethod
    public void load(PluginCall call) {
        String uri = call.getString("uri");
        if (uri == null || uri.trim().isEmpty()) {
            call.reject("Missing audio uri");
            return;
        }

        withController(call, mediaController -> {
            NativeTrack requestedTrack = NativeTrack.from(call, uri);
            float playbackRate = clampRate(call.getDouble("playbackRate", 1.0));
            mediaController.setVolume(clampVolume(call.getDouble("volume", 0.85)));

            if (!SOURCE_LOCAL.equals(requestedTrack.source)) {
                long startPositionMs = Math.max(
                    0L,
                    Math.round(valueOr(call.getDouble("initialPosition", 0.0), 0.0) * 1000.0)
                );
                mediaController.setRepeatMode(Player.REPEAT_MODE_OFF);
                mediaController.setShuffleModeEnabled(false);
                mediaController.setPlaybackSpeed(playbackRate);
                mediaController.setMediaItems(
                    Collections.singletonList(requestedTrack.toMediaItem()),
                    0,
                    startPositionMs
                );
                mediaController.prepare();

                JSObject result = new JSObject();
                result.put("duration", seconds(mediaController.getDuration()));
                call.resolve(result);
                return;
            }

            ApeSourceRegistry.register(requestedTrack.uri, requestedTrack.mimeType, requestedTrack.title);
            takePersistableReadPermission(requestedTrack.uri);

            List<MediaItem> queue = mediaItemsFrom(call.getArray("queue", null));
            int requestedIndex = valueOr(call.getInt("queueIndex", -1), -1);
            int currentIndex = indexOfSong(queue, requestedTrack.songId);
            if (currentIndex < 0) {
                currentIndex = clampIndex(requestedIndex, queue.size());
                queue.add(currentIndex, requestedTrack.toMediaItem());
            }

            applyPlaybackMode(mediaController, call.getString("playbackMode", "sequence"));
            mediaController.setPlaybackSpeed(1.0f);

            MediaItem activeItem = mediaController.getCurrentMediaItem();
            if (
                activeItem != null &&
                SOURCE_LOCAL.equals(currentSource(mediaController)) &&
                activeItem.mediaId.equals(requestedTrack.songId)
            ) {
                replaceQueuePreservingCurrent(mediaController, queue, currentIndex);
            } else {
                mediaController.setMediaItems(queue, currentIndex, 0L);
                mediaController.prepare();
            }

            JSObject result = new JSObject();
            result.put("duration", seconds(mediaController.getDuration()));
            call.resolve(result);
        });
    }

    @PluginMethod
    public void play(PluginCall call) {
        withController(call, mediaController -> {
            if (mediaController.getMediaItemCount() == 0) {
                call.reject("No audio loaded");
                return;
            }
            if (mediaController.getPlaybackState() == Player.STATE_ENDED) {
                mediaController.seekToDefaultPosition(0);
                mediaController.prepare();
            }
            mediaController.play();
            call.resolve();
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {
        withController(call, mediaController -> {
            if (!matchesRequestedSource(mediaController, call)) {
                call.resolve();
                return;
            }
            mediaController.pause();
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        withController(call, mediaController -> {
            if (!matchesRequestedSource(mediaController, call)) {
                call.resolve();
                return;
            }
            mediaController.stop();
            mediaController.clearMediaItems();
            call.resolve();
        });
    }

    @PluginMethod
    public void next(PluginCall call) {
        withController(call, mediaController -> {
            if (mediaController.hasNextMediaItem()) {
                mediaController.seekToNextMediaItem();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void previous(PluginCall call) {
        withController(call, mediaController -> {
            if (mediaController.getCurrentPosition() > 5_000L) {
                mediaController.seekTo(0L);
            } else if (mediaController.hasPreviousMediaItem()) {
                mediaController.seekToPreviousMediaItem();
            } else {
                mediaController.seekTo(0L);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void seek(PluginCall call) {
        withController(call, mediaController -> {
            if (!matchesRequestedSource(mediaController, call)) {
                call.resolve();
                return;
            }
            double position = call.getDouble("position", 0.0);
            mediaController.seekTo(Math.max(0L, Math.round(position * 1000.0)));
            call.resolve();
        });
    }

    @PluginMethod
    public void setVolume(PluginCall call) {
        withController(call, mediaController -> {
            if (!matchesRequestedSource(mediaController, call)) {
                call.resolve();
                return;
            }
            mediaController.setVolume(clampVolume(call.getDouble("volume", 0.85)));
            call.resolve();
        });
    }

    @PluginMethod
    public void setPlaybackRate(PluginCall call) {
        withController(call, mediaController -> {
            if (!matchesRequestedSource(mediaController, call)) {
                call.resolve();
                return;
            }
            mediaController.setPlaybackSpeed(clampRate(call.getDouble("rate", 1.0)));
            call.resolve();
        });
    }

    @PluginMethod
    public void updateMetadata(PluginCall call) {
        withController(call, mediaController -> {
            if (!matchesRequestedSource(mediaController, call)) {
                call.resolve();
                return;
            }
            int currentIndex = mediaController.getCurrentMediaItemIndex();
            MediaItem currentItem = mediaController.getCurrentMediaItem();
            if (currentItem == null || currentIndex < 0 || currentIndex >= mediaController.getMediaItemCount()) {
                call.resolve();
                return;
            }
            MediaMetadata.Builder metadataBuilder = currentItem.mediaMetadata.buildUpon();
            String title = call.getString("title");
            if (title != null && !title.trim().isEmpty()) {
                metadataBuilder.setTitle(title);
            }
            String artist = call.getString("artist");
            if (artist != null) {
                metadataBuilder.setArtist(artist);
            }
            String playlist = call.getString("playlist");
            if (playlist != null && !playlist.trim().isEmpty()) {
                metadataBuilder.setAlbumTitle(playlist);
            }
            String artworkUri = call.getString("artworkUri");
            if (artworkUri != null && (artworkUri.startsWith("http://") || artworkUri.startsWith("https://"))) {
                metadataBuilder.setArtworkUri(Uri.parse(artworkUri));
            }
            MediaItem updated = currentItem.buildUpon().setMediaMetadata(metadataBuilder.build()).build();
            mediaController.replaceMediaItem(currentIndex, updated);
            call.resolve();
        });
    }

    @PluginMethod
    public void setQueue(PluginCall call) {
        withController(call, mediaController -> {
            if (mediaController.getMediaItemCount() > 0 && !SOURCE_LOCAL.equals(currentSource(mediaController))) {
                call.resolve();
                return;
            }
            List<MediaItem> queue = mediaItemsFrom(call.getArray("queue", null));
            int requestedIndex = valueOr(call.getInt("queueIndex", -1), -1);
            applyPlaybackMode(mediaController, call.getString("playbackMode", "sequence"));
            replaceQueuePreservingCurrent(mediaController, queue, requestedIndex);
            call.resolve();
        });
    }

    @PluginMethod
    public void setPlaybackMode(PluginCall call) {
        withController(call, mediaController -> {
            applyPlaybackMode(mediaController, call.getString("playbackMode", "sequence"));
            call.resolve();
        });
    }

    @PluginMethod
    public void getState(PluginCall call) {
        withController(call, mediaController -> call.resolve(createState(mediaController)));
    }

    @PluginMethod
    public void release(PluginCall call) {
        disconnectController();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        disconnectController();
    }

    private void ensureController() {
        if (controllerFuture != null) {
            return;
        }

        SessionToken token = new SessionToken(
            getContext(),
            new ComponentName(getContext(), PlaybackService.class)
        );
        ListenableFuture<MediaController> future = new MediaController.Builder(getContext(), token).buildAsync();
        controllerFuture = future;
        future.addListener(
            () -> {
                try {
                    attachController(future.get());
                } catch (ExecutionException | InterruptedException | RuntimeException error) {
                    if (error instanceof InterruptedException) {
                        Thread.currentThread().interrupt();
                    }
                }
            },
            ContextCompat.getMainExecutor(getContext())
        );
    }

    private void withController(PluginCall call, ControllerAction action) {
        ensureController();
        ListenableFuture<MediaController> future = controllerFuture;
        future.addListener(
            () -> {
                try {
                    MediaController mediaController = future.get();
                    attachController(mediaController);
                    action.run(mediaController);
                } catch (ExecutionException error) {
                    Throwable cause = error.getCause();
                    call.reject(
                        "Unable to connect to playback service",
                        cause instanceof Exception ? (Exception) cause : new Exception(cause)
                    );
                } catch (InterruptedException error) {
                    Thread.currentThread().interrupt();
                    call.reject("Playback service connection interrupted", error);
                } catch (RuntimeException error) {
                    call.reject("Native playback command failed", error);
                }
            },
            ContextCompat.getMainExecutor(getContext())
        );
    }

    private void attachController(MediaController mediaController) {
        controller = mediaController;
        if (listenerAttached) {
            return;
        }
        controller.addListener(playerListener);
        listenerAttached = true;
        progressHandler.removeCallbacks(progressRunnable);
        if (progressUpdatesEnabled) {
            progressHandler.post(progressRunnable);
        }
    }

    private void disconnectController() {
        progressHandler.removeCallbacks(progressRunnable);
        if (controller != null && listenerAttached) {
            controller.removeListener(playerListener);
        }
        listenerAttached = false;
        controller = null;
        if (controllerFuture != null) {
            MediaController.releaseFuture(controllerFuture);
            controllerFuture = null;
        }
    }

    private void replaceQueuePreservingCurrent(
        MediaController mediaController,
        List<MediaItem> requestedQueue,
        int requestedIndex
    ) {
        MediaItem currentItem = mediaController.getCurrentMediaItem();
        long currentPosition = mediaController.getCurrentPosition();
        boolean playWhenReady = mediaController.getPlayWhenReady();

        List<MediaItem> queue = new ArrayList<>(requestedQueue);
        int targetIndex = clampIndex(requestedIndex, queue.size());
        if (currentItem != null) {
            targetIndex = indexOfMediaId(queue, currentItem.mediaId);
            if (targetIndex < 0) {
                queue.add(0, currentItem);
                targetIndex = 0;
            }
        }

        if (sameQueue(mediaController, queue)) {
            return;
        }

        if (queue.isEmpty()) {
            mediaController.clearMediaItems();
            return;
        }

        mediaController.setMediaItems(queue, targetIndex, currentItem == null ? 0L : currentPosition);
        mediaController.prepare();
        mediaController.setPlayWhenReady(playWhenReady);
    }

    private void applyPlaybackMode(MediaController mediaController, String mode) {
        PlaybackModeMapper.Configuration configuration = PlaybackModeMapper.from(mode);
        mediaController.setRepeatMode(configuration.repeatMode);
        mediaController.setShuffleModeEnabled(configuration.shuffleEnabled);
    }

    private List<MediaItem> mediaItemsFrom(JSArray queue) {
        List<MediaItem> mediaItems = new ArrayList<>();
        if (queue == null) {
            return mediaItems;
        }

        for (int index = 0; index < queue.length(); index++) {
            try {
                NativeTrack track = NativeTrack.from(queue.getJSONObject(index));
                if (track != null) {
                    ApeSourceRegistry.register(track.uri, track.mimeType, track.title);
                    mediaItems.add(track.toMediaItem());
                }
            } catch (JSONException ignored) {
                // Ignore malformed entries; valid tracks remain playable.
            }
        }
        return mediaItems;
    }

    private JSObject createState(MediaController mediaController) {
        JSObject state = new JSObject();
        MediaItem mediaItem = mediaController == null ? null : mediaController.getCurrentMediaItem();
        MediaMetadata metadata = mediaItem == null ? null : mediaItem.mediaMetadata;
        Bundle extras = metadata == null ? null : metadata.extras;

        state.put("source", currentSource(mediaController));
        state.put("songId", mediaItem == null ? "" : mediaItem.mediaId);
        state.put("playlistId", extras == null ? "" : extras.getString(EXTRA_PLAYLIST_ID, ""));
        state.put("songIndex", extras == null ? -1 : extras.getInt(EXTRA_SONG_INDEX, -1));
        state.put("title", metadata == null || metadata.title == null ? "" : metadata.title.toString());
        state.put("artist", metadata == null || metadata.artist == null ? "" : metadata.artist.toString());
        state.put(
            "playlist",
            metadata == null || metadata.albumTitle == null ? "" : metadata.albumTitle.toString()
        );
        state.put("currentTime", mediaController == null ? 0.0 : seconds(mediaController.getCurrentPosition()));
        state.put("duration", mediaController == null ? 0.0 : seconds(mediaController.getDuration()));
        state.put("isPlaying", mediaController != null && mediaController.isPlaying());
        state.put("playWhenReady", mediaController != null && mediaController.getPlayWhenReady());
        state.put("playbackState", playbackStateName(mediaController));
        state.put("playbackRate", mediaController == null ? 1.0 : mediaController.getPlaybackParameters().speed);
        state.put("ended", mediaController != null && mediaController.getPlaybackState() == Player.STATE_ENDED);
        return state;
    }

    private void notifyPlaybackEvent(String eventName) {
        notifyListeners(eventName, createState(controller));
    }

    private void takePersistableReadPermission(String uriValue) {
        try {
            getContext().getContentResolver().takePersistableUriPermission(
                Uri.parse(uriValue),
                Intent.FLAG_GRANT_READ_URI_PERMISSION
            );
        } catch (SecurityException ignored) {
            // The picker may already have persisted the permission.
        }
    }

    private static boolean sameQueue(MediaController mediaController, List<MediaItem> queue) {
        if (mediaController.getMediaItemCount() != queue.size()) {
            return false;
        }
        for (int index = 0; index < queue.size(); index++) {
            if (!mediaController.getMediaItemAt(index).mediaId.equals(queue.get(index).mediaId)) {
                return false;
            }
        }
        return true;
    }

    private static int indexOfSong(List<MediaItem> queue, String songId) {
        return indexOfMediaId(queue, songId);
    }

    private static int indexOfMediaId(List<MediaItem> queue, String mediaId) {
        for (int index = 0; index < queue.size(); index++) {
            if (queue.get(index).mediaId.equals(mediaId)) {
                return index;
            }
        }
        return -1;
    }

    private static int clampIndex(int requestedIndex, int size) {
        if (size <= 0) {
            return 0;
        }
        return Math.max(0, Math.min(requestedIndex, size - 1));
    }

    private static String currentSource(MediaController mediaController) {
        MediaItem mediaItem = mediaController == null ? null : mediaController.getCurrentMediaItem();
        MediaMetadata metadata = mediaItem == null ? null : mediaItem.mediaMetadata;
        Bundle extras = metadata == null ? null : metadata.extras;
        if (extras == null) {
            return SOURCE_LOCAL;
        }
        String value = extras.getString(EXTRA_SOURCE, SOURCE_LOCAL);
        return value == null || value.trim().isEmpty() ? SOURCE_LOCAL : value;
    }

    private static boolean matchesRequestedSource(MediaController mediaController, PluginCall call) {
        String requestedSource = call.getString("source", "");
        if (requestedSource == null || requestedSource.trim().isEmpty()) {
            return true;
        }
        if (mediaController.getMediaItemCount() == 0) {
            return false;
        }
        return requestedSource.trim().equals(currentSource(mediaController));
    }

    private static String playbackStateName(MediaController mediaController) {
        if (mediaController == null) {
            return "idle";
        }
        switch (mediaController.getPlaybackState()) {
            case Player.STATE_BUFFERING:
                return "buffering";
            case Player.STATE_READY:
                return "ready";
            case Player.STATE_ENDED:
                return "ended";
            default:
                return "idle";
        }
    }

    private static double valueOr(Double value, double fallback) {
        return value == null || value.isNaN() || value.isInfinite() ? fallback : value;
    }

    private static int valueOr(Integer value, int fallback) {
        return value == null ? fallback : value;
    }

    private static float clampVolume(Double value) {
        double safeValue = value == null ? 0.85 : value;
        return (float) Math.max(0.0, Math.min(1.0, safeValue));
    }

    private static float clampRate(Double value) {
        double safeValue = value == null || value.isNaN() || value.isInfinite() ? 1.0 : value;
        return (float) Math.max(0.5, Math.min(3.0, safeValue));
    }

    private static double seconds(long milliseconds) {
        if (milliseconds == C.TIME_UNSET || milliseconds < 0L) {
            return 0.0;
        }
        return milliseconds / 1000.0;
    }

    private static boolean wasCausedByApeDecodeFailure(Throwable error) {
        Throwable current = error;
        while (current != null) {
            if (current instanceof ApeDecodeException) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }

    private interface ControllerAction {
        void run(MediaController mediaController);
    }

    private static final class NativeTrack {
        final String source;
        final String songId;
        final String playlistId;
        final int songIndex;
        final String uri;
        final String title;
        final String artist;
        final String playlist;
        final String mimeType;
        final String artworkUri;

        NativeTrack(
            String source,
            String songId,
            String playlistId,
            int songIndex,
            String uri,
            String title,
            String artist,
            String playlist,
            String mimeType,
            String artworkUri
        ) {
            this.source = blankToFallback(source, SOURCE_LOCAL);
            this.songId = blankToFallback(songId, uri);
            this.playlistId = blankToFallback(playlistId, "");
            this.songIndex = songIndex;
            this.uri = uri;
            this.title = blankToFallback(title, "99 Personal Player");
            this.artist = blankToFallback(artist, "");
            this.playlist = blankToFallback(playlist, "Local playlist");
            this.mimeType = blankToFallback(mimeType, "");
            this.artworkUri = blankToFallback(artworkUri, "");
        }

        MediaItem toMediaItem() {
            Bundle extras = new Bundle();
            extras.putString(EXTRA_SOURCE, source);
            extras.putString(EXTRA_PLAYLIST_ID, playlistId);
            extras.putInt(EXTRA_SONG_INDEX, songIndex);
            MediaMetadata.Builder metadataBuilder = new MediaMetadata.Builder()
                .setTitle(title)
                .setAlbumTitle(playlist)
                .setExtras(extras);
            if (!artist.isEmpty()) {
                metadataBuilder.setArtist(artist);
            }
            if (artworkUri.startsWith("http://") || artworkUri.startsWith("https://")) {
                metadataBuilder.setArtworkUri(Uri.parse(artworkUri));
            }
            MediaItem.Builder itemBuilder = new MediaItem.Builder()
                .setMediaId(songId)
                .setUri(uri)
                .setMediaMetadata(metadataBuilder.build());
            if ("application/x-mpegURL".equalsIgnoreCase(mimeType)
                || "application/vnd.apple.mpegurl".equalsIgnoreCase(mimeType)) {
                itemBuilder.setMimeType(mimeType);
            }
            return itemBuilder.build();
        }

        static NativeTrack from(PluginCall call, String uri) {
            return new NativeTrack(
                call.getString("source", SOURCE_LOCAL),
                call.getString("songId", uri),
                call.getString("playlistId", ""),
                valueOr(call.getInt("songIndex", -1), -1),
                uri,
                call.getString("title", "99 Personal Player"),
                call.getString("artist", ""),
                call.getString("playlist", "Local playlist"),
                call.getString("mimeType", ""),
                call.getString("artworkUri", "")
            );
        }

        static NativeTrack from(JSONObject value) {
            String uri = value.optString("uri", "");
            if (uri.trim().isEmpty()) {
                return null;
            }
            return new NativeTrack(
                value.optString("source", SOURCE_LOCAL),
                value.optString("songId", uri),
                value.optString("playlistId", ""),
                value.optInt("songIndex", -1),
                uri,
                value.optString("title", "99 Personal Player"),
                value.optString("artist", ""),
                value.optString("playlist", "Local playlist"),
                value.optString("mimeType", ""),
                value.optString("artworkUri", "")
            );
        }

        private static String blankToFallback(String value, String fallback) {
            return value == null || value.trim().isEmpty() ? fallback : value;
        }
    }
}
