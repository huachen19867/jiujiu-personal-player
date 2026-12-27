import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('./radio/metadata', () => ({ watchSong: vi.fn() }));

const players: FakeAudio[] = [];
class FakeAudio extends EventTarget {
  play = vi.fn(async () => {});
  pause = vi.fn();
  load = vi.fn();
  removeAttribute = vi.fn();
  currentTime = 0;
  playbackRate = 1;
  onloadedmetadata: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onplaying: (() => void) | null = null;
  constructor() {
    super();
    players.push(this);
  }
}

beforeEach(() => {
  players.length = 0;
  localStorage.clear();
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:local';
      static revokeObjectURL = vi.fn();
    },
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(() => {
      throw Error('Unexpected network access');
    }),
  );
});

afterEach(() => {
  cleanup();
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

it('keeps local music playing across navigation and cancels a connecting station when the song resumes', async () => {
  const user = userEvent.setup();
  render(<App />);
  const [local] = players;
  await user.upload(screen.getByLabelText('导入本地文件'), new File(['test'], '春.mp3', { type: 'audio/mpeg' }));
  await user.click(screen.getByRole('button', { name: '播放' }));
  local.pause.mockClear();
  const nav = within(screen.getByRole('navigation', { name: '主导航' }));
  await user.click(nav.getByRole('link', { name: '花音电台' }));
  const tune = await screen.findByRole('button', { name: '播放电台' });
  expect(players).toHaveLength(1);
  expect(local.pause).not.toHaveBeenCalled();
  expect(screen.getByLabelText('正在收听')).toHaveTextContent('春');

  await user.click(tune);
  const radio = players[1];
  const lateStart = radio.onplaying;
  expect(local.pause).toHaveBeenCalledBefore(radio.play);
  await user.click(nav.getByRole('link', { name: '本地音乐' }));
  const resume = await screen.findByRole('button', { name: '播放' });
  expect(radio.pause).not.toHaveBeenCalled();
  expect(screen.getByLabelText('正在收听')).toHaveTextContent('连接中');
  local.play.mockClear();
  await user.click(resume);
  expect(radio.pause).toHaveBeenCalledBefore(local.play);
  act(() => lateStart?.());
  expect(screen.queryByLabelText('正在收听')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '暂停' })).toBeInTheDocument();
});

it('opens the radio deep link silently and keeps a favorite after reopening the app', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio');
  const { unmount } = render(<App />);
  expect(screen.getByRole('link', { name: '花音电台' })).toHaveAttribute('aria-current', 'page');
  await user.click(screen.getByRole('button', { name: '雅' }));
  expect(screen.getAllByRole('button', { name: /^收听 / })).toHaveLength(20);
  expect(screen.getByRole('button', { name: /^收听 Chamber Music / })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '自习' }));
  await user.click(screen.getByRole('button', { name: '喜欢 Peaceful Piano' }));
  unmount();
  render(<App />);
  await user.click(screen.getByRole('button', { name: '喜欢' }));
  expect(screen.getByRole('button', { name: /^收听 / })).toHaveAccessibleName(/Peaceful Piano/);
  expect(players).toHaveLength(2); // Only the two local players, no stream.
});

it('keeps a live station in the dock on the local page and closes it when leaving the app', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: /^收听 Fluid / }));
  await screen.findByRole('heading', { name: 'Fluid' });
  const radio = players[1];
  act(() => radio.onplaying?.());
  await user.click(screen.getByRole('button', { name: '记下此刻' }));
  expect(JSON.parse(localStorage.getItem('hanane.songs')!)[0]).toMatchObject({ id: 'lofi', timeOnly: true });
  await user.click(screen.getByRole('link', { name: '本地音乐' }));
  expect(await screen.findByLabelText('正在收听')).toHaveTextContent('Fluid');
  expect(radio.pause).not.toHaveBeenCalled();
  act(() => {
    window.dispatchEvent(new Event('pagehide'));
  });
  expect(radio.pause).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText('正在收听')).not.toBeInTheDocument();
});

