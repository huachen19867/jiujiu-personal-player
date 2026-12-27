import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  AudioLines,
  Disc3,
  FolderPlus,
  Music2,
  Podcast,
  Pause,
  Plus,
  Radio,
  Search,
  SkipForward,
} from 'lucide-react';
import { RadioView, StationGrid, SongStar } from './components/RadioView';
import { RadioShelf, RadioTrack } from './components/RadioLibrary';
import { useRadio } from './radio/useRadio';
import type { RadioPlayer, RadioEntry } from './radio/types';
import { NowPlaying } from './components/NowPlaying';
import { Playlist } from './components/Playlist';
import { PlaylistSwitcher } from './components/PlaylistSwitcher';
import { ProfilePanel } from './components/ProfilePanel';
import { SongSearchModal } from './components/SongSearchModal';
import { TransportControls } from './components/TransportControls';
import { ThemeSwitch } from './components/ThemeSwitch';
import { APP_BRAND } from './config/brand';
import { useMusicPlayer } from './hooks/useMusicPlayer';
import { createSongFromNativeAudio, createSongsFromFiles } from './lib/musicFiles';
import { getNativeMusicPicker } from './lib/nativeBridge';
import { AUTO_LOCAL_PLAYLIST_ID } from './lib/storage';
import './styles.css';
import './radio.css';
import './day.css';
import './podcasts/podcasts.css';
import { PodcastDock, PodcastView } from './podcasts/PodcastView';
import { usePodcast, type PodcastPlayer } from './podcasts/usePodcast';

function currentPage() {
  if (window.location.hash === '#radio/podcasts') return 'podcasts';
  return window.location.hash === '#radio' ? 'radio' : 'local';
}

