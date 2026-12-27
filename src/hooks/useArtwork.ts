import { useEffect, useState } from 'react';
import { readTags, type Tags } from '../lib/audioMetadata';
import type { Song } from '../types/music';
import { asset } from '../lib/publicAsset';

type Entry = { url?: string; tags?: Tags; users: Set<() => void>; running?: boolean };
const cache = new Map<File, Entry>();
let busy = 0;
function trim() {
  for (const [file, e] of cache) {
    if (cache.size <= 36) break;
    if (e.users.size || e.running) continue;
    if (e.url) URL.revokeObjectURL(e.url);
    cache.delete(file);
  }
}
async function load(file: File, e: Entry) {
  busy++;
  e.running = true;
  try {
    const { picture, ...tags } = await readTags(file);
    e.tags = tags;
    if (picture && e.users.size && typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(picture, {
        resizeWidth: 448,
        resizeHeight: 448,
        resizeQuality: 'high',
      });
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 448;
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
      bitmap.close();
      const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.87));
      if (small && cache.get(file) === e) e.url = URL.createObjectURL(small);
    } else if (picture && !e.users.size) e.tags = undefined;
    else if (picture && cache.get(file) === e) e.url = URL.createObjectURL(picture);
  } catch {
    e.tags ??= {};
  } finally {
    e.running = false;
    busy--;
    e.users.forEach((fn) => fn());
    trim();
    pump();
  }
}
function pump() {
  for (const [f, e] of cache) {
    if (busy >= 2) break;
    if (!e.running && !e.tags && e.users.size) void load(f, e);
  }
}
export const fallback = asset('/radio/turntable.webp');
export function useArtwork(song?: Song | null, update?: (file: File, tags: Tags) => void) {
  const file = song?.file;
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!file || !file.slice(0, 1).arrayBuffer) return;
    const e: Entry = cache.get(file) ?? { users: new Set() };
    cache.delete(file);
    cache.set(file, e);
    const changed = () => {
      refresh((n) => n + 1);
      if (e.tags) update?.(file, e.tags);
    };
    e.users.add(changed);
    if (e.tags) changed();
    pump();
    return () => {
      e.users.delete(changed);
      if (!e.running && !e.tags && !e.users.size) cache.delete(file);
      trim();
    };
  }, [file, update]);
  const e = file ? cache.get(file) : undefined;
  return { url: e?.url || fallback, lyrics: e?.tags?.lyrics };
}
export function clearArtwork() {
  for (const [file, e] of cache)
    if (!e.users.size) {
      if (e.url) URL.revokeObjectURL(e.url);
      cache.delete(file);
    }
}
