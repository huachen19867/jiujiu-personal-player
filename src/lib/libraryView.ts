import type { Song } from '../types/music';
export function sortedSongs(songs: Song[], sort: string) {
  if (!sort) return songs;
  return [...songs].sort((a, b) =>
    sort === '歌名'
      ? a.name.localeCompare(b.name, 'zh')
      : sort === '歌手'
        ? (a.artist || '').localeCompare(b.artist || '', 'zh')
        : sort === '时长'
          ? (a.duration || 0) - (b.duration || 0)
          : sort === '最近播放'
            ? (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0)
            : (b.addedAt || 0) - (a.addedAt || 0),
  );
}
export function smartSongs(songs: Song[], view: string) {
  if (view === '我喜欢的音乐') return songs.filter((s) => s.liked);
  if (view === '最近播放')
    return sortedSongs(
      songs.filter((s) => s.lastPlayedAt),
      view,
    );
  return songs;
}
