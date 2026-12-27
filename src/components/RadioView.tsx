import { useEffect, useState, type ReactNode, type Ref } from 'react';
import {
  ArrowUpRight,
  AudioLines,
  BookOpen,
  ChevronDown,
  Clock3,
  Expand,
  Feather,
  FileMusic,
  Flower2,
  Heart,
  History,
  Library,
  Moon,
  Pause,
  Play,
  Radio,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { asset } from '../lib/publicAsset';
import { formatDuration } from '../lib/format';
import type { RadioCategory, RadioEntry, RadioPlayer, RadioTab, Station } from '../radio/types';
import { RotationSettings, modeLabel } from './RotationSettings';

const sections = [
  ['all', '全部电台', Library],
  ['study', '自习', BookOpen],
  ['elegant', '雅', Feather],
  ['likes', '喜欢', Heart],
  ['recent', '最近收听', History],
] as const;
const searchUrl = (title: string) => 'https://www.bing.com/search?q=' + encodeURIComponent(title + ' 音乐');

export function Cover({ station }: { station: Station }) {
  const tile = station.tile;
  const artwork =
    tile < 16
      ? {
          backgroundImage: 'url(' + asset('/radio/stations.webp') + ')',
          backgroundSize: '400% 400%',
          backgroundPosition: ((tile % 4) * 100) / 3 + '% ' + (Math.floor(tile / 4) * 100) / 3 + '%',
        }
      : tile < 20 || tile >= 24
        ? {
            backgroundImage: 'url(' + asset('/radio/' + station.id + '.svg') + ')',
          }
        : {
            backgroundImage: 'url(' + asset('/radio/study.webp') + ')',
            backgroundSize: '200% 200%',
            backgroundPosition: (tile % 2) * 100 + '% ' + (tile > 21 ? 100 : 0) + '%',
          };
  return <span aria-hidden="true" className="station-cover" style={artwork} />;
}

interface GridProps {
  stations: Station[];
  radio: RadioPlayer;
  preview?: boolean;
  onChoose?: () => void;
}

export function StationGrid({ stations, radio, preview, onChoose }: GridProps) {
  return (
    <div className={preview ? 'station-grid featured' : 'station-grid'}>
      {stations.map((station) => {
        const current = radio.current === station;
        const playing = current && radio.active;
        const liked = radio.likes.includes(station.id);
        return (
          <div className={'station' + (current && (!preview || playing) ? ' selected' : '')} key={station.id}>
            <button
              className="station-tune"
              aria-label={(playing ? '暂停 ' : '收听 ') + station.name + ' ' + station.genre}
              onClick={() => {
                if (playing) radio.stop();
                else {
                  radio.play(station);
                  onChoose?.();
                }
              }}
            >
              <Cover station={station} />
              <span className="station-text">
                <strong>{station.name}</strong>
                <small>
                  {playing && <AudioLines size={14} />}
                  {station.genre}
                </small>
              </span>
              {(preview || playing) && <span className="tune-symbol">{playing ? <Pause /> : <Play />}</span>}
            </button>
            {!preview && (
              <button
                className="station-like"
                aria-pressed={liked}
                aria-label={(liked ? '取消喜欢 ' : '喜欢 ') + station.name}
                onClick={() => radio.toggleLike(station.id)}
              >
                <Heart size={16} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function SongStar({ radio, entry }: { radio: RadioPlayer; entry: RadioEntry }) {
  const saved = radio.songs.some((song) => song.id === entry.id && song.title === entry.title);
  return (
    <button
      aria-label={saved ? '取消收藏曲目' : '收藏曲目'}
      title={saved ? '取消收藏曲目' : '保存到花音电台 · 电台收藏'}
      aria-pressed={saved}
      onClick={() => radio.toggleSong(entry)}
    >
      <Star size={17} />
    </button>
  );
}

function MarkMoment({ radio }: { radio: RadioPlayer }) {
  const [marked, setMarked] = useState(false);
  useEffect(() => {
    if (!marked) return;
    const timer = window.setTimeout(() => setMarked(false), 2400);
    return () => window.clearTimeout(timer);
  }, [marked]);

  function bookmark() {
    const at = Date.now();
    const title = '未提供曲名 · ' + new Date(at).toLocaleString('zh-CN', { hour12: false });
    radio.toggleSong({ id: radio.current.id, at, title, timeOnly: true });
    setMarked(true);
  }

  return (
    <button className="track-link" disabled={marked} onClick={bookmark}>
      <Star size={16} fill={marked ? 'currentColor' : 'none'} />
      {marked ? '已记到电台收藏' : '记下此刻'}
    </button>
  );
}

function HistoryRows({
  radio,
  items,
  openTrack,
}: {
  radio: RadioPlayer;
  items: RadioEntry[];
  openTrack: (entry: RadioEntry) => void;
}) {
  return (
    <ul className="radio-history">
      {items.map((entry, index) => {
        const station = radio.stations.find((s) => s.id === entry.id);
        if (!station) return null;
        const date = new Date(entry.at);
        return (
          <li key={entry.id + '-' + entry.at + '-' + index}>
            <button
              className="history-live"
              aria-label={'收听 ' + station.name + ' 当前直播'}
              onClick={() => radio.play(station)}
            >
              <Cover station={station} />
              <span className="station-text">
                <strong>{entry.title || station.name}</strong>
                <small>{entry.title ? station.name : station.genre}</small>
              </span>
            </button>
            <time dateTime={date.toISOString()}>
              {date.toLocaleString('zh-CN', {
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                hourCycle: 'h23',
              })}
            </time>
            {entry.title && (
              <>
                <SongStar radio={radio} entry={entry} />
                <button aria-label={'在本地音乐中查找 ' + entry.title} onClick={() => openTrack(entry)}>
                  <FileMusic size={17} />
                </button>
                {!entry.timeOnly && (
                  <a aria-label="搜索这首歌" href={searchUrl(entry.title)} target="_blank" rel="noreferrer">
                    <Search size={17} />
                  </a>
                )}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

interface RadioViewProps {
  shelf: ReactNode;
  radio: RadioPlayer;
  expand?: () => void;
  heroRef: Ref<HTMLDivElement>;
  searching: boolean;
  closeSearch: () => void;
  openTrack: (entry: RadioEntry) => void;
}

export function RadioView({ expand, radio, heroRef, searching, closeSearch, openTrack, shelf }: RadioViewProps) {
  const { current, active, title, likes, tab, mode, timerMinutes } = radio;
  const [query, setQuery] = useState('');
  const [petals, setPetals] = useState(() => {
    try {
      return localStorage.getItem('hanane.petals') === 'true';
    } catch {
      return false;
    }
  });
  const [editing, setEditing] = useState(false);
  const keyword = searching ? query.trim().toLowerCase() : '';
  const matches = keyword
    ? radio.stations.filter((s) =>
        [s.name, s.genre, s.category].some((value) => value.toLowerCase().includes(keyword)),
      )
    : radio.visibleStations;
  const liked = likes.includes(current.id);
  const entries = keyword ? [] : tab === 'likes' ? radio.songs : tab === 'recent' ? radio.recent : [];
  const chooseTab = (next: RadioTab) => {
    closeSearch();
    radio.setTab(next);
  };
  const silent = radio.muted || !radio.volume;
  const TimerIcon = mode === 'day' ? Clock3 : mode === 'shuffle' ? Shuffle : Repeat;

  return (
    <div className="radio-page">
      <div className="hero radio-hero" ref={heroRef}>
        <div className="scene-tools">
          {expand && (
            <button aria-label="展开电台播放页" title="沉浸播放页 (L)" onClick={expand}>
              <Expand size={17} />
            </button>
          )}
          <button
            className="petal-switch"
            aria-pressed={petals}
            title={petals ? '关闭落花' : '开启落花'}
            aria-label={petals ? '关闭落花' : '开启落花'}
            onClick={() => {
              setPetals(!petals);
              try {
                localStorage.setItem('hanane.petals', String(!petals));
              } catch {
                /* Session only. */
              }
            }}
          >
            <Flower2 size={18} />
          </button>
        </div>
        {petals && radio.status === '直播中' && (
          <div className="radio-petals" aria-hidden="true">
            {Array.from({ length: 11 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: 30 + ((i * 23) % 78) + '%',
                  width: 7 + (i % 5) * 3 + 'px',
                  animationDuration: (tab === 'study' ? 13 : 10) + (i % 6) + 's',
                  animationDelay: -i * 2.7 + 's',
                }}
              />
            ))}
          </div>
        )}
        <div className="hero-content">
          <div className="hero-eyebrow">
            <Radio size={18} />
            {current.genre}
            <i /> <span role="status">{radio.status}</span>
            {radio.remainingSeconds !== null && (
              <button className="countdown" onClick={() => setEditing(true)} title="修改切台时间">
                {radio.remainingSeconds < 60
                  ? radio.remainingSeconds + ' 秒后切换'
                  : formatDuration(radio.remainingSeconds) + ' 后切换'}
              </button>
            )}
          </div>
          <h1 className={current.name.length > 16 ? 'long-title' : undefined}>{current.name}</h1>
          <div className="hero-detail">
            <a href={title ? searchUrl(title) : current.site} target="_blank" rel="noreferrer">
              <span>{title || '电台官网'}</span>
              <ArrowUpRight size={15} />
            </a>
            {!title && radio.status === '直播中' && <MarkMoment key={current.id} radio={radio} />}
            {title && radio.recent[0] && (
              <>
                <SongStar radio={radio} entry={radio.recent[0]} />
                <button
                  className="track-link"
                  aria-label="关联本地音乐"
                  onClick={() => openTrack(radio.recent[0])}
                >
                  <FileMusic size={16} />
                  本地
                </button>
              </>
            )}
          </div>
          <div className="radio-controls control-row" role="group" aria-label="电台播放控制">
            <button aria-label="上一台" onClick={radio.previous}>
              <SkipBack size={22} />
            </button>
            <button
              className="play-button"
              aria-label={active ? '暂停电台' : '播放电台'}
              onClick={radio.togglePlay}
            >
              {active ? <Pause size={25} /> : <Play size={25} />}
            </button>
            <button aria-label="下一台" onClick={radio.next}>
              <SkipForward size={22} />
            </button>
            <button
              aria-label={liked ? '取消喜欢电台' : '喜欢电台'}
              aria-pressed={liked}
              onClick={() => radio.toggleLike()}
            >
              <Heart size={21} />
            </button>
            <div className="volume-control">
              <button aria-label={silent ? '恢复声音' : '静音'} onClick={radio.toggleMute}>
                {silent ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                aria-label="电台音量"
                style={{ backgroundSize: (radio.muted ? 0 : radio.volume * 100) + '% 4px' }}
                value={radio.muted ? 0 : radio.volume}
                onChange={(e) => radio.setVolume(Number(e.target.value))}
              />
            </div>
          </div>
        </div>
      </div>
      {radio.notice && (
        <p className="radio-notice" role="status">
          {radio.notice}
        </p>
      )}
      {!searching && tab !== 'likes' && shelf}
      <section className="radio-library" aria-label="电台列表">
        <div className="radio-toolbar">
          <nav className="radio-tabs" aria-label="电台分区">
            {sections.map(([id, name, Icon]) => (
              <button
                aria-current={!keyword && tab === id ? 'page' : undefined}
                key={id}
                onClick={() => chooseTab(id)}
              >
                <Icon size={17} />
                {name}
              </button>
            ))}
          </nav>
          <div className="radio-tools">
            {tab === 'all' && !keyword && (
              <label>
                {radio.category || '中 / 外'}
                <ChevronDown size={14} />
                <select
                  value={radio.category}
                  aria-label="电台分类"
                  onChange={(e) => radio.setCategory(e.target.value as RadioCategory)}
                >
                  <option value="">全部</option>
                  <option value="中">中</option>
                  <option value="外">外</option>
                </select>
              </label>
            )}
            <button
              className="rotation-button"
              aria-haspopup="dialog"
              title="切台模式与间隔"
              onClick={() => setEditing(true)}
            >
              <TimerIcon size={16} />
              {modeLabel(mode, radio.rotationSeconds)}
              <ChevronDown size={14} />
            </button>
            <label className={timerMinutes ? 'timer-set' : ''}>
              <Moon size={16} />
              {timerMinutes ? timerMinutes + ' 分钟' : '定时'}
              <ChevronDown size={14} />
              <select value="" aria-label="定时关闭电台" onChange={(e) => radio.setTimer(Number(e.target.value))}>
                <option value="" disabled>
                  定时关闭电台
                </option>
                <option value="0">取消定时</option>
                {[15, 30, 45, 60, 90].map((m) => (
                  <option value={m} key={m}>
                    {m} 分钟
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {editing && <RotationSettings radio={radio} close={() => setEditing(false)} />}
        {searching && (
          <div className="station-filter">
            <Search size={18} />
            <input
              autoFocus
              type="search"
              placeholder="搜索全部电台或风格"
              aria-label="搜索全部电台或风格"
              value={query}
              onKeyDown={(event) => {
                if (event.key === 'Escape') closeSearch();
              }}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button aria-label="关闭电台搜索" onClick={closeSearch}>
              <X size={18} />
            </button>
          </div>
        )}
        {matches.length > 0 && <StationGrid stations={matches} radio={radio} />}
        {entries.length > 0 && (
          <>
            {tab === 'likes' && <h2>收藏的曲目</h2>}
            <HistoryRows radio={radio} items={entries} openTrack={openTrack} />
          </>
        )}
        {!matches.length && !entries.length && (
          <p className="radio-empty">
            {keyword
              ? '没有找到匹配的电台。'
              : tab === 'likes'
                ? '点爱心收藏电台，点星标把曲目存到「电台收藏」。'
                : '开始收听后，这里会记录电台、时间和曲目。'}
          </p>
        )}
      </section>
    </div>
  );
}
