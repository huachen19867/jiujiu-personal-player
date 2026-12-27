import { useLayoutEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

const themeKey = 'jiujiu.appearance';

export function ThemeSwitch() {
  const [day, setDay] = useState(() => {
    try {
      return localStorage.getItem(themeKey) !== 'night';
    } catch {
      return true;
    }
  });

  useLayoutEffect(() => {
    const theme = day ? 'day' : 'night';
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', day ? '#fff8ef' : '#181b25');
    try {
      localStorage.setItem(themeKey, theme);
    } catch {
      /* Session-only theme. */
    }
    if (Capacitor.isNativePlatform()) {
      void SystemBars.setStyle({ style: day ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {});
    }
  }, [day]);

  const label = day ? '切换到夜间模式' : '切换到日间模式';
  return (
    <button className="theme-switch" aria-label={label} title={label} onClick={() => setDay(!day)}>
      {day ? <Moon size={19} /> : <Sun size={20} />}
    </button>
  );
}
