// Reads the outlines of a TrueType font of the computer, for the pictures of look.mjs only: nothing of it goes to the site.
import { readFileSync } from 'node:fs';

export function readFont(path) {
  const data = readFileSync(path);
  const tables = new Map(Array.from({ length: data.readUInt16BE(4) }, (_, i) => {
    const at = 12 + i * 16;
    return [data.toString('latin1', at, at + 4), data.readUInt32BE(at + 8)];
  }));
  const [head, loca, glyf, hmtx] = ['head', 'loca', 'glyf', 'hmtx'].map((tag) => tables.get(tag));
  const em = data.readUInt16BE(head + 18);
  const long = data.readInt16BE(head + 50) === 1;
  const wide = data.readUInt16BE(tables.get('hhea') + 34);
  const cmap = tables.get('cmap');
  let map = 0;
  for (let i = 0; i < data.readUInt16BE(cmap + 2); i++) {
    const at = cmap + data.readUInt32BE(cmap + 4 + i * 8 + 4);
    if (data.readUInt16BE(at) === 4) map = at;
  }
  const glyphOf = (code) => {
    const count = data.readUInt16BE(map + 6) / 2;
    const ends = map + 14, starts = ends + 2 * count + 2, deltas = starts + 2 * count, ranges = deltas + 2 * count;
    for (let i = 0; i < count; i++) {
      if (code > data.readUInt16BE(ends + 2 * i)) continue;
      const start = data.readUInt16BE(starts + 2 * i);
      if (code < start) return 0;
      const range = data.readUInt16BE(ranges + 2 * i), delta = data.readUInt16BE(deltas + 2 * i);
      if (range === 0) return (code + delta) & 0xffff;
      const glyph = data.readUInt16BE(ranges + 2 * i + range + 2 * (code - start));
      return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
    }
    return 0;
  };
  const offset = (g) => (long ? data.readUInt32BE(loca + 4 * g) : data.readUInt16BE(loca + 2 * g) * 2);
  const contoursOf = (g) => {
    if (offset(g) === offset(g + 1)) return [];
    let at = glyf + offset(g);
    const count = data.readInt16BE(at);
    at += 10;
    if (count < 0) {
      const all = [];
      for (let more = 0x20; more & 0x20;) {
        more = data.readUInt16BE(at);
        const part = data.readUInt16BE(at + 2);
        const [dx, dy] = more & 1 ? [data.readInt16BE(at + 4), data.readInt16BE(at + 6)] : [data.readInt8(at + 4), data.readInt8(at + 5)];
        at += (more & 1 ? 8 : 6) + (more & 8 ? 2 : more & 0x40 ? 4 : more & 0x80 ? 8 : 0);
        all.push(...contoursOf(part).map((points) => points.map(([x, y, on]) => [x + dx, y + dy, on])));
      }
      return all;
    }
    const ends = Array.from({ length: count }, (_, i) => data.readUInt16BE(at + 2 * i));
    at += 2 * count;
    at += 2 + data.readUInt16BE(at);
    const total = ends[count - 1] + 1;
    const flags = [];
    while (flags.length < total) {
      const flag = data[at++];
      flags.push(flag);
      if (flag & 8) for (let n = data[at++]; n > 0; n--) flags.push(flag);
    }
    const read = (short, same) => {
      let value = 0;
      return flags.map((flag) => {
        if (flag & short) value += flag & same ? data[at++] : -data[at++];
        else if (!(flag & same)) { value += data.readInt16BE(at); at += 2; }
        return value;
      });
    };
    const xs = read(2, 16), ys = read(4, 32);
    return ends.map((end, i) => {
      const from = i ? ends[i - 1] + 1 : 0;
      return Array.from({ length: end - from + 1 }, (_, k) => [xs[from + k], ys[from + k], (flags[from + k] & 1) === 1]);
    });
  };
  const flat = (points) => {
    const all = points.flatMap((p, i) => {
      const next = points[(i + 1) % points.length];
      return p[2] || next[2] ? [p] : [p, [(p[0] + next[0]) / 2, (p[1] + next[1]) / 2, true]];
    });
    while (!all[0][2]) all.push(all.shift());
    const out = [];
    for (let i = 0; i < all.length; i++) {
      if (!all[i][2]) continue;
      const a = all[i], b = all[(i + 1) % all.length], c = all[(i + 2) % all.length];
      out.push([a[0], a[1]]);
      if (!b[2]) for (let s = 1; s < 5; s++) { const t = s / 5; out.push([(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1]]); }
    }
    return out;
  };
  const known = new Map();
  /** Outlines and advance of a letter, for a font of size 1. */
  return (letter) => {
    if (!known.has(letter)) {
      const g = glyphOf(letter.codePointAt(0));
      known.set(letter, {
        wide: data.readUInt16BE(hmtx + 4 * Math.min(g, wide - 1)) / em,
        lines: contoursOf(g).filter((points) => points.length > 1).map((points) => flat(points).map(([x, y]) => [x / em, y / em])),
      });
    }
    return known.get(letter);
  };
}
