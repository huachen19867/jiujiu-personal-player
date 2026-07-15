# Android Native Playback Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Activity-bound `MediaPlayer` with a Media3 `ExoPlayer` hosted by `MediaSessionService`, so Android background playback, queue transitions, lock-screen controls, and React state all use one playback source.

**Architecture:** `PlaybackService` owns `ExoPlayer`, `MediaSession`, queue, repeat mode, shuffle mode, and the system notification. `NativeAudioPlayerPlugin` connects through `MediaController` and preserves the current TypeScript API. React hydrates from the service before loading a saved song and treats native events as authoritative; `HTMLAudioElement` remains the web fallback.

**Tech Stack:** Java, AndroidX Media3 1.10.1, Capacitor 8, React 19, TypeScript, Vitest, JUnit 4.

---

## File Structure

- Create `android/app/src/main/java/cn/jiujiu/personalplayer/PlaybackService.java`: owns ExoPlayer and MediaSession lifecycle.
- Create `android/app/src/main/java/cn/jiujiu/personalplayer/PlaybackModeMapper.java`: maps the four app modes to Media3 repeat/shuffle configuration.
- Create `android/app/src/test/java/cn/jiujiu/personalplayer/PlaybackModeMapperTest.java`: JVM regression tests for playback modes.
- Replace `android/app/src/main/java/cn/jiujiu/personalplayer/NativeAudioPlayerPlugin.java`: MediaController bridge and native progress/events.
- Remove `android/app/src/main/java/cn/jiujiu/personalplayer/PlaybackForegroundService.java`: obsolete notification-only service.
- Modify `android/app/src/main/AndroidManifest.xml`: register MediaSessionService and remove the obsolete service entry.
- Modify `android/app/build.gradle`: add Media3 dependencies and increment Android version.
- Modify `src/lib/nativeBridge.ts`: add native `next`/`previous` commands plus `progress` and `error` events.
- Modify `src/hooks/useMusicPlayer.ts`: hydrate native state before load and remove native queue advancement/polling.
- Modify `src/hooks/useMusicPlayer.test.tsx`: lock service-authoritative hydration and native transition behavior.
- Modify release docs, README, package script, and technical log for the new APK.

### Task 1: Lock playback mode mapping with a JVM test

**Files:**
- Create: `android/app/src/test/java/cn/jiujiu/personalplayer/PlaybackModeMapperTest.java`
- Create: `android/app/src/main/java/cn/jiujiu/personalplayer/PlaybackModeMapper.java`
- Modify: `android/app/build.gradle`

- [ ] **Step 1: Add Media3 dependencies**

Add to `android/app/build.gradle`:

```groovy
def media3Version = "1.10.1"
implementation "androidx.media3:media3-exoplayer:$media3Version"
implementation "androidx.media3:media3-session:$media3Version"
```

- [ ] **Step 2: Write the failing mapper test**

```java
package cn.jiujiu.personalplayer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import androidx.media3.common.Player;
import org.junit.Test;

public class PlaybackModeMapperTest {
    @Test public void sequenceStopsAtQueueEnd() {
        PlaybackModeMapper.Configuration value = PlaybackModeMapper.from("sequence");
        assertEquals(Player.REPEAT_MODE_OFF, value.repeatMode);
        assertFalse(value.shuffleEnabled);
    }

    @Test public void repeatAllWrapsTheQueue() {
        PlaybackModeMapper.Configuration value = PlaybackModeMapper.from("repeat-all");
        assertEquals(Player.REPEAT_MODE_ALL, value.repeatMode);
        assertFalse(value.shuffleEnabled);
    }

    @Test public void repeatOneRepeatsTheCurrentTrack() {
        PlaybackModeMapper.Configuration value = PlaybackModeMapper.from("repeat-one");
        assertEquals(Player.REPEAT_MODE_ONE, value.repeatMode);
        assertFalse(value.shuffleEnabled);
    }

    @Test public void shuffleUsesOneRepeatingShuffledQueue() {
        PlaybackModeMapper.Configuration value = PlaybackModeMapper.from("shuffle");
        assertEquals(Player.REPEAT_MODE_ALL, value.repeatMode);
        assertTrue(value.shuffleEnabled);
    }
}
```

