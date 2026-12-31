import { useEqualizer } from './useEqualizer';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getNativeAudioPlayer } from '../lib/nativeBridge';
import type {
  NativeAudioPlayerEvent,
  NativeAudioPlayerEventPayload,
  NativeAudioQueueItem,
} from '../lib/nativeBridge';
import { ramp, fadeIn, cancelRamp } from '../lib/fade';
import type { Tags } from '../lib/audioMetadata';
import { arrangeQueue, insertNext, getNextIndex, getPreviousIndex } from '../lib/playbackQueue';
import { isSameSong } from '../lib/songSearch';
import {
  AUTO_LOCAL_PLAYLIST_ID,
  AUTO_LOCAL_PLAYLIST_NAME,
  DEFAULT_PLAYLIST_ID,
  DEFAULT_PLAYLIST_NAME,
  loadLibraryState,
  saveLibraryState,
} from '../lib/storage';
import type { PlaybackMode, PlaylistGroup, Song, StoredPlaylistGroup, StoredSong } from '../types/music';

const MODE_ORDER: PlaybackMode[] = ['sequence', 'repeat-all', 'repeat-one', 'shuffle'];
const PLAYLIST_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

type RestoredLibrary = {
  playlists: PlaylistGroup[];
  activePlaylistId: string;
  currentPlaylistId: string;
  currentIndex: number | null;
  unrestorableSongCount: number;
};

type PlaybackQueueEntry = {
  playlistId: string;
  songIndex: number;
  song: Song;
};

