import { ramp, cancelRamp } from '../lib/fade';
import {
  getNativeAudioPlayer,
  type NativeAudioPlayerEvent,
  type NativeAudioPlayerEventPayload,
  type NativeAudioPlayerPlugin,
  type NativePluginListenerHandle,
} from '../lib/nativeBridge';
import { asset, enhanced } from '../lib/publicAsset';
import { watchSong } from './metadata';
import type { RadioPlayer, Station } from './types';

interface HlsLibrary {
  new (options: { enableWorker: boolean; backBufferLength: number; liveSyncDurationCount: number }): {
    on(event: string, callback: (event: string, data: { fatal: boolean }) => void): void;
    loadSource(url: string): void;
    attachMedia(audio: HTMLAudioElement): void;
    destroy(): void;
  };
  isSupported(): boolean;
  Events: { ERROR: string };
}

let pendingHls: Promise<HlsLibrary> | undefined;
function loadHls() {
  if (!pendingHls) {
    pendingHls = new Promise<HlsLibrary>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = asset('/radio/hls.light.min.js');
      script.onload = () => {
        const lib = (window as Window & { Hls?: HlsLibrary }).Hls;
        if (lib) resolve(lib);
        else reject(Error('HLS 加载失败'));
      };
      script.onerror = () => reject(Error('HLS 加载失败'));
      document.head.append(script);
    }).catch((error) => {
      pendingHls = undefined;
      throw error;
    });
  }
  return pendingHls;
}

// Infinite MP3 responses occasionally stay at HAVE_NOTHING in desktop Edge.
// Feed MSE directly there, keeping only a short rolling history.
function streamMp3(audio: HTMLAudioElement, url: string, signal: AbortSignal, failed: (error: unknown) => void) {
  const source = new MediaSource();
  const blob = URL.createObjectURL(source);
  signal.addEventListener('abort', () => URL.revokeObjectURL(blob), { once: true });
  source.addEventListener(
    'sourceopen',
    async () => {
      if (signal.aborted) return;
      try {
        const buffer = source.addSourceBuffer('audio/mpeg');
        const response = await fetch(url, { signal, cache: 'no-store' });
        if (!response.ok || !response.body) throw Error('HTTP ' + response.status);
        const reader = response.body.getReader();
        function update(action: () => void) {
          return new Promise<void>((resolve, reject) => {
            buffer.onupdateend = () => resolve();
            buffer.onerror = buffer.onabort = () => reject(Error('MP3 解析失败'));
            action();
          });
        }
        let trimAt = 90;
        while (!signal.aborted) {
          const { value, done } = await reader.read();
          if (done) throw Error('直播流已结束');
          if (signal.aborted) return;
          if (audio.currentTime >= trimAt) {
            await update(() => buffer.remove(0, audio.currentTime - 30));
            trimAt = audio.currentTime + 60;
          }
          await update(() => buffer.appendBuffer(value));
        }
      } catch (error) {
        if (!signal.aborted) failed(error);
      }
    },
    { once: true },
  );
  audio.src = blob;
}

interface StreamEvents {
  status: (status: RadioPlayer['status']) => void;
  title: (title: string) => void;
  paused: () => void;
  failed: (message: string, allowSkip: boolean) => void;
}

export interface LiveStream {
  close: () => void;
  setLevel: (volume: number, muted: boolean) => void;
}