function App() {
  const player = useMusicPlayer(() => { radio.stop(); podcast.stop(); });
  const radio: RadioPlayer = useRadio(() => { player.pause(); podcast.stop(); });
  const podcast: PodcastPlayer = usePodcast(() => { player.pause(); radio.stop(); });
  const [page, setPage] = useState(currentPage);
  const isPodcast = page === 'podcasts';
  const isRadio = page !== 'local';
  const [radioSearch, setRadioSearch] = useState(false);
  const [radioTrack, setRadioTrack] = useState<RadioEntry | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const [pastHero, setPastHero] = useState(false);

  useEffect(() => {
    const changePage = () => {
      setPage(currentPage());
      setPastHero(false);
      setRadioTrack(null);
      setIsSearchOpen(false);
      setRadioSearch(false);
      document.documentElement.scrollTop = 0;
    };
    window.addEventListener('hashchange', changePage);
    return () => window.removeEventListener('hashchange', changePage);
  }, []);

  useEffect(() => {
    if (!hero.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => {
      setPastHero(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(hero.current);
    return () => observer.disconnect();
  }, [page]);
  const nativeMusicPicker = getNativeMusicPicker();
  const nativeAudioImportSupported = Boolean(nativeMusicPicker);
  const nativeFolderImportSupported = Boolean(nativeMusicPicker?.pickAudioFolder);
  const nativeLibraryScanSupported = Boolean(nativeMusicPicker?.scanAudioFiles);
  const reauthorizationNotice = player.rememberedSongCount
    ? `上次有 ${player.rememberedSongCount} 首旧版歌曲需要重新选一次；新版导入后会自动保留。`
    : null;

  const addFiles = (files: FileList | File[]) => {
    const songs = createSongsFromFiles(files);
    if (!songs.length) {
      setNotice('没有找到可播放的音频文件。');
      return;
    }

    player.addSongs(songs);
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
  const listening = podcast.active || radio.active || player.isPlaying;
  const sourcePage = podcast.active ? 'podcasts' : radio.active ? 'radio' : 'local';
  const showDock = listening && (sourcePage !== page || pastHero) && !(isPodcast && podcast.active);
  const playingName = podcast.active ? podcast.item?.episode.title : radio.active ? radio.current.name : player.currentSong?.name;
  const openPlayer = () => {
    if (sourcePage !== page) window.location.hash = podcast.active ? 'radio/podcasts' : sourcePage;
    document.documentElement.scrollTop = 0;
  };
  const importMusic = () => {
    if (autoPlaylist) void scanNativeLibrary();
    else if (nativeAudioImportSupported) void importNativeFiles();
    else importInput.current?.click();
  };

  return (
    <main className="app-shell">
      <div className="player-page">
        <header className="site-header">
          <div className="site-title">
            <span className="record-logo" aria-hidden="true">
              <Disc3 size={32} />
            </span>
            {APP_BRAND.displayName}
          </div>
          <nav className="primary-nav" aria-label="主导航">
            <a href="#local" aria-current={!isRadio ? 'page' : undefined}>
              <Music2 size={18} />
              本地音乐{player.isPlaying && <AudioLines size={15} />}
            </a>
            <a href={isPodcast || (!isRadio && podcast.active) ? "#radio/podcasts" : "#radio"} aria-current={isRadio ? 'page' : undefined}>
              <Radio size={19} />
              花音电台{(radio.active || podcast.active) && <AudioLines size={15} />}
            </a>
          </nav>
          <div className="header-actions">
            {!isPodcast && (
              <button
                className="header-search-button"
                type="button"
                aria-label={isRadio ? '搜索电台' : '搜索歌曲'}
                aria-haspopup={isRadio ? undefined : 'dialog'}
                aria-expanded={isRadio ? radioSearch : isSearchOpen}
                onClick={() => isRadio ? setRadioSearch(!radioSearch) : setIsSearchOpen(true)}
              >
                <Search aria-hidden="true" size={18} />
                <span>{isRadio ? '搜索电台、风格' : '搜索歌曲、歌手'}</span>
              </button>
            )}
            <ThemeSwitch />
            <ProfilePanel />
          </div>
        </header>

        {isRadio && (
          <nav className="radio-kind" aria-label="花音电台内容">
            <a href="#radio" aria-current={!isPodcast ? 'page' : undefined}><Music2 size={16} />音乐</a>
            <a href="#radio/podcasts" aria-current={isPodcast ? 'page' : undefined}><Podcast size={16} />播客</a>
          </nav>
        )}
        {isPodcast ? (
          <PodcastView player={podcast} />
        ) : isRadio ? (
          <RadioView
            radio={radio}
            heroRef={hero}
            searching={radioSearch}
            closeSearch={() => setRadioSearch(false)}
            openTrack={setRadioTrack}
          />
        ) : (
          <div className="player-layout">
            <div className={player.totalSongCount ? 'hero local-hero' : 'hero local-hero empty-hero'} ref={hero}>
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
                    {nativeFolderImportSupported && !autoPlaylist ? (
                      <button onClick={importNativeFolder}>
                        <FolderPlus size={18} />
                        选文件夹
                      </button>
                    ) : (
                      <a href="#radio">
                        <Radio size={18} />
                        听听电台
                      </a>
                    )}
                  </section>
                ) : (
                  <TransportControls
                    currentTime={player.currentTime}
                    duration={player.duration}
                    isPlaying={player.isPlaying}
                    playbackMode={player.playbackMode}
                    volume={player.volume}
                    disabled={!player.currentSong}
                    playDisabled={!player.canPlay}
                    onTogglePlay={player.togglePlay}
                    onNext={player.next}
                    onPrevious={player.previous}
                    onSeek={player.seek}
                    onVolumeChange={player.setVolumeLevel}
                    onCycleMode={player.cycleMode}
                  />
                )}
              </div>
            </div>

            <input
              ref={importInput}
              type="file"
              hidden
              multiple
              accept="audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.opus,.ape"
              aria-label="导入本地文件"
              onChange={(event) => {
                if (event.currentTarget.files?.length) addFiles(event.currentTarget.files);
                event.currentTarget.value = '';
              }}
            />
            <div className="library">
              {radio.songs.length > 0 && (
                <RadioShelf
                  radio={radio}
                  open={setRadioTrack}
                  playlists={player.playlistGroups}
                  play={player.playSongInPlaylist}
                />
              )}
              <PlaylistSwitcher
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
              <Playlist
                playlistName={player.activePlaylistName}
                songs={player.songs}
                currentSongId={player.currentSong?.id ?? null}
                onPlaySong={player.playSong}
                onRemoveSong={player.removeSong}
                onRemoveSongs={player.removeSongs}
                onClear={player.clearPlaylist}
              />
            </div>
            {!player.totalSongCount && (
              <section className="discovery" aria-label="电台精选">
                <div className="discovery-head">
                  <h2>电台精选</h2>
                  <a href="#radio">
                    全部电台 <ArrowUpRight size={16} />
                  </a>
                </div>
                <StationGrid
                  stations={['guofeng', 'jpop', 'peacefulpiano', 'lofi'].map(
                    (id) => radio.stations.find((s) => s.id === id)!,
                  )}
                  radio={radio}
                  preview
                  onChoose={() => {
                    window.location.hash = 'radio';
                  }}
                />
              </section>
            )}
          </div>
        )}
      </div>
      {isPodcast && !showDock && <PodcastDock player={podcast} />}
      {showDock && (
        <aside className="mini-dock" aria-label="正在收听">
          <button type="button" className="dock-track" onClick={openPlayer}>
            {podcast.active ? <Podcast /> : radio.active ? <Radio /> : <Disc3 />}
            <span>
              <strong>{playingName}</strong>
              <small>{podcast.active ? podcast.item?.show.name : radio.active ? radio.title || radio.status : player.currentPlaylistName}</small>
            </span>
          </button>
          {radio.active && radio.title && radio.recent[0] && <SongStar radio={radio} entry={radio.recent[0]} />}
          <button type="button" aria-label="暂停当前播放" onClick={podcast.active ? podcast.stop : radio.active ? radio.stop : player.pause}>
            <Pause size={21} />
          </button>
          {!podcast.active && <button
            type="button"
            aria-label={radio.active ? '切到下一台' : '播放下一首'}
            onClick={radio.active ? radio.next : player.next}
          >
            <SkipForward size={21} />
          </button>}
        </aside>
      )}
      {radioTrack && importTarget && (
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
