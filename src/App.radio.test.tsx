import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import { watchSong } from './radio/metadata';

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

it('isolates local tools and groups music and podcasts under the radio navigation', async () => {
  mockPodcasts();
  const user = userEvent.setup();
  render(<App />);
  const main = within(screen.getByRole('navigation', { name: '主导航' }));
  expect(main.getAllByRole('link').map((a) => a.textContent)).toEqual(['本地', '花音']);
  expect(screen.queryByLabelText('花音电台内容')).not.toBeInTheDocument();
  expect(screen.queryByText('电台精选')).not.toBeInTheDocument();
  expect(screen.queryByText('听听电台')).not.toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
  await user.upload(screen.getByLabelText('导入本地文件'), new File(['test'], '春.mp3', { type: 'audio/mpeg' }));
  await user.click(main.getByRole('link', { name: '花音' }));
  const sub = within(await screen.findByRole('navigation', { name: '花音电台内容' }));
  expect(sub.getAllByRole('link').map((a) => a.textContent)).toEqual(['电台', '播客']);
  expect(sub.getByText('电台')).toHaveAttribute('aria-current', 'page');
  expect(screen.queryByLabelText('导入本地文件')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('搜索歌曲')).not.toBeInTheDocument();
  fireEvent.drop(screen.getByRole('main'), {
    dataTransfer: { files: [new File(['test'], '不应加入歌单.mp3', { type: 'audio/mpeg' })] },
  });
  expect(fetch).not.toHaveBeenCalled();
  await user.click(sub.getByText('播客'));
  await screen.findByLabelText('搜索节目或主播');
  expect(main.getByText('花音')).toHaveAttribute('aria-current', 'page');
  expect(sub.getByText('播客')).toHaveAttribute('aria-current', 'page');
  expect(screen.queryByLabelText('电台列表')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('播放舱')).not.toBeInTheDocument();
  await user.keyboard('q');
  expect(screen.queryByText('接下来播放')).not.toBeInTheDocument();
  await user.click(main.getByText('本地'));
  await screen.findByLabelText('导入本地文件');
  expect(screen.getByLabelText('歌单一：1 首歌')).toBeInTheDocument();
  expect(screen.queryByText('不应加入歌单')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('花音电台内容')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('搜索节目或主播')).not.toBeInTheDocument();
  await user.click(main.getByText('花音'));
  expect(await screen.findByLabelText('搜索节目或主播')).toBeInTheDocument();
});

it('persists independent skins and startup order without overriding explicit links or starting audio', async () => {
  const user = userEvent.setup();
  const first = render(<App />);
  expect(screen.getByRole('main')).toHaveAttribute('data-skin', 'classic');
  await user.click(screen.getByText('设置'));
  await user.click(screen.getByText('花音优先'));
  await user.click(within(screen.getByRole('group', { name: '本地皮肤' })).getByText('雪夜放映室'));
  await user.click(within(screen.getByRole('group', { name: '设置皮肤的页面' })).getByText('花音'));
  await user.click(within(screen.getByRole('group', { name: '花音皮肤' })).getByText('唱片手帖'));
  await user.click(screen.getByText('雪夜开屏'));
  await user.click(screen.getByLabelText('关闭面板'));
  expect(screen.getByRole('main')).toHaveAttribute('data-page', 'local');
  first.unmount();
  const second = render(<App />);
  expect(screen.getByRole('main')).toHaveAttribute('data-page', 'radio');
  expect(screen.getByRole('main')).toHaveAttribute('data-skin', 'record');
  expect(screen.queryByLabelText('跳过开屏')).not.toBeInTheDocument();
  expect(within(screen.getByLabelText('主导航')).getAllByRole('link').map(a=>a.textContent)).toEqual(['花音','电台','播客','本地']);
  expect(fetch).not.toHaveBeenCalled();
  second.unmount();
  history.replaceState(null, '', '/#local');
  render(<App />);
  expect(screen.getByRole('main')).toHaveAttribute('data-page', 'local');
  expect(screen.getByRole('main')).toHaveAttribute('data-skin', 'cinema');
});

