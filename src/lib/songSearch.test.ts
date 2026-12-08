import { describe, expect, it } from 'vitest';
import type { PlaylistGroup, Song } from '../types/music';
import { searchSongs } from './songSearch';

function makeSong(overrides: Partial<Song> & { id: string; name: string }): Song {
  return {
    type: 'audio/mpeg',
    size: 1024,
    url: `blob:${overrides.id}`,
    ...overrides,
  };
}

const playlists: PlaylistGroup[] = [
  {
    id: 'playlist-1',
    name: '歌单一',
    songs: [
      makeSong({ id: 's1', name: '晴天', artist: '周杰伦', album: '叶惠美' }),
      makeSong({ id: 's2', name: '晴天娃娃', artist: '江语晨' }),
      makeSong({ id: 's3', name: '夜曲', artist: '周杰伦', album: '十一月的萧邦' }),
    ],
  },
  {
    id: 'playlist-2',
    name: '自动读取本地',
    songs: [
      makeSong({ id: 's4', name: '七里香', artist: '周杰伦' }),
      makeSong({ id: 's5', name: 'My Sunny Day', artist: 'Jay' }),
      makeSong({ id: 's6', name: '再见晴天', artist: '林俊杰' }),
    ],
  },
];

describe('searchSongs', () => {
  it('returns empty results for blank queries', () => {
    expect(searchSongs(playlists, '   ')).toEqual({
      results: [],
      totalMatches: 0,
      hasMore: false,
    });
  });

  it('searches across all playlists by default and ranks exact and prefix matches first', () => {
    const response = searchSongs(playlists, '晴天');

    expect(response.totalMatches).toBe(3);
    expect(response.results.map((item) => item.song.id)).toEqual(['s1', 's2', 's6']);
    expect(response.results[2].playlistName).toBe('自动读取本地');
  });

  it('matches case-insensitively and across multiple whitespace-separated tokens including artist', () => {
    const response = searchSongs(playlists, '周杰伦 夜曲');

    expect(response.totalMatches).toBe(1);
    expect(response.results[0].song.id).toBe('s3');

    const english = searchSongs(playlists, 'sunny');
    expect(english.results.map((item) => item.song.id)).toEqual(['s5']);
  });

  it('restricts results to the active playlist when scope is active', () => {
    const response = searchSongs(playlists, '晴天', {
      scope: 'active',
      activePlaylistId: 'playlist-2',
    });

    expect(response.totalMatches).toBe(1);
    expect(response.results[0].song.id).toBe('s6');
    expect(response.results[0].playlistId).toBe('playlist-2');
  });

  it('respects result limit and reports totalMatches and hasMore', () => {
    const response = searchSongs(playlists, '周杰伦', { limit: 2 });

    expect(response.totalMatches).toBe(3);
    expect(response.results).toHaveLength(2);
    expect(response.hasMore).toBe(true);
  });
});
