import { Timer, Play, Repeat, Shuffle, Repeat1, ListRestart } from 'lucide-react';
import { Bloom, CoverScene, Jacket, Opening, useDesign } from './components/PlayerDesign';
import { AmbientBackground, stationImage } from './components/AmbientBackground';
import { QueueDrawer } from './components/QueueDrawer';
import { ImmersivePlayer } from './components/ImmersivePlayer';
import { Appearance, Settings } from './components/Settings';
import { useArtwork, clearArtwork, fallback } from './hooks/useArtwork';
import { useSleepTimer } from './hooks/useSleepTimer';
import { transport, useTransport, type Source } from './hooks/useTransport';
import { lyricKey, readLyrics } from './lib/lrcParser';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  AudioLines,
  FolderPlus,
  FileMusic,
  Mic2,
  Radio,
  Podcast,
  Pause,
  Plus,
  Search,
} from 'lucide-react';
import { RadioView } from './components/RadioView';
import { RadioShelf, RadioTrack } from './components/RadioLibrary';
import { useRadio } from './radio/useRadio';
import type { RadioPlayer, RadioEntry } from './radio/types';
import { NowPlaying } from './components/NowPlaying';
import { Playlist, Thumb } from './components/Playlist';
import { PlaylistSwitcher } from './components/PlaylistSwitcher';
import { ProfilePanel } from './components/ProfilePanel';
import { SongSearchModal } from './components/SongSearchModal';
import { TransportControls } from './components/TransportControls';
import { ThemeSwitch } from './components/ThemeSwitch';
import { APP_BRAND } from './config/brand';
import { useMusicPlayer } from './hooks/useMusicPlayer';
import { createSongFromNativeAudio, createSongsFromFiles, isAudioFile } from './lib/musicFiles';
import { getNativeMusicPicker } from './lib/nativeBridge';
import { AUTO_LOCAL_PLAYLIST_ID } from './lib/storage';
import './styles.css';
import './radio.css';
import './day.css';
import './podcasts/podcasts.css';
import './glass.css';
import './player.css';
import './design.css';
import { PodcastView } from './podcasts/PodcastView';
import { usePodcast, type PodcastPlayer } from './podcasts/usePodcast';

function currentPage(first: 'local' | 'radio'): Source {
  if (window.location.hash === '#radio/podcasts') return 'podcasts';
  if (window.location.hash === '#local') return 'local';
  return window.location.hash === '#radio' ? 'radio' : first;
}

function fileKey(file: File) {
  return JSON.stringify([file.webkitRelativePath || file.name, file.size, file.lastModified]);
}

