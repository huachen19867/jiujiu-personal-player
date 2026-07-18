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
import java.util.List;
import java.util.concurrent.ExecutionException;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "NativeAudioPlayer")
public final class NativeAudioPlayerPlugin extends Plugin {
    private static final String EXTRA_PLAYLIST_ID = "playlistId";
    private static final String EXTRA_SONG_INDEX = "songIndex";
    private static final long PROGRESS_INTERVAL_MS = 500L;

    private final Handler progressHandler = new Handler(Looper.getMainLooper());
    private final Player.Listener playerListener = new Player.Listener() {
        @Override
        public void onIsPlayingChanged(boolean isPlaying) {
            notifyPlaybackEvent(isPlaying ? "play" : "pause");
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
            mediaController.setVolume(clampVolume(call.getDouble("volume", 0.85)));

            MediaItem activeItem = mediaController.getCurrentMediaItem();
            if (activeItem != null && activeItem.mediaId.equals(requestedTrack.songId)) {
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
            mediaController.pause();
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
            double position = call.getDouble("position", 0.0);
            mediaController.seekTo(Math.max(0L, Math.round(position * 1000.0)));
            call.resolve();
        });
    }

    @PluginMethod
    public void setVolume(PluginCall call) {
        withController(call, mediaController -> {
            mediaController.setVolume(clampVolume(call.getDouble("volume", 0.85)));
            call.resolve();
        });
    }

    @PluginMethod
    public void setQueue(PluginCall call) {
        withController(call, mediaController -> {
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

        state.put("songId", mediaItem == null ? "" : mediaItem.mediaId);
        state.put("playlistId", extras == null ? "" : extras.getString(EXTRA_PLAYLIST_ID, ""));
        state.put("songIndex", extras == null ? -1 : extras.getInt(EXTRA_SONG_INDEX, -1));
        state.put("title", metadata == null || metadata.title == null ? "" : metadata.title.toString());
        state.put(
            "playlist",
            metadata == null || metadata.albumTitle == null ? "" : metadata.albumTitle.toString()
        );
        state.put("currentTime", mediaController == null ? 0.0 : seconds(mediaController.getCurrentPosition()));
        state.put("duration", mediaController == null ? 0.0 : seconds(mediaController.getDuration()));
        state.put("isPlaying", mediaController != null && mediaController.isPlaying());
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

    private static int valueOr(Integer value, int fallback) {
        return value == null ? fallback : value;
    }

    private static float clampVolume(Double value) {
        double safeValue = value == null ? 0.85 : value;
        return (float) Math.max(0.0, Math.min(1.0, safeValue));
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
        final String songId;
        final String playlistId;
        final int songIndex;
        final String uri;
        final String title;
        final String playlist;
        final String mimeType;

        NativeTrack(String songId, String playlistId, int songIndex, String uri, String title, String playlist, String mimeType) {
            this.songId = blankToFallback(songId, uri);
            this.playlistId = blankToFallback(playlistId, "");
            this.songIndex = songIndex;
            this.uri = uri;
            this.title = blankToFallback(title, "99 Personal Player");
            this.playlist = blankToFallback(playlist, "Local playlist");
            this.mimeType = blankToFallback(mimeType, "");
        }

        MediaItem toMediaItem() {
            Bundle extras = new Bundle();
            extras.putString(EXTRA_PLAYLIST_ID, playlistId);
            extras.putInt(EXTRA_SONG_INDEX, songIndex);
            MediaMetadata metadata = new MediaMetadata.Builder()
                .setTitle(title)
                .setAlbumTitle(playlist)
                .setExtras(extras)
                .build();
            return new MediaItem.Builder()
                .setMediaId(songId)
                .setUri(uri)
                .setMediaMetadata(metadata)
                .build();
        }

        static NativeTrack from(PluginCall call, String uri) {
            return new NativeTrack(
                call.getString("songId", uri),
                call.getString("playlistId", ""),
                valueOr(call.getInt("songIndex", -1), -1),
                uri,
                call.getString("title", "99 Personal Player"),
                call.getString("playlist", "Local playlist"),
                call.getString("mimeType", "")
            );
        }

        static NativeTrack from(JSONObject value) {
            String uri = value.optString("uri", "");
            if (uri.trim().isEmpty()) {
                return null;
            }
            return new NativeTrack(
                value.optString("songId", uri),
                value.optString("playlistId", ""),
                value.optInt("songIndex", -1),
                uri,
                value.optString("title", "99 Personal Player"),
                value.optString("playlist", "Local playlist"),
                value.optString("mimeType", "")
            );
        }

        private static String blankToFallback(String value, String fallback) {
            return value == null || value.trim().isEmpty() ? fallback : value;
        }
    }
}
