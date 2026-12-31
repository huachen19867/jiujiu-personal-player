import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchSong } from './metadata';
import { useRadio } from './useRadio';

vi.mock('./metadata', () => ({ watchSong: vi.fn() }));

class FakeStream {
  static created: FakeStream[] = [];
  src = '';
  canPlayType = vi.fn(() => 'probably');
  onplaying: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onwaiting: (() => void) | null = null;
  play = vi.fn(async () => {});
  pause = vi.fn();
  load = vi.fn();
  removeAttribute = vi.fn();
  constructor() {
    FakeStream.created.push(this);
  }
}

const latest = () => FakeStream.created.at(-1)!;

describe('花音电台', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    FakeStream.created = [];
    vi.stubGlobal('Audio', FakeStream);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        throw Error('Unexpected network request');
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('keeps selection and likes without connecting on mount or when browsing', () => {
    const before = vi.fn();
    const { result, unmount } = renderHook(() => useRadio(before));
    expect(result.current.stations).toHaveLength(41);
    act(() => result.current.setCategory('中'));
    expect(result.current.visibleStations.map((s) => s.id)).toEqual(['guofeng', 'tianlai']);
    act(() => result.current.setTab('study'));
    expect(result.current.visibleStations).toHaveLength(9);
    expect(result.current.visibleStations.map((s) => s.id)).toContain('slow-focus');
    act(() => result.current.toggleLike());
    act(() => result.current.setTab('likes'));
    expect(result.current.visibleStations).toEqual([result.current.current]);
    unmount();
    const fresh = renderHook(() => useRadio(before)).result;
    expect(fresh.current.likes).toEqual(['peacefulpiano']);
    expect(fresh.current.tab).toBe('study');
    expect(FakeStream.created).toHaveLength(0);
    expect(before).not.toHaveBeenCalled();
  });

  it('keeps the elegant queue separate from the region filter and uses the matching bitrate on retry', () => {
    localStorage.setItem('hanane.studyMode', 'true');
    const { result, unmount } = renderHook(() => useRadio(vi.fn()));
    expect(result.current.tab).toBe('study');
    act(() => result.current.setCategory('中'));
    act(() => result.current.setTab('elegant'));
    const queue = result.current.visibleStations;
    expect(new Set(queue.map((s) => s.id)).size).toBe(20);
    expect(FakeStream.created).toHaveLength(0);
    act(() => result.current.play(queue[0]));
    act(() => {
      latest().onerror!();
      vi.advanceTimersByTime(350);
    });
    expect(latest().src).toBe('https://ice6.somafm.com/bossa-256-mp3');
    act(() => result.current.previous());
    expect(result.current.current).toBe(queue.at(-1));
    unmount();
    const reopened = renderHook(() => useRadio(vi.fn())).result;
    expect(reopened.current.tab).toBe('elegant');
    expect(reopened.current.active).toBe(false);
    act(() => reopened.current.setTab('all'));
    expect(reopened.current.visibleStations.map((s) => s.id)).toEqual(['guofeng', 'tianlai']);
  });

  it('offers the five new stations and switches from the NTS MP3 stream to its HLS backup', () => {
    const { result } = renderHook(() => useRadio(vi.fn()));
    act(() => result.current.setCategory('外'));
    const added = result.current.visibleStations.filter((s) => s.tile >= 36);
    expect(added.map((s) => s.id)).toEqual(['paradise', 'poolside', 'meuh', 'slow-focus', 'kexp']);
    expect(FakeStream.created).toHaveLength(0);
    act(() => result.current.play(added[1]));
    expect(latest().src).toMatch(/mixtape4$/);
    act(() => {
      latest().onerror!();
      vi.advanceTimersByTime(350);
    });
    expect(latest().canPlayType).toHaveBeenCalledWith('application/vnd.apple.mpegurl');
    expect(latest().src).toBe(added[1].backup);
    expect(latest().src).toMatch(/hls[.]m3u8$/);
  });

  it('removes a web station without disturbing another stream or losing saved tracks', () => {
    const {result, unmount} = renderHook(() => useRadio(vi.fn()));
    const station = {...result.current.current, id:'awb_0123456789abcdef0123', name:'Example',
      url:'https://example.org/test', site:'https://example.org', tile:1};
    act(() => {
      result.current.addStation(station);
      result.current.toggleLike(station.id);
      result.current.editGroups([{id:'group-one', name:'一个台', icon:'moon', ids:[station.id]}]);
      result.current.setTab('group-one');
      result.current.play(station);
      latest().onplaying!();
      result.current.toggleSong({id:station.id, title:'Saved', at:1, localSongId:'keep'});
      result.current.removeStation(station.id);
    });
    expect(latest().pause).toHaveBeenCalledOnce();
    expect(result.current.active).toBe(false);
    expect(result.current.tab).toBe('all');
    expect(result.current.likes).not.toContain(station.id);
    expect(result.current.recent).toHaveLength(0);
    expect(result.current.groups[0].ids).toEqual([]);
    expect(result.current.stations).not.toContain(station);
    expect(JSON.parse(localStorage.getItem('hanane.webStations')!)).toEqual([]);
    unmount();
    const next = renderHook(() => useRadio(vi.fn())).result;
    expect(next.current.songs[0].localSongId).toBe('keep');
    expect(next.current.removedStations[0].id).toBe(station.id);
    act(() => {
      next.current.addStation(station);
      next.current.play();
      latest().onplaying!();
      next.current.removeStation(station.id);
    });
    expect(next.current.status).toBe('直播中');
    expect(latest().pause).not.toHaveBeenCalled();
  });

  it('keeps a valid schedule and region when removing a built-in station', () => {
    vi.setSystemTime(new Date(2026, 11, 29, 13));
    const {result,unmount} = renderHook(() => useRadio(vi.fn()));
    act(() => {
      result.current.setMode('day');
      result.current.removeStation('jpop');
      result.current.setCategory('中');
      result.current.removeStation('guofeng');
      result.current.removeStation('tianlai');
    });
    expect(result.current.category).toBe('');
    expect(result.current.stations).toContain(result.current.current);
    unmount();
    const next = renderHook(() => useRadio(vi.fn())).result;
    expect(next.current.stations).toContain(next.current.current);
    expect(next.current.stations).toHaveLength(38);
    act(() => next.current.addStation(next.current.removedStations.find(s => s.id === 'jpop')!));
    expect(next.current.stations).toHaveLength(39);
  });

  it('bounds a stalled Radio Meuh connection even if waiting fires repeatedly', () => {
    const { result } = renderHook(() => useRadio(vi.fn()));
    const station = result.current.stations.find(s => s.id === 'meuh')!;
    act(() => result.current.play(station));
    const first = latest();
    expect(first.src).toBe(station.url);
    act(() => {
      vi.advanceTimersByTime(7000);
      first.onwaiting!();
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.status).toBe('切换线路');
    act(() => vi.advanceTimersByTime(350));
    expect(latest().src).toBe('https://radiomeuh.ice.infomaniak.ch/radiomeuh-128.mp3');
    act(() => {
      vi.advanceTimersByTime(7000);
      latest().onwaiting!();
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.status).toBe('连接失败');
    expect(result.current.active).toBe(false);
    expect(result.current.notice).toContain('超时');
    expect(result.current.recent).toEqual([]);
    act(() => vi.advanceTimersByTime(60000));
    expect(FakeStream.created).toHaveLength(2);
    act(() => result.current.togglePlay());
    expect(latest().src).toBe(station.url);
    act(() => latest().onplaying!());
    expect(result.current.status).toBe('直播中');
  });

  it('cancels an initial connection without recording a play or starting the backup', () => {
    const { result } = renderHook(() => useRadio(vi.fn()));
    act(() => result.current.play());
    const stale = latest().onplaying;
    act(() => {
      result.current.togglePlay();
      stale?.();
      vi.advanceTimersByTime(20000);
    });
    expect(result.current.status).toBe('已取消');
    expect(result.current.recent).toEqual([]);
    expect(FakeStream.created).toHaveLength(1);
  });

  it('takes playback ownership synchronously and cancels retries when local music takes over', () => {
    const before = vi.fn(() => expect(FakeStream.created).toHaveLength(0));
    const { result } = renderHook(() => useRadio(before));
    act(() => result.current.togglePlay());
    expect(before).toHaveBeenCalledTimes(1);
    const stale = latest().onplaying;
    act(() => latest().onerror!());
    expect(result.current.status).toBe('切换线路');
    act(() => result.current.stop());
    act(() => {
      stale?.();
      vi.advanceTimersByTime(120000);
    });
    expect(result.current.active).toBe(false);
    expect(result.current.recent).toEqual([]);
    expect(FakeStream.created).toHaveLength(1);
    expect(latest().pause).toHaveBeenCalledTimes(1);
  });

  it('retries on the backup and stores the live title once without restarting on tab changes', () => {
    const { result } = renderHook(() => useRadio(vi.fn()));
    act(() => result.current.play());
    act(() => {
      latest().onerror!();
      vi.advanceTimersByTime(350);
    });
    expect(latest().src).toBe(result.current.current.backup);
    act(() => latest().onplaying!());
    const [, emit, signal] = vi.mocked(watchSong).mock.calls[0];
    act(() => {
      emit('Test');
      emit('Test');
      result.current.toggleSong();
      result.current.setTab('study');
    });
    expect(result.current.songs).toEqual(result.current.recent);
    expect(result.current.recent).toHaveLength(1);
    expect(result.current.active).toBe(true);
    expect(FakeStream.created).toHaveLength(2);
    act(() => result.current.next());
    expect(signal.aborted).toBe(true);
    expect(result.current.current.id).toBe('peacefulpiano');
  });

  it('counts from live audio, resets the interval in place and persists it across modes', () => {
    const { result, unmount } = renderHook(() => useRadio(vi.fn()));
    act(() => {
      result.current.setMode('rotate', 5);
      result.current.play();
    });
    const first = result.current.current;
    act(() => vi.advanceTimersByTime(6000));
    expect(result.current.remainingSeconds).toBeNull();
    act(() => latest().onplaying!());
    act(() => vi.advanceTimersByTime(4000));
    expect(result.current.remainingSeconds).toBe(1);
    act(() => result.current.setMode('rotate', 3));
    expect(result.current.remainingSeconds).toBe(3);
    act(() => vi.advanceTimersByTime(2999));
    expect(result.current.current).toBe(first);
    expect(FakeStream.created).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.current).not.toBe(first);
    act(() => result.current.setMode('shuffle'));
    unmount();
    const reopened = renderHook(() => useRadio(vi.fn())).result;
    expect(reopened.current.rotationSeconds).toBe(3);
    expect(reopened.current.mode).toBe('shuffle');
    expect(reopened.current.active).toBe(false);
    act(() => reopened.current.setMode('shuffle', 0));
    expect(reopened.current.rotationSeconds).toBe(3);
  });

  it('rotates within study after 18 minutes, preserves shuffle history and stops on the timer', () => {
    const { result } = renderHook(() => useRadio(vi.fn()));
    act(() => {
      result.current.setTab('study');
      result.current.setMode('shuffle');
      result.current.setTimer(30);
      result.current.play();
      latest().onplaying!();
    });
    const first = result.current.current;
    expect(result.current.remainingSeconds).toBe(1080);
    act(() => vi.advanceTimersByTime(18 * 60000));
    expect(result.current.current).not.toBe(first);
    expect(result.current.visibleStations).toContain(result.current.current);
    act(() => {
      result.current.previous();
      latest().onplaying!();
    });
    expect(result.current.current).toBe(first);
    act(() => vi.advanceTimersByTime(12 * 60000));
    expect(result.current.status).toBe('定时结束');
    expect(result.current.active).toBe(false);
    expect(latest().pause).toHaveBeenCalledTimes(1);
  });

  it('routes radio playback through Android NativeAudioPlayer and survives pagehide', async () => {
    const listeners = new Map<string, (event?: Record<string, unknown>) => void>();
    const nativePlayer = {
      load: vi.fn(async () => ({ duration: 0 })),
      play: vi.fn(async () => {}),
      pause: vi.fn(async () => {}),
      stop: vi.fn(async () => {}),
      seek: vi.fn(async () => {}),
      setVolume: vi.fn(async () => {}),
      updateMetadata: vi.fn(async () => {}),
      getState: vi.fn(async () => ({ source: 'local', currentTime: 0, duration: 0, isPlaying: false, ended: false })),
      addListener: vi.fn((event: string, listener: (payload?: Record<string, unknown>) => void) => {
        listeners.set(event, listener);
        return { remove: vi.fn() };
      }),
    };
    const originalCapacitor = (globalThis as { Capacitor?: unknown }).Capacitor;
    Object.defineProperty(globalThis, 'Capacitor', {
      configurable: true,
      value: { Plugins: { NativeAudioPlayer: nativePlayer } },
    });

    try {
      const { result } = renderHook(() => useRadio(vi.fn()));
      const hlsStation = result.current.stations.find((station) => station.hls)!;
      act(() => result.current.play(hlsStation));
      await act(async () => {
        await Promise.resolve();
      });
      expect(FakeStream.created).toHaveLength(0);
      expect(nativePlayer.load).toHaveBeenCalledWith(
        expect.objectContaining({
          source: 'radio',
          uri: hlsStation.url,
          songId: 'radio:' + hlsStation.id,
          mimeType: 'application/x-mpegURL',
        }),
      );
      expect(nativePlayer.play).toHaveBeenCalledTimes(1);

      act(() => {
        listeners.get('play')?.({
          source: 'radio',
          songId: 'radio:' + hlsStation.id,
          isPlaying: true,
          playWhenReady: true,
          playbackState: 'ready',
        });
      });
      expect(result.current.status).toBe('直播中');

      // Buffering mid-stream should show 缓冲中 without stopping playback.
      act(() => {
        listeners.get('progress')?.({
          source: 'radio',
          songId: 'radio:' + hlsStation.id,
          isPlaying: false,
          playWhenReady: true,
          playbackState: 'buffering',
        });
      });
      expect(result.current.active).toBe(true);
      expect(result.current.status).toBe('缓冲中');

      // pagehide must not kill native foreground playback on Android.
      act(() => {
        window.dispatchEvent(new Event('pagehide'));
      });
      expect(result.current.active).toBe(true);
      expect(nativePlayer.stop).not.toHaveBeenCalled();

      act(() => result.current.stop());
      expect(nativePlayer.stop).toHaveBeenCalledWith({ source: 'radio' });
    } finally {
      Object.defineProperty(globalThis, 'Capacitor', {
        configurable: true,
        value: originalCapacitor,
      });
    }
  });
});
