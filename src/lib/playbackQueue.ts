import type { PlaybackMode } from '../types/music';

type RandomSource = () => number;

export function getNextIndex(
  currentIndex: number,
  queueLength: number,
  mode: PlaybackMode,
  random: RandomSource = Math.random,
) {
  return getIndexByDirection(currentIndex, queueLength, mode, 1, random);
}

export function getPreviousIndex(
  currentIndex: number,
  queueLength: number,
  mode: PlaybackMode,
  random: RandomSource = Math.random,
) {
  return getIndexByDirection(currentIndex, queueLength, mode, -1, random);
}

function getIndexByDirection(
  currentIndex: number,
  queueLength: number,
  mode: PlaybackMode,
  direction: 1 | -1,
  random: RandomSource,
): number | null {
  if (queueLength <= 0) {
    return null;
  }

  const normalizedIndex = clampIndex(currentIndex, queueLength);

  if (mode === 'repeat-one' || queueLength === 1) {
    return normalizedIndex;
  }

  if (mode === 'shuffle') {
    return getShuffleIndex(normalizedIndex, queueLength, random);
  }

  const nextIndex = normalizedIndex + direction;
  if (mode === 'repeat-all') {
    return (nextIndex + queueLength) % queueLength;
  }

  return nextIndex >= 0 && nextIndex < queueLength ? nextIndex : null;
}

function getShuffleIndex(currentIndex: number, queueLength: number, random: RandomSource) {
  const candidates = Array.from({ length: queueLength }, (_, index) => index).filter(
    (index) => index !== currentIndex,
  );
  const selectedIndex = Math.min(Math.floor(random() * candidates.length), candidates.length - 1);
  return candidates[selectedIndex];
}

function clampIndex(index: number, queueLength: number) {
  if (index < 0) {
    return 0;
  }
  if (index >= queueLength) {
    return queueLength - 1;
  }
  return index;
}

export function insertNext(ids: string[], id: string) {
  return [id, ...ids.filter((v) => v !== id)];
}
export function arrangeQueue<T extends { song: { id: string } }>(
  base: T[],
  all: T[],
  current: string | undefined,
  upNext: string[],
  order: string[] | null,
  removed: string[],
) {
  const map = new Map(all.map((e) => [e.song.id, e]));
  const excluded = new Set([...removed, ...upNext]);
  const priority = upNext.flatMap((id) => map.get(id) ?? []);
  const normal = base.filter((e) => !excluded.has(e.song.id));
  const at = normal.findIndex((e) => e.song.id === current) + 1;
  const list = [...normal.slice(0, at), ...priority, ...normal.slice(at)];
  if (!order) return list;
  const ordered = new Set(order);
  return [...order.flatMap((id) => map.get(id) ?? []), ...list.filter((e) => !ordered.has(e.song.id))];
}
