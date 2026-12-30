import { useEffect, useRef, useState, type HTMLAttributes } from 'react';
import type { RadioGroup, RadioPlayer, Station } from '../radio/types';
import { Overlay } from './Overlay';
import { coverStyle } from './PlayerDesign';

function pressTarget(target: EventTarget) {
  return target instanceof Element ? target.closest<HTMLButtonElement>('button[data-station],button[data-group]') : null;
}

export function useRadioPress(radio: RadioPlayer, editGroup: (group: RadioGroup) => void) {
  const [selected, select] = useState<Station>();
  const hold = useRef<{pointer: number; x: number; y: number; timer: number} | null>(null);
  const suppress = useRef<HTMLButtonElement | null>(null);

  function cancel() {
    window.clearTimeout(hold.current?.timer);
    hold.current = null;
  }

  useEffect(() => {
    window.addEventListener('blur', cancel);
    window.addEventListener('scroll', cancel, true);
    return () => {
      cancel();
      window.removeEventListener('blur', cancel);
      window.removeEventListener('scroll', cancel, true);
    };
  }, []);

  function ask(button: HTMLButtonElement) {
    cancel();
    suppress.current = button;
    const group = radio.groups.find(g => g.id === button.dataset.group);
    if (group) return editGroup(group);
    select(radio.stations.find(s => s.id === button.dataset.station));
  }

  // Only station and group labels handle long press. Adjacent buttons remain independent.
  const events: HTMLAttributes<HTMLDivElement> = {
    onPointerDown(e) {
      cancel();
      suppress.current = null;
      const button = pressTarget(e.target);
      if (!button || e.button !== 0 || e.isPrimary === false) return;
      button.setPointerCapture?.(e.pointerId);
      hold.current = {
        pointer: e.pointerId, x: e.clientX, y: e.clientY,
        timer: window.setTimeout(() => ask(button), 550),
      };
    },
    onPointerMove(e) {
      const start = hold.current;
      if (start && start.pointer === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) {
        suppress.current = pressTarget(e.target);
        cancel();
      }
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
    onContextMenu(e) {
      const button = pressTarget(e.target);
      if (!button) return;
      e.preventDefault();
      if (button !== suppress.current) ask(button);
    },
    onKeyDown(e) {
      const button = pressTarget(e.target);
      if (button && e.key === (button.dataset.group ? 'F2' : 'Delete') && !e.repeat) {
        e.preventDefault();
        ask(button);
      }
    },
    onClickCapture(e) {
      // Touch browsers can retarget the release click to the newly opened
      // dialog, including its confirm button. Only a fresh press may act on it.
      if (suppress.current && e.detail !== 0) {
        e.preventDefault();
        e.stopPropagation();
        suppress.current = null;
      }
    },
  };

  const close = () => select(undefined);
  const last = radio.stations.length === 1;
  const dialog = selected && (
    <Overlay title="删除电台" kind="remove-station" close={close}>
      <div className="station-summary">
        <span className="station-cover" aria-hidden="true" style={coverStyle(selected)} />
        <strong>{selected.name}</strong>
      </div>
      {last ? <p>请先添加或恢复一个电台，再删除最后一个电台。</p> : (
        <p>{radio.current === selected && radio.active && '当前播放会停止。'}
          从列表、分组、喜欢和最近收听中移除，保留已收藏的曲目。可在「分组」中恢复电台。
        </p>
      )}
      <div className="edit-actions">
        <button onClick={close}>取消</button>
        {!last && <button className="confirm-remove" onClick={() => {
          radio.removeStation(selected.id);
          close();
        }}>确认删除</button>}
      </div>
    </Overlay>
  );
  return { events, dialog };
}
