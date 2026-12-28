import { readTags, type Tags } from '../lib/audioMetadata';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Heart, Ellipsis, ListPlus, LocateFixed, Trash2 } from 'lucide-react';
import type { Song } from '../types/music';
import { formatBytes, formatDuration } from '../lib/format';

import { fallback, useArtwork } from '../hooks/useArtwork';
import { sortedSongs, smartSongs } from '../lib/libraryView';
import { Overlay } from './Overlay';
import type { Local } from './QueueDrawer';
import { AUTO_LOCAL_PLAYLIST_ID } from '../lib/storage';
const VIRTUALIZE_THRESHOLD = 48,
  ROW_HEIGHT = 72,
  OVERSCAN_ROWS = 5;
export function Thumb({ song, player }: { song: Song; player: Local }) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '80px' });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  const { url } = useArtwork(visible ? song : null, player.updateTags);
  if (url !== fallback) return <span ref={ref} className="thumb" style={{ backgroundImage: 'url(' + url + ')' }} />;
  const seed = song.album || song.artist || song.name;
  const shade = (seed.charCodeAt(0) + seed.length) % 5;
  return <span ref={ref} aria-hidden="true" className="thumb sleeve" data-shade={shade} />;
}
export function Like({ song, player }: { song: Song; player: Local }) {
  return (
    <button
      className="like"
      aria-label={(song.liked ? '取消红心 ' : '红心 ') + song.name}
      aria-pressed={!!song.liked}
      onClick={() => player.like(song)}
    >
      <Heart size={17} />
    </button>
  );
}
export function Playlist({
  player,
  locate,
  toast,
  onLocate,
}: {
  player: Local;
  locate: number;
  toast: (message: string, undo?: () => void) => void;
  onLocate: () => void;
}) {
  const { activePlaylistName: playlistName, removeSongs: onRemoveSongs, clearPlaylist: onClear } = player;
  const currentSongId = player.currentSong?.id;
  const [sort, setSort] = useState('');
  const [view, setView] = useState('歌单');
  const [group, setGroup] = useState('');
  const [menu, setMenu] = useState<Song>();
  const [confirm, setConfirm] = useState('');
  const [pulse, setPulse] = useState(false);
  const smart = view !== '歌单';
  const grouped = view === '歌手' || view === '专辑';
  const indexed = useRef(new WeakSet<File>());
  const [indexing, setIndexing] = useState(false);
  const allRef = useRef(player.all);
  allRef.current = player.all;
  const count = player.all.length;
  useEffect(() => {
    if (!grouped && sort !== '歌手' && sort !== '时长') {
      setIndexing(false);
      return;
    }
    const files = Array.from(
      new Set(
        allRef.current.flatMap(({ song }) => (song.file && !indexed.current.has(song.file) ? [song.file] : [])),
      ),
    );
    let canceled = false;
    async function run() {
      setIndexing(true);
      for (let i = 0; i < files.length; i += 64) {
        const batch = new Map<File, Tags>();
        for (const file of files.slice(i, i + 64)) {
          if (canceled) return;
          const { artist, album, duration } = await readTags(file, true);
          batch.set(file, { artist, album, duration });
        }
        if (canceled) return;
        batch.forEach((_, file) => indexed.current.add(file));
        player.applyTags(batch);
      }
      setIndexing(false);
    }
    void run();
    return () => {
      canceled = true;
    };
  }, [grouped, sort, count, player.applyTags]);
  const { songs, groups } = useMemo(() => {
    const list = smart
      ? smartSongs(
          player.all.map((e) => e.song),
          view,
        )
      : player.songs;
    const groups = new Map<string, Song[]>();
    if (grouped)
      for (const song of list) {
        const key = (view === '歌手' ? song.artist : song.album) || '未知' + view;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(song);
      }
    return { songs: sortedSongs(grouped ? (groups.get(group) ?? []) : list, sort), groups };
  }, [player.all, player.songs, group, grouped, sort, view, smart]);
  const onPlaySong = (id: string) => {
    const entry = player.all.find((e) => e.song.id === id);
    if (entry) player.playSongInPlaylist(entry.playlistId, id);
  };
  const listRef = useRef<HTMLUListElement | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedSongIds, setSelectedSongIds] = useState<string[]>([]);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const listViewportHeightRef = useRef(0);
  const listScrollTopRef = useRef(0);
  const [, forceUpdate] = useState(0);
  const selectedCount = selectedSongIds.length;
  const selectedSongIdSet = useMemo(() => new Set(selectedSongIds), [selectedSongIds]);
  const shouldVirtualize = songs.length > VIRTUALIZE_THRESHOLD;
  const viewportHeight = listViewportHeightRef.current || Math.min(620, Math.max(1, songs.length) * ROW_HEIGHT);
  const startIndex = shouldVirtualize
    ? Math.max(0, Math.floor(listScrollTopRef.current / ROW_HEIGHT) - OVERSCAN_ROWS)
    : 0;
  const endIndex = shouldVirtualize
    ? Math.min(songs.length, startIndex + Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN_ROWS * 2)
    : songs.length;
  const visibleSongs = shouldVirtualize ? songs.slice(startIndex, endIndex) : songs;
  const virtualPaddingTop = shouldVirtualize ? startIndex * ROW_HEIGHT : 0;
  const virtualPaddingBottom = shouldVirtualize ? Math.max(0, (songs.length - endIndex) * ROW_HEIGHT) : 0;

  useEffect(() => {
    setSelectedSongIds((ids) => ids.filter((id) => songs.some((song) => song.id === id)));
  }, [songs]);

  useEffect(() => {
    if (!songs.length) {
      setSelectionMode(false);
    }
  }, [songs.length]);

  useEffect(() => {
    if (!shouldVirtualize) {
      listScrollTopRef.current = 0;
      listViewportHeightRef.current = 0;
      return;
    }

    const ul = listRef.current;
    if (!ul) return;

    function updateViewportHeight() {
      const el = listRef.current;
      listViewportHeightRef.current = el ? el.clientHeight : window.innerHeight * 0.68;
      forceUpdate((n) => n + 1);
    }

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateViewportHeight);
      observer.observe(ul);
      updateViewportHeight();
    }

    var rafHandle = null as ReturnType<typeof requestAnimationFrame> | null;
    var pendingUpdate = false as boolean;
    function scheduleUpdate() {
      if (pendingUpdate) return;
      pendingUpdate = true;
      rafHandle = requestAnimationFrame(function () {
        pendingUpdate = false;
        forceUpdate(function (n) {
          return n + 1;
        });
      });
    }

    function handleScroll() {
      var el = listRef.current;
      if (!el) return;
      var st = el.scrollTop;
      if (st === listScrollTopRef.current) return;
      listScrollTopRef.current = st;
      scheduleUpdate();
    }

    ul.addEventListener('scroll', handleScroll, { passive: true });

    return function () {
      if (observer) observer.disconnect();
      if (rafHandle !== null) cancelAnimationFrame(rafHandle);
      ul.removeEventListener('scroll', handleScroll);
    };
  }, [shouldVirtualize, isCollapsed]);

  useEffect(() => {
    listScrollTopRef.current = 0;
    listRef.current?.scrollTo?.({ top: 0 });
    forceUpdate((n) => n + 1);
  }, [playlistName, songs.length, sort, view, group]);
  useEffect(() => {
    setView('歌单');
    setGroup('');
    setSelectionMode(false);
  }, [player.activePlaylistId]);
  useEffect(() => {
    if (!locate) return;
    setView('歌单');
    setGroup('');
    setIsCollapsed(false);
    const index = sortedSongs(player.songs, sort).findIndex((s) => s.id === currentSongId);
    if (index < 0) return;
    const raf = requestAnimationFrame(() => {
      const el = listRef.current;
      if (!el) return;
      el.scrollTop = index * ROW_HEIGHT;
      listScrollTopRef.current = el.scrollTop;
      forceUpdate((n) => n + 1);
      el.scrollIntoView?.({ block: 'center' });
      setPulse(true);
    });
    const timer = setTimeout(() => setPulse(false), 1200);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [locate]);

  const toggleSelectionMode = () => {
    setSelectionMode((enabled) => {
      if (enabled) {
        setSelectedSongIds([]);
      }
      return !enabled;
    });
  };

  const toggleSongSelection = (songId: string) => {
    setSelectedSongIds((ids) => (ids.includes(songId) ? ids.filter((id) => id !== songId) : [...ids, songId]));
  };

  return (
    <section className="playlist-shell" aria-label="歌单">
      {player.totalSongCount > 0 && (
        <>
          <div className="views">
            {['歌单', '我喜欢的音乐', '最近播放', '歌手', '专辑'].map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => {
                  setView(v);
                  setGroup('');
                  setSelectionMode(false);
                  setIsCollapsed(false);
                }}
              >
                {v}
              </button>
            ))}
          </div>
          {indexing && <small>正在整理歌曲信息…</small>}
          {grouped && !group && (
            <div className="albums">
              {Array.from(groups, ([key, list]) => (
                <button key={key} onClick={() => setGroup(key)}>
                  <Thumb song={list[0]} player={player} />
                  <strong>{key}</strong>
                  <small>{list.length} 首</small>
                </button>
              ))}
            </div>
          )}
          {group && (
            <button className="chip" onClick={() => setGroup('')}>
              返回{view} · {group}
            </button>
          )}
          {smart && !grouped && !songs.length && <p className="empty-note">这里还没有歌曲</p>}
        </>
      )}
      {menu && (
        <Overlay title="音频信息" close={() => setMenu(undefined)}>
          <strong>{menu.name}</strong>
          <p>
            {[
              menu.artist,
              menu.album,
              menu.type,
              formatBytes(menu.size),
              menu.duration ? formatDuration(menu.duration) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <select
            aria-label="加入歌单"
            value=""
            onChange={(e) => {
              const result = player.addSongToPlaylist(e.target.value, menu);
              toast(result.added ? '已加入歌单' : '歌单中已有这首歌');
              setMenu(undefined);
            }}
          >
            <option value="" disabled>
              加入歌单
            </option>
            {player.playlistGroups
              .filter((p) => p.id !== AUTO_LOCAL_PLAYLIST_ID)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
          {!smart && (
            <button
              className="chip danger"
              aria-label={'移除 ' + menu.name}
              onClick={() => {
                toast('已移出「' + menu.name + '」', player.removeWithUndo(menu));
                setMenu(undefined);
              }}
            >
              移出歌单
            </button>
          )}
        </Overlay>
      )}
      {confirm && (
        <Overlay title="确认操作" close={() => setConfirm('')}>
          <p>
            {confirm === 'clear'
              ? '确定要清空全部 ' + songs.length + ' 首歌吗？'
              : '确定要删除选中的 ' + selectedCount + ' 首歌吗？'}
          </p>
          <div className="line">
            <button className="chip" onClick={() => setConfirm('')}>
              取消操作
            </button>
            <button
              className="chip danger"
              onClick={() => {
                if (confirm === 'clear') onClear();
                else onRemoveSongs(selectedSongIds);
                setSelectedSongIds([]);
                setConfirm('');
              }}
            >
              确认删除
            </button>
          </div>
        </Overlay>
      )}

      <div className={songs.length ? 'playlist-heading' : 'playlist-heading visually-hidden'}>
        <div>
          <h2 aria-label={playlistName + '：' + songs.length + ' 首歌'}>
            {group || (smart ? view : '歌曲列表')} <small>{songs.length} 首</small>
          </h2>
        </div>
        <div className="playlist-actions" hidden={!songs.length}>
          <button aria-label="定位当前播放" title="定位当前播放" disabled={!currentSongId} onClick={onLocate}>
            <LocateFixed size={16} />
            定位
          </button>
          <select aria-label="排序" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="">默认排序</option>
            {['歌名', '歌手', '时长', '最近导入'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <button
            type="button"
            aria-label={isCollapsed ? '展开歌单' : '折叠歌单'}
            onClick={() => setIsCollapsed((collapsed) => !collapsed)}
          >
            {isCollapsed ? (
              <ChevronDown aria-hidden="true" size={15} />
            ) : (
              <ChevronUp aria-hidden="true" size={15} />
            )}
            {isCollapsed ? '展开' : '折叠'}
          </button>
          <button type="button" hidden={smart} disabled={!songs.length} onClick={toggleSelectionMode}>
            {selectionMode ? '取消' : '多选'}
          </button>
        </div>
      </div>

      {!isCollapsed && selectionMode ? (
        <div className="selection-bar" role="status">
          <span>已选 {selectedCount} 首</span>
          <button type="button" onClick={() => setConfirm('clear')}>清空歌单</button>
          <button
            className="selection-danger"
            type="button"
            disabled={!selectedCount}
            onClick={() => setConfirm('batch')}
          >
            <Trash2 aria-hidden="true" size={15} />
            删除所选 {selectedCount} 首
          </button>
        </div>
      ) : null}

      {!isCollapsed ? (
        <ul
          className={shouldVirtualize ? 'playlist is-virtualized' : 'playlist'}
          aria-label="播放列表"
          ref={listRef}
        >
          {virtualPaddingTop > 0 && (
            <li role="presentation" aria-hidden="true" style={{ height: virtualPaddingTop }} />
          )}
          {visibleSongs.map((song, offset) => {
            const index = startIndex + offset;
            return (
              <li
                className={[
                  'song-row',
                  song.id === currentSongId ? 'is-current' : '',
                  pulse && song.id === currentSongId ? 'pulse' : '',
                  selectionMode ? 'is-selecting' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                key={song.id}
              >
                {selectionMode ? (
                  <label className="song-select">
                    <input
                      type="checkbox"
                      aria-label={`选择 ${song.name}`}
                      checked={selectedSongIdSet.has(song.id)}
                      onChange={() => toggleSongSelection(song.id)}
                    />
                  </label>
                ) : (
                  <button
                    className="song-play"
                    type="button"
                    aria-label={`播放 ${song.name}`}
                    onClick={() => onPlaySong(song.id)}
                  >
                    <Thumb song={song} player={player} />
                  </button>
                )}
                <div
                  className="song-main"
                  onClick={() => (selectionMode ? toggleSongSelection(song.id) : onPlaySong(song.id))}
                >
                  <span className="song-index">
                    {song.id === currentSongId ? (
                      <span className={player.isPlaying ? 'eq playing' : 'eq'}>
                        <i />
                        <i />
                        <i />
                      </span>
                    ) : (
                      String(index + 1).padStart(2, '0')
                    )}
                  </span>
                  <div>
                    <h3>{song.name}</h3>
                    <p>{[song.artist, song.album].filter(Boolean).join(' · ') ||
                      song.type.replace('audio/', '').toUpperCase() || '本地音乐'}</p>
                  </div>
                  <time className="song-length">{song.duration ? formatDuration(song.duration) : ''}</time>
                </div>
                <Like song={song} player={player} />
                <button
                  disabled={song.id === currentSongId}
                  aria-label={'下一首播放 ' + song.name}
                  title="下一首播放"
                  onClick={() => {
                    player.enqueue(song.id);
                    toast('下一首播放 · ' + song.name);
                  }}
                >
                  <ListPlus size={18} />
                </button>
                <button aria-label={'更多 ' + song.name} onClick={() => setMenu(song)}>
                  <Ellipsis size={18} />
                </button>
              </li>
            );
          })}
          {virtualPaddingBottom > 0 && (
            <li role="presentation" aria-hidden="true" style={{ height: virtualPaddingBottom }} />
          )}
        </ul>
      ) : null}
    </section>
  );
}
