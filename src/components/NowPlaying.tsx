import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Disc3 } from 'lucide-react';
import type { PlaylistGroup, Song } from '../types/music';

interface NowPlayingProps {
  song: Song | null;
  playlistGroups: PlaylistGroup[];
  totalSongCount: number;
  activePlaylistName: string;
  selectedPlaylistIds: string[];
  isPlaying: boolean;
  onTogglePlaylistSelection: (playlistId: string) => void;
}

export function NowPlaying({
  song,
  playlistGroups,
  totalSongCount,
  activePlaylistName,
  selectedPlaylistIds,
  isPlaying,
  onTogglePlaylistSelection,
}: NowPlayingProps) {
  const [playlistMenuOpen, setPlaylistMenuOpen] = useState(false);
  const playlistPickerRef = useRef<HTMLDivElement>(null);
  const playbackPrefix = isPlaying ? '正在播放' : '已暂停';

  useEffect(() => {
    if (!playlistMenuOpen) {
      return;
    }

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!playlistPickerRef.current?.contains(event.target as Node)) {
        setPlaylistMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPlaylistMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [playlistMenuOpen]);

  return (
    <section className="now-playing" aria-label="当前播放">
      {totalSongCount ? (
        <>
          <div className="track-playlist-picker" ref={playlistPickerRef}>
            <button
              className="playlist-picker-trigger"
              type="button"
              aria-label="选择播放范围"
              aria-expanded={playlistMenuOpen}
              onClick={() => setPlaylistMenuOpen((open) => !open)}
            >
              <Disc3 size={17} />
              <span>{song ? playbackPrefix + ' ' + activePlaylistName : '选择播放范围'}</span>
              <ChevronDown aria-hidden="true" size={16} />
            </button>
            {playlistMenuOpen ? (
              <div className="playlist-picker-menu" role="group" aria-label="播放歌单">
                {playlistGroups.map((playlist) => (
                  <label
                    className={
                      selectedPlaylistIds.includes(playlist.id) ? 'playlist-choice is-active' : 'playlist-choice'
                    }
                    key={playlist.id}
                  >
                    <span className="playlist-choice-check">
                      <input
                        type="checkbox"
                        aria-label={`纳入播放 ${playlist.name}`}
                        checked={selectedPlaylistIds.includes(playlist.id)}
                        onChange={() => onTogglePlaylistSelection(playlist.id)}
                      />
                    </span>
                    <span className="playlist-choice-main">
                      <span>{playlist.name}</span>
                      <small>{playlist.songs.length} 首歌</small>
                    </span>
                  </label>
                ))}
              </div>
            ) : null}
          </div>
          <h1 title={song?.name} className={song && song.name.length > 14 ? 'long-title' : undefined}>
            {song?.name ?? '本地音乐'}
          </h1>
          <p className="hero-detail">
            {song
              ? [song.artist, song.album].filter(Boolean).join(' · ') ||
                song.type.replace('audio/', '').toUpperCase() ||
                '本地音乐'
              : '按播放键，从已选歌单开始听。'}
          </p>
        </>
      ) : (
        <>
          <div className="hero-eyebrow">
            <Disc3 size={17} />
            本地唱片架
          </div>
          <h1>从一首歌开始</h1>
          <p className="hero-detail">导入歌曲或专辑，建立你的私人曲库。</p>
        </>
      )}
    </section>
  );
}