export function useMusicPlayer(onBeforeLocalPlay?: () => void, onEnd?: () => boolean, stopAfter = false) {
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  const [upNextIds, setUpNext] = useState<string[]>([]);
  const [order, setOrder] = useState<string[] | null>(null);
  const [removed, setRemoved] = useState<string[]>([]);
  const savedState = useMemo(() => loadLibraryState(), []);
  const restoredLibrary = useMemo(
    () => restoreLibrary(savedState.playlists, savedState.activePlaylistId, savedState.currentSongId),
    [savedState],
  );
  const restoredSelectedPlaybackPlaylistIds = useMemo(
    () =>
      normalizeRestoredPlaybackPlaylistIds(
        savedState.selectedPlaybackPlaylistIds,
        restoredLibrary.playlists,
        restoredLibrary.currentPlaylistId,
      ),
    [restoredLibrary.currentPlaylistId, restoredLibrary.playlists, savedState.selectedPlaybackPlaylistIds],
  );
  const nativeAudioPlayer = useMemo(() => getNativeAudioPlayer(), []);
  const [audio] = useState(() => new Audio());
  const equalizer = useEqualizer(audio);
  const [playlistGroups, setPlaylistGroups] = useState<PlaylistGroup[]>(restoredLibrary.playlists);
  const [activePlaylistId, setActivePlaylistId] = useState(restoredLibrary.activePlaylistId);
  const [currentPlaylistId, setCurrentPlaylistId] = useState(restoredLibrary.currentPlaylistId);
  const [selectedPlaybackPlaylistIds, setSelectedPlaybackPlaylistIds] = useState<string[]>(
    restoredSelectedPlaybackPlaylistIds,
  );
  const [currentIndex, setCurrentIndex] = useState<number | null>(restoredLibrary.currentIndex);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(savedState.volume);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>(savedState.playbackMode);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nativeHydrated, setNativeHydrated] = useState(!nativeAudioPlayer);
  const playlistGroupsRef = useRef<PlaylistGroup[]>(restoredLibrary.playlists);
  const currentSongsRef = useRef<Song[]>([]);
  const currentSongRef = useRef<Song | null>(null);
  const currentIndexRef = useRef<number | null>(restoredLibrary.currentIndex);
  const currentPlaylistIdRef = useRef(restoredLibrary.currentPlaylistId);
  const selectedPlaybackPlaylistIdsRef = useRef<string[]>(restoredSelectedPlaybackPlaylistIds);
  const playbackModeRef = useRef<PlaybackMode>(savedState.playbackMode);
  const volumeRef = useRef(savedState.volume);
  const playlistChangedInSessionRef = useRef(false);
  const playSelectedSongRef = useRef(false);
  const shuffledPlaybackQueueRef = useRef<PlaybackQueueEntry[] | null>(null);
  const nativePlaybackQueueRef = useRef<PlaybackQueueEntry[]>([]);
  const pendingNativePlay = useRef<string | null>(null);
  const nativeLoading = useRef(false);
  const pendingWebSwitch = useRef(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const nativeLoadedSongIdRef = useRef<string | null>(null);
  const beforePlayRef = useRef(onBeforeLocalPlay);
  const playbackRequest = useRef(0);
  const explicitlyPaused = useRef(false);
  const nativePausePending = useRef<number | null>(null);

  useEffect(() => {
    beforePlayRef.current = onBeforeLocalPlay;
  }, [onBeforeLocalPlay]);

  // Claim audio before a user request can wait for hydration, loading or React effects.
  const requestPlayback = useCallback(() => {
    explicitlyPaused.current = false;
    beforePlayRef.current?.();
    return ++playbackRequest.current;
  }, []);

  const activePlaylist = useMemo(
    () => playlistGroups.find((playlist) => playlist.id === activePlaylistId) ?? playlistGroups[0],
    [activePlaylistId, playlistGroups],
  );
  const currentPlaylist = useMemo(
    () => playlistGroups.find((playlist) => playlist.id === currentPlaylistId) ?? activePlaylist,
    [activePlaylist, currentPlaylistId, playlistGroups],
  );
  const songs = activePlaylist?.songs ?? [];
  const currentSongs = currentPlaylist?.songs ?? [];
  const currentSong = currentIndex === null ? null : (currentSongs[currentIndex] ?? null);
  const totalSongCount = playlistGroups.reduce((sum, playlist) => sum + playlist.songs.length, 0);
  const playbackQueue = useMemo(
    () =>
      createPlaybackQueue(playlistGroups, selectedPlaybackPlaylistIds, currentPlaylist?.id ?? DEFAULT_PLAYLIST_ID),
    [currentPlaylist?.id, playlistGroups, selectedPlaybackPlaylistIds],
  );
  const all = useMemo(
    () => playlistGroups.flatMap((p) => p.songs.map((song, songIndex) => ({ song, songIndex, playlistId: p.id }))),
    [playlistGroups],
  );
  const [shuffle, setShuffle] = useState<PlaybackQueueEntry[]>([]);
  const base = useMemo(() => {
    if (playbackMode !== 'shuffle' || !hasSameQueueSongs(shuffle, playbackQueue)) return playbackQueue;
    const fresh = new Map(playbackQueue.map((entry) => [entry.song.id, entry]));
    return shuffle.map((entry) => fresh.get(entry.song.id)!);
  }, [playbackMode, shuffle, playbackQueue]);
  const queue = useMemo(
    () => arrangeQueue(base, all, currentSong?.id, upNextIds, order, removed),
    [base, all, currentSong?.id, upNextIds, order, removed],
  );
  const hasNext = useRef(false);
  hasNext.current = upNextIds.length > 0;
  const custom = !!order || !!removed.length || !!upNextIds.length;
  const planned = useRef<PlaybackQueueEntry[] | null>(null);
  const resetQueue = () => {
    setOrder(null);
    setRemoved([]);
    setUpNext([]);
  };
  function clearPriority() {
    const priority = new Set(upNextIds);
    const original = base.filter((e) => !removed.includes(e.song.id));
    const ids = queue.filter((e) => !priority.has(e.song.id)).map((e) => e.song.id);
    original.forEach(({ song }, i) => {
      if (priority.has(song.id)) ids.splice(i, 0, song.id);
    });
    setOrder(ids);
    setUpNext([]);
  }
  useEffect(() => {
    resetQueue();
  }, [selectedPlaybackPlaylistIds.join('|'), playbackMode]);
  useEffect(() => {
    if (currentSong && upNextIds.includes(currentSong.id)) {
      setUpNext((ids) => ids.filter((id) => id !== currentSong.id));
    }
  }, [currentSong?.id]);
  function enqueue(id: string) {
    if (id === currentSong?.id) return;
    const ids = queue.map((e) => e.song.id).filter((v) => v !== id);
    if (currentSong && !ids.includes(currentSong.id)) ids.unshift(currentSong.id);
    const at = ids.indexOf(currentSong?.id ?? '') + 1;
    ids.splice(at, 0, id);
    setOrder(ids);
    setUpNext(insertNext(upNextIds, id));
    setRemoved(removed.filter((v) => v !== id));
  }
  function revise(ids: string[]) {
    const keep = new Set(ids);
    setRemoved([...removed, ...queue.filter((e) => !keep.has(e.song.id)).map((e) => e.song.id)]);
    setUpNext(upNextIds.filter((id) => keep.has(id)));
    setOrder(ids);
  }
  const canPlay = playbackQueue.length > 0;
  const rememberedSongCount =
    totalSongCount === 0 && !playlistChangedInSessionRef.current ? restoredLibrary.unrestorableSongCount : 0;

  useEffect(() => {
    playlistGroupsRef.current = playlistGroups;
  }, [playlistGroups]);

  useEffect(() => {
    if (playbackMode !== 'shuffle') {
      nativePlaybackQueueRef.current = playbackQueue;
      return;
    }

    if (!shuffledPlaybackQueueRef.current || !hasSameQueueSongs(shuffledPlaybackQueueRef.current, playbackQueue)) {
      shuffledPlaybackQueueRef.current = createShuffledPlaybackQueue(
        playbackQueue,
        isPlaying ? currentSong?.id : null,
      );
    }
    nativePlaybackQueueRef.current = shuffledPlaybackQueueRef.current;
    setShuffle(shuffledPlaybackQueueRef.current);
  }, [currentSong?.id, isPlaying, playbackMode, playbackQueue]);

  useEffect(() => {
    planned.current = custom ? queue : null;
    if (custom || stopAfter)
      nativePlaybackQueueRef.current = stopAfter ? all.filter((e) => e.song.id === currentSong?.id) : queue;
    else
      nativePlaybackQueueRef.current =
        playbackMode === 'shuffle' ? (shuffledPlaybackQueueRef.current ?? queue) : playbackQueue;
  }, [queue, custom, stopAfter, all, currentSong?.id, playbackMode, playbackQueue]);

  useEffect(() => {
    currentSongsRef.current = currentSongs;
  }, [currentSongs]);

  useEffect(() => {
    currentSongRef.current = currentSong;
  }, [currentSong]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    currentPlaylistIdRef.current = currentPlaylist?.id ?? DEFAULT_PLAYLIST_ID;
  }, [currentPlaylist?.id]);

  useEffect(() => {
    selectedPlaybackPlaylistIdsRef.current = selectedPlaybackPlaylistIds;
  }, [selectedPlaybackPlaylistIds]);

  useEffect(() => {
    playbackModeRef.current = playbackMode;
  }, [playbackMode]);

  useEffect(() => {
    setSelectedPlaybackPlaylistIds((ids) => {
      const visibleIds = new Set(playlistGroups.map((playlist) => playlist.id));
      const filteredIds = ids.filter((id) => visibleIds.has(id));
      if (filteredIds.length) {
        return filteredIds;
      }
      return [currentPlaylist?.id ?? activePlaylist?.id ?? DEFAULT_PLAYLIST_ID];
    });
  }, [activePlaylist?.id, currentPlaylist?.id, playlistGroups]);

  useEffect(() => {
    volumeRef.current = volume;
    if (!pendingWebSwitch.current && !explicitlyPaused.current) {
      cancelRamp(audio);
      audio.volume = volume;
    }
    if (currentSongRef.current?.nativeUri && nativeAudioPlayer) {
      void nativeAudioPlayer.setVolume({ volume, source: 'local' });
    }
  }, [audio, nativeAudioPlayer, volume]);

  useEffect(() => {
    if (nativeAudioPlayer && !nativeHydrated) {
      return;
    }

    if (pendingNativePlay.current !== currentSong?.id) pendingNativePlay.current = null;
    if (!currentSong) {
      cancelRamp(audio);
      audio.pause();
      audio.src = '';
      void nativeAudioPlayer?.pause({ source: 'local' });
      nativeLoadedSongIdRef.current = null;
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      playSelectedSongRef.current = false;
      return;
    }

    const shouldPlay = !explicitlyPaused.current && (isPlaying || playSelectedSongRef.current);
    playSelectedSongRef.current = false;

    if (currentSong.nativeUri && nativeAudioPlayer) {
      audio.pause();
      audio.src = '';
      setErrorMessage(null);

      let canceled = false;
      const startPendingPlayback = async () => {
        if (pendingNativePlay.current !== currentSong.id) return;
        pendingNativePlay.current = null;
        const request = playbackRequest.current;
        try {
          await nativeAudioPlayer.play();
          if (!canceled && request === playbackRequest.current) setIsPlaying(true);
        } catch {
          if (request === playbackRequest.current) handleFailure();
        }
      };
      const handleFailure = () => {
        if (canceled) return;
        nativeLoading.current = false;
        pendingNativePlay.current = null;
        setIsPlaying(false);
        setErrorMessage('歌曲加载或播放失败，请重试。');
      };
      const cancel = () => {
        canceled = true;
        nativeLoading.current = false;
      };
      if (nativeLoadedSongIdRef.current === currentSong.id) {
        void startPendingPlayback();
        return cancel;
      }

      nativeLoadedSongIdRef.current = null;
      nativeLoading.current = true;
      if (shouldPlay) pendingNativePlay.current = currentSong.id;

      setCurrentTime(0);
      setDuration(currentSong.duration ?? 0);
      const nativeQueue = createNativePlaybackQueueOptions(
        playlistGroupsRef.current,
        selectedPlaybackPlaylistIdsRef.current,
        currentPlaylistIdRef.current,
        currentSong.id,
        stopAfter || (hasNext.current && playbackMode === 'repeat-one') ? 'sequence' : playbackModeRef.current,
        nativePlaybackQueueRef.current,
      );

      void nativeAudioPlayer
        .load({
          source: 'local',
          uri: currentSong.nativeUri,
          volume: volumeRef.current,
          mimeType: currentSong.type,
          title: currentSong.name,
          playlist: currentPlaylist?.name ?? DEFAULT_PLAYLIST_NAME,
          songId: currentSong.id,
          playlistId: currentPlaylistIdRef.current,
          songIndex: currentIndexRef.current ?? 0,
          ...nativeQueue,
        })
        .then((state) => {
          if (canceled) return;
          nativeLoading.current = false;
          nativeLoadedSongIdRef.current = currentSong.id;
          setDuration(state.duration ?? currentSong.duration ?? 0);
          return startPendingPlayback();
        })
        .catch(handleFailure);
      return cancel;
    }

    void nativeAudioPlayer?.pause();
    nativeLoadedSongIdRef.current = null;
    const start = () => {
      pendingWebSwitch.current = false;
      audio.src = currentSong.url;
      audio.currentTime = 0;
      setCurrentTime(0);
      setDuration(currentSong.duration ?? 0);
      setErrorMessage(null);

      if (shouldPlay) {
        const request = playbackRequest.current;
        fadeIn(audio, () => volumeRef.current);
        void audio
          .play()
          .then(() => {
            if (request === playbackRequest.current) setIsPlaying(true);
          })
          .catch(() => {
            if (request !== playbackRequest.current) return;
            setIsPlaying(false);
            setErrorMessage('这首歌暂时播放不了，可能是格式或编码不受当前手机支持。');
          });
      }
    };
    if (shouldPlay && audio.src && audio.readyState && !audio.paused && !audio.ended) {
      pendingWebSwitch.current = true;
      ramp(audio, 0, start);
    } else start();
    return () => {
      pendingWebSwitch.current = false;
      cancelRamp(audio);
      audio.onplaying = null;
    };
  }, [audio, currentSong?.id, currentSong?.url, nativeAudioPlayer, nativeHydrated, loadAttempt]);

  useEffect(() => {
    if (!nativeAudioPlayer?.setQueue || !nativeHydrated) {
      return;
    }

    void nativeAudioPlayer.setQueue(
      createNativePlaybackQueueOptions(
        playlistGroups,
        selectedPlaybackPlaylistIds,
        currentPlaylist?.id ?? DEFAULT_PLAYLIST_ID,
        currentSong?.id ?? '',
        stopAfter || (hasNext.current && playbackMode === 'repeat-one') ? 'sequence' : playbackMode,
        nativePlaybackQueueRef.current,
      ),
    );
  }, [
    currentPlaylist?.id,
    currentSong?.id,
    queue,
    stopAfter,
    currentSong?.nativeUri,
    nativeAudioPlayer,
    nativeHydrated,
    playbackMode,
    playlistGroups,
    selectedPlaybackPlaylistIds,
  ]);

  const pause = useCallback(() => {
    const request = ++playbackRequest.current;
    explicitlyPaused.current = true;
    playSelectedSongRef.current = false;
    pendingNativePlay.current = null;
    audio.onplaying = null;
    if (pendingWebSwitch.current) {
      cancelRamp(audio);
      audio.pause();
      pendingWebSwitch.current = false;
      setLoadAttempt((n) => n + 1);
    } else
      ramp(audio, 0, () => {
        audio.pause();
        audio.volume = volumeRef.current;
      });
    if (nativeAudioPlayer) {
      // The native service can be playing before getState() restores the current song.
      nativePausePending.current = request;
      void Promise.resolve(nativeAudioPlayer.pause({ source: 'local' }))
        .catch(() => {
          if (request === playbackRequest.current) setErrorMessage('本地播放暂停失败。');
        })
        .finally(() => {
          if (nativePausePending.current === request) nativePausePending.current = null;
        });
    }
    setIsPlaying(false);
  }, [audio, nativeAudioPlayer]);

  const getPlaybackQueueFromRefs = useCallback(
    () =>
      createPlaybackQueue(
        playlistGroupsRef.current,
        selectedPlaybackPlaylistIdsRef.current,
        currentPlaylistIdRef.current,
      ),
    [],
  );

  const createAndStoreShuffleQueue = useCallback(
    (preferredFirstSongId?: string | null) => {
      const queue = createShuffledPlaybackQueue(getPlaybackQueueFromRefs(), preferredFirstSongId);
      shuffledPlaybackQueueRef.current = queue;
      return queue;
    },
    [getPlaybackQueueFromRefs],
  );

  const getEffectivePlaybackQueueFromRefs = useCallback(() => {
    if (planned.current) return planned.current;
    const queue = getPlaybackQueueFromRefs();
    if (playbackModeRef.current !== 'shuffle') {
      return queue;
    }

    if (shuffledPlaybackQueueRef.current && hasSameQueueSongs(shuffledPlaybackQueueRef.current, queue)) {
      return shuffledPlaybackQueueRef.current;
    }

    return createAndStoreShuffleQueue(currentSongRef.current?.id);
  }, [createAndStoreShuffleQueue, getPlaybackQueueFromRefs]);

  const moveToQueueEntry = useCallback(
    (entry: PlaybackQueueEntry | null, shouldKeepPlaying: boolean) => {
      if (!entry) {
        pause();
        return;
      }

      if (shouldKeepPlaying && entry.song.id === currentSongRef.current?.id) {
        playSelectedSongRef.current = true;
        setLoadAttempt((n) => n + 1);
        return;
      }
      if (shouldKeepPlaying) {
        requestPlayback();
        playSelectedSongRef.current = true;
        setIsPlaying(true);
      }
      setCurrentPlaylistId(entry.playlistId);
      setCurrentIndex(entry.songIndex);
    },
    [requestPlayback, pause],
  );

  const moveByDirection = useCallback(
    (direction: 1 | -1, shouldKeepPlaying: boolean) => {
      const currentSong = currentSongRef.current;
      if (!currentSong) {
        return;
      }

      const queue = getEffectivePlaybackQueueFromRefs();
      if (planned.current && !queue.length) {
        pause();
        return;
      }
      const queueIndex = queue.findIndex((entry) => entry.song.id === currentSong.id);
      const queuePlaybackMode =
        playbackModeRef.current === 'shuffle'
          ? 'repeat-all'
          : playbackModeRef.current === 'repeat-one' && hasNext.current
            ? 'sequence'
            : playbackModeRef.current;

      if (queueIndex >= 0) {
        const nextQueueIndex =
          direction === 1
            ? getNextIndex(queueIndex, queue.length, queuePlaybackMode)
            : getPreviousIndex(queueIndex, queue.length, queuePlaybackMode);
        moveToQueueEntry(nextQueueIndex === null ? null : queue[nextQueueIndex], shouldKeepPlaying);
        return;
      }

      if (queue.length) {
        moveToQueueEntry(direction === 1 ? queue[0] : queue[queue.length - 1], shouldKeepPlaying);
        return;
      }

      const currentIndex = currentIndexRef.current;
      if (currentIndex === null) {
        return;
      }

      const songs = currentSongsRef.current;
      const nextIndex =
        direction === 1
          ? getNextIndex(currentIndex, songs.length, queuePlaybackMode)
          : getPreviousIndex(currentIndex, songs.length, queuePlaybackMode);
      moveToQueueEntry(
        nextIndex === null
          ? null
          : {
              playlistId: currentPlaylistIdRef.current,
              songIndex: nextIndex,
              song: songs[nextIndex],
            },
        shouldKeepPlaying,
      );
    },
    [getEffectivePlaybackQueueFromRefs, moveToQueueEntry, pause],
  );

  const advanceAfterTrackEnd = useCallback(() => {
    if (explicitlyPaused.current) return;
    if (endRef.current?.()) {
      pause();
      return;
    }
    moveByDirection(1, true);
  }, [moveByDirection, pause]);

  const syncNativeTrackState = useCallback((state?: NativeAudioPlayerEventPayload | null) => {
    if (!state?.songId) {
      return false;
    }

    const playlists = playlistGroupsRef.current;
    let playlistId = state.playlistId;
    let songIndex = typeof state.songIndex === 'number' ? state.songIndex : -1;
    let playlist = playlistId ? playlists.find((group) => group.id === playlistId) : undefined;

    if (!playlist || !playlist.songs[songIndex] || playlist.songs[songIndex].id !== state.songId) {
      const foundPlaylist = playlists.find((group) => group.songs.some((song) => song.id === state.songId));
      if (!foundPlaylist) {
        return false;
      }
      playlist = foundPlaylist;
      playlistId = foundPlaylist.id;
      songIndex = foundPlaylist.songs.findIndex((song) => song.id === state.songId);
    }

    if (!playlistId || songIndex < 0) {
      return false;
    }

    nativeLoadedSongIdRef.current = state.songId;
    setCurrentPlaylistId(playlistId);
    setCurrentIndex(songIndex);
    setErrorMessage(null);

    if (typeof state.currentTime === 'number' && Number.isFinite(state.currentTime)) {
      setCurrentTime(state.currentTime);
    }
    if (typeof state.duration === 'number' && Number.isFinite(state.duration)) {
      setDuration(state.duration);
    }
    if (typeof state.isPlaying === 'boolean') {
      setIsPlaying(state.isPlaying && !explicitlyPaused.current);
    }

    return true;
  }, []);

  const next = useCallback(() => {
    if (currentSongRef.current?.nativeUri && nativeAudioPlayer?.next) {
      void nativeAudioPlayer.next();
      return;
    }
    moveByDirection(1, isPlaying);
  }, [isPlaying, moveByDirection, nativeAudioPlayer]);

  const previous = useCallback(() => {
    if (currentSongRef.current?.nativeUri && nativeAudioPlayer?.previous) {
      void nativeAudioPlayer.previous();
      return;
    }
    moveByDirection(-1, isPlaying);
  }, [isPlaying, moveByDirection, nativeAudioPlayer]);

  useEffect(() => {
    const updateTime = () => setCurrentTime(audio.currentTime);
    const updateDuration = () => {
      const value = Number.isFinite(audio.duration) ? audio.duration : 0;
      setDuration(value);
      if (value && currentSongRef.current?.file) updateTags(currentSongRef.current.file, { duration: value });
    };
    const handleEnded = () => advanceAfterTrackEnd();
    const handleError = () => {
      if (!currentSongRef.current) {
        return;
      }
      setIsPlaying(false);
      setErrorMessage('这首歌暂时播放不了。');
    };

    audio.addEventListener('timeupdate', updateTime);
    audio.addEventListener('loadedmetadata', updateDuration);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('timeupdate', updateTime);
      audio.removeEventListener('loadedmetadata', updateDuration);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
    };
  }, [advanceAfterTrackEnd, audio]);

  useEffect(() => {
    const shouldKeepUnrestorableSavedState =
      !playlistChangedInSessionRef.current && totalSongCount === 0 && restoredLibrary.unrestorableSongCount > 0;

    saveLibraryState({
      playlists: shouldKeepUnrestorableSavedState ? savedState.playlists : playlistGroups,
      activePlaylistId: shouldKeepUnrestorableSavedState ? savedState.activePlaylistId : activePlaylistId,
      currentSongId: shouldKeepUnrestorableSavedState ? savedState.currentSongId : (currentSong?.id ?? null),
      selectedPlaybackPlaylistIds: shouldKeepUnrestorableSavedState
        ? savedState.selectedPlaybackPlaylistIds
        : selectedPlaybackPlaylistIds,
      playbackMode,
      volume,
    });
  }, [
    activePlaylistId,
    currentSong?.id,
    playbackMode,
    playlistGroups,
    restoredLibrary.unrestorableSongCount,
    savedState.activePlaylistId,
    savedState.currentSongId,
    savedState.playlists,
    savedState.selectedPlaybackPlaylistIds,
    selectedPlaybackPlaylistIds,
    totalSongCount,
    volume,
  ]);

  useEffect(() => {
    if (!nativeAudioPlayer || nativeHydrated) {
      return;
    }

    let canceled = false;
    const syncNativeState = async () => {
      try {
        const state = await nativeAudioPlayer.getState();
        if (canceled) {
          return;
        }
        if (state.source && state.source !== 'local') {
          setIsPlaying(false);
          return;
        }

        const trackChanged = syncNativeTrackState(state);
        if (!trackChanged) {
          setCurrentTime(state.currentTime);
          setDuration(state.duration);
          setIsPlaying(state.isPlaying && !explicitlyPaused.current);
        }
      } catch {
        if (!canceled) {
          setErrorMessage('这首歌暂时播放不了，可能是格式或编码不受当前手机支持。');
        }
      } finally {
        if (!canceled) {
          setNativeHydrated(true);
        }
      }
    };

    void syncNativeState();
    return () => {
      canceled = true;
    };
  }, [nativeAudioPlayer, nativeHydrated, syncNativeTrackState]);

  useEffect(() => {
    if (!nativeAudioPlayer?.addListener) {
      return;
    }

    let removed = false;
    const listenerHandles: { remove: () => Promise<void> | void }[] = [];
    const registerListener = (
      eventName: NativeAudioPlayerEvent,
      listener: (event?: NativeAudioPlayerEventPayload) => void,
    ) => {
      void Promise.resolve(nativeAudioPlayer.addListener?.(eventName, listener)).then((handle) => {
        if (!handle) {
          return;
        }
        if (removed) {
          void handle.remove();
          return;
        }
        listenerHandles.push(handle);
      });
    };

    const isForeignSource = (event?: NativeAudioPlayerEventPayload | null) =>
      Boolean(event?.source && event.source !== 'local');

    registerListener('ended', (event) => {
      if (isForeignSource(event)) return;
      endRef.current?.();
      syncNativeTrackState(event);
      setIsPlaying(false);
    });
    const handleNativePlay = (event?: NativeAudioPlayerEventPayload) => {
      if (isForeignSource(event)) {
        setIsPlaying(false);
        return;
      }
      // Android's media notification can resume playback without a UI action.
      if (nativePausePending.current === playbackRequest.current) return;
      explicitlyPaused.current = false;
      beforePlayRef.current?.();
      setIsPlaying(true);
    };
    registerListener('play', handleNativePlay);
    registerListener('pause', (event) => {
      if (isForeignSource(event)) return;
      setIsPlaying(false);
    });
    registerListener('trackChanged', (event) => {
      if (isForeignSource(event)) {
        setIsPlaying(false);
        return;
      }
      if (event?.isPlaying) handleNativePlay(event);
      syncNativeTrackState(event);
    });
    registerListener('progress', (event) => {
      if (isForeignSource(event)) return;
      syncNativeTrackState(event);
    });
    registerListener('error', (event) => {
      if (isForeignSource(event)) return;
      syncNativeTrackState(event);
      setIsPlaying(false);
      setErrorMessage(
        event?.errorCode === 'ape-decode-failed'
          ? '此 APE 文件无法解码或已损坏。'
          : event?.message || 'Native playback failed.',
      );
    });

    return () => {
      removed = true;
      listenerHandles.forEach((handle) => {
        void handle.remove();
      });
    };
  }, [nativeAudioPlayer, syncNativeTrackState]);

  useEffect(() => {
    return () => {
      audio.pause();
      playlistGroupsRef.current
        .flatMap((playlist) => playlist.songs)
        .filter((song) => song.source !== 'android-native')
        .forEach((song) => URL.revokeObjectURL(song.url));
    };
  }, [audio]);

  const previousSongs = useMemo(
    () =>
      new Map(
        savedState.playlists.flatMap((p) =>
          p.songs.map((s) => [s.nativeUri || s.name + '|' + s.size, s] as const),
        ),
      ),
    [savedState],
  );

  const addSongs = useCallback(
    (incomingSongs: Song[], targetId = activePlaylistId) => {
      if (incomingSongs.length === 0) {
        return;
      }

      playlistChangedInSessionRef.current = true;
      const shouldSelectFirstIncoming =
        !currentSong && !playlistGroupsRef.current.find((p) => p.id === targetId)?.songs.length;
      setPlaylistGroups((existingGroups) =>
        ensureTrailingEmptyPlaylist(
          existingGroups.map((playlist) =>
            playlist.id === targetId
              ? {
                  ...playlist,
                  songs: [
                    ...playlist.songs,
                    ...incomingSongs.map((song) => {
                      const old = previousSongs.get(song.nativeUri || song.name + '|' + song.size);
                      return {
                        ...song,
                        addedAt: song.addedAt ?? old?.addedAt ?? Date.now(),
                        liked: song.liked ?? old?.liked,
                        lastPlayedAt: song.lastPlayedAt ?? old?.lastPlayedAt,
                      };
                    }),
                  ],
                }
              : playlist,
          ),
        ),
      );
      if (shouldSelectFirstIncoming) {
        setCurrentPlaylistId(targetId);
        setCurrentIndex(0);
      }
    },
    [activePlaylistId, currentSong, previousSongs],
  );

  const addSongToPlaylist = useCallback(
    (
      targetPlaylistId: string,
      song: Song,
    ): { added: boolean; reason?: 'already-in-playlist' | 'invalid-playlist' } => {
      if (targetPlaylistId === AUTO_LOCAL_PLAYLIST_ID) {
        return { added: false, reason: 'invalid-playlist' };
      }

      const targetPlaylist = playlistGroupsRef.current.find((playlist) => playlist.id === targetPlaylistId);
      if (!targetPlaylist) {
        return { added: false, reason: 'invalid-playlist' };
      }

      if (targetPlaylist.songs.some((existing) => isSameSong(existing, song))) {
        return { added: false, reason: 'already-in-playlist' };
      }

      const clonedSong: Song = {
        ...song,
        id: createClonedSongId(song.id),
      };

      playlistChangedInSessionRef.current = true;
      setPlaylistGroups((existingGroups) =>
        ensureTrailingEmptyPlaylist(
          existingGroups.map((playlist) =>
            playlist.id === targetPlaylistId ? { ...playlist, songs: [...playlist.songs, clonedSong] } : playlist,
          ),
        ),
      );

      return { added: true };
    },
    [],
  );

  const play = useCallback(async () => {
    if (!currentSong) {
      const queue =
        playbackModeRef.current === 'shuffle' ? getEffectivePlaybackQueueFromRefs() : getPlaybackQueueFromRefs();
      moveToQueueEntry(queue[0] ?? null, true);
      return;
    }

    const request = requestPlayback();
    try {
      if (currentSong.nativeUri && nativeAudioPlayer) {
        if (!nativeHydrated || nativeLoading.current || nativeLoadedSongIdRef.current !== currentSong.id) {
          pendingNativePlay.current = currentSong.id;
          setErrorMessage(null);
          if (nativeHydrated && !nativeLoading.current) setLoadAttempt((attempt) => attempt + 1);
          return;
        }
        await nativeAudioPlayer.play();
      } else {
        fadeIn(audio, () => volumeRef.current);
        await audio.play();
      }
      if (request !== playbackRequest.current) return;
      setIsPlaying(true);
      setErrorMessage(null);
    } catch {
      if (request !== playbackRequest.current) return;
      setIsPlaying(false);
      setErrorMessage('这首歌暂时播放不了，可能是格式或编码不受当前手机支持。');
    }
  }, [
    audio,
    currentSong,
    getEffectivePlaybackQueueFromRefs,
    getPlaybackQueueFromRefs,
    moveToQueueEntry,
    nativeAudioPlayer,
    nativeHydrated,
    requestPlayback,
  ]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause();
      return;
    }

    return play();
  }, [isPlaying, pause, play]);

  const playSongInPlaylist = useCallback(
    (playlistId: string, songId: string) => {
      const targetPlaylist = playlistGroups.find((playlist) => playlist.id === playlistId);
      if (!targetPlaylist) {
        return;
      }

      const index = targetPlaylist.songs.findIndex((song) => song.id === songId);
      if (index < 0) {
        return;
      }

      if (playlistId === currentPlaylistId && index === currentIndex) {
        if (!isPlaying) {
          return play();
        }
        return;
      }

      requestPlayback();
      playSelectedSongRef.current = true;
      setCurrentPlaylistId(playlistId);
      setCurrentIndex(index);
    },
    [currentIndex, currentPlaylistId, isPlaying, play, playlistGroups, requestPlayback],
  );

  const playSong = useCallback(
    (songId: string) => playSongInPlaylist(activePlaylistId, songId),
    [activePlaylistId, playSongInPlaylist],
  );

  const selectPlaylist = useCallback(
    (playlistId: string) => {
      const playlist = playlistGroups.find((group) => group.id === playlistId);
      if (!playlist || playlist.id === activePlaylistId) {
        return;
      }

      setActivePlaylistId(playlist.id);
      setErrorMessage(null);

      if ((isPlaying || playlist.id === currentPlaylistIdRef.current) && currentSongRef.current) {
        return;
      }

      setCurrentPlaylistId(playlist.id);
      setCurrentIndex(playlist.songs.length ? 0 : null);
      setCurrentTime(0);
      setDuration(0);
    },
    [activePlaylistId, isPlaying, playlistGroups],
  );

  const renamePlaylist = useCallback((playlistId: string, nextName: string) => {
    const trimmedName = nextName.trim();
    if (!trimmedName) {
      return;
    }

    playlistChangedInSessionRef.current = true;
    setPlaylistGroups((existingGroups) =>
      ensureTrailingEmptyPlaylist(
        existingGroups.map((playlist) =>
          playlist.id === playlistId ? { ...playlist, name: trimmedName } : playlist,
        ),
      ),
    );
  }, []);

  const togglePlaybackPlaylist = useCallback((playlistId: string) => {
    setSelectedPlaybackPlaylistIds((ids) => {
      if (ids.includes(playlistId)) {
        return ids.length > 1 ? ids.filter((id) => id !== playlistId) : ids;
      }
      return [...ids, playlistId];
    });
  }, []);

  const seek = useCallback(
    (time: number) => {
      const safeTime = Math.max(0, Math.min(time, duration || time));
      if (currentSongRef.current?.nativeUri && nativeAudioPlayer) {
        void nativeAudioPlayer.seek({ position: safeTime, source: 'local' });
      } else {
        audio.currentTime = safeTime;
      }
      setCurrentTime(safeTime);
    },
    [audio, duration, nativeAudioPlayer],
  );

  const setVolumeLevel = useCallback((nextVolume: number) => {
    setVolume(Math.max(0, Math.min(1, nextVolume)));
  }, []);

  const cycleMode = useCallback(() => {
    const nextMode = MODE_ORDER[(MODE_ORDER.indexOf(playbackModeRef.current) + 1) % MODE_ORDER.length];
    playbackModeRef.current = nextMode;

    if (nextMode === 'shuffle') {
      const queue = createAndStoreShuffleQueue(isPlaying ? currentSongRef.current?.id : null);
      if ((!isPlaying || !currentSongRef.current) && queue.length) {
        moveToQueueEntry(queue[0], false);
      }
    } else {
      shuffledPlaybackQueueRef.current = null;
    }

    setPlaybackMode(nextMode);
  }, [createAndStoreShuffleQueue, isPlaying, moveToQueueEntry]);

  const removeSongs = useCallback(
    (songIds: string[]) => {
      const idsToRemove = new Set(songIds);
      const removedSongs = songs.filter((song) => idsToRemove.has(song.id));
      if (!removedSongs.length) {
        return;
      }

      playlistChangedInSessionRef.current = true;
      const retainedUrls = new Set(
        playlistGroupsRef.current
          .flatMap((playlist) =>
            playlist.id === activePlaylistId
              ? playlist.songs.filter((song) => !idsToRemove.has(song.id))
              : playlist.songs,
          )
          .filter((song) => song.source !== 'android-native')
          .map((song) => song.url),
      );
      removedSongs
        .filter((song) => song.source !== 'android-native' && !retainedUrls.has(song.url))
        .forEach((song) => URL.revokeObjectURL(song.url));
      const nextSongs = songs.filter((song) => !idsToRemove.has(song.id));
      setPlaylistGroups((existingGroups) =>
        ensureTrailingEmptyPlaylist(
          existingGroups.map((playlist) =>
            playlist.id === activePlaylistId ? { ...playlist, songs: nextSongs } : playlist,
          ),
        ),
      );

      if (nextSongs.length === 0) {
        if (currentPlaylistId === activePlaylistId) {
          setCurrentIndex(null);
          pause();
        }
        return;
      }

      if (currentPlaylistId !== activePlaylistId) {
        return;
      }

      if (currentIndex === null) {
        return;
      }

      const currentSongId = songs[currentIndex]?.id;
      if (currentSongId && !idsToRemove.has(currentSongId)) {
        setCurrentIndex(nextSongs.findIndex((song) => song.id === currentSongId));
        return;
      }

      const replacement =
        songs.slice(currentIndex + 1).find((song) => !idsToRemove.has(song.id)) ??
        songs
          .slice(0, currentIndex)
          .reverse()
          .find((song) => !idsToRemove.has(song.id));

      setCurrentIndex(replacement ? nextSongs.findIndex((song) => song.id === replacement.id) : null);
    },
    [activePlaylistId, currentIndex, currentPlaylistId, pause, songs],
  );

  const removeSong = useCallback(
    (songId: string) => {
      removeSongs([songId]);
    },
    [removeSongs],
  );

  const clearPlaylist = useCallback(() => {
    playlistChangedInSessionRef.current = true;
    const retainedUrls = new Set(
      playlistGroupsRef.current
        .filter((playlist) => playlist.id !== activePlaylistId)
        .flatMap((playlist) => playlist.songs)
        .filter((song) => song.source !== 'android-native')
        .map((song) => song.url),
    );
    songs
      .filter((song) => song.source !== 'android-native' && !retainedUrls.has(song.url))
      .forEach((song) => URL.revokeObjectURL(song.url));
    setPlaylistGroups((existingGroups) =>
      ensureTrailingEmptyPlaylist(
        existingGroups.map((playlist) =>
          playlist.id === activePlaylistId ? { ...playlist, songs: [] } : playlist,
        ),
      ),
    );
    if (currentPlaylistId === activePlaylistId) {
      setCurrentIndex(null);
      pause();
    }
  }, [activePlaylistId, currentPlaylistId, pause, songs]);

  const patch = useCallback((id: string, values: Partial<Song>) => {
    setPlaylistGroups((groups) =>
      groups.map((p) => ({ ...p, songs: p.songs.map((s) => (s.id === id ? { ...s, ...values } : s)) })),
    );
  }, []);
  useEffect(() => {
    if (isPlaying && currentSong) patch(currentSong.id, { lastPlayedAt: Date.now() });
  }, [currentSong?.id, isPlaying, patch]);
  const applyTags = useCallback((batch: Map<File, Tags>) => {
    setPlaylistGroups((groups) => {
      let changed = false;
      const result = groups.map((p) => ({
        ...p,
        songs: p.songs.map((s) => {
          const fields = s.file && batch.get(s.file);
          if (!fields) return s;
          const { artist, album, duration } = fields;
          const next = {
            ...s,
            artist: artist || s.artist,
            album: album || s.album,
            duration: duration || s.duration,
          };
          if (next.artist === s.artist && next.album === s.album && next.duration === s.duration) return s;
          changed = true;
          return next;
        }),
      }));
      return changed ? result : groups;
    });
  }, []);
  const updateTags = useCallback(
    (file: File, tags: Tags) => {
      if (tags.artist || tags.album || tags.duration) applyTags(new Map([[file, tags]]));
    },
    [applyTags],
  );
  const removeWithUndo = (song: Song) => {
    const index = songs.indexOf(song),
      id = activePlaylistId;
    removeSong(song.id);
    return () => {
      const restored = song.file ? { ...song, url: URL.createObjectURL(song.file) } : song;
      const groups = [...playlistGroupsRef.current];
      let at = groups.findIndex((p) => p.id === id);
      if (at < 0) {
        at = groups.length;
        groups.push({ id, name: activePlaylist.name, songs: [] });
      }
      const list = [...groups[at].songs];
      if (list.some((s) => s.id === song.id)) return;
      list.splice(index, 0, restored);
      groups[at] = { ...groups[at], songs: list };
      setPlaylistGroups(ensureTrailingEmptyPlaylist(groups));
      if (currentPlaylistIdRef.current === id)
        setCurrentIndex(
          currentSongRef.current ? list.findIndex((s) => s.id === currentSongRef.current?.id) : index,
        );
    };
  };
  return {
    applyTags,
    equalizer,
    queue,
    all,
    enqueue,
    revise,
    upNextIds,
    clearPriority,
    resetQueue,
    updateTags,
    removeWithUndo,
    like: (song: Song) => patch(song.id, { liked: !song.liked }),
    songs,
    playlistGroups,
    activePlaylistId,
    activePlaylistName: activePlaylist?.name ?? DEFAULT_PLAYLIST_NAME,
    currentPlaylistId: currentPlaylist?.id ?? DEFAULT_PLAYLIST_ID,
    currentPlaylistName: currentPlaylist?.name ?? DEFAULT_PLAYLIST_NAME,
    selectedPlaybackPlaylistIds,
    activePlaylist,
    currentSong,
    currentIndex,
    totalSongCount,
    canPlay,
    isPlaying,
    currentTime,
    duration,
    volume,
    playbackMode,
    errorMessage,
    rememberedSongCount,
    addSongs,
    addSongToPlaylist,
    play,
    pause,
    togglePlay,
    playSong,
    playSongInPlaylist,
    selectPlaylist,
    renamePlaylist,
    togglePlaybackPlaylist,
    next,
    previous,
    seek,
    setVolumeLevel,
    setPlaybackMode,
    cycleMode,
    removeSong,
    removeSongs,
    clearPlaylist,
  };
}

