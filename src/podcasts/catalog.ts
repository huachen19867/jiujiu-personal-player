export type Show = { id: number; name: string; author: string; image: string };
export type Episode = {
  id: number;
  title: string;
  date: string;
  seconds: number;
  audio: string;
  description?: string;
};
export type Selection = { show: Show; episode: Episode };

export const showUrl = (id: number, episode?: number) =>
  'https://podcasts.apple.com/cn/podcast/id' + id + (episode ? '?i=' + episode : '');

export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('hanane.podcasts.' + key) || 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem('hanane.podcasts.' + key, JSON.stringify(value));
  } catch {
    /* Allow listening even if browser storage is disabled. */
  }
}

interface Entry {
  collectionId: number;
  collectionName: string;
  artistName?: string;
  artworkUrl100?: string;
  trackId: number;
  trackName: string;
  kind: string;
  releaseDate?: string;
  trackTimeMillis?: number;
  episodeUrl?: string;
  description?: string;
  shortDescription?: string;
}

// Apple supports a callback for local HTML without an HTTP origin. Run it
// in a sandbox that cannot access the player, local files or browser storage.
function fileDirectory(query: string, signal: AbortSignal): Promise<Entry[]> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.setAttribute('sandbox', 'allow-scripts');
    const url = new URL('https://itunes.apple.com/' + query);
    url.searchParams.set('callback', 'receiveCatalog');
    function cleanup() {
      window.removeEventListener('message', receive);
      signal.removeEventListener('abort', fail);
      frame.remove();
    }
    function fail() {
      cleanup();
      reject(Error('目录不可用'));
    }
    function receive(event: MessageEvent) {
      if (event.source !== frame.contentWindow || event.origin !== 'null') return;
      if (!Array.isArray(event.data)) return fail();
      cleanup();
      resolve(event.data);
    }
    if (signal.aborted) return fail();
    signal.addEventListener('abort', fail, { once: true });
    window.addEventListener('message', receive);
    frame.srcdoc =
      '<script>function receiveCatalog(data){parent.postMessage(data.results, "*")}</script>' +
      '<script src="' +
      url.href.replaceAll('&', '&amp;') +
      '" onerror="parent.postMessage(null, &quot;*&quot;)"></script>';
    document.body.append(frame);
  });
}

async function directory(query: string, signal: AbortSignal): Promise<Entry[]> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel, { once: true });
  const timer = window.setTimeout(cancel, 12000);
  try {
    if (location.protocol === 'file:') return await fileDirectory(query, controller.signal);
    const response = await fetch('https://itunes.apple.com/' + query, { signal: controller.signal });
    if (!response.ok) throw Error('目录不可用');
    const data = await response.json();
    if (!Array.isArray(data.results)) throw Error('目录格式错误');
    return data.results;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

export async function findShows(term: string, signal: AbortSignal): Promise<Show[]> {
  const rows = await directory(
    'search?term=' + encodeURIComponent(term) + '&country=cn&media=podcast&entity=podcast&limit=15',
    signal,
  );
  return rows
    .filter((s) => s.kind === 'podcast' && Number.isSafeInteger(s.collectionId) && s.collectionName)
    .map((s) => ({
      id: s.collectionId,
      name: s.collectionName,
      author: s.artistName || '',
      image: s.artworkUrl100?.startsWith('https://') ? s.artworkUrl100 : '',
    }));
}

export async function episodes(id: number, signal: AbortSignal, limit = 100): Promise<Episode[]> {
  const rows = await directory('lookup?id=' + id + '&country=cn&entity=podcastEpisode&limit=' + limit, signal);
  return rows
    .filter((e) => e.kind === 'podcast-episode' && Number.isSafeInteger(e.trackId) && e.trackName)
    .map((e) => ({
      id: e.trackId,
      title: e.trackName,
      seconds: Math.floor((e.trackTimeMillis || 0) / 1000),
      description: (e.description || e.shortDescription || '').slice(0, 4000),
      date: e.releaseDate || '',
      audio: e.episodeUrl?.startsWith('https://') ? e.episodeUrl : '',
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function latestEpisodes(ids: number[], signal: AbortSignal) {
  const latest: Record<number, number> = {};
  for (let i = 0; i < ids.length && !signal.aborted; i += 25) {
    const rows = await directory(
      'lookup?id=' + ids.slice(i, i + 25).join(',') + '&country=cn&entity=podcastEpisode&limit=1',
      signal,
    );
    for (const e of rows) if (e.kind === 'podcast-episode') latest[e.collectionId] = e.trackId;
  }
  return latest;
}