it('keeps local music playing across navigation and cancels a connecting station when the song resumes', async () => {
  const user = userEvent.setup();
  render(<App />);
  const [local] = players;
  await user.upload(screen.getByLabelText('导入本地文件'), new File(['test'], '春.mp3', { type: 'audio/mpeg' }));
  await user.click(screen.getByLabelText('播放', { selector: 'button' }));
  local.pause.mockClear();
  const nav = within(screen.getByRole('navigation', { name: '主导航' }));
  await user.click(nav.getByRole('link', { name: '花音' }));
  const controls = within(await screen.findByLabelText('电台播放控制'));
  const tune = controls.getByRole('button', { name: '播放电台' });
  expect(players).toHaveLength(1);
  expect(local.pause).not.toHaveBeenCalled();
  expect(screen.getByLabelText('正在收听')).toHaveTextContent('春');

  await user.click(tune);
  const radio = players[1];
  const lateStart = radio.onplaying;
  expect(local.pause).toHaveBeenCalledBefore(radio.play);
  await user.click(nav.getByRole('link', { name: '本地' }));
  const resume = await screen.findByLabelText('播放', { selector: 'button' });
  expect(radio.pause).not.toHaveBeenCalled();
  expect(screen.getByLabelText('正在连接电台')).toHaveTextContent('连接中');
  local.play.mockClear();
  await user.click(resume);
  expect(radio.pause).toHaveBeenCalledBefore(local.play);
  act(() => lateStart?.());
  expect(screen.getByLabelText('正在收听')).toHaveTextContent('春');
  expect(screen.getByRole('button', { name: '暂停' })).toBeInTheDocument();
});

it('opens the radio deep link silently and keeps a favorite after reopening the app', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio');
  const { unmount } = render(<App />);
  expect(screen.getByRole('link', { name: '花音' })).toHaveAttribute('aria-current', 'page');
  const tabs = () => within(screen.getByRole('navigation', { name: '电台分区' }));
  await user.click(tabs().getByRole('button', { name: '雅' }));
  const elegant = within(screen.getByLabelText('电台列表')).getAllByRole('button', { name: /^收听 / });
  expect(elegant).toHaveLength(20);
  expect(elegant.some((station) => station.getAttribute('aria-label')?.startsWith('收听 Chamber Music '))).toBe(true);
  await user.click(tabs().getByRole('button', { name: '自习' }));
  await user.click(screen.getByLabelText('喜欢 Peaceful Piano'));
  unmount();
  render(<App />);
  await user.click(tabs().getByRole('button', { name: '喜欢' }));
  expect(screen.getByRole('button', { name: /^收听 / })).toHaveAccessibleName(/Peaceful Piano/);
  expect(players).toHaveLength(2); // Only the two local players, no stream.
});

it('keeps a live station in the dock on the local page and closes it when leaving the app', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('link', { name: '花音' }));
  await user.click(await screen.findByLabelText(/^收听 Fluid /));
  await screen.findByRole('heading', { name: 'Fluid' });
  const radio = players[1];
  act(() => radio.onplaying?.());
  await user.click(screen.getByText('记下此刻', { selector: 'button' }));
  expect(JSON.parse(localStorage.getItem('hanane.songs')!)[0]).toMatchObject({ id: 'lofi', timeOnly: true });
  await user.click(screen.getByRole('link', { name: '本地' }));
  expect(await screen.findByLabelText('正在收听')).toHaveTextContent('Fluid');
  expect(radio.pause).not.toHaveBeenCalled();
  expect(screen.queryByText('电台收藏')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('电台列表')).not.toBeInTheDocument();
  act(() => {
    window.dispatchEvent(new Event('pagehide'));
  });
  expect(radio.pause).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText('正在收听')).not.toBeInTheDocument();
});

it('starts in day mode and remembers an explicit night preference', async () => {
  const user = userEvent.setup();
  const { unmount } = render(<App />);
  expect(document.documentElement.dataset.theme).toBe('day');
  expect(screen.queryByLabelText('播放舱')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '切换到夜间模式' }));
  unmount();
  render(<App />);
  expect(document.documentElement.dataset.theme).toBe('night');
  expect(screen.getByRole('button', { name: '切换到日间模式' })).toBeInTheDocument();
});

it.each(['classic', 'cinema', 'record'])('hands off between the %s radio hero and dock at 35%% visibility', (skin) => {
  history.replaceState(null, '', '/#radio');
  localStorage.setItem('jiujiu.design', JSON.stringify({ radio: skin }));
  let report: (ratio: number) => void;
  const disconnect = vi.fn();
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: (entries: { intersectionRatio: number }[]) => void, options: IntersectionObserverInit) {
      expect(options.threshold).toBe(0.35);
      report = (intersectionRatio) => callback([{ intersectionRatio }]);
    }
    observe(target: Element) { expect(target).toHaveClass('radio-hero'); }
    disconnect = disconnect;
  });
  const { unmount } = render(<App />);
  const shell = screen.getByRole('main');
  expect(shell).toHaveAttribute('data-skin', skin);
  expect(shell).toHaveAttribute('data-inline', 'true');
  act(() => report(0.34));
  expect(shell).toHaveAttribute('data-inline', 'false');
  act(() => report(0.35));
  expect(shell).toHaveAttribute('data-inline', 'true');
  unmount();
  expect(disconnect).toHaveBeenCalled();
});