- [ ] **Step 3: Run the test and verify RED**

Run:

```powershell
cd android
./gradlew.bat testDebugUnitTest --tests cn.jiujiu.personalplayer.PlaybackModeMapperTest
```

Expected: compilation fails because `PlaybackModeMapper` does not exist.

- [ ] **Step 4: Implement the mapper**

```java
package cn.jiujiu.personalplayer;

import androidx.media3.common.Player;

final class PlaybackModeMapper {
    static final class Configuration {
        final int repeatMode;
        final boolean shuffleEnabled;

        Configuration(int repeatMode, boolean shuffleEnabled) {
            this.repeatMode = repeatMode;
            this.shuffleEnabled = shuffleEnabled;
        }
    }

    static Configuration from(String mode) {
        if ("repeat-one".equals(mode)) return new Configuration(Player.REPEAT_MODE_ONE, false);
        if ("repeat-all".equals(mode)) return new Configuration(Player.REPEAT_MODE_ALL, false);
        if ("shuffle".equals(mode)) return new Configuration(Player.REPEAT_MODE_ALL, true);
        return new Configuration(Player.REPEAT_MODE_OFF, false);
    }

    private PlaybackModeMapper() {}
}
```

- [ ] **Step 5: Run the mapper test and verify GREEN**

Expected: four tests pass.

- [ ] **Step 6: Commit**

```powershell
git add android/app/build.gradle android/app/src/main/java/cn/jiujiu/personalplayer/PlaybackModeMapper.java android/app/src/test/java/cn/jiujiu/personalplayer/PlaybackModeMapperTest.java
git commit -m "test: define native playback modes"
```

### Task 2: Move ExoPlayer and MediaSession into a service

**Files:**
- Create: `android/app/src/main/java/cn/jiujiu/personalplayer/PlaybackService.java`
- Modify: `android/app/src/main/AndroidManifest.xml`
- Remove: `android/app/src/main/java/cn/jiujiu/personalplayer/PlaybackForegroundService.java`

- [ ] **Step 1: Create the MediaSessionService**

Implement this lifecycle and keep playback alive when the task is dismissed while playing:

```java
public final class PlaybackService extends MediaSessionService {
    private ExoPlayer player;
    private MediaSession mediaSession;

    @Override public void onCreate() {
        super.onCreate();
        AudioAttributes attributes = new AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build();
        player = new ExoPlayer.Builder(this).build();
        player.setAudioAttributes(attributes, true);
        player.setHandleAudioBecomingNoisy(true);
        mediaSession = new MediaSession.Builder(this, player).build();
    }

    @Override public MediaSession onGetSession(MediaSession.ControllerInfo info) {
        return mediaSession;
    }

    @Override public void onDestroy() {
        if (mediaSession != null) mediaSession.release();
        if (player != null) player.release();
        mediaSession = null;
        player = null;
        super.onDestroy();
    }
}
```

- [ ] **Step 2: Register the service**

Replace the old service entry with:

```xml
<service
    android:name=".PlaybackService"
    android:exported="true"
    android:foregroundServiceType="mediaPlayback">
    <intent-filter>
        <action android:name="androidx.media3.session.MediaSessionService" />
    </intent-filter>
</service>
```

- [ ] **Step 3: Remove the notification-only service**

Delete `PlaybackForegroundService.java` after the manifest no longer references it. Media3 now owns the foreground media notification.

- [ ] **Step 4: Compile Android**

Run `cd android; ./gradlew.bat compileDebugJavaWithJavac`.

Expected: compilation passes and the manifest merger contains `PlaybackService`.

- [ ] **Step 5: Commit**

```powershell
git add android/app/src/main/AndroidManifest.xml android/app/src/main/java/cn/jiujiu/personalplayer/PlaybackService.java android/app/src/main/java/cn/jiujiu/personalplayer/PlaybackForegroundService.java
git commit -m "feat: host playback in MediaSessionService"
```

### Task 3: Replace the plugin player with a MediaController bridge

**Files:**
- Replace: `android/app/src/main/java/cn/jiujiu/personalplayer/NativeAudioPlayerPlugin.java`

