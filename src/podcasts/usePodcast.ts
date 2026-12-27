import { ramp, cancelRamp } from '../lib/fade';
import { useCallback, useEffect, useRef, useState } from 'react';
import { read, save, type Selection } from './catalog';

export function position(id: number) {
  const time = read('time.' + id, 0);
  return Number.isFinite(time) && time > 0 ? time : 0;
}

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
  const session = useRef<{ audio: HTMLAudioElement; close: (ended?: boolean) => void } | null>(null);

  const stop = useCallback(() => {
    if (!session.current) return;
    session.current.close();
    setStatus('idle');
  }, []);

  useEffect(() => {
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
    const audio = new Audio();
    const isCurrent = () => session.current?.audio === audio;
    const key = 'time.' + episode.id;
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
    session.current = { audio, close };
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
    if (session.current) session.current.audio.currentTime = t;
    save('time.' + item.episode.id, Math.floor(t));
    setTime(t);
  }

  function changeRate(speed: number) {
    if (session.current) session.current.audio.playbackRate = speed;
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
        cancelRamp(session.current.audio);
        session.current.audio.volume = v;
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