function restoreLibrary(
  storedPlaylists: StoredPlaylistGroup[],
  storedActivePlaylistId: string,
  storedCurrentSongId: string | null,
): RestoredLibrary {
  let unrestorableSongCount = 0;
  const restoredPlaylists = storedPlaylists.map((playlist, index) => {
    const restoredSongs = playlist.songs.map(restoreStoredSong).filter((song): song is Song => Boolean(song));
    unrestorableSongCount += playlist.songs.length - restoredSongs.length;

    return {
      id: playlist.id || createPlaylistId(index),
      name: playlist.name || createPlaylistName(index),
      songs: restoredSongs,
    };
  });

  const playlists = ensureTrailingEmptyPlaylist(restoredPlaylists);
  const activePlaylist =
    playlists.find((playlist) => playlist.id === storedActivePlaylistId) ??
    playlists.find((playlist) => playlist.id === DEFAULT_PLAYLIST_ID) ??
    playlists[0];
  const playlistWithSavedSong = playlists.find((playlist) =>
    playlist.songs.some((song) => song.id === storedCurrentSongId),
  );
  const currentPlaylist = playlistWithSavedSong ?? activePlaylist;
  const savedSongIndex = currentPlaylist.songs.findIndex((song) => song.id === storedCurrentSongId);
  const currentIndex = savedSongIndex >= 0 ? savedSongIndex : currentPlaylist.songs.length ? 0 : null;

  return {
    playlists,
    activePlaylistId: activePlaylist.id,
    currentPlaylistId: currentPlaylist.id,
    currentIndex,
    unrestorableSongCount,
  };
}

