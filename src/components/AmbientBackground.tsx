import { useEffect } from 'react';
import type { Station } from '../radio/types';
import { asset } from '../lib/publicAsset';
import { fallback } from '../hooks/useArtwork';
export function stationImage(s: Station) {
  return asset(
    '/radio/' + (s.tile < 16 ? 'stations.webp' : s.tile >= 20 && s.tile < 24 ? 'study.webp' : s.id + '.svg'),
  );
}
export function AmbientBackground({ url, station, glass }: { url: string; station?: Station; glass: boolean }) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.glass = glass ? 'on' : 'off';
    try {
      localStorage.setItem('jiujiu.glass', root.dataset.glass);
    } catch {}
    const reset = () => [1, 2, 3].forEach((i) => root.style.removeProperty('--orb-' + i));
    if (!glass || url === fallback) {
      reset();
      return;
    }
    const image = new Image();
    if (/^https:/.test(url)) image.crossOrigin = 'anonymous';
    image.onerror = reset;
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 16;
        const ctx = canvas.getContext('2d')!;
        const tile = station?.tile ?? -1;
        const n = tile < 0 ? 1 : tile < 16 ? 4 : tile >= 20 && tile < 24 ? 2 : 1;
        const w = image.width / n,
          h = image.height / n;
        ctx.drawImage(image, (tile % n) * w, (Math.floor(tile / n) % n) * h, w, h, 0, 0, 16, 16);
        const pixels = ctx.getImageData(0, 0, 16, 16).data;
        const bins = new Map<string, number>();
        for (let i = 0; i < pixels.length; i += 4) {
          const c = [pixels[i], pixels[i + 1], pixels[i + 2]];
          if (pixels[i + 3] < 120 || Math.max(...c) - Math.min(...c) < 22) continue;
          const key = c.map((x) => Math.floor(x / 48) * 42 + 32).join(',');
          bins.set(key, (bins.get(key) || 0) + 1);
        }
        const colors = [...bins].sort((a, b) => b[1] - a[1]);
        reset();
        colors
          .slice(0, 3)
          .forEach(([color], i) =>
            root.style.setProperty('--orb-' + (i + 1), 'rgba(' + color + ',' + [0.42, 0.32, 0.27][i] + ')'),
          );
      } catch {
        reset();
      }
    };
    image.src = url;
    return () => {
      image.onload = image.onerror = null;
    };
  }, [url, station, glass]);
  return glass ? (
    <div className="ambient-canvas" aria-hidden="true">
      <i className="orb o1" />
      <i className="orb o2" />
      <i className="orb o3" />
      <div className="grain" />
    </div>
  ) : null;
}
