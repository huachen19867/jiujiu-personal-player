# APE Playback, Background Mixing and Auto-Read Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let Android users play local APE files, keep music playing when another app starts video audio, and make the automatic-local playlist expose only its real MediaStore scan action.

**Architecture:** Media3 remains the only playback, notification, lock-screen and queue owner. APE tracks are detected in the native bridge and decoded on demand into an app-private WAV cache by a locally built LGPL FFmpegKitNext archive before the Media3 queue is updated. The automatic-local playlist gets a dedicated scan command instead of reusing the manual import menu.

**Tech Stack:** React 19, TypeScript, Vitest, Capacitor Android, Media3 1.10.1, FFmpegKitNext 8.1.0, Android JVM tests.

---

### Task 1: Correct the automatic-local playlist interaction

**Status:** Complete.

**Files:**
- Modify: `src/components/PlaylistSwitcher.tsx`
- Modify: `src/App.tsx`
- Test: `src/App.test.tsx`

- [ ] **Step 1: Write failing UI tests**

Add a test that activates `自动读取本地`, opens its action button and asserts that the control is named `读取本机音乐`, calls `scanAudioFiles`, and exposes no `menuitem` named `选歌曲` or `选文件夹`. Keep a paired test that a normal playlist still exposes both menu items.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- --run src/App.test.tsx -t "automatic local playlist"`

Expected: FAIL because the automatic playlist still opens the shared import menu.

- [ ] **Step 3: Implement one explicit scan callback**

Add `onNativeLibraryScan` to `PlaylistSwitcherProps`. In the auto-local tab render a direct button such as:

```tsx
<button
  className="playlist-tab-action playlist-tab-add"
  type="button"
  aria-label="读取本机音乐"
  onClick={onNativeLibraryScan}
>
  <RefreshCw aria-hidden="true" size={15} />
</button>
```

Split `App.importNativeAudio` into `scanNativeLibrary`, `importNativeFiles`, and `importNativeFolder`, so that only `scanNativeLibrary` calls `picker.scanAudioFiles()` and shows `正在读取本机音乐，请稍等。`.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npm test -- --run src/App.test.tsx -t "automatic local playlist"`

Expected: PASS with scan called once and manual menu absent for the automatic playlist.

### Task 2: Make background mixing an explicit playback-service policy

**Status:** Complete.

**Files:**
- Create: `android/app/src/main/java/cn/jiujiu/personalplayer/PlaybackServicePolicy.java`
- Modify: `android/app/src/main/java/cn/jiujiu/personalplayer/PlaybackService.java`
- Create: `android/app/src/test/java/cn/jiujiu/personalplayer/PlaybackServicePolicyTest.java`

- [ ] **Step 1: Write a failing JVM test**

```java
@Test
public void keepsPlayingWhenAnotherMediaAppRequestsFocus() {
  assertFalse(PlaybackServicePolicy.shouldHandleAudioFocus());
}

@Test
public void stillPausesForUnpluggedHeadphones() {
  assertTrue(PlaybackServicePolicy.shouldHandleBecomingNoisy());
}
```

- [ ] **Step 2: Run the Android unit test and verify RED**

Run from the ASCII worktree with JDK 21 and Android SDK variables set: `gradlew.bat :app:testDebugUnitTest --tests cn.jiujiu.personalplayer.PlaybackServicePolicyTest`

Expected: compile failure because `PlaybackServicePolicy` does not exist.

- [ ] **Step 3: Implement the small policy class and consume it**

```java
public final class PlaybackServicePolicy {
  public static boolean shouldHandleAudioFocus() { return false; }
  public static boolean shouldHandleBecomingNoisy() { return true; }
  private PlaybackServicePolicy() {}
}
```

Use it in `PlaybackService`:

```java
player.setAudioAttributes(audioAttributes, PlaybackServicePolicy.shouldHandleAudioFocus());
player.setHandleAudioBecomingNoisy(PlaybackServicePolicy.shouldHandleBecomingNoisy());
```

- [ ] **Step 4: Run the focused JVM test and verify GREEN**

Run the same Gradle command. Expected: `BUILD SUCCESSFUL`.

### Task 3: Add APE recognition and cache conversion primitives

**Status:** Complete.

**Files:**
- Modify: `src/lib/musicFiles.ts`
- Modify: `android/app/src/main/java/cn/jiujiu/personalplayer/LocalMusicPickerPlugin.java`
- Create: `android/app/src/main/java/cn/jiujiu/personalplayer/ApePlaybackCache.java`
- Create: `android/app/src/test/java/cn/jiujiu/personalplayer/ApePlaybackCacheTest.java`
- Modify: `android/build.gradle`
- Modify: `android/app/build.gradle`
- Modify: `android/app/proguard-rules.pro`
- Create: `docs/third-party/ffmpeg-kit.md`

- [ ] **Step 1: Write failing tests for recognition and cache identity**