function restoreStoredSong(song: StoredSong): Song | null {
  if (!song.nativeUri) {
    return null;
  }

  return {
    id: song.id,
    name: song.name,
    type: song.type,
    size: song.size,
    liked: song.liked,
    addedAt: song.addedAt,
    lastPlayedAt: song.lastPlayedAt,
    url: song.nativeUri,
    source: 'android-native',
    nativeUri: song.nativeUri,
    artist: song.artist,
    album: song.album,
    duration: song.duration,
  };
}

function normalizeRestoredPlaybackPlaylistIds(
  selectedPlaybackPlaylistIds: string[],
  playlists: PlaylistGroup[],
  fallbackPlaylistId: string,
) {
  const visibleIds = new Set(playlists.map((playlist) => playlist.id));
  const filteredIds = selectedPlaybackPlaylistIds.filter((playlistId) => visibleIds.has(playlistId));
  return filteredIds.length ? Array.from(new Set(filteredIds)) : [fallbackPlaylistId];
}

function ensureTrailingEmptyPlaylist(playlists: PlaylistGroup[]): PlaylistGroup[] {
  const autoLocalPlaylist =
    playlists.find((playlist) => playlist.id === AUTO_LOCAL_PLAYLIST_ID) ?? createAutoLocalPlaylist();
  const regularPlaylists = playlists.filter((playlist) => playlist.id !== AUTO_LOCAL_PLAYLIST_ID);
  const normalized = regularPlaylists.length ? regularPlaylists : [createEmptyPlaylist(0)];
  const lastFilledIndex = normalized.reduce(
    (lastIndex, playlist, index) => (playlist.songs.length ? index : lastIndex),
    -1,
  );
  const visibleCount = Math.max(1, lastFilledIndex + 2);

  const visibleRegularPlaylists = Array.from({ length: visibleCount }, (_, index) => {
    const playlist = normalized[index] ?? createEmptyPlaylist(index);
    return {
      ...playlist,
      id: playlist.id || createPlaylistId(index),
      name: playlist.name || createPlaylistName(index),
    };
  });

  return [
    {
      ...autoLocalPlaylist,
      id: AUTO_LOCAL_PLAYLIST_ID,
      name: autoLocalPlaylist.name || AUTO_LOCAL_PLAYLIST_NAME,
    },
    ...visibleRegularPlaylists,
  ];
}

