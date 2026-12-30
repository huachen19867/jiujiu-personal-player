import { useState } from 'react';
import { ChevronRight, Keyboard, Layers } from 'lucide-react';
import { Overlay } from './Overlay';
import { DesignOptions, type useDesign } from './PlayerDesign';
import type { useSleepTimer } from '../hooks/useSleepTimer';

export function Appearance({ glass, changeGlass, help, close, preferences, area }: {
  area: 'local' | 'radio';
  preferences: ReturnType<typeof useDesign>;
  glass: boolean;
  changeGlass: (value: boolean) => void;
  help: () => void;
  close: () => void;
}) {
  return (
    <Overlay title="设置" close={close} kind="preferences">
      <DesignOptions {...preferences} area={area} />
      <button className="preference" aria-pressed={glass} aria-label="毛玻璃质感" onClick={() => changeGlass(!glass)}>
        <Layers size={19} />
        <span>毛玻璃质感<small>{glass ? '关闭可减少耗电' : '省电模式已开启'}</small></span>
        <i className="appearance-switch" aria-hidden="true" />
      </button>
      <button className="preference" onClick={help}>
        <Keyboard size={19} /><span>键盘快捷键</span><ChevronRight size={16} />
      </button>
    </Overlay>
  );
}

export function Settings({
  sleep,
  close,
  mode,
  live,
}: {
  sleep: ReturnType<typeof useSleepTimer>;
  close: () => void;
  mode: string;
  live: boolean;
}) {
  const [minutes, setMinutes] = useState('20');
  function set(value: number) {
    sleep.set(value);
    close();
  }
  return mode === 'help' ? (
    <Overlay title="键盘快捷键" close={close}>
      {[
        'Space　播放或暂停',
        '← / →　快退或快进 5 秒',
        'Ctrl + ← / →　上一首或下一首',
        '↑ / ↓　音量调节',
        'M　静音',
        'L　沉浸播放页',
        'Q　本地音乐播放队列',
        'Ctrl + K　搜索当前页面',
        'Esc　关闭浮层',
      ].map((v) => (
        <p key={v}>{v}</p>
      ))}
    </Overlay>
  ) : (
    <Overlay title="睡眠定时" close={close}>
      <div className="line">
        {[15, 30, 45, 60].map((n) => (
          <button key={n} className="chip" onClick={() => set(n)}>
            {n} 分
          </button>
        ))}
      </div>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault();
          set(+minutes);
        }}
      >
        <input
          aria-label="自定义分钟"
          type="number"
          value={minutes}
          required
          min={1}
          max={1440}
          onChange={(e) => setMinutes(e.target.value)}
        />
        分钟<button className="chip">开始定时</button>
      </form>
      {live ? (
        <p>直播没有固定结束时间，请选择分钟数。</p>
      ) : (
        <button className="chip" onClick={() => set(-1)}>
          播完当前曲目 / 单集后停止
        </button>
      )}
      <button className="chip" onClick={() => set(0)}>
        取消定时
      </button>
    </Overlay>
  );
}
