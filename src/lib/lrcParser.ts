export function parseLrc(text: string) {
  const offset = Number(text.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] ?? 0) / 1000;
  const lines: { time: number; text: string }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const tags = /\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g;
    const words = line.replace(tags, '').trim();
    if (!words) continue;
    for (const [, m, s, ms] of line.matchAll(tags)) {
      lines.push({ time: Math.max(0, +m * 60 + +s + Number('0.' + (ms || 0)) - offset), text: words });
      if (lines.length >= 5000) break;
    }
    if (lines.length >= 5000) break;
  }
  return lines.sort((a, b) => a.time - b.time);
}
export const lyricKey = (name: string) =>
  name
    .replace(/\.lrc$/i, '')
    .normalize()
    .trim()
    .toLowerCase();
export async function readLyrics(file: File) {
  const bytes = await file.slice(0, 512 * 1024).arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('gb18030').decode(bytes);
  }
}
