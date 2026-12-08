import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Search, X } from 'lucide-react';
import { formatDuration } from '../lib/format';
import { searchSongs, type SearchScope } from '../lib/songSearch';
import type { PlaylistGroup } from '../types/music';

interface SongSearchModalProps {
  isOpen: boolean;
  playlists: PlaylistGroup[];
  activePlaylistId: string;
  activePlaylistName: string;
  currentSongId: string | null;
  isPlaying: boolean;
  totalSongCount: number;
  onClose: () => void;
  onPlaySong: (playlistId: string, songId: string) => void;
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
  onPlaySong,
}: SongSearchModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const deferredQuery = useDeferredValue(query);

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
              onChange={(event) => setQuery(event.target.value)}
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

        <div className="search-results-body">
          {totalSongCount === 0 ? (
            <p className="search-empty-hint">还没有导入歌曲，先从歌单添加本地音乐吧。</p>
          ) : !trimmedQuery ? (
            <p className="search-empty-hint">直接输入想听的歌名，点一下就能播放。</p>
          ) : searchResponse.totalMatches === 0 ? (
            <div className="search-empty-state">
              <p className="search-empty-hint">没有找到和「{trimmedQuery}」相关的歌。</p>
              {scope === 'active' ? (
                <button
                  className="search-fallback-btn"
                  type="button"
                  onClick={() => setScope('all')}
                >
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
                  const isCurrent = item.song.id === currentSongId;
                  return (
                    <li key={`${item.playlistId}:${item.song.id}`}>
                      <button
                        className={isCurrent ? 'search-result-row is-current' : 'search-result-row'}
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
                              <span className="search-result-playing">{isPlaying ? '正在播放' : '当前歌曲'}</span>
                            ) : null}
                          </span>
                        </span>
                      </button>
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
