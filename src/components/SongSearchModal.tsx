import { ListPlus } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Play, Plus, Search, X } from 'lucide-react';
import { formatDuration } from '../lib/format';
import { isSameSong, searchSongs, type SearchScope } from '../lib/songSearch';
import { AUTO_LOCAL_PLAYLIST_ID } from '../lib/storage';
import type { PlaylistGroup, Song } from '../types/music';

interface SongSearchModalProps {
  isOpen: boolean;
  playlists: PlaylistGroup[];
  activePlaylistId: string;
  activePlaylistName: string;
  currentSongId: string | null;
  isPlaying: boolean;
  totalSongCount: number;
  onClose: () => void;
  enqueue: (id: string) => void;
  onPlaySong: (playlistId: string, songId: string) => void;
  onAddSongToPlaylist: (
    targetPlaylistId: string,
    song: Song,
  ) => { added: boolean; reason?: 'already-in-playlist' | 'invalid-playlist' };
}

export function SongSearchModal({
  isOpen,
  playlists,
  activePlaylistId,
  activePlaylistName,
  currentSongId,
  isPlaying,
  totalSongCount,
  onClose,
  enqueue,
  onPlaySong,
  onAddSongToPlaylist,
}: SongSearchModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [pickerKey, setPickerKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query);

  const editablePlaylists = useMemo(
    () => playlists.filter((playlist) => playlist.id !== AUTO_LOCAL_PLAYLIST_ID),
    [playlists],
  );

  const activePlaylistCount = useMemo(
    () => playlists.find((playlist) => playlist.id === activePlaylistId)?.songs.length ?? 0,
    [activePlaylistId, playlists],
  );

  const searchResponse = useMemo(
    () =>
      searchSongs(playlists, deferredQuery, {
        scope,
        activePlaylistId,
      }),
    [activePlaylistId, deferredQuery, playlists, scope],
  );

  useEffect(() => {
    if (!isOpen) {
      setPickerKey(null);
      setFeedback(null);
      return;
    }

    inputRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const trimmedQuery = query.trim();

  const handleAddToPlaylist = (targetPlaylist: PlaylistGroup, song: Song) => {
    const result = onAddSongToPlaylist(targetPlaylist.id, song);
    if (result.added) {
      setFeedback(`已将「${song.name}」添加到「${targetPlaylist.name}」`);
      setPickerKey(null);
      return;
    }

    if (result.reason === 'already-in-playlist') {
      setFeedback(`「${song.name}」已经在「${targetPlaylist.name}」里了`);
    }
  };

  return (
    <div
      className="search-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="search-modal" role="dialog" aria-modal="true" aria-label="搜索歌曲">
        <div className="search-modal-head">
          <div className="search-input-wrap">
            <Search className="search-input-icon" aria-hidden="true" size={18} />
            <input
              ref={inputRef}
              className="search-input"
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPickerKey(null);
              }}
              placeholder="搜歌名、歌手或专辑"
              aria-label="搜索歌名"
              autoComplete="off"
              spellCheck={false}
            />
            {query ? (
              <button
                className="search-clear-btn"
                type="button"
                aria-label="清空搜索"
                onClick={() => {
                  setQuery('');
                  setPickerKey(null);
                  inputRef.current?.focus();
                }}
              >
                <X aria-hidden="true" size={16} />
              </button>
            ) : null}
          </div>
          <button className="search-close-btn" type="button" aria-label="关闭搜索" onClick={onClose}>
            取消
          </button>
        </div>

        <div className="search-scope-bar" role="group" aria-label="搜索范围">
          <button
            className={scope === 'all' ? 'search-scope-chip is-active' : 'search-scope-chip'}
            type="button"
            aria-pressed={scope === 'all'}
            onClick={() => setScope('all')}
          >
            全部歌单 ({totalSongCount})
          </button>
          <button
            className={scope === 'active' ? 'search-scope-chip is-active' : 'search-scope-chip'}
            type="button"
            aria-pressed={scope === 'active'}
            onClick={() => setScope('active')}
          >
            仅当前歌单：{activePlaylistName} ({activePlaylistCount})
          </button>
        </div>

        {feedback ? (
          <p className="search-feedback" role="status">
            {feedback}
          </p>
        ) : null}

        <div className="search-results-body">
          {totalSongCount === 0 ? (
            <p className="search-empty-hint">还没有导入歌曲，先从歌单添加本地音乐吧。</p>
          ) : !trimmedQuery ? (
            <p className="search-empty-hint">直接输入想听的歌名，点一下就能播放，也可以点右侧加号收进歌单。</p>
          ) : searchResponse.totalMatches === 0 ? (
            <div className="search-empty-state">
              <p className="search-empty-hint">没有找到和「{trimmedQuery}」相关的歌。</p>
              {scope === 'active' ? (
                <button className="search-fallback-btn" type="button" onClick={() => setScope('all')}>
                  去全部歌单里搜一搜
                </button>
              ) : null}
            </div>
          ) : (
            <>
              <p className="search-summary" role="status">
                {searchResponse.hasMore
                  ? `共找到 ${searchResponse.totalMatches} 首，先显示前 ${searchResponse.results.length} 首`
                  : `找到 ${searchResponse.totalMatches} 首`}
              </p>
              <ul className="search-result-list" aria-label="搜索结果">
                {searchResponse.results.map((item) => {
                  const rowKey = `${item.playlistId}:${item.song.id}`;
                  const isCurrent = item.song.id === currentSongId;
                  const isPickerOpen = pickerKey === rowKey;
                  return (
                    <li
                      className={isCurrent ? 'search-result-card is-current' : 'search-result-card'}
                      key={rowKey}
                    >
                      <div className="search-result-item">
                        <button
                          className="search-result-row"
                          type="button"
                          aria-label={`播放 ${item.song.name}（${item.playlistName}）`}
                          onClick={() => {
                            onPlaySong(item.playlistId, item.song.id);
                            onClose();
                          }}
                        >
                          <span className="search-result-play" aria-hidden="true">
                            <Play size={15} />
                          </span>
                          <span className="search-result-main">
                            <span className="search-result-title">{item.song.name}</span>
                            <span className="search-result-meta">
                              <span className="search-result-playlist">{item.playlistName}</span>
                              {item.song.artist ? <span>{item.song.artist}</span> : null}
                              {item.song.duration ? <span>{formatDuration(item.song.duration)}</span> : null}
                              {isCurrent ? (
                                <span className="search-result-playing">
                                  {isPlaying ? '正在播放' : '当前歌曲'}
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </button>
                        <button
                          className="search-add-btn"
                          disabled={isCurrent}
                          aria-label={'下一首播放 ' + item.song.name}
                          onClick={() => {
                            enqueue(item.song.id);
                            setFeedback('下一首播放 · ' + item.song.name);
                          }}
                        >
                          <ListPlus size={18} />
                        </button>
                        <button
                          className={isPickerOpen ? 'search-add-btn is-open' : 'search-add-btn'}
                          type="button"
                          aria-label={`将 ${item.song.name} 添加到歌单`}
                          aria-expanded={isPickerOpen}
                          onClick={() => setPickerKey(isPickerOpen ? null : rowKey)}
                        >
                          <Plus aria-hidden="true" size={16} />
                        </button>
                      </div>

                      {isPickerOpen ? (
                        <div
                          className="search-playlist-picker"
                          role="group"
                          aria-label={`选择要添加「${item.song.name}」的歌单`}
                        >
                          <span className="search-picker-label">添加到歌单</span>
                          <div className="search-picker-options">
                            {editablePlaylists.map((playlist) => {
                              const alreadyInPlaylist = playlist.songs.some((existing) =>
                                isSameSong(existing, item.song),
                              );
                              return (
                                <button
                                  key={playlist.id}
                                  className={
                                    alreadyInPlaylist ? 'search-picker-chip is-added' : 'search-picker-chip'
                                  }
                                  type="button"
                                  disabled={alreadyInPlaylist}
                                  aria-label={
                                    alreadyInPlaylist
                                      ? `${item.song.name} 已在 ${playlist.name}`
                                      : `添加到 ${playlist.name}`
                                  }
                                  onClick={() => handleAddToPlaylist(playlist, item.song)}
                                >
                                  {alreadyInPlaylist ? <Check aria-hidden="true" size={13} /> : null}
                                  <span>{playlist.name}</span>
                                  <small>{alreadyInPlaylist ? '已在' : `${playlist.songs.length} 首`}</small>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