it('labels the hero track bookmark without adding text to the dock', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio');
  render(<App />);
  await user.click(screen.getByLabelText('播放电台'));
  act(() => players.at(-1)!.onplaying!());
  act(() => vi.mocked(watchSong).mock.calls.at(-1)![1]('冬日来信'));
  const star = screen.getByText('存曲目');
  expect(star).toHaveAccessibleName('收藏曲目');
  expect(star).toHaveAttribute('aria-pressed', 'false');
  await user.click(star);
  expect(star).toHaveTextContent('已存曲目');
  expect(star).toHaveAccessibleName('取消收藏曲目');
  expect(star).toHaveAttribute('aria-pressed', 'true');
  expect(within(screen.getByLabelText('正在收听')).getByLabelText('取消收藏曲目')).toHaveTextContent(/^$/);
});

it('shares immersive volume and offers a timed live bookmark without metadata', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio');
  localStorage.setItem('hanane.mode', JSON.stringify('rotate'));
  localStorage.setItem('hanane.rotationSeconds', '90');
  render(<App />);
  await user.click(screen.getByLabelText('播放电台'));
  act(() => players.at(-1)!.onplaying!());
  await user.click(screen.getByLabelText('展开电台播放页'));
  const dialog = within(screen.getByRole('dialog', { name: '沉浸播放页' }));
  expect(dialog.getByText('1:30 后切换')).toBeInTheDocument();
  await user.click(dialog.getByText('记下此刻'));
  expect(dialog.getByText('已记到电台收藏')).toBeDisabled();
  const slider = dialog.getByRole('slider', { name: '沉浸页音量' });
  fireEvent.change(slider, { target: { value: '0.72' } });
  await user.click(dialog.getByLabelText('沉浸页静音'));
  expect(slider).toHaveValue('0');
  await user.click(dialog.getByLabelText('沉浸页取消静音'));
  expect(slider).toHaveValue('0.72');
  await user.click(dialog.getByLabelText('收起播放页'));
  expect(screen.getByLabelText('电台音量')).toHaveValue('0.72');
});

it('searches the radio page and restores its volume across the dock and keyboard', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio');
  render(<App />);
  await user.keyboard('{Control>}k{/Control}');
  expect(screen.getByRole('searchbox', { name: '搜索全部电台或风格' })).toHaveFocus();
  await user.keyboard('{Escape}');
  const volume = screen.getByLabelText('电台音量') as HTMLInputElement;
  const start = volume.value;
  await user.click(screen.getByLabelText('播放栏静音'));
  expect(volume.value).toBe('0');
  await user.keyboard('m');
  expect(volume.value).toBe(start);
  expect(players).toHaveLength(1);
});

it('persists day mode and keeps starred radio titles on the radio music page only', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio');
  localStorage.setItem('jiujiu.appearance', 'night');
  localStorage.setItem('hanane.recent', JSON.stringify([{ id: 'lofi', title: '冬日来信 · 测试音频', at: 1234 }]));
  const { unmount } = render(<App />);
  await user.click(screen.getByLabelText('切换到日间模式'));
  expect(document.documentElement.dataset.theme).toBe('day');
  await user.click(within(screen.getByLabelText('电台分区')).getByRole('button', { name: '最近收听' }));
  await user.click(screen.getByRole('button', { name: '收藏曲目' }));
  unmount();
  history.replaceState(null, '', '/#local');
  render(<App />);
  expect(screen.getByRole('button', { name: '切换到夜间模式' })).toBeInTheDocument();
  expect(screen.queryByText('电台收藏')).not.toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: '花音' }));
  await user.click(await screen.findByText('电台收藏'));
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