function openNativeStream(
  native: NativeAudioPlayerPlugin,
  station: Station,
  urls: string[],
  initialVolume: number,
  initialMuted: boolean,
  events: StreamEvents,
): LiveStream {
  const songId = 'radio:' + station.id;
  let volume = initialVolume;
  let muted = initialMuted;
  let attempt = 0;
  let source = 0;
  let watchdog: number | undefined;
  let closed = false;
  let liveAt: number | undefined;
  let waiting = false;
  let metaController: AbortController | undefined;
  const listenerHandles: NativePluginListenerHandle[] = [];

  const isCurrentEvent = (event?: NativeAudioPlayerEventPayload) =>
    !closed && (!event?.source || event.source === 'radio') && (!event?.songId || event.songId === songId);

  const registerListener = (
    eventName: NativeAudioPlayerEvent,
    listener: (event?: NativeAudioPlayerEventPayload) => void,
  ) => {
    if (!native.addListener) return;
    void Promise.resolve(native.addListener(eventName, listener)).then((handle) => {
      if (!handle) return;
      if (closed) {
        void handle.remove();
        return;
      }
      listenerHandles.push(handle);
    });
  };

  function cleanupMeta() {
    metaController?.abort();
    metaController = undefined;
  }

  function startWatchingSong() {
    if (liveAt !== undefined || closed) return;
    liveAt = Date.now();
    cleanupMeta();
    metaController = new AbortController();
    const signal = metaController.signal;
    try {
      watchSong(
        station,
        (title) => {
          if (closed || signal.aborted) return;
          events.title(title);
          void native.updateMetadata?.({
            source: 'radio',
            title: station.name,
            artist: title,
            playlist: '花音电台',
          });
        },
        signal,
        false,
      );
    } catch {
      /* Metadata is optional. */
    }
  }

  function markPlaying() {
    if (closed) return;
    waiting = false;
    window.clearTimeout(watchdog);
    events.status('直播中');
    startWatchingSong();
  }

  function wait(hls: boolean) {
    if (closed || waiting) return;
    waiting = true;
    const timeout = hls ? 23000 : station.zeno ? 18000 : liveAt !== undefined ? 15000 : 10000;
    watchdog = window.setTimeout(() => fail('连接超时'), timeout);
    if (liveAt !== undefined) events.status('缓冲中');
  }

  function fail(reason: string) {
    if (closed) return;
    window.clearTimeout(watchdog);
    waiting = false;
    cleanupMeta();
    if (!navigator.onLine) {
      events.failed('网络已断开，联网后请重试。', false);
      return;
    }
    if (liveAt !== undefined && Date.now() - liveAt >= 30000) {
      attempt = 0;
    }
    const maxRetries = urls.length > 2 ? 2 : 1;
    if (attempt >= maxRetries) {
      events.failed(reason + '，请重试或换台。', true);
      return;
    }
    const previousUrl = urls[source];
    source = (source + 1) % urls.length;
    attempt += 1;
    watchdog = window.setTimeout(connect, attempt === 1 ? 350 : 700);
    events.status(urls[source] === previousUrl ? '重新连接' : '切换线路');
  }

  registerListener('play', (event) => {
    if (!isCurrentEvent(event)) return;
    markPlaying();
  });
  registerListener('progress', (event) => {
    if (!isCurrentEvent(event)) return;
    if (event?.isPlaying) {
      markPlaying();
    } else if (event?.playbackState === 'buffering' && event?.playWhenReady) {
      const url = urls[source];
      const hls = url === station.url ? Boolean(station.hls) : url.endsWith('.m3u8');
      wait(hls);
    }
  });
  registerListener('pause', (event) => {
    if (!isCurrentEvent(event)) return;
    if (!event?.playWhenReady) events.paused();
  });
  registerListener('ended', (event) => {
    if (!isCurrentEvent(event)) return;
    fail('电台中断了直播');
  });
  registerListener('error', (event) => {
    if (!isCurrentEvent(event)) return;
    fail(event?.message ? '直播流连接失败' : '直播流连接失败');
  });

  function connect() {
    if (closed) return;
    const url = urls[source];
    const hls = url === station.url ? Boolean(station.hls) : url.endsWith('.m3u8');
    waiting = false;
    window.clearTimeout(watchdog);
    wait(hls);
    void native
      .load({
        source: 'radio',
        uri: url,
        songId,
        title: station.name,
        artist: station.genre || '花音电台',
        playlist: '花音电台',
        mimeType: hls ? 'application/x-mpegURL' : undefined,
        volume: muted ? 0 : volume,
        playbackMode: 'sequence',
      })
      .then(() => {
        if (!closed) return native.play();
      })
      .catch(() => fail('直播流无法播放'));
  }

  connect();
  return {
    close() {
      if (closed) return;
      closed = true;
      window.clearTimeout(watchdog);
      cleanupMeta();
      listenerHandles.forEach((handle) => {
        void handle.remove();
      });
      listenerHandles.length = 0;
      if (native.stop) {
        void native.stop({ source: 'radio' });
      } else {
        void native.pause({ source: 'radio' });
      }
    },
    setLevel(level, isMuted) {
      volume = level;
      muted = isMuted;
      if (!closed) {
        void native.setVolume({ volume: isMuted ? 0 : level, source: 'radio' });
      }
    },
  };
}