function createAutoLocalPlaylist(): PlaylistGroup {
  return {
    id: AUTO_LOCAL_PLAYLIST_ID,
    name: AUTO_LOCAL_PLAYLIST_NAME,
    songs: [],
  };
}

function createEmptyPlaylist(index: number): PlaylistGroup {
  return {
    id: index === 0 ? DEFAULT_PLAYLIST_ID : createPlaylistId(index),
    name: index === 0 ? DEFAULT_PLAYLIST_NAME : createPlaylistName(index),
    songs: [],
  };
}

function createPlaylistId(index: number) {
  return `playlist-${index + 1}`;
}

function createPlaylistName(index: number) {
  return `歌单${PLAYLIST_NUMERALS[index] ?? index + 1}`;
}

function createPlaybackQueue(
  playlists: PlaylistGroup[],
  selectedPlaylistIds: string[],
  fallbackPlaylistId: string,
): PlaybackQueueEntry[] {
  const selectedIds = selectedPlaylistIds.length ? selectedPlaylistIds : [fallbackPlaylistId];
  const selectedIdSet = new Set(selectedIds);
  const queue = playlists.flatMap((playlist) =>
    selectedIdSet.has(playlist.id)
      ? playlist.songs.map((song, songIndex) => ({
          playlistId: playlist.id,
          songIndex,
          song,
        }))
      : [],
  );

  if (queue.length) {
    return queue;
  }

  return playlists.flatMap((playlist) =>
    playlist.id === fallbackPlaylistId
      ? playlist.songs.map((song, songIndex) => ({
          playlistId: playlist.id,
          songIndex,
          song,
        }))
      : [],
  );
}

