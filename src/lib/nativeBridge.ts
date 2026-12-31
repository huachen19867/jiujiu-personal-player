import type { NativeAudioAsset } from './musicFiles';

export interface NativeMusicPickerResult {
  songs: NativeAudioAsset[];
  message?: string;
  tooMany?: boolean;
  count?: number;
}

export interface NativeMusicPickerPlugin {
  pickAudioFiles: (options?: { single: boolean }) => Promise<NativeMusicPickerResult>;
  saveAudioCopy?: (options: { uri: string }) => Promise<{ saved: boolean }>;
  pickAudioFolder?: () => Promise<NativeMusicPickerResult>;
  scanAudioFiles?: () => Promise<NativeMusicPickerResult>;
}

export type NativeAudioSource = 'local' | 'radio' | 'podcasts';

export interface NativeAudioQueueItem {
  songId: string;
  playlistId: string;
  songIndex: number;
  uri: string;
  title: string;
  playlist: string;
  mimeType?: string;
  duration?: number;
}

export interface NativeAudioPlayerState {
  source?: NativeAudioSource;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  playWhenReady?: boolean;
  playbackState?: 'idle' | 'buffering' | 'ready' | 'ended';
  playbackRate?: number;
  ended: boolean;
  songId?: string;
  playlistId?: string;
  songIndex?: number;
  title?: string;
  artist?: string;
  playlist?: string;
}

export interface NativePluginListenerHandle {
  remove: () => Promise<void> | void;
}

export type NativeAudioPlayerEvent = 'ended' | 'play' | 'pause' | 'trackChanged' | 'progress' | 'error';

export interface NativeAudioPlayerEventPayload {
  source?: NativeAudioSource;
  currentTime?: number;
  duration?: number;
  isPlaying?: boolean;
  playWhenReady?: boolean;
  playbackState?: 'idle' | 'buffering' | 'ready' | 'ended';
  playbackRate?: number;
  ended?: boolean;
  songId?: string;
  playlistId?: string;
  songIndex?: number;
  title?: string;
  artist?: string;
  playlist?: string;
  message?: string;
  errorCode?: number | string;
}

export interface NativeAudioPlayerPlugin {
  load: (options: {
    uri: string;
    volume: number;
    source?: NativeAudioSource;
    mimeType?: string;
    title?: string;
    artist?: string;
    playlist?: string;
    artworkUri?: string;
    songId?: string;
    playlistId?: string;
    songIndex?: number;
    initialPosition?: number;
    playbackRate?: number;
    queue?: NativeAudioQueueItem[];
    queueIndex?: number;
    playbackMode?: string;
  }) => Promise<{ duration: number }>;
  play: () => Promise<void>;
  pause: (options?: { source?: NativeAudioSource }) => Promise<void>;
  stop?: (options?: { source?: NativeAudioSource }) => Promise<void>;
  next?: () => Promise<void>;
  previous?: () => Promise<void>;
  seek: (options: { position: number; source?: NativeAudioSource }) => Promise<void>;
  setVolume: (options: { volume: number; source?: NativeAudioSource }) => Promise<void>;
  setPlaybackRate?: (options: { rate: number; source?: NativeAudioSource }) => Promise<void>;
  updateMetadata?: (options: {
    source?: NativeAudioSource;
    title?: string;
    artist?: string;
    playlist?: string;
    artworkUri?: string;
  }) => Promise<void>;
  setQueue?: (options: {
    queue: NativeAudioQueueItem[];
    queueIndex: number;
    playbackMode: string;
  }) => Promise<void>;
  setPlaybackMode?: (options: { playbackMode: string }) => Promise<void>;
  getState: () => Promise<NativeAudioPlayerState>;
  addListener?: (
    eventName: NativeAudioPlayerEvent,
    listener: (event?: NativeAudioPlayerEventPayload) => void,
  ) => Promise<NativePluginListenerHandle> | NativePluginListenerHandle;
  release?: () => Promise<void>;
}

type CapacitorGlobal = typeof globalThis & {
  Capacitor?: {
    Plugins?: Record<string, unknown>;
  };
};

export function getNativeMusicPicker() {
  return getPlugin<NativeMusicPickerPlugin>('LocalMusicPicker');
}

export function getNativeAudioPlayer() {
  return getPlugin<NativeAudioPlayerPlugin>('NativeAudioPlayer');
}

function getPlugin<T>(name: string): T | null {
  const plugin = (globalThis as CapacitorGlobal).Capacitor?.Plugins?.[name];
  return plugin ? (plugin as T) : null;
}