- [ ] **Step 1: Build and own one controller connection**

Use a `SessionToken` for `PlaybackService` and `MediaController.Builder(...).buildAsync()`. Create the future in `load()`/first use, attach one `Player.Listener`, and release only the controller connection in `handleOnDestroy()`.

Required helper signatures:

```java
private ListenableFuture<MediaController> controllerFuture;
private MediaController controller;
private Handler progressHandler;
private final Runnable progressTicker;

private void withController(PluginCall call, ControllerAction action);
private List<MediaItem> mediaItemsFrom(JSArray queue);
private void applyPlaybackMode(MediaController controller, String mode);
private void emitState(String eventName, MediaController controller);
private JSObject stateFrom(MediaController controller);
```

- [ ] **Step 2: Map queue metadata into MediaItems**

Each queue item must use `songId` as `mediaId`, `uri` as the local URI, `title` as media title, and a `Bundle` containing `playlistId`, `songIndex`, and `playlist`:

```java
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
```

- [ ] **Step 3: Preserve the playing song when selected playlists change**

When `setQueue` excludes the currently playing item, prepend the current `MediaItem`, preserve `currentPosition` and `playWhenReady`, and let the selected queue follow it. This keeps the current song playing while making the next transition enter the newly selected playback range.

- [ ] **Step 4: Implement the existing plugin methods**

`load` sets media items, seeks to `queueIndex`, prepares, and resolves duration. `play`, `pause`, `next`, `previous`, `seek`, `setVolume`, and `getState` directly delegate to the controller. `setQueue` updates queue and mode without losing current playback. `release` and `handleOnDestroy` release `MediaController` only and never send `stop()`.

- [ ] **Step 5: Emit authoritative events**

The listener emits:

- `trackChanged` from `onMediaItemTransition`.
- `play`/`pause` from `onIsPlayingChanged`.
- `ended` only when `STATE_ENDED` and no automatic transition follows.
- `progress` every 500 ms while the controller is connected.
- `error` from `onPlayerError`, with the current track identity and a short native message.

- [ ] **Step 6: Compile and run native unit tests**

Run `cd android; ./gradlew.bat testDebugUnitTest compileDebugJavaWithJavac`.

Expected: mapper tests pass and the plugin compiles against Media3 1.10.1.

- [ ] **Step 7: Commit**

```powershell
git add android/app/src/main/java/cn/jiujiu/personalplayer/NativeAudioPlayerPlugin.java
git commit -m "feat: control playback through Media3"
```

### Task 4: Make React hydrate from native playback before loading

**Files:**
- Modify: `src/lib/nativeBridge.ts`
- Modify: `src/hooks/useMusicPlayer.ts`
- Modify: `src/hooks/useMusicPlayer.test.tsx`

- [ ] **Step 1: Write failing hook tests**

Add tests that assert:

```ts
it('does not reload a saved song before native session hydration', async () => {
  nativePlayer.getState.mockResolvedValue({
    songId: 'android-song-2', playlistId: 'playlist-1', songIndex: 1,
    currentTime: 42, duration: 180, isPlaying: true, ended: false,
  });
  renderHook(() => useMusicPlayer());
  await waitFor(() => expect(result.current.currentSong?.id).toBe('android-song-2'));
  expect(nativePlayer.load).not.toHaveBeenCalled();
  expect(result.current.isPlaying).toBe(true);
});

it('uses native trackChanged without asking React to advance again', async () => {
  emitNative('trackChanged', {
    songId: 'android-song-2', playlistId: 'playlist-1', songIndex: 1,
    currentTime: 0, duration: 180, isPlaying: true,
  });
  await waitFor(() => expect(result.current.currentSong?.id).toBe('android-song-2'));
  expect(nativePlayer.load).not.toHaveBeenCalledTimes(2);
});
```

- [ ] **Step 2: Run tests and verify RED**

Run `npm test -- --run src/hooks/useMusicPlayer.test.tsx`.

Expected: hydration test fails because the current effect calls `load` before `getState` resolves.

- [ ] **Step 3: Extend the native bridge contract**

