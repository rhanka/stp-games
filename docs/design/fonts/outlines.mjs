// Prints the outlines of some characters of a WOFF2 file of this directory, as src/gl3d/cards/print.ts reads them: the cards of the 3D
// views carry their words and their numbers as shapes. Usage: node outlines.mjs gabarito-700-fr-en.woff2 "abc". Plain Node: zlib only.
// The outlines stay under the licence of the font, the SIL Open Font License 1.1.
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { readCmap } from './subset.mjs';

const TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB'];

/** Tables of a file written by subset.mjs: `glyf` stays in the layout of WOFF2. */
function readWoff2(data) {
  if (data.toString('latin1', 0, 4) !== 'wOF2') throw new Error('Not a WOFF2 file');
  let at = 48;
  const base128 = () => { let value = 0, byte; do { byte = data[at++]; value = value * 128 + (byte & 127); } while (byte & 128); return value; };
  const list = Array.from({ length: data.readUInt16BE(12) }, () => {
    const flags = data[at++], known = flags & 63;
    let tag = TAGS[known];
    if (known === 63) { tag = data.toString('latin1', at, at + 4); at += 4; }
    const size = base128(), moved = (tag === 'glyf' || tag === 'loca') !== (flags >> 6 !== 0);
    return { tag, size: moved ? base128() : size };
  });
  const plain = brotliDecompressSync(data.subarray(at, at + data.readUInt32BE(20)));
  let from = 0;
  return new Map(list.map(({ tag, size }) => [tag, plain.subarray(from, from += size)]));
}

/** The contours of every simple glyph, and the parts of the others: https://www.w3.org/TR/WOFF2/#glyf_table_format */
function readGlyphs(glyf) {
  const count = glyf.readUInt16BE(4);
  let start = 36;
  const [contours, points, flags, coords, composite] = Array.from({ length: 5 }, (_, i) => { const size = glyf.readUInt32BE(8 + i * 4); const part = glyf.subarray(start, start + size); start += size; return part; });
  let [p, f, c, k] = [0, 0, 0, 0];
  const u255 = (from, at) => { const v = from[at]; return v === 253 ? [from.readUInt16BE(at + 1), 3] : v === 255 ? [from[at + 1] + 253, 2] : v === 254 ? [from[at + 1] + 506, 2] : [v, 1]; };
  return Array.from({ length: count }, (_, g) => {
    const n = contours.readInt16BE(g * 2);
    if (n === 0) return { contours: [] };
    if (n < 0) {
      const parts = [];
      for (let more = 0x20; more & 0x20;) {
        more = composite.readUInt16BE(k);
        if (more & (8 | 0x40 | 0x80) || !(more & 2)) throw new Error('A part that is turned or made larger is not read');
        const wide = more & 1;
        parts.push({ glyph: composite.readUInt16BE(k + 2), x: wide ? composite.readInt16BE(k + 4) : composite.readInt8(k + 4), y: wide ? composite.readInt16BE(k + 6) : composite.readInt8(k + 5) });
        k += wide ? 8 : 6;
        if (more & 0x100) throw new Error('A glyph made of parts has code');
      }
      return { parts };
    }
    const sizes = Array.from({ length: n }, () => { const [size, used] = u255(points, p); p += used; return size; });
    let [x, y] = [0, 0];
    const outlines = sizes.map((size) => Array.from({ length: size }, () => {
      const flag = flags[f++], t = flag & 127;
      let [dx, dy] = [0, 0];
      const sign = (bit) => (t & bit ? 1 : -1);
      if (t < 10) dy = sign(1) * (((t & 14) << 7) + coords[c++]);
      else if (t < 20) dx = sign(1) * ((((t - 10) & 14) << 7) + coords[c++]);
      else if (t < 84) { const b = coords[c++], v = t - 20; dx = sign(1) * (1 + (v & 0x30) + (b >> 4)); dy = sign(2) * (1 + ((v & 0x0c) << 2) + (b & 15)); }
      else if (t < 120) { const v = t - 84; dx = sign(1) * (1 + (Math.floor(v / 12) << 8) + coords[c++]); dy = sign(2) * (1 + (((v % 12) >> 2) << 8) + coords[c++]); }
      else if (t < 124) { dx = sign(1) * ((coords[c] << 4) + (coords[c + 1] >> 4)); dy = sign(2) * (((coords[c + 1] & 15) << 8) + coords[c + 2]); c += 3; }
      else { dx = sign(1) * coords.readUInt16BE(c); dy = sign(2) * coords.readUInt16BE(c + 2); c += 4; }
      return { x: (x += dx), y: (y += dy), on: flag < 128 };
    }));
    const [code, used] = u255(coords, c); c += used;
    if (code > 0) throw new Error('A glyph has code');
    return { contours: outlines };
  });
}

/** Straight lines instead of curves, as few as `error` allows, in units of the font. */
function flatten(contour, error) {
  const all = contour.flatMap((point, i) => { const next = contour[(i + 1) % contour.length]; return point.on || next.on ? [point] : [point, { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2, on: true }]; });
  while (!all[0].on) all.push(all.shift());
  const out = [];
  for (let i = 0; i < all.length; i++) {
    if (!all[i].on) continue;
    const a = all[i], b = all[(i + 1) % all.length];
    out.push(a);
    if (b.on) continue;
    const d = all[(i + 2) % all.length], steps = Math.max(1, Math.ceil(Math.sqrt(Math.hypot(a.x - 2 * b.x + d.x, a.y - 2 * b.y + d.y) / 4 / error)));
    for (let s = 1; s < steps; s++) { const t = s / steps; out.push({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * b.x + t * t * d.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * b.y + t * t * d.y }); }
  }
  return out;
}

/** 0 to 85 as one character, without a quote or a backslash. */
const sign = (value) => { const code = 40 + Math.round(value); if (code < 40 || code > 125) throw new Error(`Outside the grid: ${value}`); return String.fromCharCode(code >= 92 ? code + 1 : code); };
const [STEPS, FOOT] = [84, 19];

const [file, characters] = process.argv.slice(2);
const tables = readWoff2(readFileSync(file)), em = tables.get('head').readUInt16BE(18), glyphs = readGlyphs(tables.get('glyf')), map = readCmap(tables.get('cmap'));
const wide = tables.get('hhea').readUInt16BE(34), hmtx = tables.get('hmtx');
const outlines = (g, x = 0, y = 0) => glyphs[g].parts?.flatMap((part) => outlines(part.glyph, x + part.x, y + part.y)) ?? glyphs[g].contours.map((contour) => contour.map((point) => ({ ...point, x: point.x + x, y: point.y + y })));
for (const letter of new Set(characters)) {
  const g = map.get(letter.codePointAt(0));
  if (!g) throw new Error(`Not in the font: ${letter}`);
  const lines = outlines(g).map((contour) => {
    const points = flatten(contour, em * 0.008).map(({ x, y }) => sign((x / em) * STEPS + 2) + sign((y / em) * STEPS + FOOT));
    return points.filter((point, i) => point !== points[(i + 1) % points.length]).join('');
  });
  console.log(`  ${/[a-zA-Z]/.test(letter) ? letter : `'${letter}'`}: '${sign((hmtx.readUInt16BE(Math.min(g, wide - 1) * 4) / em) * STEPS)}${lines.join(' ')}',`);
}
