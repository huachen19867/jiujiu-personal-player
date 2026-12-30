import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, Heart, Mic2, Pause, Pencil, Play, Plus, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react';
import { formatDuration } from '../lib/format';
import { episodes, findShows, latestEpisodes, read, save, showUrl, type Episode, type Show } from './catalog';
import { position, type PodcastPlayer } from './usePodcast';
import featured from './featured.json';
import { CoverScene, Jacket, type Design } from '../components/PlayerDesign';
import { fallback } from '../hooks/useArtwork';
import { TopicEditor, type PodcastGroup } from './TopicEditor';

import './paper.css';

// Do not invent numbers for unnumbered episodes or split decimal titles.
function byline(ep: Episode, showId: number) {
  const match = ep.title.match(/^(?:(?:EP|Vol)\.?\s*)?(\d{1,3})[.．、](?!\d)\s*(.+)$/i);
  const body = match?.[2] ?? ep.title;
  const interview = showId === 1883429226 ? body.match(/^([^：]{1,15})：(.+)$/) : null;
  return { number: match?.[1], guest: interview?.[1], title: interview?.[2] ?? body };
}

const byId = new Map(featured.map((s) => [s.id, s]));
const defaultTopicNames = ['科技', '商业', '科学', '人文', '成长'];
const defaultGroups: PodcastGroup[] = defaultTopicNames.map((name, i) => ({
  id: 'topic-' + i,
  name,
  ids: featured.filter((s) => s.topic === name).map((s) => s.id),
}));

function loadGroups(): PodcastGroup[] {
  const stored = read<PodcastGroup[] | null>('groups', null);
  if (!Array.isArray(stored)) return defaultGroups;
  const cleaned = stored.filter(
    (g) =>
      g &&
      typeof g.id === 'string' &&
      typeof g.name === 'string' &&
      g.name.trim() &&
      Array.isArray(g.ids),
  ).map((g) => ({
    id: g.id,
    name: g.name.trim().slice(0, 12),
    ids: g.ids.filter((id): id is number => Number.isSafeInteger(id)),
  }));
  return cleaned;
}

function displayName(show: Show) {
  return byId.get(show.id)?.short ?? show.name;
}

function Cover({ show }: { show: Show }) {
  const [broken, setBroken] = useState(false);
  return <span className="pod-art">{show.image && !broken ?
    <img loading="lazy" alt="" src={show.image} onError={() => setBroken(true)} /> :
    <span className="pod-initial" style={{backgroundColor: ['#43495c', '#73433c', '#46645c', '#826343', '#665773'][show.id % 5]}}>
      {Array.from(displayName(show))[0]}
    </span>}</span>;
}

