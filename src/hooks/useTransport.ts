import { useEffect, useRef } from 'react';
import type { Local } from '../components/QueueDrawer';
import type { RadioPlayer } from '../radio/types';
import type { PodcastPlayer } from '../podcasts/usePodcast';
import { stationImage } from '../components/AmbientBackground';
import { fallback } from './useArtwork';
import { Capacitor } from '@capacitor/core';
export type Source = 'local' | 'radio' | 'podcasts';
export function transport(source: Source, p: Local, r: RadioPlayer, b: PodcastPlayer, cover: string) {
  const item = b.item;
  if (source === 'podcasts' && item)
    return {
      source,
      rate: b.rate,
      title: item.episode.title,
      detail: item.show.name,
      url: item.show.image || fallback,
      playing: b.active,
      time: b.time,
      duration: b.duration,
      seek: b.seek,
      volume: b.volume,
      setVolume: b.changeVolume,
      toggle: () => (b.active ? b.stop() : b.play(item)),
      next: () => b.seek(b.time + 15),
      previous: () => b.seek(b.time - 15),
      station: undefined,
      disabled: false,
    };
  if (source === 'radio')
    return {
      source,
      title: r.current.name,
      detail: r.status === '直播中' && r.title ? r.title : r.status,
      pending: r.active && r.status !== '直播中',
      failed: r.status === '连接失败',
      url: stationImage(r.current),
      playing: r.active,
      time: 0,
      duration: 0,
      seek: () => {},
      volume: r.muted ? 0 : r.volume,
      toggleMute: r.toggleMute,
      setVolume: r.setVolume,
      toggle: r.togglePlay,
      next: r.next,
      previous: r.previous,
      station: r.current,
      disabled: false,
    };
  const song = p.currentSong;
  return {
    source: 'local' as const,
    title: song?.name || '本地音乐',
    detail: song
      ? [song.artist, song.album].filter(Boolean).join(' · ') || p.currentPlaylistName
      : '导入本地音乐',
    url: cover,
    playing: p.isPlaying,
    time: p.currentTime,
    duration: p.duration,
    seek: p.seek,
    volume: p.volume,
    setVolume: p.setVolumeLevel,
    toggle: p.togglePlay,
    next: p.next,
    previous: p.previous,
    station: undefined,
    disabled: !p.canPlay,
  };
}
export type Transport = ReturnType<typeof transport>;
export function useTransport(
  t: Transport,
  actions: { enabled: boolean; queue?: () => void; expand: () => void; search: () => void; escape: () => void; help: () => void },
) {
  const saved = useRef({ local: 0.75, podcasts: 0.75 });
  function toggleMute() {
    if (t.source === 'radio') return t.toggleMute();
    if (t.volume > 0) {
      saved.current[t.source] = t.volume;
      t.setVolume(0);
    } else {
      t.setVolume(saved.current[t.source]);
    }
  }
  useEffect(() => {
    if (!navigator.mediaSession?.setPositionState || Capacitor.isNativePlatform()) return;
    try {
      navigator.mediaSession.setPositionState(
        actions.enabled && t.duration > 0
          ? {
              duration: t.duration,
              position: Math.max(0, Math.min(t.duration, t.time)),
              playbackRate: t.rate ?? 1,
            }
          : undefined,
      );
    } catch {}
  }, [actions.enabled, t.duration, t.time, t.rate]);
  const ref = useRef(t);
  ref.current = t;
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.isComposing) return;
      const target = e.target as HTMLElement;
      const k = e.key.toLowerCase();
      if (document.querySelector('dialog[open]')) {
        if (k === 'q' && document.querySelector('.drawer[open]')) actions.queue?.();
        return;
      }
      if (k === 'escape') {
        actions.escape();
        return;
      }
      if (
        target.isContentEditable ||
        target.matches?.('input,textarea,select') ||
        document.querySelector('.search-modal')
      )
        return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (!actions.enabled && k !== '?' && !(ctrl && k === 'k')) return;
      if (ctrl && !['k', 'arrowright', 'arrowleft'].includes(k)) return;
      switch (k) {
        case ' ':
          if (!e.repeat && !t.disabled) t.toggle();
          break;
        case 'arrowleft':
          ctrl ? t.previous() : t.seek(t.time - 5);
          break;
        case 'arrowright':
          ctrl ? t.next() : t.seek(t.time + 5);
          break;
        case 'arrowup':
          t.setVolume(Math.min(1, t.volume + 0.05));
          break;
        case 'arrowdown':
          t.setVolume(Math.max(0, t.volume - 0.05));
          break;
        case 'm':
          if (!e.repeat) toggleMute();
          break;
        case 'l':
          actions.expand();
          break;
        case 'q':
          actions.queue?.();
          break;
        case 'k':
          if (!ctrl) return;
          actions.search();
          break;
        case '?':
          actions.help();
          break;
        default:
          return;
      }
      e.preventDefault();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [actions, t]);
  useEffect(() => {
    if (!navigator.mediaSession || Capacitor.isNativePlatform()) return;
    const session = navigator.mediaSession;
    if (!actions.enabled) {
      session.metadata = null;
      session.playbackState = 'none';
      return;
    }
    try {
      session.metadata = new MediaMetadata({
        title: t.title,
        artist: t.detail,
        artwork: [{ src: new URL(t.url, location.href).href }],
      });
      session.playbackState = t.playing ? 'playing' : 'paused';
    } catch {}
    const handlers: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
      play: () => {
        if (!ref.current.playing) ref.current.toggle();
      },
      pause: () => {
        if (ref.current.playing) ref.current.toggle();
      },
      nexttrack: () => ref.current.next(),
      previoustrack: () => ref.current.previous(),
      seekto: (e) => ref.current.seek(e.seekTime ?? 0),
      seekbackward: () => ref.current.seek(ref.current.time - 5),
      seekforward: () => ref.current.seek(ref.current.time + 5),
    };
    function register(clear = false) {
      for (const key of Object.keys(handlers) as MediaSessionAction[])
        try {
          session.setActionHandler(key, clear ? null : handlers[key]!);
        } catch {}
    }
    register();
    return () => register(true);
  }, [actions.enabled, t.title, t.detail, t.url, t.playing]);
  return toggleMute;
}