// A station owns one retry budget. Closing it retires the current attempt and
// any pending backoff, including when no audio element is currently playing.
export function openStream(station: Station, volume: number, muted: boolean, events: StreamEvents): LiveStream {
  const native = getNativeAudioPlayer();
  const urls = [station.url];
  const relay = '/stream/' + station.id;
  if (!native && enhanced && station.interval) urls.unshift(relay);
  if (station.backup) urls.push(!native && enhanced && station.id === 'jpop' ? relay : station.backup);
  if (station.soma) {
    // Keep each channel's advertised bitrate on alternate mirrors.
    const mirror = new URL(station.url);
    for (const host of ['ice6', 'ice4', 'ice2']) {
      mirror.hostname = host + '.somafm.com';
      if (!urls.includes(mirror.href)) urls.push(mirror.href);
    }
  }
  if (native) {
    return openNativeStream(native, station, urls, volume, muted, events);
  }
  let attempt = 0;
  let source = 0;
  let nativeOnly = false;
  let nativeRetry = false;
  let watchdog: number | undefined;
  let current: HTMLAudioElement | undefined;
  let retire: () => void;

  function connect() {
    const audio = (current = new Audio());
    const url = urls[source];
    // NTS can switch from a continuous MP3 feed to an HLS mirror.
    const hls = url === station.url ? station.hls : url.endsWith('.m3u8');
    const controller = new AbortController();
    const signal = controller.signal;
    const buffered =
      !hls &&
      !nativeOnly &&
      !station.direct &&
      station.id !== 'mellow' &&
      station.id !== 'jpop' &&
      /Edg\//.test(navigator.userAgent) &&
      window.MediaSource?.isTypeSupported?.('audio/mpeg');
    let liveAt: number | undefined;
    let waiting = false;
    audio.volume = 0;
    audio.muted = muted;
    let retired = false;
    retire = () => {
      if (retired) return;
      retired = true;
      current = undefined;
      audio.onerror = audio.onended = audio.onwaiting = audio.onplaying = audio.onpause = null;
      ramp(audio, 0, () => {
        controller.abort();
        audio.pause();
        audio.removeAttribute?.('src');
        audio.load?.();
      });
    };

    function fail(reason: string, error?: unknown) {
      if (retired) return;
      window.clearTimeout(watchdog);
      retire();
      if (error && typeof error === 'object' && 'name' in error && error.name === 'NotAllowedError') {
        events.failed('浏览器已阻止自动播放，请点击播放。', false);
        return;
      }
      if (!navigator.onLine) {
        events.failed('网络已断开，联网后请重试。', false);
        return;
      }
      if (liveAt !== undefined && Date.now() - liveAt >= 30000) {
        attempt = 0;
        nativeRetry = false;
      }
      // Try a second route once. A fetch blocked by CORS can still work in
      // native audio, so don't spend the alternate route on that fallback.
      const retryNative = buffered && error instanceof TypeError && !nativeRetry;
      if (retryNative) nativeRetry = true;
      const maxRetries = urls.length > 2 || (nativeRetry && urls.length > 1) ? 2 : 1;
      if (attempt >= maxRetries) {
        events.failed(reason + '，请重试或换台。', true);
        return;
      }
      if (!retryNative) source = (source + 1) % urls.length;
      nativeOnly = nativeRetry || Boolean(buffered && urls.length === 1);
      attempt += 1;
      watchdog = window.setTimeout(connect, attempt === 1 ? 350 : 700);
      events.status(urls[source] === url ? '重新连接' : '切换线路');
    }

    function wait() {
      // Repeated waiting events do not mean progress. Only playing can
      // end a wait and allow a new deadline for a subsequent buffer stall.
      if (retired || waiting) return;
      waiting = true;
      const timeout = hls ? 23000 : station.zeno ? 18000 : liveAt !== undefined ? 15000 : 8000;
      watchdog = window.setTimeout(() => fail('连接超时'), timeout);
      if (liveAt !== undefined) events.status('缓冲中');
    }

    audio.onerror = () => fail(audio.error?.code === 3 ? '音频解码失败' : '直播流连接失败');
    audio.onended = () => fail('电台中断了直播');
    audio.onwaiting = wait;
    audio.onpause = () => {
      if (!retired && !audio.error && !audio.ended) events.paused();
    };
    audio.onplaying = () => {
      if (retired) return;
      waiting = false;
      window.clearTimeout(watchdog);
      ramp(audio, volume);
      events.status('直播中');
      if (signal.aborted || liveAt !== undefined) return;
      liveAt = Date.now();
      try {
        watchSong(
          station,
          (title) => {
            if (!retired) events.title(title);
          },
          signal,
          url === relay,
        );
      } catch {
        /* Metadata is optional. */
      }
    };

    async function start() {
      if (hls && !audio.canPlayType('application/vnd.apple.mpegurl')) {
        const Hls = await loadHls();
        if (retired) return;
        if (!Hls.isSupported()) {
          fail('此浏览器无法播放 HLS 直播');
          return;
        }
        const hls = new Hls({ enableWorker: false, backBufferLength: 30, liveSyncDurationCount: 2 });
        signal.addEventListener('abort', () => hls.destroy(), { once: true });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) fail('直播加载失败');
        });
        hls.loadSource(url);
        hls.attachMedia(audio);
      } else if (buffered) {
        streamMp3(audio, url, signal, (error) => fail('直播流读取失败', error));
      } else {
        audio.src = url;
      }
      if (!retired) await audio.play();
    }
    wait();
    void start().catch((error) => fail('直播流无法播放', error));
  }

  connect();
  return {
    close() {
      window.clearTimeout(watchdog);
      retire();
    },
    setLevel(level, isMuted) {
      volume = level;
      muted = isMuted;
      if (current) {
        cancelRamp(current);
        current.volume = level;
        current.muted = isMuted;
      }
    },
  };
}
