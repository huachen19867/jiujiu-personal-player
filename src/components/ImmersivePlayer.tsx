import { presets, type useEqualizer } from '../hooks/useEqualizer';
import { useEffect, useState, useRef, useMemo } from 'react';
import { ChevronDown, Heart, ListMusic } from 'lucide-react';
import { Art, Buttons, Seek, Speed, VolumeControl } from './TransportControls';
import type { Transport } from '../hooks/useTransport';
import { parseLrc } from '../lib/lrcParser';
import type { PodcastPlayer } from '../podcasts/usePodcast';
import type { RadioPlayer } from '../radio/types';
import { countdownLabel, MarkMoment, SongStar } from './RadioView';
import { formatDuration } from '../lib/format';
function Lyrics({ text, t, importFile }: { text: string; t: Transport; importFile: (file: File) => void }) {
  const lines = useMemo(() => parseLrc(text), [text]);
  const ref = useRef<HTMLDivElement>(null);
  let index = -1;
  while (index + 1 < lines.length && lines[index + 1].time <= t.time) index++;
  useEffect(() => {
    const box = ref.current,
      el = box?.children[index] as HTMLElement;
    if (box && el)
      box.scrollTo?.({
        top: el.offsetTop - (box.clientHeight - el.clientHeight) / 2,
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
  }, [index, lines]);
  return (
    <div className="verse">
      {lines.length ? (
        <div className="lyrics-box" ref={ref}>
          {lines.map((l, i) => (
            <button
              className={i === index ? 'active' : Math.abs(i - index) === 1 ? 'near' : ''}
              key={i}
              onClick={() => t.seek(l.time)}
            >
              {l.text}
            </button>
          ))}
        </div>
      ) : (
        <p>{text || '纯音乐 / 暂无歌词'}</p>
      )}
      <label className="chip">
        导入 .lrc
        <input
          type="file"
          hidden
          accept=".lrc"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importFile(f);
            e.target.value = '';
          }}
        />
      </label>
    </div>
  );
}
export function ImmersivePlayer({
  t,
  toggleMute,
  lyrics,
  importFile,
  close,
  queue,
  radio,
  pod,
  format,
  eq,
}: {
  eq?: ReturnType<typeof useEqualizer>;
  t: Transport;
  toggleMute: () => void;
  lyrics: string;
  importFile: (file: File) => void;
  close: () => void;
  queue?: () => void;
  radio: RadioPlayer;
  pod: PodcastPlayer;
  format: string;
}) {
  const [vinyl, setVinyl] = useState(true);
  const liked = radio.likes.includes(radio.current.id);
  const start = useRef<React.Touch | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement;
    back.current?.focus();
    return () => prev?.focus?.();
  }, []);
  return (
    <section
      className={'immersive ' + (t.playing ? '' : 'paused')}
      role="dialog"
      aria-modal="true"
      aria-label="沉浸播放页"
      onTouchStart={(e) => {
        start.current = e.touches[0];
      }}
      onTouchEnd={(e) => {
        const a = start.current;
        if (!a) return;
        const dx = e.changedTouches[0].clientX - a.clientX,
          dy = e.changedTouches[0].clientY - a.clientY;
        const el = e.target as HTMLElement;
        if (el.closest('input,select,.lyrics-box,.verse p')) return;
        if (dy > 80 && dy > Math.abs(dx)) close();
        else if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy)) dx > 0 ? t.previous() : t.next();
      }}
    >
      <header>
        <button ref={back} onClick={close} aria-label="收起播放页">
          <ChevronDown />
          <span>收起播放页</span>
        </button>
        <div>
          <button aria-pressed={vinyl} onClick={() => setVinyl(true)}>
            黑胶唱针
          </button>
          <button aria-pressed={!vinyl} onClick={() => setVinyl(false)}>
            流光封面
          </button>
        </div>
        {queue ? (
          <button onClick={queue} aria-label="打开播放队列">
            <ListMusic />
            <span>播放队列</span>
          </button>
        ) : <span aria-hidden="true" />}
      </header>
      <div className="stage">
        <div className="deck">
          <div className={vinyl ? 'vinyl-stage' : 'glow-stage'}>
            {vinyl && (
              <svg className="tonearm" viewBox="0 0 120 150" fill="none">
                <circle cx="18" cy="18" r="14" fill="#d9c3a9" stroke="#fff" strokeOpacity=".4" />
                <circle cx="18" cy="18" r="5" fill="#2a2420" />
                <path
                  d="M22 28 L66 108 L46 130"
                  stroke="#e8d6be"
                  style={{ strokeWidth: 6 }}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect
                  x="34"
                  y="122"
                  width="18"
                  height="24"
                  rx="4"
                  transform="rotate(35 43 134)"
                  fill="#201d1c"
                  stroke="#ffc494"
                />
              </svg>
            )}
            <div className="disc">
              <Art t={t} />
            </div>
          </div>
          <h2>{t.title}</h2>
          {!t.station && <small>{t.detail} {t.source === 'local' && format}</small>}
          <Buttons t={t} />
          <VolumeControl t={t} toggleMute={toggleMute} immersive />
          {!t.station && (
            <div className="timeline">
              <Seek t={t} />
              {formatDuration(t.time)} / {formatDuration(t.duration)}
            </div>
          )}
          {eq && t.source === 'local' && window.AudioContext && (
            <select
              className="eq-picker"
              aria-label="本地均衡器"
              value={eq.value}
              onChange={(e) => eq.change(e.target.value as keyof typeof presets)}
            >
              {Object.keys(presets).map((k) => (
                <option key={k} value={k}>
                  EQ · {k}
                </option>
              ))}
            </select>
          )}
        </div>
        {t.station ? (
          <div className="verse">
            <small>{radio.current.genre}{radio.title && ' · ' + radio.status}</small>
            <h2>{radio.title || radio.status}</h2>
            {radio.remainingSeconds !== null && (
              <span className="countdown">{countdownLabel(radio.remainingSeconds)}</span>
            )}
            <div className="verse-actions">
              {radio.title && radio.recent[0] && <SongStar radio={radio} entry={radio.recent[0]} labeled />}
              {!radio.title && radio.status === '直播中' && <MarkMoment key={radio.current.id} radio={radio} />}
              <button aria-pressed={liked} onClick={() => radio.toggleLike()}>
                <Heart size={16} fill={liked ? 'currentColor' : 'none'} />
                {liked ? '取消喜欢电台' : '喜欢电台'}
              </button>
            </div>
          </div>
        ) : t.source === 'podcasts' ? (
          <div className="verse">
            <p>{pod.item?.episode.description || pod.item?.show.author}</p>
            <div className="line">
              <button onClick={t.previous}>−15 秒</button>
              <Speed pod={pod} />
              <button onClick={t.next}>+15 秒</button>
            </div>
          </div>
        ) : (
          <Lyrics t={t} text={lyrics} importFile={importFile} />
        )}
      </div>
    </section>
  );
}
