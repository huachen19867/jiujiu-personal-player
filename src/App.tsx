import { useState } from 'react';
import { Search } from 'lucide-react';
import { NowPlaying } from './components/NowPlaying';
import { Playlist } from './components/Playlist';
import { PlaylistSwitcher } from './components/PlaylistSwitcher';
import { ProfilePanel } from './components/ProfilePanel';
import { SongSearchModal } from './components/SongSearchModal';
import { TransportControls } from './components/TransportControls';
import { APP_BRAND } from './config/brand';
import { useMusicPlayer } from './hooks/useMusicPlayer';
import {
  createSongFromNativeAudio,
  createSongsFromFiles,
} from './lib/musicFiles';
import { getNativeMusicPicker } from './lib/nativeBridge';
import { AUTO_LOCAL_PLAYLIST_ID } from './lib/storage';
import './styles.css';

function App() {
  const player = useMusicPlayer();
  const [notice, setNotice] = useState<string | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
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

  return (
    <main className="app-shell">
      <div className="player-page">
        <header className="site-header">
          <div>
            <p className="site-kicker">LOCAL PLAYER</p>
            <div className="site-title">{APP_BRAND.displayName}</div>
          </div>
          <div className="site-header-meta">
            <p className="site-status">{player.totalSongCount ? `${player.totalSongCount} 首歌` : '本地歌单'}</p>
            <button
              className="header-search-button"
              type="button"
              aria-label="搜索歌曲"
              aria-haspopup="dialog"
              aria-expanded={isSearchOpen}
              onClick={() => setIsSearchOpen(true)}
            >
              <Search aria-hidden="true" size={18} />
            </button>
          </div>
        </header>

        <div className="player-layout">
          <div className="player-primary">
            <NowPlaying
              song={player.currentSong}
              playlistGroups={player.playlistGroups}
              activePlaylistName={player.currentPlaylistName}
              selectedPlaylistIds={player.selectedPlaybackPlaylistIds}
              currentTime={player.currentTime}
              duration={player.duration}
              isPlaying={player.isPlaying}
              onTogglePlaylistSelection={player.togglePlaybackPlaylist}
            />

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

            <PlaylistSwitcher
              playlists={player.playlistGroups}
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
          </div>

          <div className="player-secondary">
            <Playlist
              playlistName={player.activePlaylistName}
              songs={player.songs}
              currentSongId={player.currentSong?.id ?? null}
              onPlaySong={player.playSong}
              onRemoveSong={player.removeSong}
              onRemoveSongs={player.removeSongs}
              onClear={player.clearPlaylist}
            />
            <ProfilePanel />
          </div>
        </div>
      </div>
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
