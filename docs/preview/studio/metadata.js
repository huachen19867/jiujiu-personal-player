// Generated from src/lib/audioMetadata.ts by node scripts/build-studio-metadata.mjs
const studioTags = (exports => {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readTags = readTags;
const limit = 6 * 1024 * 1024;
const decode = (b, enc = 'utf-8') => new TextDecoder(enc).decode(b.subarray(0, 524288)).replace(/\0+$/g, '').trim();
const uint = (b, i, little = false) => new DataView(b.buffer, b.byteOffset, b.length).getUint32(i, little);
const sync = (b, i) => b[i] * 2097152 + b[i + 1] * 16384 + b[i + 2] * 128 + b[i + 3];
function picture(tags, b) {
    const mime = b[0] === 255 && b[1] === 216
        ? 'image/jpeg'
        : b[0] === 137 && b[1] === 80
            ? 'image/png'
            : decode(b.subarray(8, 12)) === 'WEBP'
                ? 'image/webp'
                : '';
    if (mime && !tags.picture && b.length <= limit)
        tags.picture = new Blob([b.slice()], { type: mime });
}
function id3(b, t) {
    const v4 = b[3] === 4;
    let i = 10;
    if (b[5] & 64)
        i += v4 ? sync(b, i) : uint(b, i) + 4;
    for (let n = 0; n < 1024 && i + 10 <= b.length; n++) {
        const key = decode(b.subarray(i, i + 4)), size = v4 ? sync(b, i + 4) : uint(b, i + 4);
        if (!size || i + 10 + size > b.length)
            break;
        const frame = b.subarray(i + 10, i + 10 + size);
        i += size + 10;
        const encoding = ['iso-8859-1', frame[1] === 254 ? 'utf-16be' : 'utf-16le', 'utf-16be', 'utf-8'][frame[0]];
        const width = frame[0] === 1 || frame[0] === 2 ? 2 : 1;
        function after(pos) {
            for (; pos < frame.length; pos += width)
                if (!frame[pos] && (width === 1 || !frame[pos + 1]))
                    return pos + width;
            return frame.length;
        }
        if (key === 'APIC') {
            const mimeEnd = frame.indexOf(0, 1);
            if (mimeEnd > 0)
                picture(t, frame.subarray(after(mimeEnd + 2)));
        }
        else if (key === 'USLT')
            t.lyrics = decode(frame.subarray(after(4)), encoding);
        else if (key === 'TPE1')
            t.artist = decode(frame.subarray(1), encoding);
        else if (key === 'TALB')
            t.album = decode(frame.subarray(1), encoding);
        else if (key === 'TLEN')
            t.duration = Number(decode(frame.subarray(1), encoding)) / 1000 || undefined;
    }
}
function flacBlock(type, b, t) {
    if (type === 6) {
        let p = 8 + uint(b, 4);
        p += 4 + uint(b, p) + 16;
        picture(t, b.subarray(p + 4, p + 4 + uint(b, p)));
    }
    else if (type === 4) {
        let p = 4 + uint(b, 0, true);
        const count = uint(b, p, true);
        p += 4;
        for (let j = 0; j < Math.min(count, 4096); j++) {
            const length = uint(b, p, true);
            p += 4;
            const field = decode(b.subarray(p, p + length));
            p += length;
            const key = field.split('=', 1)[0].toUpperCase(), value = field.slice(key.length + 1);
            if (key === 'ARTIST')
                t.artist = value;
            if (key === 'ALBUM')
                t.album = value;
            if (key === 'LYRICS' || key === 'UNSYNCEDLYRICS')
                t.lyrics = value;
        }
    }
    else if (type === 0) {
        const rate = uint(b, 10) >>> 12;
        if (rate)
            t.duration = ((b[13] & 15) * 4294967296 + uint(b, 14)) / rate;
    }
}
async function readTags(file, indexOnly = false) {
    const tags = {};
    let budget = limit + 65536;
    async function read(p, n) {
        if (n < 0 || p < 0 || p + n > file.size || (budget -= n) < 0)
            throw Error('Invalid tag bounds');
        return new Uint8Array(await file.slice(p, p + n).arrayBuffer());
    }
    try {
        const head = await read(0, 12);
        const magic = decode(head.subarray(0, 4));
        if (magic.startsWith('ID3')) {
            const end = Math.min(file.size, 10 + sync(head, 6));
            if (!indexOnly && end <= limit)
                id3(await read(0, end), tags);
            else {
                // Only seek to artist, album and duration while building a group view.
                let pos = 10;
                const v4 = head[3] === 4;
                for (let n = 0; n < 256 && pos + 10 <= end; n++) {
                    const frame = await read(pos, 10), key = decode(frame.subarray(0, 4));
                    const len = v4 ? sync(frame, 4) : uint(frame, 4);
                    if (!len || pos + 10 + len > end)
                        break;
                    if (['TPE1', 'TALB', 'TLEN'].includes(key) && len < 4096) {
                        const block = new Uint8Array(20 + len);
                        block[3] = head[3];
                        block.set(await read(pos, len + 10), 10);
                        id3(block, tags);
                    }
                    pos += 10 + len;
                }
            }
        }
        else if (magic === 'RIFF' && decode(head.subarray(8)) === 'WAVE' && file.size >= 44) {
            const header = await read(0, 44);
            if (decode(header.subarray(36, 40)) === 'data' && uint(header, 28, true))
                tags.duration = uint(header, 40, true) / uint(header, 28, true);
        }
        else if (magic === 'fLaC') {
            let p = 4;
            for (let n = 0; n < 128; n++) {
                const h = await read(p, 4), len = uint(h, 0) & 0xffffff, type = h[0] & 127;
                if ((!indexOnly || type !== 6) && [0, 4, 6].includes(type) && len <= limit)
                    flacBlock(type, await read(p + 4, len), tags);
                p += 4 + len;
                if (h[0] & 128)
                    break;
            }
        }
        else if (decode(head.subarray(4, 8)) === 'ftyp') {
            let remaining = 512;
            async function boxes(p, end, depth) {
                while (depth < 7 && p + 8 <= end && remaining-- > 0) {
                    const h = await read(p, 8), name = decode(h.subarray(4), 'latin1');
                    let size = uint(h, 0), start = p + 8;
                    if (size === 1) {
                        size = Number(new DataView((await read(start, 8)).buffer).getBigUint64(0));
                        start += 8;
                    }
                    if (size < start - p || p + size > end)
                        break;
                    if (['moov', 'udta', 'meta', 'ilst'].includes(name))
                        await boxes(start + (name === 'meta' ? 4 : 0), p + size, depth + 1);
                    else if (name === 'mvhd' && size >= 40) {
                        const b = await read(start, 32), scale = uint(b, b[0] ? 20 : 12);
                        if (scale)
                            tags.duration = (b[0] ? Number(new DataView(b.buffer).getBigUint64(24)) : uint(b, 16)) / scale;
                    }
                    else if (indexOnly && (name === 'covr' || name === '©lyr')) {
                        p += size;
                        continue;
                    }
                    else if (['covr', '©ART', 'aART', '©alb', '©lyr'].includes(name) &&
                        size <= limit &&
                        start + 16 <= p + size) {
                        const data = await read(start + 16, p + size - start - 16);
                        if (name === 'covr')
                            picture(tags, data);
                        else if (name === '©lyr')
                            tags.lyrics = decode(data);
                        else if (name === '©alb')
                            tags.album = decode(data);
                        else
                            tags.artist = decode(data);
                    }
                    p += size;
                }
            }
            await boxes(0, file.size, 0);
        }
    }
    catch {
        /* Corrupt or oversized metadata never blocks playback. */
    }
    if (tags.artist)
        tags.artist = tags.artist.slice(0, 200);
    if (tags.album)
        tags.album = tags.album.slice(0, 200);
    return tags;
}
return exports.readTags
})({})
