import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Download, FileMusic, Link2, Play, Search, Star, X } from 'lucide-react';
import { createSongFromFile, createSongFromNativeAudio, isAudioFile } from '../lib/musicFiles';
import { getNativeMusicPicker } from '../lib/nativeBridge';
import { candidates, radioQuery, saveLocalCopy } from '../lib/radioLibrary';
import { formatBytes } from '../lib/format';
import { isSameSong } from '../lib/songSearch';
import type { RadioPlayer, RadioEntry } from '../radio/types';
import type { PlaylistGroup, Song } from '../types/music';

export function RadioShelf({
  radio,
  open,
  play,
  playlists,
}: {
  radio: RadioPlayer;
  open: (entry: RadioEntry) => void;
  playlists: PlaylistGroup[];
  play: (playlistId: string, songId: string) => void;
}) {
  const library = useMemo(() => {
    const tracks = new Map<string, { song: Song; playlistId: string }>();
    for (const group of playlists) {
      for (const song of group.songs) tracks.set(song.id, { song, playlistId: group.id });
    }
    return tracks;
  }, [playlists]);
  return (
    <details className="radio-shelf">
      <summary>
        <Star size={17} />
        电台收藏 <small>{radio.songs.length} 首</small>
        <ChevronDown size={17} />
      </summary>
      <ul>
        {radio.songs.map((entry) => {
          const track = entry.localSongId ? library.get(entry.localSongId) : undefined;
          const station = radio.stations.find(s => s.id === entry.id) ?? radio.removedStations.find(s => s.id === entry.id);
          return (
            <li key={entry.id + ':' + entry.title}>
              <button className="shelf-info" onClick={() => open(entry)}>
                <strong>{entry.title}</strong>
                <small>
                  {station?.name} ·{' '}
                  {track ? '已关联 ' + track.song.name : entry.timeOnly ? '仅记录收听时间' : '已保存曲目信息'}
                </small>
              </button>
              {track && (
                <button
                  aria-label={'播放本地 ' + track.song.name}
                  onClick={() => play(track.playlistId, track.song.id)}
                >
                  <Play size={18} />
                </button>
              )}
              <button className="shelf-action" onClick={() => open(entry)}>
                <FileMusic size={16} />
                {track ? '管理' : '找本地'}
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

interface TrackProps {
  entry: RadioEntry;
  radio: RadioPlayer;
  playlists: PlaylistGroup[];
  target: PlaylistGroup;
  add: (songs: Song[], playlist: string) => void;
  play: (playlistId: string, songId: string) => void;
  close: () => void;
}

export function RadioTrack({ entry, radio, playlists, target, add, play, close }: TrackProps) {
  const modal = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(() => (entry.timeOnly ? '' : radioQuery(entry.title)));
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const saved = radio.songs.find((s) => s.id === entry.id && s.title === entry.title);
  const linkedId = saved?.localSongId;
  const matches = useMemo(() => candidates(playlists, query, linkedId), [playlists, query, linkedId]);
  const station = radio.stations.find(s => s.id === entry.id) ?? radio.removedStations.find(s => s.id === entry.id);
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    return () => el.close();
  }, []);

  function link(song: Song) {
    radio.linkSong(entry, song.id);
    setMessage('已将电台收藏与本地歌曲关联。');
  }

  function importFile(song: Song) {
    const existing = playlists.flatMap((p) => p.songs).find((s) => isSameSong(s, song));
    if (existing) {
      if (song.file) URL.revokeObjectURL(song.url);
      link(existing);
    } else {
      add([song], target.id);
      link(song);
      setMessage('已导入「' + target.name + '」并关联到电台收藏。');
    }
  }

  async function chooseFile() {
    const native = getNativeMusicPicker();
    if (!native) return picker.current?.click();
    setBusy(true);
    try {
      const result = await native.pickAudioFiles({ single: true });
      if (result.songs.length === 1) importFile(createSongFromNativeAudio(result.songs[0]));
      else if (result.songs.length > 1) setMessage('请只选一个文件。');
    } catch {
      setMessage('无法读取所选文件，请重新选择。');
    } finally {
      setBusy(false);
    }
  }

  async function exportFile(song: Song) {
    setBusy(true);
    try {
      setMessage(await saveLocalCopy(song));
    } catch {
      setMessage('另存失败，请确认文件仍可读取并检查目标位置。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={modal}
      className="track-dialog"
      aria-label="关联本地音乐"
      onCancel={close}
      onClick={(e) => {
        if (e.target === modal.current) close();
      }}
    >
      <div className="track-panel">
        <div className="dialog-heading">
          <h2>关联本地音乐</h2>
          <button aria-label="关闭关联" onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="linked-header">
          <div>
            <strong>{entry.title}</strong>
            <small>
              {station?.name} · {new Date(entry.at).toLocaleString('zh-CN', { hour12: false })}
            </small>
          </div>
          <button
            aria-pressed={!!saved}
            aria-label={saved ? '取消收藏这首歌' : '收藏这首歌'}
            onClick={() => {
              radio.toggleSong(entry);
              setMessage(saved ? '已取消电台收藏，本地文件保留。' : '已保存曲目信息。');
            }}
          >
            <Star size={19} />
          </button>
        </div>
        <label className="local-lookup">
          <Search size={17} />
          <input
            type="search"
            value={query}
            placeholder="在已导入的歌曲中搜索"
            aria-label="搜索本地版本"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {!matches.length && (
          <p className="track-hint">没有找到对应的本地歌曲。可以改搜歌名，或从设备中选择已有音频。</p>
        )}
        <ul className="local-versions">
          {matches.map(({ playlistId, playlistName, song }) => {
            const linked = linkedId === song.id;
            return (
              <li key={song.id}>
                <button
                  className="version-play"
                  aria-label={'播放本地 ' + song.name}
                  onClick={() => {
                    play(playlistId, song.id);
                    close();
                  }}
                >
                  <Play size={17} />
                  <span>
                    <strong>{song.name}</strong>
                    <small>
                      {playlistName}
                      {song.size ? ' · ' + formatBytes(song.size) : ''}
                    </small>
                  </span>
                </button>
                <button className="shelf-action" disabled={linked} onClick={() => link(song)}>
                  {linked ? <Check size={16} /> : <Link2 size={16} />}
                  {linked ? '已关联' : '关联'}
                </button>
                <button
                  aria-label={'另存本地副本 ' + song.name}
                  title="另存本地副本"
                  disabled={busy}
                  onClick={() => exportFile(song)}
                >
                  <Download size={18} />
                </button>
              </li>
            );
          })}
        </ul>
        <input
          type="file"
          hidden
          ref={picker}
          aria-label="选择已有音频"
          accept="audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.opus,.ape"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (!file) return;
            if (!isAudioFile(file)) {
              setMessage('请选择音频文件。');
              return;
            }
            importFile(createSongFromFile(file));
          }}
        />
        <button disabled={busy} className="primary-action choose-file" onClick={chooseFile}>
          <FileMusic size={17} />
          导入并关联音频
        </button>
        <p className="track-hint" role="status">
          {message || '星标保存曲目信息。另存副本使用你已导入的音频。'}
        </p>
      </div>
    </dialog>
  );
}