function createShuffledPlaybackQueue(queue: PlaybackQueueEntry[], preferredFirstSongId?: string | null) {
  if (queue.length <= 1) {
    return queue;
  }

  const pending = [...queue];
  let firstEntry: PlaybackQueueEntry | undefined;

  if (preferredFirstSongId) {
    const preferredIndex = pending.findIndex((entry) => entry.song.id === preferredFirstSongId);
    if (preferredIndex >= 0) {
      firstEntry = pending.splice(preferredIndex, 1)[0];
    }
  }

  if (!firstEntry) {
    const firstIndex = Math.min(Math.floor(Math.random() * pending.length), pending.length - 1);
    firstEntry = pending.splice(firstIndex, 1)[0];
  }

  for (let index = pending.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.min(Math.floor(Math.random() * (index + 1)), index);
    [pending[index], pending[swapIndex]] = [pending[swapIndex], pending[index]];
  }

  return [firstEntry, ...pending];
}

function hasSameQueueSongs(left: PlaybackQueueEntry[], right: PlaybackQueueEntry[]) {
  if (left.length !== right.length) {
    return false;
  }

  const rightSongIds = new Set(right.map((entry) => entry.song.id));
  return left.every((entry) => rightSongIds.has(entry.song.id));
}

function createNativePlaybackQueueOptions(
  playlists: PlaylistGroup[],
  selectedPlaylistIds: string[],
  fallbackPlaylistId: string,
  currentSongId: string,
  playbackMode: PlaybackMode,
  queueEntries?: PlaybackQueueEntry[],
): {
  queue: NativeAudioQueueItem[];
  queueIndex: number;
  playbackMode: PlaybackMode;
} {
  const queue = (queueEntries ?? createPlaybackQueue(playlists, selectedPlaylistIds, fallbackPlaylistId)).flatMap(
    (entry) => {
      if (!entry.song.nativeUri) {
        return [];
      }

      const playlistName =
        playlists.find((playlist) => playlist.id === entry.playlistId)?.name ?? DEFAULT_PLAYLIST_NAME;
      return [
        {
          songId: entry.song.id,
          playlistId: entry.playlistId,
          songIndex: entry.songIndex,
          uri: entry.song.nativeUri,
          title: entry.song.name,
          playlist: playlistName,
          mimeType: entry.song.type,
          duration: entry.song.duration,
        },
      ];
    },
  );

  return {
    queue,
    queueIndex: queue.findIndex((entry) => entry.songId === currentSongId),
    playbackMode: playbackMode === 'shuffle' ? 'repeat-all' : playbackMode,
  };
}

let clonedSongSequence = 0;

function createClonedSongId(sourceId: string): string {
  clonedSongSequence += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${sourceId}-copy-${crypto.randomUUID()}`;
  }
  return `${sourceId}-copy-${Date.now()}-${clonedSongSequence}`;
}
