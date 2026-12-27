import { useState } from 'react';
import { ArrowUp, ArrowDown, X } from 'lucide-react';
import type { useMusicPlayer } from '../hooks/useMusicPlayer';
import { Overlay } from './Overlay';
export type Local = ReturnType<typeof useMusicPlayer>;
export function QueueDrawer({ player: p, close }: { player: Local; close: () => void }) {
  const { queue, currentSong, upNextIds } = p;
  const index = queue.findIndex((e) => e.song.id === currentSong?.id);
  const [scroll, setScroll] = useState(Math.max(0, index * 60 - 60));
  const start = Math.max(0, Math.min(queue.length - 26, Math.floor(scroll / 60) - 5));
  function move(i: number, by: number) {
    const ids = queue.map((e) => e.song.id);
    const [id] = ids.splice(i, 1);
    if (by) ids.splice(i + by, 0, id);
    p.revise(ids);
  }
  return (
    <Overlay title="接下来播放" close={close} kind="drawer">
      <div className="line">
        <small>本地音乐 · {queue.length} 首</small>
        <button disabled={!upNextIds.length} onClick={p.clearPriority}>
          清空插队
        </button>
        <button onClick={p.resetQueue}>恢复顺序</button>
      </div>
      <div
        className="queue-list"
        ref={(el) => {
          if (el && el.scrollTop !== scroll) el.scrollTop = scroll;
        }}
        onScroll={(e) => setScroll(e.currentTarget.scrollTop)}
      >
        <div style={{ paddingTop: start * 60, paddingBottom: Math.max(0, queue.length - start - 26) * 60 }}>
          {queue.slice(start, start + 26).map(({ song, playlistId }, offset) => {
            const i = start + offset;
            return (
              <div className={'queue-row ' + (i === index ? 'selected' : '')} key={song.id}>
                <button onClick={() => p.playSongInPlaylist(playlistId, song.id)}>
                  {i === index ? '当前 · ' : upNextIds.includes(song.id) ? '插播 · ' : ''}
                  {song.name}
                </button>
                <button disabled={!i} aria-label={'上移 ' + song.name} onClick={() => move(i, -1)}>
                  <ArrowUp />
                </button>
                <button
                  disabled={i === queue.length - 1}
                  aria-label={'下移 ' + song.name}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown />
                </button>
                <button disabled={i === index} aria-label={'移出队列 ' + song.name} onClick={() => move(i, 0)}>
                  <X />
                </button>
              </div>
            );
          })}
          {!queue.length && <p>导入本地音乐后，这里会显示播放顺序。</p>}
        </div>
      </div>
    </Overlay>
  );
}