it('persists day mode and shares starred radio titles with the local library', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio');
  localStorage.setItem('hanane.recent', JSON.stringify([{ id: 'lofi', title: '冬日来信 · 测试音频', at: 1234 }]));
  const { unmount } = render(<App />);
  await user.click(screen.getByRole('button', { name: '切换到日间模式' }));
  expect(document.documentElement.dataset.theme).toBe('day');
  await user.click(screen.getByRole('button', { name: '最近收听' }));
  await user.click(screen.getByRole('button', { name: '收藏曲目' }));
  unmount();
  history.replaceState(null, '', '/#local');
  render(<App />);
  expect(screen.getByRole('button', { name: '切换到夜间模式' })).toBeInTheDocument();
  await user.click(screen.getByText('电台收藏'));
  expect(screen.getByText('冬日来信 · 测试音频')).toBeInTheDocument();
  expect(screen.getByText('找本地')).toBeInTheDocument();
  expect(players).toHaveLength(2);
  expect(fetch).not.toHaveBeenCalled();
});


function mockPodcasts() {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
    ok: true,
    json: async () => ({
      results: url.includes('/search') ? [
        { kind: 'podcast', collectionId: 42, collectionName: '听风集', artistName: '阿星' },
      ] : [
        { kind: 'podcast-episode', trackId: 123, trackName: '一次访谈',
          episodeUrl: 'https://example.org/interview.m4a', trackTimeMillis: 960000 },
      ],
    }),
  })));
}

it('nests podcasts in radio, searches and remembers subscriptions without autoplay', async () => {
  mockPodcasts();
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio');
  const { unmount } = render(<App />);
  expect(within(screen.getByRole('navigation', { name: '主导航' })).getAllByRole('link')).toHaveLength(2);
  await user.click(screen.getByRole('link', { name: '播客' }));
  await user.type(await screen.findByLabelText('搜索节目或主播'), '听风');
  await user.click(await screen.findByRole('button', { name: '听风集' }));
  await user.click(screen.getByLabelText('订阅节目'));
  unmount();
  render(<App />);
  expect(await screen.findByRole('heading', { name: '听风集' })).toBeInTheDocument();
  expect(screen.getByLabelText('取消订阅')).toBeInTheDocument();
  expect(players).toHaveLength(2);
});

it('hands off audio to and from a podcast, restores position and links to a failed episode', async () => {
  mockPodcasts();
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio');
  render(<App />);
  await user.click(screen.getByRole('button', { name: '播放电台' }));
  const radio = players.at(-1)!;
  await user.click(screen.getByRole('link', { name: '播客' }));
  const play = await screen.findByLabelText('播放 一次访谈');
  expect(radio.pause).not.toHaveBeenCalled();
  await user.click(play);
  const first = players.at(-1)!;
  expect(radio.pause).toHaveBeenCalledBefore(first.play);
  act(() => first.onplaying!());
  first.currentTime = 132;
  await user.selectOptions(screen.getByLabelText('播客倍速'), '1.5');
  expect(first.playbackRate).toBe(1.5);
  await user.click(screen.getByRole('link', { name: '音乐' }));
  expect(await screen.findByLabelText('正在收听')).toHaveTextContent('一次访谈');
  await user.click(screen.getByRole('button', { name: '播放电台' }));
  expect(first.pause).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('link', { name: '播客' }));
  await user.click(await screen.findByLabelText('播放 一次访谈'));
  const resumed = players.at(-1)!;
  act(() => resumed.onloadedmetadata!());
  expect(resumed.currentTime).toBe(132);
  expect(resumed.playbackRate).toBe(1.5);
  act(() => resumed.onerror!());
  expect(screen.getByText(/音频无法播放/)).toHaveAttribute('href', expect.stringContaining('?i=123'));
});

it('filters featured podcasts without auto-subscribing or starting playback', async () => {
  mockPodcasts();
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio/podcasts');
  render(<App />);
  const topics = within(screen.getByRole('group', { name: '播客主题' }));
  const shelf = within(screen.getByLabelText('播客节目'));
  expect(shelf.getAllByRole('button')).toHaveLength(23);
  await user.click(topics.getByRole('button', { name: '科学' }));
  expect(screen.getByRole('heading', { name: '原来是这样' })).toBeInTheDocument();
  expect(screen.queryByLabelText('知行小酒馆')).not.toBeInTheDocument();
  await user.click(screen.getByLabelText('生活漫游指南'));
  expect(screen.getByRole('heading', { name: '生活漫游指南' })).toBeInTheDocument();
  expect(localStorage.getItem('hanane.podcasts.following')).toBeNull();
  expect(players).toHaveLength(1);
});