export function PodcastView({ player, skin }: { player: PodcastPlayer; skin: Design['radio'] }) {
  const [following, setFollowing] = useState(() => read<Show[]>('following', []));
  const [groups, setGroups] = useState<PodcastGroup[]>(loadGroups);
  const [editingTopics, setEditingTopics] = useState<'list' | 'new' | PodcastGroup | null>(null);
  const [show, setShow] = useState<Show>(() => read('selected', following[0] ?? featured[0]));
  const [shelf, setShelf] = useState<'discover' | 'subscriptions'>('discover');
  const [topic, setTopic] = useState('all');
  const topicsBar = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Show[]>([]);
  const [searchStatus, setSearchStatus] = useState('');
  const [list, setList] = useState<Episode[]>([]);
  const [episodeQuery, setEpisodeQuery] = useState('');
  const [oldestFirst, setOldestFirst] = useState(false);
  const [hearts, setHearts] = useState<number[]>(() => read('favorites', []));
  const [onlyHearts, setOnlyHearts] = useState(false);
  function toggleHeart(id: number) {
    const next = hearts.includes(id) ? hearts.filter(x => x !== id) : [...hearts, id];
    setHearts(next);
    save('favorites', next);
  }
  const filtered = useMemo(() => {
    const words = episodeQuery.trim().toLowerCase().split(/\s+/);
    const matches = list.filter((episode) => (!onlyHearts || hearts.includes(episode.id)) && words.every((word) => episode.title.toLowerCase().includes(word)));
    return oldestFirst ? matches.reverse() : matches;
  }, [list, episodeQuery, oldestFirst, onlyHearts, hearts]);
  useEffect(() => { setEpisodeQuery(''); setOldestFirst(false); setOnlyHearts(false); }, [show.id]);
  const playingId = player.item?.episode.id;
  const offsets = useMemo(() => Object.fromEntries(list.map((ep) =>
    [ep.id, ep.id === playingId ? 0 : position(ep.id)])), [list, playingId]);
  const [message, setMessage] = useState('正在获取单集…');
  const [refresh, setRefresh] = useState(0);
  const [updates, setUpdates] = useState<Record<number, number>>({});
  const [seen, setSeen] = useState(() => read<Record<number, number>>('seen', {}));
  const subscribed = following.some((s) => s.id === show.id);
  const term = query.trim();
  const catalogShows = useMemo(() => {
    const map = new Map<number, Show>();
    for (const item of featured) map.set(item.id, item);
    for (const item of following) if (!map.has(item.id)) map.set(item.id, item);
    return map;
  }, [following]);
  const allShows = useMemo(() => Array.from(catalogShows.values()), [catalogShows]);
  const activeGroup = groups.find((g) => g.id === topic);
  const picks = useMemo(() => {
    if (!activeGroup) return featured;
    return activeGroup.ids.map((id) => catalogShows.get(id)).filter((s): s is Show => !!s);
  }, [activeGroup, catalogShows]);
  const displayed = term ? results : shelf === 'subscriptions' ? following : picks;
  const pick = byId.get(show.id);
  const hasUpdate = (s: Show) => updates[s.id] && seen[s.id] !== updates[s.id];

  useEffect(() => {
    if (topic !== 'all' && !groups.some((g) => g.id === topic)) setTopic('all');
  }, [groups, topic]);

  useEffect(() => {
    const bar = topicsBar.current;
    const active = bar?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!bar || !active) return;
    if (active.offsetLeft < bar.scrollLeft || active.offsetLeft + active.offsetWidth > bar.scrollLeft + bar.clientWidth) {
      active.scrollIntoView?.({
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        inline: 'nearest',
        block: 'nearest',
      });
    }
  }, [topic, groups]);

  function updateGroups(next: PodcastGroup[], selectId?: string) {
    setGroups(next);
    save('groups', next);
    if (selectId) {
      setTopic(selectId);
      const target = next.find((g) => g.id === selectId);
      const first = target?.ids.map((id) => catalogShows.get(id)).find((s): s is Show => !!s);
      if (first && !target?.ids.includes(show.id)) choose(first, true);
    } else if (topic !== 'all' && !next.some((g) => g.id === topic)) {
      setTopic('all');
    }
  }

  function resetGroups() {
    setGroups(defaultGroups);
    save('groups', null);
    setTopic('all');
  }

  useEffect(() => {
    const abort = new AbortController();
    const { signal } = abort;
    setMessage('正在获取单集…');
    setList([]);
    episodes(show.id, signal).then((items) => {
      if (signal.aborted) return;
      setList(items);
      setMessage(items.length ? '' : '目录暂无单集，可在节目页查看。');
      if (items.length) {
        setSeen((previous) => ({ ...previous, [show.id]: items[0].id }));
        setUpdates((previous) => ({ ...previous, [show.id]: items[0].id }));
      }
    }).catch(() => { if (!signal.aborted) setMessage('暂时连不上播客目录，请刷新或打开节目页。'); });
    return () => abort.abort();
  }, [show.id, refresh]);

  useEffect(() => save('seen', seen), [seen]);

  useEffect(() => {
    const abort = new AbortController();
    const ids = following.filter((s) => s.id !== show.id).map((s) => s.id);
    if (ids.length) latestEpisodes(ids, abort.signal).then((fresh) => {
      if (!abort.signal.aborted) setUpdates((prior) => ({ ...prior, ...fresh }));
    }).catch(() => { /* Update checks never block browsing. */ });
    return () => abort.abort();
  }, [following, refresh, show.id]);

  useEffect(() => {
    if (!term) return;
    const abort = new AbortController();
    setResults([]);
    setSearchStatus('正在搜索…');
    const timer = window.setTimeout(async () => {
      const local = [...following, ...featured].filter((s, i, all) =>
        all.findIndex((v) => v.id === s.id) === i &&
        (s.name + ' ' + s.author).toLowerCase().includes(term.toLowerCase()));
      try {
        const found = await findShows(term, abort.signal);
        if (abort.signal.aborted) return;
        const matches = [...found, ...local.filter((s) => !found.some((v) => v.id === s.id))];
        setResults(matches);
        setSearchStatus(matches.length ? '' : '没有找到节目，试试主播名。');
      } catch {
        if (!abort.signal.aborted) {
          setResults(local);
          setSearchStatus(local.length ? '' : '搜索服务暂时不可用，请稍后再试。');
        }
      }
    }, 420);
    return () => { window.clearTimeout(timer); abort.abort(); };
  }, [term, following]);

  function choose(next: Show, keepTopic = false) {
    if (next.id !== show.id) setList([]);
    if (!keepTopic && (term || shelf !== 'discover')) setTopic('all');
    setShow(next);
    save('selected', next);
  }
  function follow() {
    const next = subscribed ? following.filter((s) => s.id !== show.id) : [show, ...following];
    setFollowing(next);
    save('following', next);
    if (!next.length) setShelf('discover');
  }

  return (
    <section className="podcasts" aria-label="播客">
      {skin==='cinema' && <CoverScene image={show.image?.replace('/100x100bb.', '/600x600bb.') || fallback} />}
      <div className="pod-tools">
        <div>
          <button aria-pressed={!term && shelf === 'discover'} onClick={() => {
            setQuery(''); setShelf('discover');
          }}>发现节目</button>
          <button aria-pressed={!term && shelf === 'subscriptions'} onClick={() => {
            setQuery(''); setShelf('subscriptions');
            if (following.length && !subscribed) choose(following[0]);
          }}>我的订阅{following.some(hasUpdate) && <span className="pod-dot" aria-label="有更新" />}</button>
        </div>
        <label className="pod-search">
          <Search size={17} />
          <input id="pod-search" type="search" aria-label="搜索节目或主播" placeholder="搜索节目或主播"
            value={query} onChange={(e) => setQuery(e.target.value)} />
          {query && <button aria-label="清空播客搜索" onClick={() => setQuery('')}><X size={17} /></button>}
        </label>
      </div>
      {!term && shelf === 'discover' && (
        <div className="pod-topics-row">
          <div ref={topicsBar} className="pod-topics" role="group" aria-label="播客主题">
            <button type="button" aria-pressed={topic === 'all'} onClick={() => setTopic('all')}>
              全部
            </button>
            {groups.map((g) => {
              const selected = topic === g.id;
              return (
                <div key={g.id} className="pod-topic-chip">
                  <button
                    type="button"
                    aria-pressed={selected}
                    title="点击筛选，右键编辑分类"
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setEditingTopics(g);
                    }}
                    onClick={() => {
                      setTopic(g.id);
                      const members = g.ids.map((id) => catalogShows.get(id)).filter((s): s is Show => !!s);
                      if (members.length && !members.some((s) => s.id === show.id)) choose(members[0], true);
                    }}
                  >
                    {g.name}
                  </button>
                  {selected && (
                    <button
                      type="button"
                      className="pod-topic-edit"
                      aria-label={'编辑分类 ' + g.name}
                      title={'编辑分类 ' + g.name}
                      onClick={() => setEditingTopics(g)}
                    >
                      <Pencil size={13} />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              className="pod-topic-add"
              aria-label="新建播客分类"
              title="新建分类"
              onClick={() => setEditingTopics('new')}
            >
              <Plus size={15} />
            </button>
          </div>
          <button
            type="button"
            className="pod-topics-manage"
            aria-label="管理播客分类"
            title="管理播客分类"
            onClick={() => setEditingTopics('list')}
          >
            <SlidersHorizontal size={15} />
            分类
          </button>
        </div>
      )}
      {editingTopics && (
        <TopicEditor
          groups={groups}
          shows={allShows}
          initial={editingTopics}
          save={updateGroups}
          reset={resetGroups}
          close={() => setEditingTopics(null)}
        />
      )}
      {displayed.length ? <div className="pod-shows" key={term || shelf + topic} aria-label="播客节目">
        {displayed.map((s) => <button key={s.id} aria-pressed={s.id === show.id}
          onClick={() => choose(s)} aria-label={s.name}>
          <Cover show={s} />
          <span><strong>{displayName(s)}</strong><small>{s.author}</small></span>
          {hasUpdate(s) ? <span className="pod-dot" aria-label="有更新" /> : null}
        </button>)}
      </div> : <p className="pod-note" role="status">{term ? searchStatus : shelf === 'subscriptions' ? '还没有订阅。去「发现节目」选一档喜欢的播客吧。' : '当前分类暂无节目，点「分类」可编辑添加。'}</p>}
      <div className={skin === 'classic' ? 'pod-feature pod-landscape' : 'pod-feature'}>
        {skin==='record' ? <Jacket image={show.image} caption={displayName(show)} script="On Air"/> : skin !== 'classic' && <Cover key={show.id} show={show}/>}
        <div>
          <small><Mic2 size={16} />{show.author}</small>
          <h1>{displayName(show)}{skin === 'classic' && <span aria-hidden="true">花<br/>音</span>}</h1>
          {pick && <p>{pick.note}</p>}
          <div>
            <button onClick={follow} aria-pressed={subscribed} aria-label={subscribed ? '取消订阅' : '订阅节目'}>
              {subscribed ? <Check size={16} /> : <Plus size={16} />}{subscribed ? '已订阅' : '订阅'}
            </button>
            <a href={showUrl(show.id)} target="_blank" rel="noreferrer">节目页 <ArrowUpRight size={16} /></a>
          </div>
        </div>
      </div>
      <div className="pod-heading paper-heading">
        <h2>单集 {list.length > 0 && <small>{filtered.length} 期</small>}</h2>
        {list.length > 0 && (
          <div className="episode-tools">
            <label><Search size={15} /><input type="search" placeholder="搜索本节目单集" aria-label="搜索本节目单集"
              value={episodeQuery} onChange={(e) => setEpisodeQuery(e.target.value)} /></label>
            <button className="heart-filter" aria-pressed={onlyHearts} aria-label="只看收藏单集" title="只看收藏单集"
              onClick={() => setOnlyHearts(!onlyHearts)}><Heart size={17}/></button>
            <button onClick={() => setOldestFirst(!oldestFirst)}>{oldestFirst ? '最早优先' : '最新优先'}</button>
          </div>
        )}
        <button onClick={() => setRefresh(refresh + 1)}><RefreshCw size={15} />刷新</button>
      </div>
      {message && <p className="pod-note" role="status">{message}</p>}
      {list.length > 0 && !filtered.length && <p className="pod-note" role="status">{onlyHearts && !episodeQuery ? '本节目还没有收藏的单集' : '没有匹配的单集'}</p>}
      <ul className="pod-list paper-list">
        {filtered.map((ep) => {
          const selected = player.item?.episode.id === ep.id;
          const playing = selected && player.active;
          const elapsed = selected ? player.time : offsets[ep.id];
          const {number, guest, title} = byline(ep, show.id);
          const duration = (selected && player.duration) || ep.seconds;
          const progress = duration > 0 ? Math.min(100, elapsed / duration * 100) : 0;
          return <li key={ep.id} className={selected ? 'selected' : ''}>
            <button className="paper-episode" disabled={!ep.audio} aria-label={(playing ? '暂停 ' : '播放 ') + ep.title}
              onClick={() => playing ? player.stop() : player.play({ show, episode: ep })}>
              <span className="issue" aria-hidden="true">
                <i>{number ?? <Play size={18}/>}</i>
                <span style={{backgroundImage: 'conic-gradient(var(--hot) ' + progress + '%, var(--rule) 0)'}}>
                  {playing ? <Pause size={16} /> : <Play size={16} />}
                </span>
              </span>
              <span className="issue-copy">
                <strong>{title}</strong>
                <small>
                  {selected && number && <span>EP. {number}</span>}
                  {guest && <b>{guest}</b>}
                  <time>{ep.date.slice(0, 10).replaceAll('-', '.')}</time>
                  {duration > 0 && <span className="issue-mobile-time">{formatDuration(duration)}</span>}
                  {elapsed > 0 && <span className="issue-offset">已听 {formatDuration(elapsed)}</span>}
                  {!ep.audio && <span>请前往节目页</span>}
                </small>
              </span>
              {duration > 0 && <span className="issue-duration">{formatDuration(duration)}</span>}
            </button>
            <button className="issue-fav" aria-pressed={hearts.includes(ep.id)} aria-label={'收藏单集 ' + ep.title}
              title={hearts.includes(ep.id) ? '取消收藏' : '收藏单集'}
              onClick={() => toggleHeart(ep.id)}><Heart size={17}/></button>
            <a href={showUrl(show.id, ep.id)} target="_blank" rel="noreferrer"
              aria-label={'打开单集页面 ' + ep.title}><ArrowUpRight size={18} /></a>
          </li>;
        })}
      </ul>
    </section>
  );
}
