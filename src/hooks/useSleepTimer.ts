import { useEffect, useRef, useState } from 'react';
export function minutesLeft(end: number, now = Date.now()) {
  return Math.max(0, Math.ceil((end - now) / 60000));
}
export function useSleepTimer(stop: () => void) {
  const [end, setEnd] = useState(0),
    [minutes, setMinutes] = useState(0);
  const [after, setAfter] = useState(false);
  const stopRef = useRef(stop);
  stopRef.current = stop;
  function set(value: number) {
    setAfter(value === -1);
    setEnd(value > 0 ? Date.now() + value * 60000 : 0);
    setMinutes(Math.max(0, value));
  }
  useEffect(() => {
    if (!end) return;
    let fired = false;
    function tick() {
      const left = minutesLeft(end);
      setMinutes(left);
      if (!left && !fired) {
        fired = true;
        set(0);
        stopRef.current();
      }
    }
    const id = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [end]);
  return { set, minutes, after, label: after ? '播完停止' : minutes ? minutes + ' 分钟' : '睡眠定时' };
}
