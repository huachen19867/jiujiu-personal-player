import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NativeAudioPlayerEventPayload } from '../lib/nativeBridge';
import type { Song } from '../types/music';
import { useMusicPlayer } from './useMusicPlayer';

type AudioListener = (event: Event) => void;

class FakeAudio {
  src = '';
  currentTime = 0;
  duration = 240;
  volume = 1;
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  listeners = new Map<string, Set<AudioListener>>();

  addEventListener(type: string, listener: AudioListener) {
    const listeners = this.listeners.get(type) ?? new Set<AudioListener>();
    listeners.add(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: AudioListener) {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string) {
    this.listeners.get(type)?.forEach((listener) => listener(new Event(type)));
  }
}

const audioInstances: FakeAudio[] = [];

function makeSong(id: string, name = id): Song {
  const file = new File(['audio'], `${name}.mp3`, { type: 'audio/mpeg' });
  return {
    id,
    name,
    type: 'audio/mpeg',
    size: file.size,
    url: `blob:${id}`,
    file,
  };
}

function makeNativeSong(id: string, name = id): Song {
  return {
    id,
    name,
    type: 'audio/mpeg',
    size: 1024,
    url: `content://media/audio/${id}`,
    nativeUri: `content://media/audio/${id}`,
    source: 'android-native',
  };
}

describe('useMusicPlayer', () => {
  beforeEach(() => {
    audioInstances.length = 0;
    vi.stubGlobal(
      'Audio',
      class extends FakeAudio {
        constructor() {
          super();
          audioInstances.push(this);
        }
      },
    );
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: undefined,
    });
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('selects the first track when songs are added', () => {
    const { result } = renderHook(() => useMusicPlayer());
    const songs = [makeSong('one'), makeSong('two')];

    act(() => result.current.addSongs(songs));

    expect(result.current.songs).toHaveLength(2);
    expect(result.current.currentSong?.id).toBe('one');
    expect(audioInstances[0].src).toBe('blob:one');
  });

  it('keeps saved playlist metadata on initial mount before files are reauthorized', () => {
    localStorage.setItem(
      'jiujiu-personal-player-library-v1',
      JSON.stringify({
        songs: [{ id: 'stored', name: 'Stored Track', type: 'audio/mpeg', size: 123 }],
        currentSongId: 'stored',
        playbackMode: 'shuffle',
        volume: 0.4,
      }),
    );

    const { result } = renderHook(() => useMusicPlayer());

    expect(result.current.songs).toEqual([]);
    expect(result.current.rememberedSongCount).toBe(1);
    expect(localStorage.getItem('jiujiu-personal-player-library-v1')).toContain('Stored Track');
  });

  it('restores saved Android native songs with persisted content URIs', () => {
    localStorage.setItem(
      'jiujiu-personal-player-library-v1',
      JSON.stringify({
        songs: [
          {
            id: 'native-stored',
            name: 'Stored Native Track',
            type: 'audio/mpeg',
            size: 123,
            source: 'android-native',
            nativeUri: 'content://media/audio/native-stored',
          },
        ],
        currentSongId: 'native-stored',
        playbackMode: 'shuffle',
        volume: 0.6,
      }),
    );

    const { result } = renderHook(() => useMusicPlayer());

    expect(result.current.songs).toHaveLength(1);
    expect(result.current.songs[0]).toMatchObject({
      id: 'native-stored',
      name: 'Stored Native Track',
      url: 'content://media/audio/native-stored',
      nativeUri: 'content://media/audio/native-stored',
      source: 'android-native',
    });
    expect(result.current.currentSong?.id).toBe('native-stored');
    expect(result.current.rememberedSongCount).toBe(0);
    expect(result.current.playbackMode).toBe('shuffle');
    expect(result.current.volume).toBe(0.6);
  });

  it('restores the selected playback playlists and playback mode after restart', () => {
    localStorage.setItem(
      'jiujiu-personal-player-library-v1',
      JSON.stringify({
        playlists: [
          {
            id: 'playlist-1',
            name: '歌单一',
            songs: [
              {
                id: 'native-one',
                name: 'Native One',
                type: 'audio/mpeg',
                size: 123,
                source: 'android-native',
                nativeUri: 'content://media/audio/native-one',
              },
            ],
          },
          {
            id: 'playlist-2',
            name: '歌单二',
            songs: [
              {
                id: 'native-two',
                name: 'Native Two',
                type: 'audio/mpeg',
                size: 456,
                source: 'android-native',
                nativeUri: 'content://media/audio/native-two',
              },
            ],
          },
        ],
        activePlaylistId: 'playlist-2',
        currentSongId: 'native-two',
        selectedPlaybackPlaylistIds: ['playlist-1', 'playlist-2'],
        playbackMode: 'shuffle',
        volume: 0.6,
      }),
    );

    const { result } = renderHook(() => useMusicPlayer());

    expect(result.current.activePlaylistId).toBe('playlist-2');
    expect(result.current.currentSong?.id).toBe('native-two');
    expect(result.current.selectedPlaybackPlaylistIds).toEqual(['playlist-1', 'playlist-2']);
    expect(result.current.playbackMode).toBe('shuffle');
  });

  it('toggles play and pause through the audio element', async () => {
    const { result } = renderHook(() => useMusicPlayer());
    act(() => result.current.addSongs([makeSong('one')]));

    await act(async () => {
      await result.current.togglePlay();
    });
    expect(audioInstances[0].play).toHaveBeenCalledTimes(1);
    expect(result.current.isPlaying).toBe(true);

    audioInstances[0].pause.mockClear();
    act(() => result.current.togglePlay());
    expect(audioInstances[0].pause).toHaveBeenCalledTimes(1);
    expect(result.current.isPlaying).toBe(false);
  });

  it('plays a playlist song when selected from a paused state', async () => {
    const { result } = renderHook(() => useMusicPlayer());
    act(() => result.current.addSongs([makeSong('one'), makeSong('two')]));

    await act(async () => {
      result.current.playSong('two');
      await Promise.resolve();
    });

    expect(result.current.currentSong?.id).toBe('two');
    expect(audioInstances[0].play).toHaveBeenCalledTimes(1);
    expect(result.current.isPlaying).toBe(true);
  });

  it('yields to radio during browser startup, preserves position and reclaims focus on selection', async () => {
    const stopRadio = vi.fn();
    const { result } = renderHook(() => useMusicPlayer(stopRadio));
    const audio = audioInstances[0];
    act(() => result.current.addSongs([makeSong('one'), makeSong('two')]));
    act(() => result.current.next());
    expect(stopRadio).not.toHaveBeenCalled();

    let finish!: () => void;
    audio.play.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    act(() => {
      result.current.seek(42);
      void result.current.play();
      result.current.pause();
    });
    expect(stopRadio).toHaveBeenCalledBefore(audio.play);
    await act(async () => finish());
    act(() => audio.dispatch('ended'));
    expect(result.current.isPlaying).toBe(false);
    expect(result.current.currentTime).toBe(42);
    expect(result.current.currentSong?.id).toBe('two');
    expect(stopRadio).toHaveBeenCalledTimes(1);

    await act(async () => { result.current.playSong('one'); });
    expect(stopRadio).toHaveBeenCalledTimes(2);
    expect(result.current.isPlaying).toBe(true);
  });

  it.each(['startup', 'load', 'play'])('cancels local Android %s when radio takes over', async (phase) => {
    let ready!: () => void;
    let loaded!: () => void;
    let started!: () => void;
    const player = {
      getState: () => new Promise((resolve) => {
        ready = () => resolve({ currentTime: 0, duration: 0, isPlaying: phase === 'startup' });
      }),
      load: vi.fn(() => new Promise((resolve) => { loaded = () => resolve({ duration: 199 }); })),
      play: vi.fn(() => new Promise<void>((resolve) => { started = resolve; })),
      pause: vi.fn().mockResolvedValue(undefined),
      setVolume: vi.fn(),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: { Plugins: { NativeAudioPlayer: player } },
    });
    const stopRadio = vi.fn();
    const { result } = renderHook(() => useMusicPlayer(stopRadio));
    act(() => result.current.addSongs([makeNativeSong('first')]));
    if (phase !== 'startup') await act(async () => ready());
    expect(stopRadio).not.toHaveBeenCalled();
    await act(async () => result.current.play());
    expect(stopRadio).toHaveBeenCalledTimes(1);
    if (phase === 'play') await act(async () => loaded());
    await act(async () => result.current.pause());
    expect(player.pause).toHaveBeenCalled();
    if (phase === 'startup') await act(async () => ready());
    if (phase === 'play') await act(async () => started());
    else await act(async () => loaded());
    expect(player.play).toHaveBeenCalledTimes(phase === 'play' ? 1 : 0);
    expect(stopRadio).toHaveBeenCalledTimes(1);
    expect(result.current.isPlaying).toBe(false);
    expect(result.current.errorMessage).toBeNull();
  });

  it('honors an Android notification play after pause but ignores earlier progress', async () => {
    const listeners = new Map<string, (event?: NativeAudioPlayerEventPayload) => void>();
    const player = {
      getState: vi.fn().mockResolvedValue({ currentTime: 0, duration: 0, isPlaying: false }),
      load: vi.fn().mockResolvedValue({ duration: 199 }),
      pause: vi.fn().mockResolvedValue(undefined),
      setVolume: vi.fn(),
      addListener: vi.fn((event: string, listener: (event?: NativeAudioPlayerEventPayload) => void) => {
        listeners.set(event, listener);
        return { remove: vi.fn() };
      }),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: { Plugins: { NativeAudioPlayer: player } },
    });
    const stopRadio = vi.fn();
    const { result } = renderHook(() => useMusicPlayer(stopRadio));
    await act(async () => result.current.addSongs([makeNativeSong('first')]));
    await act(async () => {
      result.current.pause();
      listeners.get('play')?.();
      listeners.get('progress')?.({ songId: 'first', currentTime: 16, isPlaying: true });
    });
    expect(result.current.isPlaying).toBe(false);
    expect(stopRadio).not.toHaveBeenCalled();
    act(() => listeners.get('play')?.());
    expect(stopRadio).toHaveBeenCalledTimes(1);
    expect(result.current.isPlaying).toBe(true);
  });

