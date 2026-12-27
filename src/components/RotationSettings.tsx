import { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { formatDuration } from '../lib/format';
import type { RadioMode, RadioPlayer } from '../radio/types';
import { defaultRotationSeconds, timed, validInterval } from '../radio/useRadio';

const modes = {
  manual: '手动切台',
  shuffle: '随机播放',
  rotate: '顺序轮换',
  day: '跟随时段',
} as const;

function durationLabel(seconds: number) {
  if (seconds < 60) return seconds + ' 秒';
  if (seconds % 60 === 0) return seconds / 60 + ' 分钟';
  return formatDuration(seconds);
}

export function modeLabel(mode: RadioMode, seconds: number) {
  return timed(mode) ? durationLabel(seconds) + (seconds % 60 && seconds > 60 ? ' ' : '') + modes[mode] : modes[mode];
}

export function RotationSettings({ radio, close }: { radio: RadioPlayer; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState(radio.mode);
  const [minutes, setMinutes] = useState(String(Math.floor(radio.rotationSeconds / 60)));
  const [seconds, setSeconds] = useState(String(radio.rotationSeconds % 60));
  const total = Number(minutes) * 60 + Number(seconds);
  const valid = /^\d*$/.test(minutes) && /^\d*$/.test(seconds) && validInterval(total);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  function preset(value: number) {
    setMinutes(String(Math.floor(value / 60)));
    setSeconds(String(value % 60));
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="rotation-heading"
      className="rotation-dialog"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (timed(mode) && !valid) return;
          radio.setMode(mode, timed(mode) ? total : radio.rotationSeconds);
          close();
        }}
      >
        <div className="dialog-heading">
          <h2 id="rotation-heading">切台设置</h2>
          <button type="button" aria-label="取消" onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="mode-options" role="group" aria-label="切台模式">
          {(Object.keys(modes) as RadioMode[]).map((id) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>
              {modes[id]}
              {mode === id && <Check size={17} />}
            </button>
          ))}
        </div>
        {timed(mode) ? (
          <>
            <div className="duration-row">
              <span>切台间隔</span>
              <label>
                <input
                  aria-label="切台分钟"
                  inputMode="numeric"
                  value={minutes}
                  placeholder="0"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setMinutes(e.target.value)}
                />
                分
              </label>
              <label>
                <input
                  aria-label="切台秒数"
                  inputMode="numeric"
                  value={seconds}
                  placeholder="0"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setSeconds(e.target.value)}
                />
                秒
              </label>
            </div>
            <div className="duration-presets">
              {[30, 300, defaultRotationSeconds, 1800].map((value) => (
                <button type="button" key={value} aria-pressed={valid && value === total} onClick={() => preset(value)}>
                  {durationLabel(value)}
                  {value === defaultRotationSeconds ? ' · 默认' : ''}
                </button>
              ))}
            </div>
            <p role="status">
              {!valid
                ? '请输入整数，间隔至少为 1 秒。'
                : radio.active
                  ? '修改间隔后，从当前电台重新计时。'
                  : '电台开始播放后计时。'}
            </p>
          </>
        ) : (
          <p>
            {mode === 'manual' ? '手动选择电台。随机播放和顺序轮换可自定义间隔。' : '按一天中的不同时段自动选择电台。'}
          </p>
        )}
        <button className="primary-action" disabled={timed(mode) && !valid} type="submit">
          保存
        </button>
      </form>
    </dialog>
  );
}
