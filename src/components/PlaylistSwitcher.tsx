import { useEffect, useRef, useState } from 'react';
import { FileMusic, FolderOpen, Pencil, Plus, RefreshCw } from 'lucide-react';
import { AUTO_LOCAL_PLAYLIST_ID } from '../lib/storage';
import type { PlaylistGroup } from '../types/music';
import { Overlay } from './Overlay';

interface PlaylistSwitcherProps {
  pickFolder?: () => void;
  playlists: PlaylistGroup[];
  activePlaylistId: string;
  notice: string | null;
  nativeAudioImportSupported: boolean;
  nativeFolderImportSupported: boolean;
  nativeLibraryScanSupported: boolean;
  onFilesSelected: (files: FileList | File[]) => void;
  onQuickImport: () => void;
  onNativeAudioImport: () => void;
  onNativeFolderImport: () => void;
  onNativeLibraryScan: () => void;
  onSelectPlaylist: (playlistId: string) => void;
  onRenamePlaylist: (playlistId: string, name: string) => void;
}

export function PlaylistSwitcher({
  pickFolder,
  playlists,
  activePlaylistId,
  notice,
  nativeAudioImportSupported,
  nativeFolderImportSupported,
  nativeLibraryScanSupported,
  onFilesSelected,
  onQuickImport,
  onNativeAudioImport,
  onNativeFolderImport,
  onNativeLibraryScan,
  onSelectPlaylist,
  onRenamePlaylist,
}: PlaylistSwitcherProps) {
  const rootRef = useRef<HTMLElement>(null);
  const [editing, setEditing] = useState<{id: string; name: string}>();
  const empty = !playlists.some((p) => p.songs.length);
  const [actionPlaylistId, setActionPlaylistId] = useState<string | null>(null);
  const [importMenuPlaylistId, setImportMenuPlaylistId] = useState<string | null>(null);

  useEffect(() => {
    if (!actionPlaylistId) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) {
        return;
      }

      setActionPlaylistId(null);
      setImportMenuPlaylistId(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActionPlaylistId(null);
        setImportMenuPlaylistId(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionPlaylistId]);

  useEffect(() => {
    if (actionPlaylistId && !playlists.some((playlist) => playlist.id === actionPlaylistId)) {
      setActionPlaylistId(null);
      setImportMenuPlaylistId(null);
    }
  }, [actionPlaylistId, playlists]);

  const importMenuPlaylist = playlists.find((playlist) => playlist.id === importMenuPlaylistId) ?? null;

  return (
    <section className="playlist-switcher" aria-label="歌单切换" ref={rootRef}>
      <div className="library-tools">
        <div className="playlist-switcher-track">
          {playlists.map((playlist) => {
            const isActive = playlist.id === activePlaylistId;
            const isAutoLocal = playlist.id === AUTO_LOCAL_PLAYLIST_ID;
            const isActionOpen = playlist.id === actionPlaylistId;
            const className = ['playlist-tab', isActive ? 'is-active' : '', isActionOpen ? 'has-actions' : '']
              .filter(Boolean)
              .join(' ');

            return (
              <div className={className} key={playlist.id}>
                <button
                  className="playlist-tab-main"
                  type="button"
                  aria-label={`查看 ${playlist.name}`}
                  aria-expanded={isActionOpen}
                  onClick={() => {
                    if (!isActive) {
                      onSelectPlaylist(playlist.id);
                    }

                    setActionPlaylistId(isActionOpen ? null : playlist.id);
                    setImportMenuPlaylistId(null);
                  }}
                >
                  <span>{playlist.name}</span>
                  <small>{playlist.songs.length} 首</small>
                </button>

                {isActionOpen ? (
                  isAutoLocal && nativeLibraryScanSupported ? (
                    <button
                      className="playlist-tab-action playlist-tab-add"
                      type="button"
                      aria-label="读取本机音乐"
                      onClick={() => {
                        setActionPlaylistId(null);
                        setImportMenuPlaylistId(null);
                        onNativeLibraryScan();
                      }}
                    >
                      <RefreshCw aria-hidden="true" size={15} />
                    </button>
                  ) : isAutoLocal ? null : nativeAudioImportSupported ? (
                    <button
                      className="playlist-tab-action playlist-tab-add"
                      type="button"
                      aria-label={`打开${playlist.name}导入方式`}
                      aria-expanded={importMenuPlaylistId === playlist.id}
                      onClick={() => setImportMenuPlaylistId((id) => (id === playlist.id ? null : playlist.id))}
                    >
                      <Plus aria-hidden="true" size={15} />
                    </button>
                  ) : (
                    <label className="playlist-tab-action playlist-tab-add">
                      <Plus aria-hidden="true" size={15} />
                      <input
                        aria-label={`给${playlist.name}添加歌曲`}
                        type="file"
                        accept="audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.opus,.ape,.lrc"
                        multiple
                        onChange={(event) => {
                          if (event.currentTarget.files) {
                            onFilesSelected(event.currentTarget.files);
                            event.currentTarget.value = '';
                          }
                        }}
                      />
                    </label>
                  )
                ) : null}

                {isActionOpen && !isAutoLocal ? (
                  <button
                    className="playlist-tab-action playlist-tab-rename"
                    type="button"
                    aria-label={`重命名 ${playlist.name}`}
                    onClick={() => setEditing({ id: playlist.id, name: playlist.name })}
                  >
                    <Pencil aria-hidden="true" size={13} />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
        {!empty && activePlaylistId !== AUTO_LOCAL_PLAYLIST_ID && (
          <div className="library-import">
            {pickFolder && (
              <button type="button" onClick={pickFolder} title="选择文件夹" aria-label="选择文件夹">
                <FolderOpen size={18} />
              </button>
            )}
            <button className="add-active" type="button" onClick={onQuickImport}>
              <Plus size={16} />添加歌曲
            </button>
          </div>
        )}
      </div>
      {empty && !nativeAudioImportSupported && (
        <button type="button" className="empty-sleeve" onClick={onQuickImport}>
          <span className="record-jacket" aria-hidden="true" />
          <span><strong><span className="drag-copy">把音乐拖到这里</span><span className="tap-copy">点此选择音乐</span></strong>
            <small>同名的 LRC 歌词会自动匹配</small></span>
        </button>
      )}
      {editing && (
        <Overlay title="重命名歌单" close={() => setEditing(undefined)}>
          <form className="rename" onSubmit={(e) => {
            e.preventDefault();
            if (!editing.name.trim()) return;
            onRenamePlaylist(editing.id, editing.name.trim());
            setEditing(undefined);
          }}>
            <input autoFocus aria-label="歌单名称" value={editing.name} required
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            <button type="submit" className="chip primary-action" disabled={!editing.name.trim()}>保存</button>
          </form>
        </Overlay>
      )}
      {notice ? (
        <p className="playlist-switcher-notice" role="status">
          {notice}
        </p>
      ) : null}
      {importMenuPlaylist ? (
        <div className="playlist-import-menu" role="menu" aria-label={`${importMenuPlaylist.name}导入方式`}>
          <button
            type="button"
            role="menuitem"
            aria-label={`选歌曲导入${importMenuPlaylist.name}`}
            onClick={() => {
              setImportMenuPlaylistId(null);
              onNativeAudioImport();
            }}
          >
            <FileMusic aria-hidden="true" size={16} />
            选歌曲
          </button>
          {nativeFolderImportSupported ? (
            <button
              type="button"
              role="menuitem"
              aria-label={`选文件夹导入${importMenuPlaylist.name}`}
              onClick={() => {
                setImportMenuPlaylistId(null);
                onNativeFolderImport();
              }}
            >
              <FolderOpen aria-hidden="true" size={16} />
              选文件夹
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