it('opens podcasts from the radio section, searches and remembers subscriptions without autoplay', async () => {
  mockPodcasts();
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio');
  const { unmount } = render(<App />);
  expect(Array.from(screen.getByLabelText('主导航').querySelectorAll('a,button'), el => el.textContent))
    .toEqual(['本地', '花音', '电台', '播客', '设置']);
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
  const sub = within(screen.getByLabelText('花音电台内容'));
  await user.click(screen.getByLabelText('播放电台'));
  const radio = players.at(-1)!;
  await user.click(sub.getByRole('link', { name: '播客' }));
  const play = await screen.findByLabelText('播放 一次访谈');
  expect(radio.pause).not.toHaveBeenCalled();
  await user.click(play);
  const first = players.at(-1)!;
  expect(radio.pause).toHaveBeenCalledBefore(first.play);
  act(() => first.onplaying!());
  first.currentTime = 132;
  await user.selectOptions(screen.getByLabelText('播客倍速'), '1.5');
  expect(first.playbackRate).toBe(1.5);
  await user.click(sub.getByRole('link', { name: '电台' }));
  expect(await screen.findByLabelText('正在收听')).toHaveTextContent('一次访谈');
  await user.click(await screen.findByLabelText('播放电台'));
  expect(first.pause).toHaveBeenCalledTimes(1);
  await user.click(sub.getByRole('link', { name: '播客' }));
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

it('creates, renames, reorders, deletes and resets custom podcast topics', async () => {
  mockPodcasts();
  const user = userEvent.setup();
  history.replaceState(null, '', '/#radio/podcasts');
  render(<App />);
  const topics = within(screen.getByRole('group', { name: '播客主题' }));

  // Create a custom topic via "+" button
  await user.click(topics.getByRole('button', { name: '新建播客分类' }));
  const modal = screen.getByRole('dialog', { name: '新建分类' });
  await user.type(within(modal).getByLabelText('分类名称'), '通勤精选');
  await user.click(within(modal).getByRole('button', { name: /乱翻书/ }));
  await user.click(within(modal).getByRole('button', { name: /硅谷101/ }));
  await user.click(within(modal).getByRole('button', { name: '保存' }));

  expect(topics.getByRole('button', { name: '通勤精选' })).toHaveAttribute('aria-pressed', 'true');
  const shelf = within(screen.getByLabelText('播客节目'));
  expect(shelf.getAllByRole('button')).toHaveLength(2);
  expect(localStorage.getItem('hanane.podcasts.groups')).toContain('通勤精选');

  // Rename directly via the inline pencil button next to the selected topic
  await user.click(topics.getByRole('button', { name: '编辑分类 通勤精选' }));
  const editModal = screen.getByRole('dialog', { name: '编辑分类' });
  const nameInput = within(editModal).getByLabelText('分类名称');
  await user.clear(nameInput);
  await user.type(nameInput, '晚间漫谈');
  await user.click(within(editModal).getByRole('button', { name: '保存' }));
  expect(topics.getByRole('button', { name: '晚间漫谈' })).toHaveAttribute('aria-pressed', 'true');

  // Reorder and reset via the manage modal
  await user.click(screen.getByRole('button', { name: '管理播客分类' }));
  const listModal = screen.getByRole('dialog', { name: '管理播客分类' });
  await user.click(within(listModal).getByRole('button', { name: '上移 晚间漫谈' }));
  const stored = JSON.parse(localStorage.getItem('hanane.podcasts.groups') || '[]');
  expect(stored[stored.length - 2].name).toBe('晚间漫谈');

  await user.click(within(listModal).getByRole('button', { name: '恢复默认' }));
  await user.click(screen.getByRole('button', { name: '确认恢复' }));
  expect(topics.queryByRole('button', { name: '晚间漫谈' })).not.toBeInTheDocument();
  expect(topics.getByRole('button', { name: '科技' })).toBeInTheDocument();
});

it('filters and reverses the current show without starting audio or fetching again', async () => {
  const lookup = vi.fn(async () => ({ ok: true, json: async () => ({
    results: ['新访谈', '旧访谈'].map((name, i) => ({
      kind: 'podcast-episode', trackId: i + 1, trackName: name, episodeUrl: 'https://example.org/' + i,
      releaseDate: i ? '2025-01-01' : '2026-01-01',
    })),
  }) }));
  vi.stubGlobal('fetch', lookup);
  history.replaceState(null, '', '/#radio/podcasts');
  const user = userEvent.setup();
  render(<App />);
  const search = await screen.findByLabelText('搜索本节目单集');
  const calls = lookup.mock.calls.length;
  await user.click(screen.getByText('最新优先'));
  expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('旧访谈');
  await user.type(search, '新');
  expect(screen.queryByText('旧访谈')).not.toBeInTheDocument();
  expect(screen.getByText('新访谈')).toBeInTheDocument();
  expect(lookup).toHaveBeenCalledTimes(calls);
  expect(players).toHaveLength(1);
});

it('requires a fresh click to confirm a long press and leaves playback untouched on cancel', () => {
  history.replaceState(null, '', '/#radio');
  const ui = render(<App />);
  const tile = screen.getByLabelText(/^收听 Radio Meuh /);
  vi.useFakeTimers();
  try {
    // jsdom versions without PointerEvent otherwise discard button and coordinates.
    const pointer = (type: string, y = 30) => fireEvent(tile, Object.assign(
      new MouseEvent(type, {bubbles: true, button: 0, clientX: 20, clientY: y}),
      {pointerId: 1, isPrimary: true},
    ));
    pointer('pointerdown');
    pointer('pointermove', 68);
    act(() => vi.advanceTimersByTime(600));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    pointer('pointerdown');
    act(() => vi.advanceTimersByTime(600));
    const modal = screen.getByRole('dialog', {name: '删除电台'});
    const confirm = within(modal).getByText('确认删除');
    pointer('pointerup');
    fireEvent.click(confirm, {detail: 1});
    expect(modal).toBeInTheDocument();
    fireEvent.click(within(modal).getByText('取消'));
    expect(tile).toBeInTheDocument();
    expect(players).toHaveLength(1);
    fireEvent.keyDown(tile, {key:'Delete'});
    fireEvent.click(screen.getByText('确认删除'));
    expect(tile).not.toBeInTheDocument();
    ui.unmount();
  } finally {
    vi.useRealTimers();
  }
});

it('creates and edits groups next to the station tabs without starting audio', async () => {
  history.replaceState(null, '', '/#radio');
  const user = userEvent.setup();
  render(<App />);
  const tabs = within(screen.getByLabelText('电台分区'));
  await user.click(tabs.getByLabelText('新建电台分组'));
  await user.type(screen.getByLabelText('分组名称'), '清晨');
  await user.click(screen.getByLabelText('太阳'));
  await user.click(within(screen.getByRole('dialog')).getByText('Fluid'));
  await user.click(screen.getByText('保存'));
  expect(tabs.getByText('清晨').querySelector('svg')).toHaveClass('lucide-sun');
  await user.click(tabs.getByLabelText('编辑分组 清晨'));
  await user.click(screen.getByLabelText('删除分组'));
  await user.click(screen.getByText('确认删除'));
  expect(tabs.queryByText('清晨')).not.toBeInTheDocument();
  fireEvent.contextMenu(tabs.getByText('雅'));
  expect(screen.getByLabelText('分组名称')).toHaveValue('雅');
  expect(players).toHaveLength(1);
});

it('adds directory stations on demand and edits the built-in groups without losing likes', async () => {
  const user=userEvent.setup();
  const directory=vi.fn(async()=>({ok:true,json:async()=>[
    {stationuuid:'524158a4-6c23-4518-b6ad-0d566eb4daf7',name:'Test Jazz',url:'https://example.org/jazz',countrycode:'UK',codec:'AAC'},
    {stationuuid:'92148482-1436-4099-ba09-d115b872e398',name:'Invalid',url:'javascript:test()'},
  ]}));
  vi.stubGlobal('fetch',directory);
  history.replaceState(null,'','/#radio');
  const first=render(<App/>);
  await user.click(screen.getByLabelText('搜索电台'));
  await user.type(screen.getByLabelText('搜索全部电台或风格'),'jazz');
  expect(directory).not.toHaveBeenCalled();
  await user.click(screen.getByText('搜网络'));
  await user.click(await screen.findByLabelText('添加 Test Jazz'));
  expect(screen.queryByText('Invalid')).not.toBeInTheDocument();
  await user.click(screen.getByLabelText('关闭电台搜索'));
  await user.click(screen.getByLabelText('喜欢 Test Jazz'));
  await user.click(screen.getByLabelText('管理分组'));
  await user.click(screen.getByLabelText('编辑 自习'));
  const name=screen.getByLabelText('分组名称');
  await user.clear(name);
  await user.type(name,'书房');
  await user.click(screen.getByLabelText('咖啡'));
  await user.click(within(screen.getByRole('dialog')).getByText('Test Jazz'));
  await user.click(screen.getByText('保存'));
  first.unmount();
  render(<App/>);
  await user.click(screen.getByText('书房'));
  expect(screen.getByLabelText('取消喜欢 Test Jazz')).toBeInTheDocument();
  expect(screen.getByText('书房').querySelector('svg')).toHaveClass('lucide-coffee');
  await user.click(screen.getByLabelText('管理分组'));
  await user.click(screen.getByLabelText('编辑 书房'));
  await user.click(screen.getByLabelText('删除分组'));
  await user.click(screen.getByText('确认删除'));
  await user.click(screen.getByLabelText('关闭面板'));
  expect(screen.queryByText('书房')).not.toBeInTheDocument();
  expect(screen.getByLabelText('取消喜欢 Test Jazz')).toBeInTheDocument();
  expect(players).toHaveLength(2);
});
