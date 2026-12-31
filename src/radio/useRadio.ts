import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getNativeAudioPlayer } from '../lib/nativeBridge';
import catalogue from './stations.json';
import { openStream, type LiveStream } from './stream';
import type { RadioCategory, RadioEntry, RadioGroup, RadioMode, RadioPlayer, RadioQueue, RadioTab, Station } from './types';
import { validStation } from './directory';

const defaults = (catalogue as Station[]).slice().sort((a, b) => a.tile - b.tile);
const study = [
  'peacefulpiano',
  'groovesalad',
  'deepspaceone',
  'rainsongs',
  'lofi',
  'classical',
  'chillsynth',
  'ambient',
  'slow-focus',
];
const elegant = [
  'bossa', 'jazz', 'fipjazz', 'illstreet',
  'chambermusic', 'pianozen', 'baroque', 'guitar',
  'classical', 'peacefulpiano', 'choral', 'cinema',
  'tianlai', 'guofeng', 'ocora', 'monde',
  'suburbsofgoa', 'sonicuniverse', '7soul', 'groove',
];
const presets: RadioGroup[] = [
  { id: 'study', name: '自习', icon: 'book', ids: study },
  { id: 'elegant', name: '雅', icon: 'feather', ids: elegant },
];
export const defaultRotationSeconds = 18 * 60;
export const timed = (mode: RadioMode) => mode === 'shuffle' || mode === 'rotate';
export const validInterval = (seconds: number) =>
  Number.isSafeInteger(seconds) && seconds > 0 && Number.isSafeInteger(seconds * 1000);
const schedule: [number, string][] = [
  [0, 'ambient'],
  [6, 'classical'],
  [9, 'lofi'],
  [12, 'jpop'],
  [14, 'rpg'],
  [17, 'groove'],
  [19, 'mellow'],
  [22, 'jazz'],
];

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('hanane.' + key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem('hanane.' + key, JSON.stringify(value));
  } catch {
    /* Storage can be disabled. Keep this session playable. */
  }
}

function entries(key: string, byId: (id:string)=>Station | undefined) {
  const data = read<RadioEntry[]>(key, []);
  return Array.isArray(data)
    ? data.filter((item) => item && byId(item.id) && typeof item.title === 'string' && Number.isFinite(item.at))
    : [];
}

