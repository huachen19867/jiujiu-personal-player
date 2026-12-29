export type RadioCategory = '' | '中' | '外';
export type GroupId = 'study' | 'elegant' | `group-${string}`;
export type RadioQueue = 'all' | GroupId;
export interface RadioGroup {
  id: GroupId;
  name: string;
  icon: string;
  ids: string[];
}
export type RadioTab = RadioQueue | 'likes' | 'recent';
export type RadioMode = 'manual' | 'shuffle' | 'rotate' | 'day';

export interface Station {
  id: string;
  name: string;
  genre: string;
  category: '中' | '外';
  tile: number;
  site: string;
  url: string;
  soma?: string;
  zeno?: string;
  interval?: number;
  direct?: boolean;
  hls?: boolean;
  backup?: string;
  fip?: number;
  noTitles?: boolean;
}

export interface RadioEntry {
  id: string; // Station ID
  title: string;
  at: number; // Epoch milliseconds
  localSongId?: string;
  timeOnly?: boolean;
}

export interface RadioPlayer {
  groups: RadioGroup[];
  editGroups: (groups: RadioGroup[]) => void;
  addStation: (station: Station) => Station;
  removeStation: (id: string) => void;
  removedStations: Station[];
  stations: Station[]; // Available for playback
  visibleStations: Station[]; // Filtered for current tab. [] on recent.
  current: Station;
  status: '待播放' | '连接中' | '直播中' | '切换线路' | '重新连接' | '缓冲中' | '已暂停' | '已取消' | '连接失败' | '定时结束';
  active: boolean; // True during playback, connection and retry.
  title: string;
  notice: string;
  tab: RadioTab;
  category: RadioCategory;
  mode: RadioMode;
  volume: number; // 0..1
  muted: boolean;
  rotationSeconds: number;
  remainingSeconds: number | null;
  timerMinutes: number; // Remaining rounded up, 0 if off
  likes: string[]; // Station IDs
  songs: RadioEntry[];
  recent: RadioEntry[];
  setTab: (tab: RadioTab) => void;
  setCategory: (category: RadioCategory) => void;
  setMode: (mode: RadioMode, rotationSeconds?: number) => void;
  setTimer: (minutes: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleLike: (id?: string) => void;
  toggleSong: (entry?: RadioEntry) => void;
  linkSong: (entry: RadioEntry, localSongId: string) => void;
  play: (station?: Station) => void;
  stop: () => void;
  togglePlay: () => void;
  next: () => void;
  previous: () => void;
}
