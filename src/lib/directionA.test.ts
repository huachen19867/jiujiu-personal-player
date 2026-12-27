import { it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { parseLrc, lyricKey } from './lrcParser';
import { insertNext, arrangeQueue } from './playbackQueue';
import { smartSongs, sortedSongs } from './libraryView';
import { minutesLeft, useSleepTimer } from '../hooks/useSleepTimer';
import { readTags } from './audioMetadata';
import { saveLibraryState, loadLibraryState, DEFAULT_LIBRARY_STATE } from './storage';
import { fadeIn, ramp } from './fade';
import { Blob as NodeBlob } from 'node:buffer';

it('matches filenames, multiple time tags, offsets and varying fractions', () => {
  expect(lyricKey(' SONG.LRC')).toBe('song');
  expect(parseLrc('[offset:+100]\n[00:03.25][0:01.1]test\n[00:00.001]start\n[ar:a]')).toEqual([
    { time: 0, text: 'start' },
    { time: 1, text: 'test' },
    { time: 3.15, text: 'test' },
  ]);
  expect(parseLrc('untimed')).toEqual([]);
});
const songs = ['C', 'B', 'A'].map((name, i) => ({
  name,
  id: name,
  liked: i === 1,
  duration: i + 1,
  addedAt: i,
  lastPlayedAt: i,
  url: 'blob:' + name,
  size: 12,
  type: 'audio/mpeg',
}));
it('deduplicates priority and respects explicit moves and removals', () => {
  const base = songs.map((song) => ({ song }));
  expect(insertNext(['A', 'C'], 'C')).toEqual(['C', 'A']);
  expect(arrangeQueue(base, base, 'C', ['A'], null, []).map((e) => e.song.id)).toEqual(['C', 'A', 'B']);
  expect(arrangeQueue(base, base, 'C', [], ['A', 'C'], ['B']).map((e) => e.song.id)).toEqual(['A', 'C']);
});
it('keeps likes and recent metadata without persisting URLs', () => {
  saveLibraryState({ ...DEFAULT_LIBRARY_STATE, playlists: [{ id: 'playlist-1', name: 'a', songs }] });
  const stored = loadLibraryState().playlists[0].songs[1];
  expect(stored).toMatchObject({ liked: true, addedAt: 1, lastPlayedAt: 1 });
  expect(stored).not.toHaveProperty('url');
  expect(smartSongs(songs, '我喜欢的音乐')).toEqual([songs[1]]);
  expect(smartSongs(songs, '最近播放')).toEqual([songs[2], songs[1]]);
});
it('sorts without mutating the playback list', () => {
  expect(sortedSongs(songs, '歌名')[0].id).toBe('A');
  expect(sortedSongs(songs, '最近导入')[0].id).toBe('A');
  expect(sortedSongs(songs, '时长')[0].id).toBe('C');
  expect(songs[0].id).toBe('C');
});
it('uses a deadline, cancels prior timers and stops only once', () => {
  vi.useFakeTimers();
  try {
    expect(minutesLeft(60001, 0)).toBe(2);
    const stop = vi.fn();
    const { result, unmount } = renderHook(() => useSleepTimer(stop));
    act(() => result.current.set(1));
    act(() => result.current.set(-1));
    act(() => vi.advanceTimersByTime(61000));
    expect(stop).not.toHaveBeenCalled();
    act(() => result.current.set(1));
    act(() => vi.advanceTimersByTime(62000));
    expect(stop).toHaveBeenCalledTimes(1);
    unmount();
  } finally {
    vi.useRealTimers();
  }
});
it('honors mute selected while the track was buffering', () => {
  let volume = 0.8;
  const audio = { readyState: 0, volume, paused: true } as HTMLAudioElement;
  fadeIn(audio, () => volume);
  volume = 0;
  audio.onplaying?.(new Event('playing'));
  expect(audio.volume).toBe(0);
});

it('supersedes a pending fade without pausing the new track', () => {
  vi.useFakeTimers();
  try {
    const audio = { readyState: 4, volume: 1, paused: false, ended: false } as HTMLAudioElement;
    const pause = vi.fn();
    ramp(audio, 0, pause);
    vi.advanceTimersByTime(112);
    expect(audio.volume).toBeCloseTo(0.49, 1);
    ramp(audio, 0.8);
    vi.advanceTimersByTime(240);
    expect(pause).not.toHaveBeenCalled();
    expect(audio.volume).toBeCloseTo(0.8);
  } finally {
    vi.useRealTimers();
  }
});
const be = (n: number) => Buffer.from([n >>> 24, n >>> 16, n >>> 8, n]);
const sample = (b: Buffer) => readTags(new NodeBlob([b]) as unknown as Blob);
const jpg = Buffer.from([255, 216, 255, 217]);
it('reads APIC and USLT frames', async () => {
  const frame = (name: string, b: Buffer) => Buffer.concat([Buffer.from(name), be(b.length), Buffer.alloc(2), b]);
  const body = Buffer.concat([
    frame('APIC', Buffer.concat([Buffer.from('\x03image/jpeg\0\x03\0'), jpg])),
    frame('USLT', Buffer.from('\x03eng\0[00:01]ok')),
  ]);
  const tags = await sample(Buffer.concat([Buffer.from('ID3\x03\0\0'), be(body.length), body]));
  expect(tags.picture?.size).toBe(4);
  expect(tags.lyrics).toBe('[00:01]ok');
});
it('reads FLAC PICTURE and ignores malicious block sizes', async () => {
  const body = Buffer.concat([Buffer.alloc(28), be(jpg.length), jpg]);
  expect(
    (await sample(Buffer.concat([Buffer.from('fLaC'), be(0x86000000 + body.length), body]))).picture?.size,
  ).toBe(4);
  expect(await sample(Buffer.concat([Buffer.from('fLaC'), be(0x86ffffff), body]))).toEqual({});
});
it('skips mdat and finds M4A covr and lyrics in moov', async () => {
  const box = (name: string, b: Buffer) => Buffer.concat([be(8 + b.length), Buffer.from(name, 'latin1'), b]);
  const tag = (name: string, b: Buffer) => box(name, box('data', Buffer.concat([Buffer.alloc(8), b])));
  const meta = box(
    'meta',
    Buffer.concat([
      Buffer.alloc(4),
      box('ilst', Buffer.concat([tag('covr', jpg), tag('©lyr', Buffer.from('LRC'))])),
    ]),
  );
  const tags = await sample(
    Buffer.concat([box('ftyp', Buffer.alloc(4)), box('mdat', Buffer.alloc(1024)), box('moov', box('udta', meta))]),
  );
  expect(tags.picture?.size).toBe(4);
  expect(tags.lyrics).toBe('LRC');
});