Add a TypeScript test proving `createSongsFromFiles` accepts `青花瓷.ape`. Add a JVM test proving `ApePlaybackCache.isApeUri("content://music/青花瓷.ape")` is true, the same URI has the same cache filename, and a different URI has a different filename.

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `npm test -- --run src/lib/musicFiles.test.ts -t ape` and the `ApePlaybackCacheTest` Gradle target.

Expected: APE is rejected and the JVM class is missing.

- [ ] **Step 3: Implement only recognition and deterministic cache names**

Add `ape` to both web/native extension allowlists. Implement cache names as a SHA-256 digest of source URI plus `.wav`, and make cache files live below `context.getCacheDir()/ape-playback`. Do not run FFmpeg in this task.

- [ ] **Step 4: Build and consume the pinned LGPL native archive**

Build the upstream `FFmpegKitNext` `v8.1.0` source with its official `android-r27d` Nix profile, without `--enable-gpl`. Copy its generated `prebuilt/bundle-android-aar-24-maven` directory outside the Git worktree, add that local Maven directory to Gradle repositories, and add `implementation 'com.arthenica:ffmpeg-kit-next:8.1.0'` to the app module. Document the bootstrap command and the LGPL v3 boundary in `docs/third-party/ffmpeg-kit.md`.

- [ ] **Step 5: Verify GREEN and local dependency resolution**

Run the two focused tests and `gradlew.bat :app:dependencies --configuration debugRuntimeClasspath` with the local Maven repository configured. Expected: all tests pass and `ffmpeg-kit-next` resolves from the generated local repository.

### Task 4: Resolve APE sources lazily through Media3's data source

**Status:** Complete.

**Files:**
- Modify: `android/app/src/main/java/cn/jiujiu/personalplayer/ApePlaybackCache.java`
- Modify: `android/app/src/main/java/cn/jiujiu/personalplayer/NativeAudioPlayerPlugin.java`
- Modify: `src/lib/nativeBridge.ts`
- Modify: `src/hooks/useMusicPlayer.ts`
- Test: `android/app/src/test/java/cn/jiujiu/personalplayer/ApePlaybackCacheTest.java`
- Test: `src/hooks/useMusicPlayer.test.tsx`

- [ ] **Step 1: Write failing error-message regression tests**

Add a hook test that receives an Android native error with `errorCode: "ape-decode-failed"` and expects `此 APE 文件无法解码或已损坏。`. Add a JVM test that a failed conversion deletes the partial output file.

- [ ] **Step 2: Run the focused tests and verify RED**

Run the hook test and `ApePlaybackCacheTest`. Expected: the generic playback error is shown and no cleanup behavior exists.

- [x] **Step 3: Add lazy background conversion**

Use `FFmpegKitConfig.getSafParameterForRead(context, sourceUri)` and a single converter executor. For each queue item with an `.ape` URI, reuse an existing non-empty cache file or run:

```text
-y -i <saf-read-parameter> -vn -c:a pcm_s16le <cache-file>.wav
```

Register each APE source URI while building the native queue. When Media3 opens that source, `ApeDecodingDataSource` resolves it on the loader thread to a cached WAV URI. This preserves original song id, playlist id, title and playback index, avoids import-time work, deletes partial WAV output, and emits `ape-decode-failed` when FFmpeg returns failure.

- [ ] **Step 4: Map the native error to a usable message**

Extend `NativeAudioPlayerEventPayload` with `errorCode?: string`; in the hook map the APE code to the explicit APE message and preserve the generic message for other decoders.

- [ ] **Step 5: Run focused tests and verify GREEN**

Run the same TypeScript and JVM targets. Expected: explicit APE messaging and failure cleanup tests pass.

### Task 5: Package, verify and document v1.0.25

**Status:** Complete. Source committed and pushed as `87093a3`; GitHub Release `v1.0.25` contains the verified debug APK.

**Files:**
- Modify: `android/app/build.gradle`
- Modify: `package.json`
- Modify: `README.md`
- Modify: `docs/tech-log/tech-log.md`

- [ ] **Step 1: Bump the Android package version**

Set `versionCode 26`, `versionName "1.0.25"`, and change the copied APK destination to `C:\AI\Android\jiujiu-personal-player-v1.0.25-debug.apk`.

- [ ] **Step 2: Run full verification**

Run `npm run check:encoding`, `npm test -- --run`, `npm run build`, `npm audit --audit-level=moderate`, `gradlew.bat :app:testDebugUnitTest`, and `npm run android:apk`. Then run `apksigner verify --verbose`, `zipalign -c -p 4`, and `aapt dump badging` against the generated APK.

- [ ] **Step 3: Record actual evidence and limits**

Append a dated technical-log entry with the exact APK path, SHA-256, FFmpegKit LGPL v3 boundary, package-size change, and the remaining real-device checks: APE playback, video mixing, and lock-screen continuity.

- [x] **Step 4: Commit and publish the verified implementation**

```bash
git add android src package.json README.md docs
git commit -m "feat: support APE cache playback and background mixing"
```
