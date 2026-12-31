import { ramp, cancelRamp } from '../lib/fade';
import {
  getNativeAudioPlayer,
  type NativeAudioPlayerEvent,
  type NativeAudioPlayerEventPayload,
  type NativePluginListenerHandle,
} from '../lib/nativeBridge';
import { useCallback, useEffect, useRef, useState } from 'react';
import { read, save, type Selection } from './catalog';

export function position(id: number) {
  const time = read('time.' + id, 0);
  return Number.isFinite(time) && time > 0 ? time : 0;
}

type PodcastSession =
  | {
      native: false;
      audio: HTMLAudioElement;
      close: (ended?: boolean) => void;
    }
  | {
      native: true;
      songId: string;
      close: (ended?: boolean, skipNativePause?: boolean) => void;
    };

export function usePodcast(beforePlay: () => void, onEnd?: () => void) {
  const [volume, setVolume] = useState(0.85);
  const level = useRef(volume);
  level.current = volume;
  const end = useRef(onEnd);
  end.current = onEnd;
  const [item, setItem] = useState(() => read<Selection | null>('last', null));
  const [time, setTime] = useState(() => (item ? position(item.episode.id) : 0));
  const [duration, setDuration] = useState(item?.episode.seconds ?? 0);
  const [rate, setRate] = useState(() => read<number>('speed', 1));
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'failed'>('idle');
  const session = useRef<PodcastSession | null>(null);

  const stop = useCallback(() => {
    if (!session.current) return;
    session.current.close();
    setStatus('idle');
  }, []);

  useEffect(() => {
    const native = getNativeAudioPlayer();
    if (native) {
      let canceled = false;
      void native
        .getState()
        .then((state) => {
          if (canceled || state.source !== 'podcasts' || !state.isPlaying) return;
          if (Number.isFinite(state.currentTime) && state.currentTime > 0) {
            setTime(Math.floor(state.currentTime));
          }
          if (Number.isFinite(state.duration) && state.duration > 0) {
            setDuration(state.duration);
          }
          setStatus('playing');
        })
        .catch(() => {});
      return () => {
        canceled = true;
      };
    }
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('pagehide', stop);
      session.current?.close();
    };
  }, [stop]);

  function play(next: Selection) {
    const { episode } = next;
    if (!episode.audio.startsWith('https://')) return;
    stop();
    beforePlay();
    setItem(next);
    setStatus('loading');
    const offset = position(episode.id);
    setTime(offset);
    setDuration(episode.seconds);
    const key = 'time.' + episode.id;
    const native = getNativeAudioPlayer();

    if (native) {
      const songId = 'podcast:' + episode.id;
      const listenerHandles: NativePluginListenerHandle[] = [];
      let checkpoint = offset;
      let latestTime = offset;
      let started = false;
      let closed = false;
      let timeout: number;

      const isCurrent = () => !closed && session.current?.native === true && session.current.songId === songId;
      const matchesEvent = (event?: NativeAudioPlayerEventPayload) =>
        isCurrent() && (!event?.source || event.source === 'podcasts') && (!event?.songId || event.songId === songId);

      function close(ended = false, skipNativePause = false) {
        if (!isCurrent()) return;
        closed = true;
        session.current = null;
        window.clearTimeout(timeout);
        if (ended || started) save(key, ended ? 0 : Math.floor(latestTime));
        listenerHandles.forEach((handle) => {
          void handle.remove();
        });
        listenerHandles.length = 0;
        if (!skipNativePause) {
          void native!.pause({ source: 'podcasts' });
        }
      }

      function fail() {
        if (!isCurrent()) return;
        close();
        setStatus('failed');
      }

      function wait() {
        if (!isCurrent()) return;
        setStatus('loading');
        window.clearTimeout(timeout);
        timeout = window.setTimeout(fail, 20000);
      }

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

      session.current = { native: true, songId, close };

      registerListener('play', (event) => {
        if (!matchesEvent(event)) return;
        window.clearTimeout(timeout);
        started = true;
        save('last', next);
        setStatus('playing');
      });
      registerListener('progress', (event) => {
        if (!matchesEvent(event)) return;
        if (typeof event?.duration === 'number' && Number.isFinite(event.duration) && event.duration > 0) {
          setDuration(event.duration);
        }
        if (event?.playbackState === 'buffering' && event?.playWhenReady) {
          wait();
          return;
        }
        if (event?.isPlaying && !started) {
          window.clearTimeout(timeout);
          started = true;
          save('last', next);
          setStatus('playing');
        }
        if (!started || typeof event?.currentTime !== 'number' || !Number.isFinite(event.currentTime)) return;
        const seconds = Math.floor(event.currentTime);
        latestTime = seconds;
        setTime(seconds);
        if (Math.abs(seconds - checkpoint) >= 5) {
          checkpoint = seconds;
          save(key, seconds);
        }
      });
      registerListener('pause', (event) => {
        if (!matchesEvent(event)) return;
        if (!event?.playWhenReady && !event?.ended) {
          close(false, true);
          setStatus('idle');
        }
      });
      registerListener('ended', (event) => {
        if (!matchesEvent(event)) return;
        close(true, true);
        end.current?.();
        setTime(0);
        setStatus('idle');
        save('last', null);
      });
      registerListener('error', (event) => {
        if (!matchesEvent(event)) return;
        fail();
      });

      wait();
      void native
        .load({
          source: 'podcasts',
          uri: episode.audio,
          songId,
          title: episode.title,
          artist: next.show.name,
          playlist: next.show.name,
          artworkUri: next.show.image,
          volume: level.current,
          initialPosition: offset,
          playbackRate: rate,
          playbackMode: 'sequence',
        })
        .then((res) => {
          if (isCurrent() && Number.isFinite(res?.duration) && res.duration > 0) {
            setDuration(res.duration);
          }
          if (isCurrent()) return native.play();
        })
        .catch(fail);
      return;
    }

    const audio = new Audio();
    const isCurrent = () => session.current?.native === false && session.current.audio === audio;
    let checkpoint = offset;
    let started = false;
    let timeout: number;

    function close(ended = false) {
      if (!isCurrent()) return;
      session.current = null;
      window.clearTimeout(timeout);
      if (ended || started) save(key, ended ? 0 : Math.floor(audio.currentTime));
      audio.onended = audio.onerror = audio.onpause = audio.onplaying = audio.onwaiting = null;
      audio.ontimeupdate = audio.onloadedmetadata = audio.ondurationchange = null;
      ramp(audio, 0, () => {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      });
    }
    function fail() {
      if (!isCurrent()) return;
      close();
      setStatus('failed');
    }
    function wait() {
      if (!isCurrent()) return;
      setStatus('loading');
      window.clearTimeout(timeout);
      timeout = window.setTimeout(fail, 20000);
    }
    session.current = { native: false, audio, close };
    audio.onwaiting = wait;
    audio.onerror = fail;
    audio.onloadedmetadata = () => {
      if (isCurrent() && offset && (!Number.isFinite(audio.duration) || offset < audio.duration)) {
        audio.currentTime = offset;
      }
    };
    audio.ondurationchange = () => {
      if (isCurrent() && Number.isFinite(audio.duration)) setDuration(audio.duration);
    };
    audio.onplaying = () => {
      if (!isCurrent()) return;
      window.clearTimeout(timeout);
      ramp(audio, level.current);
      started = true;
      save('last', next);
      setStatus('playing');
    };
    audio.ontimeupdate = () => {
      if (!isCurrent() || !started) return;
      const seconds = Math.floor(audio.currentTime);
      setTime(seconds);
      if (Math.abs(seconds - checkpoint) >= 5) {
        checkpoint = seconds;
        save(key, seconds);
      }
    };
    audio.onpause = () => {
      if (isCurrent() && !audio.ended) stop();
    };
    audio.onended = () => {
      if (!isCurrent()) return;
      close(true);
      end.current?.();
      setTime(0);
      setStatus('idle');
      save('last', null);
    };
    wait();
    audio.volume = 0;
    audio.src = episode.audio;
    audio.playbackRate = rate;
    void audio.play().catch(fail);
  }

  function seek(seconds: number) {
    if (!item || !duration) return;
    const t = Math.max(0, Math.min(seconds, duration));
    if (session.current) {
      if (session.current.native) {
        void getNativeAudioPlayer()?.seek({ position: t, source: 'podcasts' });
      } else {
        session.current.audio.currentTime = t;
      }
    }
    save('time.' + item.episode.id, Math.floor(t));
    setTime(t);
  }

  function changeRate(speed: number) {
    if (session.current) {
      if (session.current.native) {
        void getNativeAudioPlayer()?.setPlaybackRate?.({ rate: speed, source: 'podcasts' });
      } else {
        session.current.audio.playbackRate = speed;
      }
    }
    save('speed', speed);
    setRate(speed);
  }

  return {
    item,
    time,
    duration,
    status,
    active: status === 'playing' || status === 'loading',
    volume,
    changeVolume: (v: number) => {
      setVolume(v);
      if (session.current) {
        if (session.current.native) {
          void getNativeAudioPlayer()?.setVolume({ volume: v, source: 'podcasts' });
        } else {
          cancelRamp(session.current.audio);
          session.current.audio.volume = v;
        }
      }
    },
    rate,
    play,
    stop,
    seek,
    changeRate,
  };
}

export type PodcastPlayer = ReturnType<typeof usePodcast>;
