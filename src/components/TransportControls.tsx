import { useState } from 'react';
import {
  Pause,
  Square,
  Play,
  SkipBack,
  SkipForward,
  Expand,
  ListMusic,
  Timer,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { formatDuration } from '../lib/format';
import { Cover, SongStar } from './RadioView';
import { Like } from './Playlist';
import type { Local } from './QueueDrawer';
import type { Transport } from '../hooks/useTransport';
import type { PodcastPlayer } from '../podcasts/usePodcast';
import type { RadioPlayer } from '../radio/types';
import { showUrl } from '../podcasts/catalog';

export function Art({ t }: { t: Transport }) {
  return (
    <span className="art" style={{ backgroundImage: 'url("' + t.url + '")' }}>
      {t.station && <Cover station={t.station} />}
    </span>
  );
}
export function Seek({ t }: { t: Transport }) {
  const [hover, setHover] = useState<number>();
  if (t.station) return null;
  return (
    <div
      className="seek"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setHover(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
      }}
      onPointerLeave={() => setHover(undefined)}
    >
      {hover !== undefined && t.duration > 0 && (
        <output style={{ left: 'clamp(25px,' + hover * 100 + '%,100% - 25px)' }}>
          {formatDuration(hover * t.duration)}
        </output>
      )}
      <input
        aria-label={t.source === 'podcasts' ? '播客播放进度' : '播放进度'}
        type="range"
        min={0}
        step={0.1}
        max={t.duration || 1}
        disabled={!t.duration}
        value={Math.min(t.time, t.duration)}
        onChange={(e) => t.seek(+e.target.value)}
        style={{ backgroundSize: (t.time / (t.duration || 1)) * 100 + '% var(--line)' }}
      />
    </div>
  );
}
export function Buttons({ t }: { t: Transport }) {
  const pod = t.source === 'podcasts';
  return (
    <div className="buttons">
      <button
        aria-label={pod ? '后退15秒' : t.station ? '切到上一台' : '上一首'}
        disabled={t.disabled}
        onClick={t.previous}
      >
        {pod ? <RotateCcw /> : <SkipBack />}
      </button>
      <button
        aria-label={t.pending ? '取消当前连接' : t.failed ? '重新收听' : t.playing ? '暂停当前播放' : '开始收听'}
        className="round"
        disabled={t.disabled}
        onClick={t.toggle}
      >
        {t.pending ? <Square /> : t.failed ? <RotateCw /> : t.playing ? <Pause /> : <Play />}
      </button>
      <button
        aria-label={pod ? '前进15秒' : t.station ? '切到下一台' : '下一首'}
        disabled={t.disabled}
        onClick={t.next}
      >
        {pod ? <RotateCw /> : <SkipForward />}
      </button>
    </div>
  );
}
export function Speed({ pod }: { pod: PodcastPlayer }) {
  return (
    <select aria-label="播客倍速" value={pod.rate} onChange={(e) => pod.changeRate(+e.target.value)}>
      {[0.75, 1, 1.25, 1.5, 1.75, 2].map((v) => (
        <option key={v} value={v}>
          {v}×
        </option>
      ))}
    </select>
  );
}
export function VolumeControl({ t, toggleMute, immersive = false }: {
  t: Transport;
  toggleMute: () => void;
  immersive?: boolean;
}) {
  const action = t.volume ? '静音' : '取消静音';
  return (
    <div className={immersive ? 'immersive-volume' : 'dock-volume'}>
      <button onClick={toggleMute} aria-label={(immersive ? '沉浸页' : '播放栏') + action} title={action + ' (M)'}>
        {t.volume ? <Volume2 /> : <VolumeX />}
      </button>
      <input
        type="range"
        aria-label={immersive ? '沉浸页音量' : '音量'}
        min="0"
        max="1"
        step=".01"
        value={t.volume}
        onChange={(event) => t.setVolume(+event.target.value)}
        style={{ backgroundSize: t.volume * 100 + '% 4px' }}
      />
    </div>
  );
}

export function TransportControls({
  toggleMute,
  t,
  p,
  pod,
  radio,
  expand,
  queue,
  sleep,
  label,
}: {
  t: Transport;
  p: Local;
  pod: PodcastPlayer;
  radio: RadioPlayer;
  expand: () => void;
  queue?: () => void;
  sleep: () => void;
  label: string;
  toggleMute: () => void;
}) {
  return (
    <aside className="dock" aria-label={t.pending ? '正在连接电台' : t.playing ? '正在收听' : '播放舱'}>
      <Seek t={t} />
      <div className="dock-start">
        <button className="track" onClick={expand} aria-label="展开沉浸播放页">
          <Art t={t} />
          <span>
            <strong>{t.title}</strong>
            <small>{t.detail}</small>
          </span>
        </button>
        {t.source === 'local' && p.currentSong && <Like player={p} song={p.currentSong} />}
        {t.station && radio.title && radio.recent[0] && <SongStar radio={radio} entry={radio.recent[0]} />}
        {t.source === 'podcasts' && pod.item && pod.status === 'failed' && (
          <a
            className="danger"
            href={showUrl(pod.item.show.id, pod.item.episode.id)}
            target="_blank"
            rel="noreferrer"
          >
            音频无法播放，打开官方单集页
          </a>
        )}
      </div>
      <Buttons t={t} />
      <div className="dock-end">
        {!t.station && <small>{formatDuration(t.time)} / {formatDuration(t.duration)}</small>}
        {t.source === 'podcasts' && <Speed pod={pod} />}
        <button className="timer" onClick={sleep} title={label}>
          <Timer />
          {label === '睡眠定时' ? '' : label}
        </button>
        <VolumeControl t={t} toggleMute={toggleMute} />
        {queue && (
          <button onClick={queue} title="播放队列 (Q)" aria-label="播放队列">
            <ListMusic />
          </button>
        )}
        <button className="expand" onClick={expand} title="展开 (L)" aria-label="展开播放页">
          <Expand />
        </button>
      </div>
    </aside>
  );
}
