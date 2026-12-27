import type { Station } from './types';

// Metadata failures never interrupt playback. All listeners belong to one attempt.
export function watchSong(station: Station, emit: (title: string) => void, signal: AbortSignal, relayed = false) {
  if (station.hls || station.noTitles) return;
  const show = (title?: string, artist?: string) => {
    if (!signal.aborted && typeof title === 'string' && title.trim()) {
      emit([title.trim(), artist].filter(Boolean).join(' · '));
    }
  };

  if (station.zeno && typeof EventSource !== 'undefined') {
    const feed = new EventSource('https://api.zeno.fm/mounts/metadata/subscribe/' + station.zeno);
    feed.onmessage = (event) => {
      try {
        show(JSON.parse(event.data).streamTitle);
      } catch {
        /* Keep listening. */
      }
    };
    signal.addEventListener('abort', () => feed.close(), { once: true });
    return;
  }

  let timer: number | undefined;
  let socket: WebSocket | undefined;
  let heartbeat: number | undefined;
  let request: AbortController | undefined;
  signal.addEventListener(
    'abort',
    () => {
      window.clearTimeout(timer);
      window.clearInterval(heartbeat);
      socket?.close();
      request?.abort();
    },
    { once: true },
  );

  function listenMoe() {
    if (signal.aborted) return;
    const ws = (socket = new WebSocket('wss://listen.moe/gateway_v2'));
    ws.onmessage = (event) => {
      if (signal.aborted) return;
      try {
        const message = JSON.parse(event.data);
        if (message.op === 0) {
          window.clearInterval(heartbeat);
          heartbeat = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) ws.send('{"op":9}');
          }, message.d?.heartbeat || 45000);
        }
        const song = message.d?.song;
        if (message.op === 1 && song) show(song.title, song.artists?.map((a: { name: string }) => a.name).join(' / '));
      } catch {
        /* Ignore malformed gateway messages. */
      }
    };
    ws.onclose = () => {
      window.clearInterval(heartbeat);
      if (!signal.aborted) timer = window.setTimeout(listenMoe, 15000);
    };
  }

  async function poll() {
    if (signal.aborted) return;
    const controller = (request = new AbortController());
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    async function json(url: string) {
      const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      if (!response.ok) throw Error(String(response.status));
      return response.json();
    }
    try {
      if (station.id === 'kexp') {
        const data = await json('https://api.kexp.org/v2/plays/?limit=1');
        const play = data.results?.[0];
        show(play?.song, play?.artist);
      } else if (station.id === 'soundtrack') {
        const item = await json('https://api.laut.fm/station/soundtrack/current_song');
        if (item.type === 'song') show(item.title, item.artist?.name);
      } else if (station.soma) {
        const data = await json('https://somafm.com/songs/' + station.soma + '.json');
        const song = data.songs?.[0];
        show(song?.title, song?.artist);
      } else if (station.fip) {
        const data = await json('https://api.radiofrance.fr/livemeta/pull/' + station.fip);
        const now = Date.now() / 1000;
        type Step = {
          embedType: string;
          start: number;
          end: number;
          title?: string;
          highlightedArtists?: string[];
          authors?: string;
        };
        const song = Object.values<Step>(data.steps || {}).find(
          (x) => x.embedType === 'song' && x.start <= now && now < x.end,
        );
        show(song?.title, song?.highlightedArtists?.join(' / ') || song?.authors);
      } else if (relayed) {
        const data = await json('/title/' + station.id);
        show(data.title);
      } else if (station.interval) {
        show(await icyTitle(station.url, station.interval, controller.signal));
      } else return;
    } catch (error) {
      // A CORS denial while reading ICY headers persists for this station.
      if (station.interval && error instanceof TypeError) return;
    } finally {
      window.clearTimeout(timeout);
    }
    if (!signal.aborted) timer = window.setTimeout(poll, 21000);
  }

  if (station.id === 'jpop') listenMoe();
  else void poll();
}

async function icyTitle(url: string, fallbackOffset: number, signal: AbortSignal) {
  const response = await fetch(url, { signal, headers: { 'Icy-MetaData': '1' }, cache: 'no-store' });
  const reader = response.body?.getReader();
  if (!reader) return;
  try {
    const offset = Number(response.headers.get('icy-metaint')) || fallbackOffset;
    if (!response.ok || !Number.isInteger(offset) || offset < 1 || offset > 131072) return;
    // One ICY size byte followed by at most 255 blocks of 16 bytes.
    const bytes = new Uint8Array(offset + 4081);
    let n = 0;
    while (n <= offset || n < offset + 1 + bytes[offset] * 16) {
      const { value, done } = await reader.read();
      if (done) return;
      const chunk = value.subarray(0, bytes.length - n);
      bytes.set(chunk, n);
      n += chunk.length;
    }
    const meta = new TextDecoder().decode(bytes.subarray(offset + 1, offset + 1 + bytes[offset] * 16));
    return meta.match(/^StreamTitle='(.*?)';/)?.[1];
  } finally {
    await reader.cancel();
  }
}