function shuffled(items: Station[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createRadio(beforePlay: () => void) {
  const web = read<Station[]>('webStations', []);
  const removed = read<Station[]>('removedStations', []);
  let removedStations = Array.isArray(removed)
    ? removed.flatMap(s => defaults.find(d => d.id === s?.id) ?? (validStation(s) ? s : []))
    : [];
  const available = defaults.concat(Array.isArray(web) ? web.filter(validStation) : []);
  let stations = available.filter(s => !removedStations.some(x => x.id === s.id));
  if (!stations.length) {
    stations = available;
    removedStations = [];
  }
  const byId = (id:string) => stations.find(s=>s.id===id);
  const known = (id: string) => byId(id) ?? removedStations.find(s => s.id === id);
  const savedGroups = read<RadioGroup[]>('groups', presets);
  let groups = Array.isArray(savedGroups) ? savedGroups.filter(g=>g && typeof g.id==='string' &&
    (g.id==='study'||g.id==='elegant'||g.id.startsWith('group-')) && typeof g.name==='string' &&
    typeof g.icon==='string' && Array.isArray(g.ids)) : presets;
  const visibleGroups = () => groups.map(g => ({...g, ids: g.ids.filter(id => byId(id))}));
  let stream: LiveStream | undefined;
  let started: number | undefined;
  let stopAt = 0;
  let round: Station[] = [];
  let position = -1;
  const savedQueue = read<RadioQueue>('queue', read<boolean>('studyMode', false) === true ? 'study' : 'all');
  const initialQueue = visibleGroups().some(g=>g.id===savedQueue && g.ids.length) ? savedQueue : 'all';
  let activeQueue: RadioQueue = initialQueue;
  const savedCategory = read<RadioCategory>('category', '');
  const category = stations.some((s) => s.category === savedCategory) ? savedCategory : '';
  const savedMode = read<RadioMode>('mode', 'manual');
  const mode = ['manual', 'rotate', 'shuffle', 'day'].includes(savedMode) ? savedMode : 'manual';
  const volume = read<number>('volume', 45);
  const savedInterval = read('rotationSeconds', defaultRotationSeconds);
  const likes = read<string[]>('likes', []);
  let queue = queueFor(initialQueue, category);
  let slot = dayStation();
  const selected = byId(read('station', 'jpop'));
  const listeners = new Set<() => void>();

  let state: RadioPlayer = {
    stations,
    groups: visibleGroups(),
    removedStations,
    editGroups(next) {
      groups=next;
      save('groups', next);
      if (!next.some(g=>g.id===activeQueue)) activeQueue='all';
      const previous = state.tab;
      state = {...state, groups};
      selectQueue(activeQueue,state.category);
      if(previous==='likes'||previous==='recent')update({tab:previous});
    },
    removeStation(id) {
      const station = byId(id);
      if (!station || stations.length <= 1) return;
      const removingCurrent = state.current === station;
      if (removingCurrent) release();
      stations = stations.filter(s => s !== station);
      removedStations = [station, ...removedStations];
      saveCatalogue();
      const nextLikes = state.likes.filter(like => like !== id);
      const recent = state.recent.filter(entry => entry.id !== id);
      save('likes', nextLikes);
      save('recent', recent);
      const nextGroups = visibleGroups();
      if (!nextGroups.some(g => g.id === activeQueue && g.ids.length)) activeQueue = 'all';
      const filter = stations.some(s => s.category === state.category) ? state.category : '';
      const tab = state.tab === 'likes' || state.tab === 'recent' ? state.tab : activeQueue;
      save('category', filter);
      save('queue', activeQueue);
      queue = queueFor(activeQueue, filter);
      round = [];
      slot = dayStation();
      const changes: Partial<RadioPlayer> = {
        stations, removedStations, groups: nextGroups, likes: nextLikes, recent, tab, category: filter,
      };
      if (removingCurrent) {
        const current = state.mode === 'day' ? slot : queue[0];
        save('station', current.id);
        Object.assign(changes, {current, active: false, status: '待播放', title: '', notice: '', remainingSeconds: null});
      }
      update(changes);
    },
    addStation(station) {
      const existing=byId(station.id) || stations.find(s=>s.url===station.url);
      if(existing)return existing;
      const restore = removedStations.find(s => s.id === station.id || s.url === station.url);
      if (!restore && !validStation(station)) throw Error('无效的网络电台');
      const added = restore ?? station;
      removedStations = removedStations.filter(s => s !== added);
      stations = [...stations, added];
      saveCatalogue();
      queue = queueFor(activeQueue, state.category);
      round = [];
      update({stations, removedStations, groups: visibleGroups(), tab: state.tab});
      return added;
    },
    visibleStations: queue,
    current: mode === 'day' ? slot : selected && queue.includes(selected) ? selected : queue[0],
    status: '待播放',
    active: false,
    title: '',
    notice: '',
    tab: initialQueue,
    category,
    mode,
    volume: Number.isFinite(volume) ? Math.max(0, Math.min(100, volume)) / 100 : 0.45,
    muted: false,
    remainingSeconds: null,
    timerMinutes: 0,
    rotationSeconds: validInterval(savedInterval) ? savedInterval : defaultRotationSeconds,
    likes: Array.isArray(likes) ? likes.filter((id) => byId(id)) : [],
    songs: entries('songs',known),
    recent: entries('recent',byId),
    setTab,
    setCategory,
    setMode,
    setTimer,
    toggleLike,
    toggleSong,
    linkSong(entry, localSongId) {
      const songs = [
        { ...entry, localSongId },
        ...state.songs.filter((item) => item.id !== entry.id || item.title !== entry.title),
      ];
      update({ songs });
      save('songs', songs);
    },
    setVolume: (value) => setLevel(value, false),
    toggleMute: () => setLevel(state.volume || 0.45, state.volume ? !state.muted : false),
    play: (station) => play(station ?? selectedStation()),
    stop: () => {
      if (state.active) stop(started === undefined ? '已取消' : '已暂停');
    },
    togglePlay: () => (state.active ? state.stop() : play(selectedStation())),
    next: () => play(adjacent(1)),
    previous: () => play(adjacent(-1)),
  };

  function saveCatalogue() {
    save('removedStations', removedStations);
    save('webStations', stations.filter(validStation));
  }

  function update(changes: Partial<RadioPlayer>) {
    state = { ...state, ...changes };
    if (changes.tab || changes.likes) {
      state.visibleStations =
        state.tab === 'recent'
          ? []
          : state.tab === 'likes'
            ? stations.filter((station) => state.likes.includes(station.id))
            : queue;
    }
    listeners.forEach((listener) => listener());
  }

  function queueFor(tab: RadioQueue, filter: RadioCategory) {
    const group=groups.find(g=>g.id===tab);
    if(group){
      const members=group.ids.map(byId).filter((s):s is Station=>!!s);
      if(members.length)return members;
    }
    const filtered = filter ? stations.filter(s => s.category === filter) : stations;
    return filtered.length ? filtered : stations;
  }

  function dayStation() {
    const hour = new Date().getHours();
    const index = schedule.reduce((prev, [start], i) => (hour >= start ? i : prev), 0);
    const scheduled = queue === stations ? byId(schedule[index][1]) : undefined;
    return scheduled ?? queue[index % queue.length];
  }

  function selectedStation() {
    if (state.mode === 'day' && slot !== dayStation()) {
      slot = dayStation();
      return slot;
    }
    return queue.includes(state.current) ? state.current : queue[0];
  }

  function adjacent(direction: 1 | -1) {
    const index = queue.indexOf(state.current);
    if (state.mode === 'shuffle' && index < 0) return shuffled(queue)[0];
    if (state.mode !== 'shuffle' || queue.length < 2) {
      if (index < 0) return direction === 1 ? queue[0] : queue[queue.length - 1];
      return queue[(index + direction + queue.length) % queue.length];
    }
    if (round[position] !== state.current) {
      round = [state.current, ...shuffled(queue.filter((s) => s !== state.current))];
      position = 0;
    }
    if (direction < 0 && position > 0) return round[--position];
    if (position === round.length - 1) {
      const next = shuffled(queue);
      if (next[0] === state.current) [next[0], next[1]] = [next[1], next[0]];
      round = round.slice(-queue.length);
      position = round.length - 1;
      round.push(...next);
    }
    return round[++position];
  }

  function selectQueue(tab: RadioQueue, filter: RadioCategory) {
    activeQueue=tab;
    save('queue', tab);
    save('category', filter);
    queue = queueFor(tab, filter);
    slot = dayStation();
    round = [];
    const changes: Partial<RadioPlayer> = { tab, category: filter };
    if (!state.active && (!queue.includes(state.current) || state.mode === 'day')) {
      changes.current = state.mode === 'day' ? slot : state.mode === 'shuffle' ? shuffled(queue)[0] : queue[0];
      changes.status = '待播放';
      changes.notice = '';
    }
    update(changes);
  }

  function setTab(tab: RadioTab) {
    if (tab === 'likes' || tab === 'recent') update({ tab });
    else selectQueue(tab, state.category);
  }

  function setCategory(filter: RadioCategory) {
    selectQueue('all', stations.some(s => s.category === filter) ? filter : '');
  }

  function setMode(next: RadioMode, rotationSeconds = state.rotationSeconds) {
    const modeChanged = next !== state.mode;
    if (!validInterval(rotationSeconds) || (!modeChanged && rotationSeconds === state.rotationSeconds)) return;
    save('mode', next);
    save('rotationSeconds', rotationSeconds);
    if (modeChanged) {
      round = [];
      slot = dayStation();
    }
    // Start a fresh interval without reconnecting or losing shuffle history.
    if (started !== undefined && timed(next)) started = Date.now();
    update({ mode: next, rotationSeconds, remainingSeconds: null });
    if (!modeChanged) return tick();
    if (next === 'day' && state.active && state.current !== slot) play(slot);
    else if (!state.active && (next === 'shuffle' || next === 'day')) {
      update({ current: next === 'day' ? slot : shuffled(queue)[0], status: '待播放', notice: '' });
    }
    tick();
  }

  function setLevel(value: number, muted: boolean) {
    const level = Math.min(1, Math.max(0, value));
    stream?.setLevel(level, muted);
    update({ volume: level, muted });
    save('volume', Math.round(level * 100));
  }

  function toggleLike(id = state.current.id) {
    const next = state.likes.includes(id) ? state.likes.filter((saved) => saved !== id) : [id, ...state.likes];
    update({ likes: next });
    save('likes', next);
  }

  function toggleSong(entry?: RadioEntry) {
    entry ??= state.title ? state.recent[0] : undefined;
    if (!entry?.title) return;
    const index = state.songs.findIndex((item) => item.id === entry.id && item.title === entry.title);
    const songs = index < 0 ? [entry, ...state.songs] : state.songs.filter((_, i) => i !== index);
    update({ songs });
    save('songs', songs);
  }

  function record(title: string) {
    const first = state.recent[0];
    const fill = title && !first?.title && first?.id === state.current.id;
    const entry = { id: state.current.id, title, at: fill ? first.at : Date.now() };
    const recent = [entry, ...state.recent.slice(fill ? 1 : 0, fill ? 500 : 499)];
    update({ recent, title });
    save('recent', recent);
  }

  function release() {
    if (stream) {
      stream.close();
      stream = undefined;
    } else if (state.active) {
      const native = getNativeAudioPlayer();
      if (native?.stop) void native.stop({ source: 'radio' });
      else if (native?.pause) void native.pause({ source: 'radio' });
    }
    started = undefined;
  }

  function stop(status: RadioPlayer['status'], notice = '') {
    release();
    update({ active: false, status, notice, title: '', remainingSeconds: null });
  }

  function play(station: Station, skips?: number, notice = '') {
    if (!byId(station.id)) return;
    release();
    beforePlay();
    if (!queue.includes(station)) {
      const tab = state.tab;
      selectQueue('all', station.category === state.category ? state.category : '');
      if (tab === 'recent' || tab === 'likes') update({ tab });
    }
    if (station !== round[position]) round = [];
    const budget = skips ?? queue.length - 1;
    save('station', station.id);
    update({ current: station, active: true, status: '连接中', title: '', notice, remainingSeconds: null });
    stream = openStream(station, state.volume, state.muted, {
      status(status) {
        if (status === '直播中' && started === undefined) {
          started = Date.now();
          record('');
          update({ status, remainingSeconds: timed(state.mode) ? state.rotationSeconds : null });
        } else update({ status });
      },
      title(title) {
        if (title && title !== state.title) record(title);
      },
      paused: state.stop,
      failed(reason, allowSkip) {
        const remaining = Math.min(budget, queue.length - 1);
        if (allowSkip && timed(state.mode) && remaining > 0) {
          play(adjacent(1), remaining - 1, station.name + ' 暂时连不上，已自动换台。');
        } else stop('连接失败', reason);
      },
    });
  }

  function setTimer(minutes: number) {
    stopAt = minutes > 0 ? Date.now() + minutes * 60000 : 0;
    update({ timerMinutes: Math.max(0, minutes) });
  }

  function tick() {
    const now = Date.now();
    if (stopAt && now >= stopAt) {
      setTimer(0);
      if (state.active) stop('定时结束');
      return;
    }
    const minutes = stopAt ? Math.ceil((stopAt - now) / 60000) : 0;
    if (minutes !== state.timerMinutes) update({ timerMinutes: minutes });
    if (!state.active) return;
    if (started !== undefined && timed(state.mode)) {
      const seconds = Math.ceil((state.rotationSeconds * 1000 - now + started) / 1000);
      if (seconds <= 0) play(adjacent(1));
      else if (seconds !== state.remainingSeconds) update({ remainingSeconds: seconds });
    } else if (state.mode === 'day' && slot !== dayStation()) {
      slot = dayStation();
      if (state.current !== slot) play(slot);
    }
  }

  function hydrateNative(stationId: string, isPlaying: boolean, title = '') {
    const station = byId(stationId);
    if (!station || !isPlaying) return;
    if (started === undefined) started = Date.now();
    update({
      current: station,
      active: true,
      status: '直播中',
      title,
      notice: '',
      remainingSeconds: timed(state.mode) ? state.rotationSeconds : null,
    });
  }

  return {
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    tick,
    release,
    hydrateNative,
    stop: state.stop,
  };
}

export function useRadio(onBeforePlay: () => void): RadioPlayer {
  const beforePlay = useRef(onBeforePlay);
  useLayoutEffect(() => {
    beforePlay.current = onBeforePlay;
  }, [onBeforePlay]);
  const [radio] = useState(() => createRadio(() => beforePlay.current()));
  const state = useSyncExternalStore(radio.subscribe, radio.snapshot);
  const countingDown = state.remainingSeconds !== null;
  const needsClock = state.timerMinutes > 0 || countingDown || (state.active && state.mode === 'day');
  useEffect(() => {
    const native = getNativeAudioPlayer();
    if (!native) return;
    let canceled = false;
    void native
      .getState()
      .then((nativeState) => {
        if (canceled || nativeState.source !== 'radio' || !nativeState.isPlaying) return;
        const id = nativeState.songId?.startsWith('radio:') ? nativeState.songId.slice('radio:'.length) : '';
        if (id) radio.hydrateNative(id, true, nativeState.artist || '');
      })
      .catch(() => {});
    return () => {
      canceled = true;
    };
  }, [radio]);
  useEffect(() => {
    if (!needsClock) return;
    const clock = window.setInterval(radio.tick, 1000);
    document.addEventListener('visibilitychange', radio.tick);
    return () => {
      window.clearInterval(clock);
      document.removeEventListener('visibilitychange', radio.tick);
    };
  }, [radio, needsClock, countingDown, state.rotationSeconds, state.mode]);
  useEffect(() => {
    if (getNativeAudioPlayer()) return;
    window.addEventListener('pagehide', radio.stop);
    return () => {
      window.removeEventListener('pagehide', radio.stop);
      radio.release();
    };
  }, [radio]);
  return state;
}
