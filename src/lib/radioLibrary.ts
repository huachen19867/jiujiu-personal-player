import type { PlaylistGroup, Song } from '../types/music';
import { getNativeMusicPicker } from './nativeBridge';
import { searchSongs } from './songSearch';

export interface LocalTrack {
  playlistId: string;
  playlistName: string;
  song: Song;
}

// Radio services use both "title · artist" and "artist - title".
// Keep version labels such as live and remix intact.
export function radioQuery(title: string) {
  return title
    .normalize('NFKC')
    .replace(/\s+[–—-]\s+|[·•]/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function candidates(playlists: PlaylistGroup[], query: string, linkedId?: string) {
  const found: LocalTrack[] = [];
  if (linkedId) {
    for (const playlist of playlists) {
      const song = playlist.songs.find((item) => item.id === linkedId);
      if (song) {
        found.push({ playlistId: playlist.id, playlistName: playlist.name, song });
        break;
      }
    }
  }
  const matches = searchSongs(playlists, radioQuery(query));
  const seen = new Set(found.map((item) => item.song.nativeUri || item.song.url));
  for (const match of matches.results) {
    const key = match.song.nativeUri || match.song.url;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(match);
    if (found.length === 12) break;
  }
  return found;
}

export async function saveLocalCopy(song: Song) {
  if (song.file) {
    const url = URL.createObjectURL(song.file);
    const a = document.createElement('a');
    a.download = song.file.name;
    a.href = url;
    try {
      a.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    }
    return '已交给浏览器保存。';
  }
  const picker = getNativeMusicPicker();
  if (song.nativeUri?.startsWith('content://') && picker?.saveAudioCopy) {
    const result = await picker.saveAudioCopy({ uri: song.nativeUri });
    return result.saved ? '已另存音频副本。' : '';
  }
  throw new Error('请重新选择本地音频文件。');
}