  it.each(['startup', 'load'])('queues the first play during Android %s', async (phase) => {
    let ready!: () => void;
    let loaded!: () => void;
    const player = {
      getState: () => new Promise((resolve) => {
        ready = () => resolve({ currentTime: 0, duration: 0, isPlaying: false });
      }),
      load: vi.fn(() => new Promise((resolve) => {
        loaded = () => resolve({ duration: 199 });
      })),
      play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
      setVolume: vi.fn(),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: { Plugins: { NativeAudioPlayer: player } },
    });
    const { result } = renderHook(() => useMusicPlayer());
    act(() => result.current.addSongs([makeNativeSong('first')]));
    if (phase === 'load') await act(async () => ready());
    await act(async () => { await result.current.togglePlay(); });
    if (phase === 'startup') await act(async () => ready());
    expect(player.load).toHaveBeenCalledTimes(1);
    expect(player.play).not.toHaveBeenCalled();
    await act(async () => loaded());
    expect(player.play).toHaveBeenCalledTimes(1);
    expect(result.current.isPlaying).toBe(true);
    expect(result.current.errorMessage).toBeNull();
  });

  it('uses the native audio player for Android content URI songs', async () => {
    const nativePlayer = {
      load: vi.fn().mockResolvedValue({ duration: 199 }),
      play: vi.fn().mockResolvedValue({}),
      pause: vi.fn().mockResolvedValue({}),
      seek: vi.fn().mockResolvedValue({}),
      setVolume: vi.fn().mockResolvedValue({}),
      getState: vi.fn().mockResolvedValue({ currentTime: 0, duration: 199, isPlaying: false, ended: false }),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: {
        Plugins: {
          NativeAudioPlayer: nativePlayer,
        },
      },
    });
    const nativeSong: Song = {
      id: 'native-one',
      name: 'Native One',
      type: 'audio/mpeg',
      size: 1024,
      url: 'content://media/audio/1',
      nativeUri: 'content://media/audio/1',
      source: 'android-native',
    };
    const { result } = renderHook(() => useMusicPlayer());

    act(() => result.current.addSongs([nativeSong]));
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      await result.current.togglePlay();
    });

    expect(nativePlayer.load).toHaveBeenCalledWith(
      expect.objectContaining({
        uri: 'content://media/audio/1',
        volume: 0.85,
        title: 'Native One',
        mimeType: 'audio/mpeg',
        queue: [
          expect.objectContaining({
            songId: 'native-one',
            mimeType: 'audio/mpeg',
          }),
        ],
      }),
    );
    expect(nativePlayer.play).toHaveBeenCalled();
    expect(audioInstances[0].play).not.toHaveBeenCalled();
    expect(result.current.duration).toBe(199);
    expect(result.current.isPlaying).toBe(true);
  });

  it('hydrates native playback before loading the saved song after the app resumes', async () => {
    const nativePlayer = {
      load: vi.fn().mockResolvedValue({ duration: 199 }),
      play: vi.fn().mockResolvedValue({}),
      pause: vi.fn().mockResolvedValue({}),
      seek: vi.fn().mockResolvedValue({}),
      setVolume: vi.fn().mockResolvedValue({}),
      getState: vi.fn().mockResolvedValue({
        currentTime: 37,
        duration: 199,
        isPlaying: true,
        ended: false,
        songId: 'native-one',
        playlistId: 'playlist-1',
        songIndex: 0,
      }),
      addListener: vi.fn(() => Promise.resolve({ remove: vi.fn() })),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: {
        Plugins: {
          NativeAudioPlayer: nativePlayer,
        },
      },
    });
    localStorage.setItem(
      'jiujiu-personal-player-library-v1',
      JSON.stringify({
        playlists: [
          {
            id: 'playlist-1',
            name: 'Playlist One',
            songs: [
              {
                id: 'native-one',
                name: 'Native One',
                type: 'audio/mpeg',
                size: 1024,
                source: 'android-native',
                nativeUri: 'content://media/audio/native-one',
              },
            ],
          },
        ],
        activePlaylistId: 'playlist-1',
        currentSongId: 'native-one',
        selectedPlaybackPlaylistIds: ['playlist-1'],
        playbackMode: 'sequence',
        volume: 0.85,
      }),
    );
    const { result } = renderHook(() => useMusicPlayer());

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(nativePlayer.getState).toHaveBeenCalled();
    expect(result.current.currentSong?.id).toBe('native-one');
    expect(result.current.currentTime).toBe(37);
    expect(result.current.duration).toBe(199);
    expect(result.current.isPlaying).toBe(true);
    expect(nativePlayer.load).not.toHaveBeenCalled();
  });

  it('delegates native next-track navigation to the playback service', async () => {
    const nativeListeners = new Map<string, (event?: NativeAudioPlayerEventPayload) => void>();
    const nativePlayer = {
      load: vi.fn().mockResolvedValue({ duration: 199 }),
      play: vi.fn().mockResolvedValue({}),
      pause: vi.fn().mockResolvedValue({}),
      next: vi.fn().mockResolvedValue({}),
      previous: vi.fn().mockResolvedValue({}),
      seek: vi.fn().mockResolvedValue({}),
      setVolume: vi.fn().mockResolvedValue({}),
      getState: vi.fn().mockResolvedValue({ currentTime: 0, duration: 199, isPlaying: true, ended: false }),
      addListener: vi.fn((eventName: string, listener: (event?: NativeAudioPlayerEventPayload) => void) => {
        nativeListeners.set(eventName, listener);
        return Promise.resolve({ remove: vi.fn() });
      }),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: {
        Plugins: {
          NativeAudioPlayer: nativePlayer,
        },
      },
    });
    const nativeSongs: Song[] = [
      {
        id: 'native-one',
        name: 'Native One',
        type: 'audio/mpeg',
        size: 1024,
        url: 'content://media/audio/1',
        nativeUri: 'content://media/audio/1',
        source: 'android-native',
      },
      {
        id: 'native-two',
        name: 'Native Two',
        type: 'audio/mpeg',
        size: 2048,
        url: 'content://media/audio/2',
        nativeUri: 'content://media/audio/2',
        source: 'android-native',
      },
    ];
    const { result } = renderHook(() => useMusicPlayer());

    act(() => result.current.addSongs(nativeSongs));
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      await result.current.togglePlay();
    });
    nativePlayer.load.mockClear();
    nativePlayer.play.mockClear();

    await act(async () => {
      result.current.next();
      await Promise.resolve();
    });

    expect(nativePlayer.next).toHaveBeenCalledTimes(1);
    expect(result.current.currentSong?.id).toBe('native-one');
    expect(nativePlayer.load).not.toHaveBeenCalled();

    act(() =>
      nativeListeners.get('trackChanged')?.({
        songId: 'native-two',
        playlistId: 'playlist-1',
        songIndex: 1,
        currentTime: 0,
        duration: 201,
        isPlaying: true,
      }),
    );
    expect(result.current.currentSong?.id).toBe('native-two');
    expect(result.current.isPlaying).toBe(true);
  });

  it('explains when the native APE decoder cannot read a track', async () => {
    const nativeListeners = new Map<string, (event?: NativeAudioPlayerEventPayload) => void>();
    const nativePlayer = {
      load: vi.fn().mockResolvedValue({ duration: 199 }),
      play: vi.fn().mockResolvedValue({}),
      pause: vi.fn().mockResolvedValue({}),
      seek: vi.fn().mockResolvedValue({}),
      setVolume: vi.fn().mockResolvedValue({}),
      getState: vi.fn().mockResolvedValue({ currentTime: 0, duration: 199, isPlaying: false, ended: false }),
      addListener: vi.fn((eventName: string, listener: (event?: NativeAudioPlayerEventPayload) => void) => {
        nativeListeners.set(eventName, listener);
        return Promise.resolve({ remove: vi.fn() });
      }),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: { Plugins: { NativeAudioPlayer: nativePlayer } },
    });
    const { result } = renderHook(() => useMusicPlayer());

    act(() => result.current.addSongs([{ ...makeNativeSong('ape-track'), type: 'audio/ape' }]));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    act(() =>
      nativeListeners.get('error')?.({
        errorCode: 'ape-decode-failed',
        message: 'Decoder failed',
      }),
    );

    expect(result.current.errorMessage).toBe('此 APE 文件无法解码或已损坏。');
  });

  it('uses native progress events instead of polling the playback service', async () => {
    vi.useFakeTimers();
    const nativeListeners = new Map<string, (event?: NativeAudioPlayerEventPayload) => void>();
    const nativePlayer = {
      load: vi.fn().mockResolvedValue({ duration: 199 }),
      play: vi.fn().mockResolvedValue({}),
      pause: vi.fn().mockResolvedValue({}),
      seek: vi.fn().mockResolvedValue({}),
      setVolume: vi.fn().mockResolvedValue({}),
      getState: vi.fn().mockResolvedValue({ currentTime: 0, duration: 199, isPlaying: false, ended: false }),
      addListener: vi.fn((eventName: string, listener: (event?: NativeAudioPlayerEventPayload) => void) => {
        nativeListeners.set(eventName, listener);
        return Promise.resolve({ remove: vi.fn() });
      }),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: { Plugins: { NativeAudioPlayer: nativePlayer } },
    });
    const { result } = renderHook(() => useMusicPlayer());

    act(() => result.current.addSongs([makeNativeSong('native-one')]));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    nativePlayer.getState.mockClear();

    await act(async () => {
      vi.advanceTimersByTime(3_000);
    });
    expect(nativePlayer.getState).not.toHaveBeenCalled();

    act(() =>
      nativeListeners.get('progress')?.({
        songId: 'native-one',
        playlistId: 'playlist-1',
        songIndex: 0,
        currentTime: 23,
        duration: 199,
        isPlaying: true,
      }),
    );
    expect(result.current.currentTime).toBe(23);
    expect(result.current.isPlaying).toBe(true);
    vi.useRealTimers();
  });

  it('does not release the native playback service when the React tree unmounts', async () => {
    const nativePlayer = {
      load: vi.fn().mockResolvedValue({ duration: 199 }),
      play: vi.fn().mockResolvedValue({}),
      pause: vi.fn().mockResolvedValue({}),
      seek: vi.fn().mockResolvedValue({}),
      setVolume: vi.fn().mockResolvedValue({}),
      getState: vi.fn().mockResolvedValue({ currentTime: 0, duration: 0, isPlaying: false, ended: false }),
      addListener: vi.fn(() => Promise.resolve({ remove: vi.fn() })),
      release: vi.fn().mockResolvedValue({}),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: { Plugins: { NativeAudioPlayer: nativePlayer } },
    });
    const { unmount } = renderHook(() => useMusicPlayer());

    await act(async () => {
      await Promise.resolve();
    });
    unmount();

    expect(nativePlayer.release).not.toHaveBeenCalled();
  });

  it('syncs the native playback queue when playback range changes', async () => {
    const nativePlayer = {
      load: vi.fn().mockResolvedValue({ duration: 199 }),
      play: vi.fn().mockResolvedValue({}),
      pause: vi.fn().mockResolvedValue({}),
      seek: vi.fn().mockResolvedValue({}),
      setVolume: vi.fn().mockResolvedValue({}),
      setQueue: vi.fn().mockResolvedValue({}),
      getState: vi.fn().mockResolvedValue({ currentTime: 0, duration: 199, isPlaying: true, ended: false }),
      addListener: vi.fn(() => Promise.resolve({ remove: vi.fn() })),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: {
        Plugins: {
          NativeAudioPlayer: nativePlayer,
        },
      },
    });
    const { result } = renderHook(() => useMusicPlayer());

    act(() => result.current.addSongs([makeNativeSong('one')]));
    act(() => result.current.selectPlaylist('playlist-2'));
    act(() => result.current.addSongs([makeNativeSong('two')]));
    await act(async () => {
      await result.current.togglePlay();
      await Promise.resolve();
    });
    nativePlayer.setQueue.mockClear();

    act(() => result.current.togglePlaybackPlaylist('playlist-2'));
    act(() => result.current.togglePlaybackPlaylist('playlist-1'));
    await act(async () => {
      await Promise.resolve();
    });

    expect(nativePlayer.setQueue).toHaveBeenLastCalledWith(
      expect.objectContaining({
        queueIndex: 0,
        playbackMode: 'sequence',
        queue: [
          expect.objectContaining({
            songId: 'two',
            playlistId: 'playlist-2',
            songIndex: 0,
            uri: 'content://media/audio/two',
          }),
        ],
      }),
    );
  });

  it('syncs UI when the native player changes tracks from media controls', async () => {
    const nativeListeners = new Map<string, (event?: unknown) => void>();
    const nativePlayer = {
      load: vi.fn().mockResolvedValue({ duration: 199 }),
      play: vi.fn().mockResolvedValue({}),
      pause: vi.fn().mockResolvedValue({}),
      seek: vi.fn().mockResolvedValue({}),
      setVolume: vi.fn().mockResolvedValue({}),
      setQueue: vi.fn().mockResolvedValue({}),
      getState: vi.fn().mockResolvedValue({ currentTime: 0, duration: 199, isPlaying: true, ended: false }),
      addListener: vi.fn((eventName: string, listener: (event?: unknown) => void) => {
        nativeListeners.set(eventName, listener);
        return Promise.resolve({ remove: vi.fn() });
      }),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: {
        Plugins: {
          NativeAudioPlayer: nativePlayer,
        },
      },
    });
    const { result } = renderHook(() => useMusicPlayer());

    act(() => result.current.addSongs([makeNativeSong('one')]));
    act(() => result.current.selectPlaylist('playlist-2'));
    act(() => result.current.addSongs([makeNativeSong('two')]));
    await act(async () => {
      await result.current.togglePlay();
      await Promise.resolve();
    });
    nativePlayer.load.mockClear();
    nativePlayer.getState.mockResolvedValue({
      currentTime: 4,
      duration: 123,
      isPlaying: true,
      ended: false,
      songId: 'one',
      playlistId: 'playlist-1',
      songIndex: 0,
    });

    act(() =>
      nativeListeners.get('trackChanged')?.({
        songId: 'one',
        playlistId: 'playlist-1',
        songIndex: 0,
        currentTime: 4,
        duration: 123,
        isPlaying: true,
      }),
    );
    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.currentPlaylistId).toBe('playlist-1');
    expect(result.current.currentSong?.id).toBe('one');
    expect(result.current.currentTime).toBe(4);
    expect(result.current.duration).toBe(123);
    expect(result.current.isPlaying).toBe(true);
    expect(nativePlayer.load).not.toHaveBeenCalled();
  });

  it('moves next and previous according to repeat-all rules', () => {
    const { result } = renderHook(() => useMusicPlayer());
    act(() => {
      result.current.addSongs([makeSong('one'), makeSong('two')]);
      result.current.setPlaybackMode('repeat-all');
    });

    act(() => result.current.next());
    expect(result.current.currentSong?.id).toBe('two');

    act(() => result.current.next());
    expect(result.current.currentSong?.id).toBe('one');

    act(() => result.current.previous());
    expect(result.current.currentSong?.id).toBe('two');
  });

  it('starts playback from a selected playback playlist while the viewed playlist is empty', async () => {
    const { result } = renderHook(() => useMusicPlayer());

    act(() => result.current.addSongs([makeSong('one')]));
    act(() => result.current.selectPlaylist('playlist-2'));

    await act(async () => {
      await result.current.togglePlay();
    });

    expect(result.current.activePlaylistId).toBe('playlist-2');
    expect(result.current.currentPlaylistId).toBe('playlist-1');
    expect(result.current.currentSong?.id).toBe('one');
    expect(result.current.isPlaying).toBe(true);
    expect(audioInstances[0].play).toHaveBeenCalledTimes(1);
  });

  it('reshuffles the playback queue when entering shuffle mode', () => {
    const { result } = renderHook(() => useMusicPlayer());
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0.9).mockReturnValueOnce(0.2);

    act(() => result.current.addSongs([makeSong('one'), makeSong('two'), makeSong('three')]));
    act(() => result.current.setPlaybackMode('repeat-one'));
    act(() => result.current.cycleMode());

    expect(result.current.playbackMode).toBe('shuffle');
    expect(result.current.currentSong?.id).toBe('three');

    random.mockReturnValueOnce(0.1).mockReturnValueOnce(0.8);
    act(() => result.current.setPlaybackMode('repeat-one'));
    act(() => result.current.cycleMode());

    expect(result.current.playbackMode).toBe('shuffle');
    expect(result.current.currentSong?.id).toBe('one');

    random.mockRestore();
  });

  it('sends a newly shuffled native queue to the playback service', async () => {
    const nativePlayer = {
      load: vi.fn().mockResolvedValue({ duration: 199 }),
      play: vi.fn().mockResolvedValue({}),
      pause: vi.fn().mockResolvedValue({}),
      seek: vi.fn().mockResolvedValue({}),
      setVolume: vi.fn().mockResolvedValue({}),
      setQueue: vi.fn().mockResolvedValue({}),
      getState: vi.fn().mockResolvedValue({ currentTime: 0, duration: 0, isPlaying: false, ended: false }),
      addListener: vi.fn(() => Promise.resolve({ remove: vi.fn() })),
    };
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: { Plugins: { NativeAudioPlayer: nativePlayer } },
    });
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0.9).mockReturnValueOnce(0.2);
    const { result } = renderHook(() => useMusicPlayer());

    act(() =>
      result.current.addSongs([
        makeNativeSong('one'),
        makeNativeSong('two'),
        makeNativeSong('three'),
      ]),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    nativePlayer.setQueue.mockClear();

    act(() => result.current.setPlaybackMode('repeat-one'));
    act(() => result.current.cycleMode());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const latestQueueOptions = nativePlayer.setQueue.mock.lastCall?.[0];
    expect(latestQueueOptions?.playbackMode).toBe('repeat-all');
    expect(latestQueueOptions?.queue.map((item: { songId: string }) => item.songId)).not.toEqual([
      'one',
      'two',
      'three',
    ]);
    expect(new Set(latestQueueOptions?.queue.map((item: { songId: string }) => item.songId))).toEqual(
      new Set(['one', 'two', 'three']),
    );
    random.mockRestore();
  });

  it('continues into another selected playlist after the current playlist is unchecked', async () => {
    const { result } = renderHook(() => useMusicPlayer());

    act(() => result.current.addSongs([makeSong('one')]));
    act(() => result.current.selectPlaylist('playlist-2'));
    act(() => result.current.addSongs([makeSong('two')]));
    await act(async () => {
      await result.current.togglePlay();
    });

    act(() => result.current.togglePlaybackPlaylist('playlist-2'));
    act(() => result.current.togglePlaybackPlaylist('playlist-1'));
    act(() => audioInstances[0].dispatch('ended'));

    expect(result.current.currentPlaylistId).toBe('playlist-2');
    expect(result.current.currentSong?.id).toBe('two');
    expect(result.current.isPlaying).toBe(true);
  });

  it('continues from the end of one selected playlist into the next selected playlist', () => {
    const { result } = renderHook(() => useMusicPlayer());

    act(() => result.current.addSongs([makeSong('one')]));
    act(() => result.current.selectPlaylist('playlist-2'));
    act(() => result.current.addSongs([makeSong('two')]));
    act(() => result.current.togglePlaybackPlaylist('playlist-2'));
    act(() => audioInstances[0].dispatch('ended'));

    expect(result.current.currentPlaylistId).toBe('playlist-2');
    expect(result.current.currentSong?.id).toBe('two');
  });

  it('plays a same-index song from another playlist while the current playlist is excluded from playback range', async () => {
    const { result } = renderHook(() => useMusicPlayer());

    act(() => result.current.addSongs([makeSong('one')]));
    act(() => result.current.selectPlaylist('playlist-2'));
    act(() => result.current.addSongs([makeSong('two')]));
    await act(async () => {
      await result.current.togglePlay();
    });
    act(() => result.current.togglePlaybackPlaylist('playlist-2'));
    act(() => result.current.togglePlaybackPlaylist('playlist-1'));
    act(() => result.current.selectPlaylist('playlist-1'));

    act(() => result.current.playSong('one'));

    expect(result.current.currentPlaylistId).toBe('playlist-1');
    expect(result.current.currentSong?.id).toBe('one');
    expect(result.current.isPlaying).toBe(true);
  });

  it('renames a playlist without losing its songs', () => {
    const { result } = renderHook(() => useMusicPlayer());

    act(() => result.current.addSongs([makeSong('one')]));
    act(() => result.current.renamePlaylist('playlist-1', '古风'));

    expect(result.current.playlistGroups.find((playlist) => playlist.id === 'playlist-1')?.name).toBe('古风');
    expect(result.current.activePlaylistName).toBe('古风');
    expect(result.current.songs.map((song) => song.id)).toEqual(['one']);
  });

  it('selects a neighbor when the current song is removed', () => {
    const { result } = renderHook(() => useMusicPlayer());
    act(() => result.current.addSongs([makeSong('one'), makeSong('two'), makeSong('three')]));
    act(() => result.current.next());

    act(() => result.current.removeSong('two'));

    expect(result.current.songs.map((song) => song.id)).toEqual(['one', 'three']);
    expect(result.current.currentSong?.id).toBe('three');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:two');
  });

  it('removes multiple songs and keeps the next available track selected', () => {
    const { result } = renderHook(() => useMusicPlayer());
    act(() => result.current.addSongs([makeSong('one'), makeSong('two'), makeSong('three'), makeSong('four')]));
    act(() => result.current.next());

    act(() => result.current.removeSongs(['one', 'two']));

    expect(result.current.songs.map((song) => song.id)).toEqual(['three', 'four']);
    expect(result.current.currentSong?.id).toBe('three');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:one');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:two');
  });

  it('clears the playlist and pauses playback', async () => {
    const { result } = renderHook(() => useMusicPlayer());
    act(() => result.current.addSongs([makeSong('one')]));
    await act(async () => {
      await result.current.togglePlay();
    });

    act(() => result.current.clearPlaylist());

    expect(result.current.songs).toEqual([]);
    expect(result.current.currentSong).toBeNull();
    expect(result.current.isPlaying).toBe(false);
    expect(audioInstances[0].pause).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:one');
  });

  it('ignores audio errors when no song is selected', () => {
    const { result } = renderHook(() => useMusicPlayer());

    act(() => audioInstances[0].dispatch('error'));

    expect(result.current.errorMessage).toBeNull();
  });

 it('consumes priority before returning to the displayed queue',async()=>{
 const {result}=renderHook(()=>useMusicPlayer())
 act(()=>result.current.addSongs(['a','b','c'].map(id=>makeSong(id))))
 act(()=>result.current.enqueue('c'))
 expect(result.current.queue.map(e=>e.song.id)).toEqual(['a','c','b'])
 await act(async()=>{await result.current.play()})
 await act(async()=>audioInstances[0].dispatch('ended'))
 expect(result.current.currentSong?.id).toBe('c')
 expect(result.current.upNextIds).toEqual([])
 await act(async()=>result.current.next())
 expect(result.current.currentSong?.id).toBe('b')
 })
 it('keeps the playhead when liking or reading metadata and stops at end',async()=>{
 const {result}=renderHook(()=>useMusicPlayer(undefined,()=>true))
 act(()=>result.current.addSongs([makeSong('a'),makeSong('b')]))
 await act(async()=>{await result.current.play()})
 const a=audioInstances[0];a.currentTime=9
 act(()=>result.current.like(result.current.currentSong!))
 act(()=>result.current.updateTags(result.current.currentSong!.file!,{album:'test'}))
 expect(a.currentTime).toBe(9)
 expect(result.current.currentSong?.liked).toBe(true)
 act(()=>a.dispatch('ended'))
 expect(result.current.isPlaying).toBe(false)
 expect(result.current.currentSong?.id).toBe('a')
 })
});
