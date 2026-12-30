import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  ArrowUpRight,
  AudioLines,
  SlidersHorizontal,
  Pencil,
  Plus,
  ChevronDown,
  Clock3,
  Expand,
  FileMusic,
  Flower2,
  Heart,
  History,
  Library,
  Moon,
  Pause,
  Square,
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
} from 'lucide-react';
import { Jacket, coverStyle, type Design } from './PlayerDesign';
import { formatDuration } from '../lib/format';
import type { RadioGroup, RadioCategory, RadioEntry, RadioPlayer, RadioTab, Station } from '../radio/types';
import { RotationSettings, modeLabel } from './RotationSettings';

import { useRadioPress } from './StationRemoval';
import { GroupEditor, GroupIcon, StationSearch } from './RadioDiscovery';
const searchUrl = (title: string) => 'https://www.bing.com/search?q=' + encodeURIComponent(title + ' 音乐');

export function Cover({ station }: { station: Station }) {
  return <span aria-hidden="true" className="station-cover" style={coverStyle(station)} />;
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
        const pending = playing && radio.status !== '直播中';
        const liked = radio.likes.includes(station.id);
        return (
          <div className={'station' + (current && (!preview || playing) ? ' selected' : '')} key={station.id}>
            <button
              className="station-tune"
              data-station={station.id}
              title="长按或右键删除电台"
              aria-keyshortcuts="Delete"
              aria-label={(pending ? '取消连接 ' : playing ? '暂停 ' : '收听 ') + station.name + ' ' + station.genre}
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
                  {playing && !pending && <AudioLines size={14} />}
                  {pending ? radio.status : station.genre}
                </small>
              </span>
              {(preview || playing) && <span className="tune-symbol">{pending ? <Square /> : playing ? <Pause /> : <Play />}</span>}
            </button>
            {!preview && (
              <button
                className="station-like"
                aria-pressed={liked}
                aria-label={(liked ? '取消喜欢 ' : '喜欢 ') + station.name}
                onClick={() => radio.toggleLike(station.id)}
              >
                <Heart size={16} fill={liked ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function SongStar({ radio, entry, labeled = false }: { radio: RadioPlayer; entry: RadioEntry; labeled?: boolean }) {
  const saved = radio.songs.some((song) => song.id === entry.id && song.title === entry.title);
  return (
    <button
      className={labeled ? 'track-link' : undefined}
      aria-label={saved ? '取消收藏曲目' : '收藏曲目'}
      title={saved ? '取消收藏曲目' : '保存到花音电台 · 电台收藏'}
      aria-pressed={saved}
      onClick={() => radio.toggleSong(entry)}
    >
      <Star size={labeled ? 16 : 17} fill={saved ? 'currentColor' : 'none'} />
      {labeled && (saved ? '已存曲目' : '存曲目')}
    </button>
  );
}

export function countdownLabel(seconds: number) {
  return seconds < 60 ? seconds + ' 秒后切换' : formatDuration(seconds) + ' 后切换';
}

export function MarkMoment({ radio }: { radio: RadioPlayer }) {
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
        const available = radio.stations.find(s => s.id === entry.id);
        const station = available ?? radio.removedStations.find(s => s.id === entry.id);
        if (!station) return null;
        const date = new Date(entry.at);
        return (
          <li key={entry.id + '-' + entry.at + '-' + index}>
            <button
              className="history-live"
              disabled={!available}
              data-station={available?.id}
              aria-label={available ? '收听 ' + station.name + ' 当前直播' : station.name + ' 已删除'}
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
  skin: Design['radio'];
  shelf: ReactNode;
  radio: RadioPlayer;
  expand?: () => void;
  heroRef: Ref<HTMLDivElement>;
  searching: boolean;
  closeSearch: () => void;
  openTrack: (entry: RadioEntry) => void;
}

const titles = [
  ['雪落时分','Winter Serenade'],['云端梦境','Cloud Atlas'],['灯火夜航','After Dark'],
  ['月光来信','Moonlight'],['午后咖啡','Coffee Break'],['晨光书房','Morning Light'],
  ['城市夜航','City Lights'],['夏日晚风','Summer Breeze'],['晚风来信','Letters at Dusk'],
  ['星河漫游','Starry Night'],
];
export function RadioView({ skin, expand, radio, heroRef, searching, closeSearch, openTrack, shelf }: RadioViewProps) {
  const { current, active, title, likes, tab, mode, timerMinutes } = radio;
  const [query, setQuery] = useState('');
  const [petals, setPetals] = useState(() => {
    try {
      return localStorage.getItem('hanane.petals') === 'true';
    } catch {
      return false;
    }
  });
  const [managing, setManaging] = useState<RadioGroup | 'new' | 'list'>();
  const removal = useRadioPress(radio, setManaging);
  const [editing, setEditing] = useState(false);
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    const strip = tabs.current;
    if (!strip || strip.scrollWidth <= strip.clientWidth) return;
    const selected = strip.querySelector<HTMLButtonElement>('[aria-current]');
    if (!selected?.scrollIntoView) return;
    const bounds = strip.getBoundingClientRect();
    const button = selected.getBoundingClientRect();
    if (button.left >= bounds.left && button.right <= bounds.right) return;
    selected.scrollIntoView({
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  }, [tab, searching]);
  useEffect(()=>{ if(!searching)setQuery(''); },[searching]);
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
  const pending = active && radio.status !== '直播中';
  const failed = radio.status === '连接失败';
  const silent = radio.muted || !radio.volume;
  const TimerIcon = mode === 'day' ? Clock3 : mode === 'shuffle' ? Shuffle : Repeat;
  const [headline, signature] = /^(rb-|awb_)/.test(current.id) ? ['花音电台','Hana Radio'] :
    titles[current.tile] ?? [current.genre, 'Hana Radio'];
  const cinema=skin==='cinema';
  const rail=radio.visibleStations.length ? radio.visibleStations : radio.stations;
  useEffect(()=>{
    if(!cinema)return;
    const selected=document.querySelector<HTMLElement>('.hana-presets [aria-current]');
    const list=selected?.parentElement;
    if(list && selected){
      const dx=selected.getBoundingClientRect().left-list.getBoundingClientRect().left;
      if(dx<0||dx+selected.offsetWidth>list.clientWidth)
        list.scrollLeft+=dx-(list.clientWidth-selected.offsetWidth)/2;
    }
  },[current,cinema,tab,radio.category]);

  return (
    <div className="radio-page" {...removal.events}>
      {removal.dialog}
      <div className="hero radio-hero" ref={heroRef}>
        {skin==='record' && <Jacket station={current} script={signature} caption={headline}/>}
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
                {countdownLabel(radio.remainingSeconds)}
              </button>
            )}
          </div>
          {cinema && <div className="cinema-heading">{headline}<em>{signature}</em></div>}
          <h1 className={current.name.length > 16 ? 'long-title' : undefined}>{current.name}</h1>
          <div className="hero-detail">
            <a href={title ? searchUrl(title) : current.site} target="_blank" rel="noreferrer">
              <span>{title || '电台官网'}</span>
              <ArrowUpRight size={15} />
            </a>
            {failed && <button onClick={()=>radio.play(current)}>重试</button>}
            {!title && radio.status === '直播中' && <MarkMoment key={current.id} radio={radio} />}
            {title && radio.recent[0] && (
              <>
                <SongStar radio={radio} entry={radio.recent[0]} labeled />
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
              aria-label={pending ? '取消连接' : failed ? '重试电台' : active ? '暂停电台' : '播放电台'}
              title={pending ? '取消连接' : failed ? '重试电台' : undefined}
              onClick={radio.togglePlay}
            >
              {pending ? <Square size={20} /> : active ? <Pause size={25} /> : <Play size={25} />}
            </button>
            <button aria-label="下一台" onClick={radio.next}>
              <SkipForward size={22} />
            </button>
            <button
              aria-label={liked ? '取消喜欢电台' : '喜欢电台'}
              aria-pressed={liked}
              onClick={() => radio.toggleLike()}
            >
              <Heart size={21} fill={liked ? 'currentColor' : 'none'} />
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
      {cinema && !searching && (
        <div className="hana-presets" aria-label="快捷选台">
          {rail.map(s=><button key={s.id} data-station={s.id} aria-label={'切换到 '+s.name} title={s.name + ' · 长按或右键删除'}
            aria-current={s.id===current.id?'true':undefined}
            onClick={()=>s.id===current.id ? radio.togglePlay() : radio.play(s)}>
            <Cover station={s}/><span>{s.name}</span>
          </button>)}
        </div>
      )}
      {radio.notice && (
        <p className="radio-notice" role="status">
          {radio.notice}
        </p>
      )}
      {!searching && tab !== 'likes' && shelf}
      <section className="radio-library" aria-label="电台列表">
        <div className="radio-toolbar">
          <nav ref={tabs} className="radio-tabs" aria-label="电台分区">
            <button aria-current={!keyword && tab==='all'?'page':undefined} onClick={()=>chooseTab('all')}><Library size={17}/>全部电台</button>
            {radio.groups.filter(g => g.ids.length).map(g => {
              const selected = !keyword && tab === g.id;
              return <div key={g.id} className="group-tab">
                <button data-group={g.id} aria-current={selected ? 'page' : undefined}
                  title="长按或右键编辑分组" aria-keyshortcuts="F2" onClick={() => chooseTab(g.id)}>
                  <GroupIcon name={g.icon}/>{g.name}
                </button>
                {selected && <button className="tab-edit" aria-label={'编辑分组 ' + g.name}
                  title="编辑分组" onClick={() => setManaging(g)}><Pencil size={14}/></button>}
              </div>;
            })}
            <button className="tab-create" aria-label="新建电台分组" title="新建分组" onClick={() => setManaging('new')}>
              <Plus size={17}/>
            </button>
            <button aria-current={!keyword && tab==='likes'?'page':undefined} onClick={()=>chooseTab('likes')}><Heart size={17}/>喜欢</button>
            <button aria-current={!keyword && tab==='recent'?'page':undefined} onClick={()=>chooseTab('recent')}><History size={17}/>最近收听</button>
          </nav>
          <div className="radio-tools">
            <button className="edit-groups" aria-label="管理分组" title="管理分组" onClick={()=>setManaging('list')}><SlidersHorizontal size={16}/>分组</button>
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
        {managing && <GroupEditor radio={radio} initial={managing} close={()=>setManaging(undefined)} />}
        {searching && <StationSearch query={query} change={setQuery} close={closeSearch} radio={radio}/>}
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
              ? '本机没有匹配的电台。'
              : tab === 'likes'
                ? '点爱心收藏电台，点星标把曲目存到「电台收藏」。'
                : '开始收听后，这里会记录电台、时间和曲目。'}
          </p>
        )}
      </section>
    </div>
  );
}