function App() {
  const [source, setSource] = useState<Source | null>(null);
  const sleep: ReturnType<typeof useSleepTimer> = useSleepTimer(() => {
    player.pause();
    radio.stop();
    podcast.stop();
  });
  function ended() {
    if (!sleep.after) return false;
    sleep.set(0);
    return true;
  }
  const player = useMusicPlayer(
    () => {
      setSource('local');
      radio.stop();
      podcast.stop();
    },
    ended,
    sleep.after && source !== 'podcasts',
  );
  const live = useRadio(() => {
    setSource('radio');
    if (sleep.after) sleep.set(0);
    player.pause();
    podcast.stop();
  });
  const radio: RadioPlayer = { ...live, timerMinutes: sleep.minutes, setTimer: sleep.set };
  const podcast: PodcastPlayer = usePodcast(() => {
    setSource('podcasts');
    player.pause();
    radio.stop();
  }, ended);
  const preferences = useDesign();
  const { design } = preferences;
  const [page, setPage] = useState(() => currentPage(design.first));
  const isPodcast = page === 'podcasts';
  const isRadio = page !== 'local';
  const skin = isRadio ? design.radio : design.local;
  const [lastRadioPage, setLastRadioPage] = useState(isPodcast ? '#radio/podcasts' : '#radio');
  const [radioSearch, setRadioSearch] = useState(false);
  const [radioTrack, setRadioTrack] = useState<RadioEntry | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState('');
  const [full, setFull] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [glass, setGlass] = useState(() => {
    try {
      return localStorage.getItem('jiujiu.glass') !== 'off';
    } catch {
      return true;
    }
  });
  const [locate, setLocate] = useState(0);
  const [lyrics, setLyrics] = useState(new Map<string, File>());
  const [external, setExternal] = useState<{ file: File; text: string }>();
  const [message, setMessage] = useState<{ text: string; undo?: () => void }>();
  function toast(text: string, undo?: () => void) {
    setMessage({ text, undo });
  }
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => setMessage(undefined), message.undo ? 5000 : 2200);
      return () => clearTimeout(id);
    }
  }, [message]);
  const song = player.currentSong;
  const art = useArtwork(song, player.updateTags);
  useEffect(() => () => queueMicrotask(clearArtwork), []);
  const key = lyricKey(song?.file?.webkitRelativePath?.replace(/\.[^.]+$/, '') || song?.name || '');
  const file = lyrics.get(key) ?? lyrics.get(lyricKey(song?.name || ''));
  useEffect(() => {
    let active = true;
    if (file)
      readLyrics(file)
        .then((text) => {
          if (active) setExternal({ file, text });
        })
        .catch(() => toast('歌词读取失败'));
    return () => {
      active = false;
    };
  }, [file]);
  // Keep pause/resume on the same track while browsing. Clear a paused selection on navigation.
  const playing = podcast.active ? 'podcasts' : radio.active ? 'radio' : player.isPlaying ? 'local' : null;
  const [dockSource, setDockSource] = useState<Source | null>(null);
  useEffect(() => {
    if (playing) setDockSource(playing);
  }, [playing]);
  const active = playing ?? dockSource ?? page;
  const t = transport(active, player, radio, podcast, art.url);
  const showDock = active === 'podcasts' ? !!podcast.item : active === 'radio' || !!song || !!player.totalSongCount;
  const [heroVisible, setHeroVisible] = useState<boolean | null>(null);
  const inlineRadio = page === 'radio' && active === 'radio' && !radioSearch &&
    (heroVisible ?? (Boolean(window.IntersectionObserver) && window.scrollY < 8));
  useEffect(() => {
    if (page !== 'radio' || radioSearch || !hero.current || !window.IntersectionObserver) {
      setHeroVisible(null);
      return;
    }
    const threshold = 0.35;
    const observer = new IntersectionObserver(([entry]) => {
      setHeroVisible(entry.intersectionRatio >= threshold);
    }, { threshold });
    observer.observe(hero.current);
    return () => observer.disconnect();
  }, [page, radioSearch]);
  const queue = !isRadio && active === 'local' && showDock
    ? () => setPanel(panel === 'queue' ? '' : 'queue')
    : undefined;
  const expand = () => setFull((open) => !open && showDock);
  useEffect(() => {
    if (!showDock) setFull(false);
  }, [showDock]);
  const timer = () => setPanel('sleep');
  const help = () => setPanel('help');
  const focusCurrent = () => {
    if (song) {
      player.selectPlaylist(player.currentPlaylistId);
      setLocate((n) => n + 1);
    }
  };
  const toggleMute = useTransport(t, {
    enabled: showDock,
    expand,
    queue,
    help,
    search: () => {
      if (full) setFull(false);
      if (!isRadio) setIsSearchOpen(true);
      else if (isPodcast || radioSearch) {
        const selector = isPodcast ? '#pod-search' : '.station-filter input';
        requestAnimationFrame(() => document.querySelector<HTMLInputElement>(selector)?.focus());
      } else setRadioSearch(true);
    },
    escape: () => {
      if (isSearchOpen) return;
      if (panel) setPanel('');
      else if (full) setFull(false);
      else setRadioSearch(false);
    },
  });
  const mode = player.playbackMode;
  const ModeIcon = { sequence: ListRestart, 'repeat-one': Repeat1, 'repeat-all': Repeat, shuffle: Shuffle }[mode];
  const modeLabel = {
    sequence: '顺序播放',
    'repeat-one': '单曲循环',
    'repeat-all': '列表循环',
    shuffle: '随机播放',
  }[mode];

  useEffect(() => {
    const changePage = () => {
      const next = currentPage(design.first);
      setPage(next);
      setDockSource(playing);
      if (next !== 'local') setLastRadioPage(next === 'podcasts' ? '#radio/podcasts' : '#radio');
      setDragging(false);
      setMessage(undefined);
      setFull(false);
      setPanel('');
      setRadioTrack(null);
      setIsSearchOpen(false);
      setRadioSearch(false);
      document.documentElement.scrollTop = 0;
    };
    window.addEventListener('hashchange', changePage);
    return () => window.removeEventListener('hashchange', changePage);
  }, [playing, design.first]);

  const nativeMusicPicker = getNativeMusicPicker();
  const nativeAudioImportSupported = Boolean(nativeMusicPicker);
  const nativeFolderImportSupported = Boolean(nativeMusicPicker?.pickAudioFolder);
  const nativeLibraryScanSupported = Boolean(nativeMusicPicker?.scanAudioFiles);
  const reauthorizationNotice = player.rememberedSongCount
    ? `上次有 ${player.rememberedSongCount} 首歌曲需要重新选择文件或文件夹才能播放。`
    : null;

  const addFiles = (files: FileList | File[]) => {
    const items = Array.from(files);
    const lrc = items.filter((f) => /\.lrc$/i.test(f.name));
    if (lrc.length) {
      setLyrics((old) => {
        const next = new Map(old);
        for (const f of lrc) next.set(lyricKey(f.webkitRelativePath || f.name), f);
        return next;
      });
      if (lrc.length === items.length) toast('已读取 ' + lrc.length + ' 个歌词文件');
    }
    const seen = new Set(importTarget?.songs.flatMap((s) => s.file ? [fileKey(s.file)] : []));
    let repeated = 0;
    const songs = createSongsFromFiles(items.filter((f) => {
      if (/\.lrc$/i.test(f.name) || !isAudioFile(f)) return false;
      const id = fileKey(f);
      if (seen.has(id)) { repeated++; return false; }
      seen.add(id);
      return true;
    }));
    if (repeated) {
      toast((songs.length ? '加入 ' + songs.length + ' 首，' : '') + '已跳过 ' + repeated + ' 个重复文件');
      if (!songs.length) { setNotice(null); return; }
    }
    if (!songs.length && lrc.length) {
      setNotice(null);
      return;
    }
    if (!songs.length) {
      setNotice('没有找到可播放的音频文件。');
      return;
    }

    player.addSongs(songs, importTarget?.id);
    setNotice(null);
  };

  const importNativeFiles = async () => {
    const picker = getNativeMusicPicker();
    if (!picker) {
      setNotice('当前环境没有安卓多选能力，请改用普通选歌。');
      return;
    }

    try {
      const result = await picker.pickAudioFiles();
      const songs = result.songs.map((asset, index) => createSongFromNativeAudio(asset, index));
      if (!songs.length) {
        setNotice(result.message ?? null);
        return;
      }

      player.addSongs(songs);
      setNotice(result.message ?? null);
    } catch {
      setNotice('安卓多选导入失败，请改用普通选歌。');
    }
  };

  const importNativeFolder = async () => {
    const picker = getNativeMusicPicker();
    if (!picker?.pickAudioFolder) {
      setNotice('当前版本暂不支持文件夹导入，请改用选歌曲。');
      return;
    }

    try {
      setNotice('正在扫描文件夹，请稍等。');
      const result = await picker.pickAudioFolder();
      const songs = result.songs.map((asset, index) => createSongFromNativeAudio(asset, index));
      if (!songs.length) {
        setNotice(result.message ?? null);
        return;
      }

      player.addSongs(songs);
      setNotice(result.message ?? null);
    } catch {
      setNotice('文件夹导入失败，请改用选歌曲。');
    }
  };

  const scanNativeLibrary = async () => {
    const picker = getNativeMusicPicker();
    if (!picker?.scanAudioFiles) {
      setNotice('当前版本暂不支持读取本机音乐。');
      return;
    }

    try {
      setNotice('正在读取本机音乐，请稍等。');
      const result = await picker.scanAudioFiles();
      const songs = result.songs.map((asset, index) => createSongFromNativeAudio(asset, index));
      if (!songs.length) {
        setNotice(result.message ?? '没有读取到本机音乐。');
        return;
      }

      player.addSongs(songs);
      setNotice(result.message ?? null);
    } catch {
      setNotice('读取本机音乐失败，请检查音乐权限。');
    }
  };

  const autoPlaylist = player.activePlaylistId === AUTO_LOCAL_PLAYLIST_ID;
  const importTarget = autoPlaylist
    ? player.playlistGroups.find((group) => group.id !== AUTO_LOCAL_PLAYLIST_ID)
    : player.activePlaylist;
  const visiblePlaylists = player.playlistGroups.filter(
    (p) => nativeLibraryScanSupported || p.id !== AUTO_LOCAL_PLAYLIST_ID || p.songs.length > 0,
  );
  const importMusic = () => {
    if (autoPlaylist) void scanNativeLibrary();
    else if (nativeAudioImportSupported) void importNativeFiles();
    else importInput.current?.click();
  };
  const pickFolder = autoPlaylist ? undefined : nativeFolderImportSupported ? importNativeFolder :
    !nativeAudioImportSupported && 'webkitdirectory' in HTMLInputElement.prototype
      ? () => folderInput.current?.click() : undefined;

  return (
    <main
      data-skin={skin}
      data-page={page}
      data-inline={inlineRadio}
      className={showDock ? 'app-shell' : 'app-shell without-dock'}
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes('Files')) {
          e.dataTransfer.dropEffect = isRadio ? 'none' : 'copy';
          setDragging(!isRadio);
        }
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!isRadio && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
      }}
    >
      <Opening enabled={design.splash}/>
      {dragging && (
        <div className="file-drop" role="status">
          <FileMusic size={36} />
          <strong>松开即可导入{importTarget && '「' + importTarget.name + '」'}</strong>
          <span>同名的 LRC 歌词会自动匹配</span>
        </div>
      )}
      <AmbientBackground
        url={isPodcast ? podcast.item?.show.image || fallback : isRadio ? stationImage(radio.current) : art.url}
        station={page === 'radio' ? radio.current : undefined}
        glass={glass}
      />
      <div className="player-page" inert={full}>
        {skin==='cinema' && !isPodcast && <CoverScene
          station={isRadio ? radio.current : undefined} image={isRadio ? undefined : art.url} />}
        <header className="site-header">
          <div className="site-title">
            {skin==='classic' ? <><span className="record-logo" aria-hidden="true"/>{APP_BRAND.displayName}</> :
              <><Bloom/>花音<small>HANA</small></>}
          </div>
          <nav className="nav-stack" aria-label="主导航">
            {(design.first === 'radio' ? ['radio', 'local'] : ['local', 'radio']).map(id => (
              <div key={id} className="nav-area">
                <span className="primary-nav">
                  {id === 'local' ? (
                    <a href="#local" aria-current={!isRadio ? 'page' : undefined}>
                      本地{player.isPlaying && <AudioLines size={15} />}
                    </a>
                  ) : (
                    <a href={lastRadioPage} aria-current={isRadio ? 'page' : undefined}>
                      花音{(radio.status === '直播中' || podcast.active) && <AudioLines size={15} />}
                    </a>
                  )}
                </span>
                {id === 'radio' && isRadio && (
                  <nav className="radio-kind" aria-label="花音电台内容">
                    <a href="#radio" aria-current={!isPodcast ? 'page' : undefined}>
                      <Radio size={16} />电台
                    </a>
                    <a href="#radio/podcasts" aria-current={isPodcast ? 'page' : undefined}>
                      <Podcast size={16} />播客
                    </a>
                  </nav>
                )}
              </div>
            ))}
            <button className="design-entry" aria-haspopup="dialog" aria-expanded={panel==='appearance'}
              onClick={()=>setPanel('appearance')}>设置</button>
          </nav>
          <div className="header-actions">
            {!isPodcast && (
              <button
                className="header-search-button"
                type="button"
                aria-label={isRadio ? '搜索电台' : '搜索歌曲'}
                aria-haspopup={isRadio ? undefined : 'dialog'}
                aria-expanded={isRadio ? radioSearch : isSearchOpen}
                onClick={() => (isRadio ? setRadioSearch(!radioSearch) : setIsSearchOpen(true))}
              >
                <Search aria-hidden="true" size={18} />
                <span>{isRadio ? '搜索本机与网络电台' : '搜索歌曲、歌手'}</span>
                {!isRadio && <kbd>Ctrl K</kbd>}
              </button>
            )}
            <button
              className="theme-switch sleep-entry"
              data-active={sleep.after || sleep.minutes > 0}
              title={sleep.label}
              aria-label={sleep.label}
              onClick={timer}
            >
              <Timer size={19} />
            </button>
            <ThemeSwitch />
            <ProfilePanel />
          </div>
        </header>


        {isPodcast ? (
          <PodcastView player={podcast} skin={skin} />
        ) : isRadio ? (
          <RadioView
            skin={skin}
            radio={radio}
            expand={active === 'radio' ? expand : undefined}
            heroRef={hero}
            searching={radioSearch}
            closeSearch={() => setRadioSearch(false)}
            openTrack={setRadioTrack}
            shelf={radio.songs.length > 0 && (
              <RadioShelf
                radio={radio}
                open={setRadioTrack}
                playlists={player.playlistGroups}
                play={player.playSongInPlaylist}
              />
            )}
          />
        ) : (
          <div className={player.totalSongCount ? 'player-layout' : 'player-layout empty-library'}>
            <div className={player.totalSongCount ? 'hero local-hero' : 'hero local-hero empty-hero'} ref={hero}>
              {skin==='record' && <Jacket image={art.url===fallback ? undefined : art.url} caption={song?.name || '唱片手帖'} script="My Collection" />}
              <div className="hero-content">
                <NowPlaying
                  song={player.currentSong}
                  playlistGroups={visiblePlaylists}
                  totalSongCount={player.totalSongCount}
                  activePlaylistName={player.currentPlaylistName}
                  selectedPlaylistIds={player.selectedPlaybackPlaylistIds}
                  isPlaying={player.isPlaying}
                  onTogglePlaylistSelection={player.togglePlaybackPlaylist}
                />

                {!player.totalSongCount ? (
                  <section className="first-actions" aria-label="播放控制">
                    <button className="primary-action" onClick={importMusic}>
                      <Plus size={19} />
                      {autoPlaylist ? '扫描本机音乐' : '导入音乐'}
                    </button>
                    {pickFolder && (
                      <button className="folder-action" onClick={pickFolder}>
                        <FolderPlus size={18} />
                        选择文件夹
                      </button>
                    )}
                  </section>
                ) : (
                  <div className="hero-actions">
                    <button
                      className="primary-action"
                      disabled={!player.canPlay}
                      aria-label={player.isPlaying ? '暂停' : '播放'}
                      onClick={player.togglePlay}
                    >
                      {player.isPlaying ? (
                        <Pause className="disc-pause-mark" size={16} />
                      ) : (
                        <Play className="disc-play-mark" size={16} />
                      )}
                      {player.isPlaying ? '暂停播放' : '开始播放'}
                    </button>
                    {active === 'local' && song && (
                      <button onClick={expand} title="沉浸播放页 (L)">
                        <Mic2 size={16} />
                        歌词
                      </button>
                    )}
                    <button aria-label={'播放模式：' + modeLabel} onClick={player.cycleMode}>
                      <ModeIcon size={17} />
                      {modeLabel}
                    </button>
                  </div>
                )}
              </div>
              {skin==='classic' && song && active === 'local' && art.url !== fallback && (
                <button className="floating" onClick={expand} aria-label="展开黑胶歌词页">
                  <span className="art" style={{ backgroundImage: 'url(' + art.url + ')' }} />
                  <small><ArrowUpRight size={14} /> 全屏播放</small>
                </button>
              )}
            </div>

            {skin==='cinema' && !!player.activePlaylist.songs.length && (
              <div className="hana-presets" aria-label="快捷选曲">
                {player.activePlaylist.songs.slice(0,24).map(track=>
                  <button key={track.id} title={track.name} aria-current={song?.id===track.id?'true':undefined}
                    aria-label={'切换到 '+track.name} onClick={()=>song?.id===track.id ? player.togglePlay() : player.playSong(track.id)}>
                    <Thumb song={track} player={player}/><span>{track.name}</span>
                  </button>)}
              </div>
            )}
            <input ref={folderInput} type="file" hidden multiple aria-label="选择音乐目录"
              {...{ webkitdirectory: '' }}
              onChange={(event) => {
                if (event.currentTarget.files?.length) addFiles(event.currentTarget.files);
                event.currentTarget.value = '';
              }} />
            <input
              ref={importInput}
              type="file"
              hidden
              multiple
              accept="audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.opus,.ape,.lrc"
              aria-label="导入本地文件"
              onChange={(event) => {
                if (event.currentTarget.files?.length) addFiles(event.currentTarget.files);
                event.currentTarget.value = '';
              }}
            />
            <div className="library">
              <PlaylistSwitcher
                pickFolder={pickFolder}
                playlists={visiblePlaylists}
                onQuickImport={importMusic}
                activePlaylistId={player.activePlaylistId}
                notice={notice ?? player.errorMessage ?? reauthorizationNotice}
                nativeAudioImportSupported={nativeAudioImportSupported}
                nativeFolderImportSupported={nativeFolderImportSupported}
                nativeLibraryScanSupported={nativeLibraryScanSupported}
                onFilesSelected={addFiles}
                onNativeAudioImport={importNativeFiles}
                onNativeFolderImport={importNativeFolder}
                onNativeLibraryScan={scanNativeLibrary}
                onSelectPlaylist={player.selectPlaylist}
                onRenamePlaylist={player.renamePlaylist}
              />
              <Playlist player={player} locate={locate} onLocate={focusCurrent} toast={toast} />
            </div>
          </div>
        )}
      </div>

      {full ? (
        <ImmersivePlayer
          toggleMute={toggleMute}
          eq={song?.file ? player.equalizer : undefined}
          t={t}
          lyrics={file && file === external?.file ? external.text : art.lyrics || ''}
          importFile={(f) => setLyrics((old) => new Map(old).set(key, f))}
          close={expand}
          queue={queue}
          radio={radio}
          pod={podcast}
          format={song?.type.replace('audio/', '').toUpperCase() || ''}
        />
      ) : showDock && (
        <TransportControls
          toggleMute={toggleMute}
          t={t}
          p={player}
          pod={podcast}
          radio={radio}
          expand={expand}
          queue={queue}
          sleep={timer}
          label={sleep.label}
        />
      )}
      {panel === 'queue' ? queue && (
        <QueueDrawer player={player} close={() => setPanel('')} />
      ) : panel === 'appearance' ? (
        <Appearance area={isRadio ? 'radio' : 'local'} preferences={preferences} glass={glass} changeGlass={setGlass}
          help={help} close={() => setPanel('')} />
      ) : (
        panel && <Settings sleep={sleep} mode={panel} close={() => setPanel('')} live={!!t.station} />
      )}
      {message && (
        <div className="toast" role="status">
          <span>{message.text}</span>
          {message.undo && (
            <button
              onClick={() => {
                message.undo?.();
                setMessage(undefined);
              }}
            >
              撤销
            </button>
          )}
        </div>
      )}
      {page === 'radio' && radioTrack && importTarget && (
        <RadioTrack
          entry={radioTrack}
          radio={radio}
          playlists={player.playlistGroups}
          target={importTarget}
          add={player.addSongs}
          play={player.playSongInPlaylist}
          close={() => setRadioTrack(null)}
        />
      )}
      <SongSearchModal
        enqueue={player.enqueue}
        isOpen={isSearchOpen}
        playlists={player.playlistGroups}
        activePlaylistId={player.activePlaylistId}
        activePlaylistName={player.activePlaylistName}
        currentSongId={player.currentSong?.id ?? null}
        isPlaying={player.isPlaying}
        totalSongCount={player.totalSongCount}
        onClose={() => setIsSearchOpen(false)}
        onPlaySong={player.playSongInPlaylist}
        onAddSongToPlaylist={player.addSongToPlaylist}
      />
    </main>
  );
}

export default App;