Add `next()` and `previous()` to `NativeAudioPlayerPlugin`. Extend `NativeAudioPlayerEvent` with `progress` and `error`, and add an optional `message` to the event payload.

- [ ] **Step 4: Gate native loading behind hydration**

Add `nativeSessionHydrated` state. On mount, call `getState()` once; if a service song exists, call `syncNativeTrackState`, otherwise allow the restored song to load. The current-song effect returns early for native songs until hydration completes.

- [ ] **Step 5: Remove duplicate native advancement**

For native songs, remove the one-second `getState` loop and do not call `advanceAfterTrackEnd` from native `ended`. Register `progress`, `trackChanged`, and `error` listeners and update state from their payloads. Route application next/previous buttons to the native controller when the current song is native. Keep browser `audio.ended` and browser next/previous behavior unchanged.

- [ ] **Step 6: Run hook and full web tests**

Run:

```powershell
npm test -- --run src/hooks/useMusicPlayer.test.tsx
npm test -- --run
```

Expected: all hook tests and all 59+ project tests pass.

- [ ] **Step 7: Commit**

```powershell
git add src/lib/nativeBridge.ts src/hooks/useMusicPlayer.ts src/hooks/useMusicPlayer.test.tsx
git commit -m "fix: make native service playback authoritative"
```

### Task 5: Replace placeholder Android tests and build the APK

**Files:**
- Remove: `android/app/src/test/java/com/getcapacitor/myapp/ExampleUnitTest.java`
- Modify: `android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java`
- Modify: `android/app/build.gradle`
- Modify: `package.json`

- [ ] **Step 1: Replace placeholder Android tests**

Remove the `2 + 2` JVM example because `PlaybackModeMapperTest` replaces it. Rename the instrumentation test package to `cn.jiujiu.personalplayer`, assert `cn.jiujiu.personalplayer`, and assert the package manager resolves `PlaybackService`.

- [ ] **Step 2: Increment the app version**

Set `versionCode 25`, `versionName "1.0.24"`, and update `android:copy-apk` to write `jiujiu-personal-player-v1.0.24-debug.apk`.

- [ ] **Step 3: Build the APK**

Run `npm run android:apk`.

Expected: Gradle `assembleDebug` succeeds and both generic and versioned APKs are copied to `C:\AI\Android`.

- [ ] **Step 4: Verify APK identity and signature**

Run `apksigner verify --verbose`, `aapt dump badging`, and `zipalign -c -p 4` against the versioned APK.

Expected: v2 signature true, package `cn.jiujiu.personalplayer`, versionCode 25, versionName 1.0.24, alignment success.

- [ ] **Step 5: Commit**

```powershell
git add android/app/src/androidTest android/app/build.gradle package.json
git commit -m "build: prepare Android 1.0.24"
```

### Task 6: Document and verify the migration

**Files:**
- Modify: `README.md`
- Modify: `docs/release-and-distribution.md`
- Modify: `docs/tech-log/tech-log.md`

- [ ] **Step 1: Update user and release documentation**

Record the v1.0.24 APK path, Media3 service ownership, exact background-playback boundary, and true release-signing status. Remove stale v1.0.9 paths.

- [ ] **Step 2: Append the dated technical log**

Record the root cause, Media3 architecture, controller lifecycle rule (`release` must not stop playback), queue authority, commands, test results, APK metadata, and remaining true-device risks.

- [ ] **Step 3: Run final verification**

```powershell
npm run check:encoding
npm test -- --run
npm run build
cd android
./gradlew.bat testDebugUnitTest
```

Expected: encoding, all web tests, production build, and native JVM tests pass.

- [ ] **Step 4: Commit documentation**

```powershell
git add README.md docs/release-and-distribution.md docs/tech-log/tech-log.md
git commit -m "docs: record Media3 playback migration"
```

## Manual Device Acceptance

The implementation is code-complete only after automated checks pass. It is product-complete after installing v1.0.24 on a phone and confirming lock-screen controls, three-track background continuation, cross-playlist continuation, shuffle behavior, audio focus, and one consistent notification. If no Android device is connected during implementation, report these checks as pending rather than claiming them.
