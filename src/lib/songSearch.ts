import type { PlaylistGroup, Song } from '../types/music';

export type SearchScope = 'all' | 'active';

export interface SongSearchResult {
  playlistId: string;
  playlistName: string;
  songIndex: number;
  song: Song;
}

export interface SongSearchResponse {
  results: SongSearchResult[];
  totalMatches: number;
  hasMore: boolean;
}

export interface SongSearchOptions {
  scope?: SearchScope;
  activePlaylistId?: string;
  limit?: number;
}

const DEFAULT_SEARCH_LIMIT = 150;

export function searchSongs(
  playlists: PlaylistGroup[],
  query: string,
  options: SongSearchOptions = {},
): SongSearchResponse {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return { results: [], totalMatches: 0, hasMore: false };
  }

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (!tokens.length) {
    return { results: [], totalMatches: 0, hasMore: false };
  }

  const scope = options.scope ?? 'all';
  const limit = options.limit ?? DEFAULT_SEARCH_LIMIT;
  const targetPlaylists =
    scope === 'active' && options.activePlaylistId
      ? playlists.filter((playlist) => playlist.id === options.activePlaylistId)
      : playlists;

  const scoredMatches: Array<{ result: SongSearchResult; score: number; order: number }> = [];
  let order = 0;

  for (const playlist of targetPlaylists) {
    for (let songIndex = 0; songIndex < playlist.songs.length; songIndex += 1) {
      const song = playlist.songs[songIndex];
      const nameLower = song.name.toLowerCase();
      const haystack = `${nameLower} ${(song.artist ?? '').toLowerCase()} ${(song.album ?? '').toLowerCase()}`;

      if (!tokens.every((token) => haystack.includes(token))) {
        continue;
      }

      let score = 0;
      if (nameLower === normalizedQuery) {
        score = 4;
      } else if (nameLower.startsWith(normalizedQuery)) {
        score = 3;
      } else if (nameLower.includes(normalizedQuery)) {
        score = 2;
      } else if (tokens.every((token) => nameLower.includes(token))) {
        score = 1;
      }

      scoredMatches.push({
        result: {
          playlistId: playlist.id,
          playlistName: playlist.name,
          songIndex,
          song,
        },
        score,
        order,
      });
      order += 1;
    }
  }

  scoredMatches.sort((a, b) => b.score - a.score || a.order - b.order);

  const totalMatches = scoredMatches.length;
  const results = scoredMatches.slice(0, limit).map((item) => item.result);

  return {
    results,
    totalMatches,
    hasMore: totalMatches > limit,
  };
}

export function isSameSong(a: Song, b: Song): boolean {
  if (a.nativeUri && b.nativeUri) {
    return a.nativeUri === b.nativeUri;
  }

  if (a.id === b.id || (a.url && b.url && a.url === b.url)) {
    return true;
  }

  return a.name === b.name && a.size === b.size && a.type === b.type;
}

