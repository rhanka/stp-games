// Keeps, in a TrueType font, the outlines of the characters of French and English, and writes a WOFF2 file.
// Usage: node subset.mjs in.woff out.woff2 "characters". Plain Node: zlib only. Glyph numbers do not change, so kerning stays.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync, brotliCompressSync, constants } from 'node:zlib';

export const CHARACTERS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join(''),
  ...'ÀÂÆÇÈÉÊËÎÏÔŒÙÛÜŸàâæçèéêëîïôœùûüÿ', ...'«»‹›“”‘’–—…·×÷−°€©\u00a0\u202f\u2009'].join('');

/** Tables of a WOFF 1 file. */
export function readWoff(data) {
  if (data.toString('latin1', 0, 4) !== 'wOFF') throw new Error('Not a WOFF file');
  const tables = new Map();
  for (let i = 0; i < data.readUInt16BE(12); i++) {
    const at = 44 + i * 20, offset = data.readUInt32BE(at + 4), size = data.readUInt32BE(at + 8), full = data.readUInt32BE(at + 12);
    const part = data.subarray(offset, offset + size);
    tables.set(data.toString('latin1', at, at + 4), size < full ? inflateSync(part) : Buffer.from(part));
  }
  return { flavor: data.readUInt32BE(4), tables };
}

/** Character to glyph, from the format 4 table. */
export function readCmap(cmap) {
  let sub = 0;
  for (let i = 0; i < cmap.readUInt16BE(2); i++) { const at = cmap.readUInt32BE(8 + i * 8); if (cmap.readUInt16BE(at) === 4) sub = at; }
  if (!sub) throw new Error('No format 4 character map');
  const n = cmap.readUInt16BE(sub + 6) / 2, map = new Map();
  for (let i = 0; i < n; i++) {
    const end = cmap.readUInt16BE(sub + 14 + i * 2), start = cmap.readUInt16BE(sub + 16 + n * 2 + i * 2), delta = cmap.readUInt16BE(sub + 16 + n * 4 + i * 2), place = sub + 16 + n * 6 + i * 2, range = cmap.readUInt16BE(place);
    for (let c = start; c <= end && c !== 0xffff; c++) { let g = range ? cmap.readUInt16BE(place + range + (c - start) * 2) : c; if (range && g === 0) continue; g = (g + delta) & 0xffff; if (g) map.set(c, g); }
  }
  return map;
}

function writeCmap(map) {
  const codes = [...map.keys()].sort((a, b) => a - b), parts = [];
  for (const c of codes) { const last = parts.at(-1), g = map.get(c); if (last && c === last.end + 1 && g - c === last.delta) last.end = c; else parts.push({ start: c, end: c, delta: g - c }); }
  parts.push({ start: 0xffff, end: 0xffff, delta: 1 });
  const n = parts.length, size = 16 + n * 8, out = Buffer.alloc(12 + size), p = 2 ** Math.floor(Math.log2(n));
  out.writeUInt16BE(1, 2); out.writeUInt16BE(3, 4); out.writeUInt16BE(1, 6); out.writeUInt32BE(12, 8);
  [4, size, 0, n * 2, p * 2, Math.log2(p), (n - p) * 2].forEach((v, i) => out.writeUInt16BE(v, 12 + i * 2));
  parts.forEach(({ start, end, delta }, i) => { out.writeUInt16BE(end, 26 + i * 2); out.writeUInt16BE(start, 28 + n * 2 + i * 2); out.writeUInt16BE(delta & 0xffff, 28 + n * 4 + i * 2); });
  return out;
}

/** The outline without its instructions: phones and recent systems do not use them. */
function withoutHints(part) {
  const k = part.readInt16BE(0);
  if (k >= 0) { const at = 10 + k * 2, size = part.readUInt16BE(at), out = Buffer.concat([part.subarray(0, at), Buffer.alloc(2), part.subarray(at + 2 + size)]); return out; }
  const out = Buffer.from(part); let p = 10, flags = 0x20;
  while (flags & 0x20) { flags = out.readUInt16BE(p); out.writeUInt16BE(flags & ~0x100, p); p += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0); }
  return out.subarray(0, p);
}

/** Empties the outlines of the other glyphs. A glyph made of others keeps them. */
function keepOutlines(tables, wanted) {
  const head = Buffer.from(tables.get('head')), glyf = tables.get('glyf'), loca = tables.get('loca'), long = head.readInt16BE(50) === 1;
  const count = tables.get('maxp').readUInt16BE(4), at = (i) => (long ? loca.readUInt32BE(i * 4) : loca.readUInt16BE(i * 2) * 2), keep = new Set([0, ...wanted]), todo = [...keep];
  while (todo.length) {
    const g = todo.pop(), start = at(g);
    if (at(g + 1) === start || glyf.readInt16BE(start) >= 0) continue;
    for (let p = start + 10, flags = 0x20; flags & 0x20;) {
      flags = glyf.readUInt16BE(p); const part = glyf.readUInt16BE(p + 2);
      if (!keep.has(part)) { keep.add(part); todo.push(part); }
      p += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0);
    }
  }
  const parts = [], places = Buffer.alloc((count + 1) * 4); let size = 0;
  for (let g = 0; g < count; g++) {
    places.writeUInt32BE(size, g * 4);
    if (!keep.has(g) || at(g + 1) === at(g)) continue;
    const part = withoutHints(glyf.subarray(at(g), at(g + 1))), padded = Buffer.alloc((part.length + 3) & ~3); part.copy(padded); parts.push(padded); size += padded.length;
  }
  places.writeUInt32BE(size, count * 4); head.writeInt16BE(1, 50);
  tables.set('head', head).set('glyf', Buffer.concat(parts)).set('loca', places);
  return { kept: keep.size, count };
}

/** The digits of one width, for scores, become the only ones. The other substitutions go away: every accent has its own character. */
function onlyTabularDigits(tables, map) {
  const t = tables.get('GSUB'); if (!t) return;
  const u = (at) => t.readUInt16BE(at), features = u(6), lookups = u(8);
  for (let i = 0; i < u(features); i++) {
    if (t.toString('latin1', features + 2 + i * 6, features + 6 + i * 6) !== 'tnum') continue;
    const at = lookups + u(lookups + 2 + u(features + u(features + 6 + i * 6) + 4) * 2); let sub = at + u(at + 6), type = u(at);
    if (type === 7) { type = u(sub + 2); sub += t.readUInt32BE(sub + 4); }
    if (type !== 1) throw new Error('Unknown form of the tnum feature');
    const cover = sub + u(sub + 2), from = []; if (u(cover) === 1) for (let k = 0; k < u(cover + 2); k++) from.push(u(cover + 4 + k * 2)); else for (let k = 0; k < u(cover + 2); k++) for (let g = u(cover + 4 + k * 6); g <= u(cover + 6 + k * 6); g++) from.push(g);
    const to = new Map(from.map((g, k) => [g, u(sub) === 1 ? (g + u(sub + 4)) & 0xffff : u(sub + 6 + k * 2)]));
    for (let c = 48; c < 58; c++) map.set(c, to.get(map.get(c)) ?? map.get(c));
    break;
  }
  tables.delete('GSUB'); tables.delete('STAT');
}

/** Sets to zero the kerning of the pairs that cannot happen any more: the table keeps its shape and compresses better. */
function keepKerning(tables, wanted) {
  if (!tables.has('GPOS')) return;
  const t = Buffer.from(tables.get('GPOS')), u = (at) => t.readUInt16BE(at), kept = new Set(wanted), words = (format) => { let n = 0; for (; format; format >>= 1) n += format & 1; return n; };
  const each = (at, visit) => { // ranges of a coverage or of a class definition
    const format = u(at);
    if (format === 1 && visit.length === 1) for (let i = 0; i < u(at + 2); i++) visit(u(at + 4 + i * 2));
    else if (visit.length === 1) for (let i = 0; i < u(at + 2); i++) for (let g = u(at + 4 + i * 6); g <= u(at + 6 + i * 6); g++) visit(g);
    else if (format === 1) for (let i = 0; i < u(at + 4); i++) visit(u(at + 2) + i, u(at + 6 + i * 2));
    else for (let i = 0; i < u(at + 2); i++) for (let g = u(at + 4 + i * 6); g <= u(at + 6 + i * 6); g++) visit(g, u(at + 8 + i * 6));
  };
  const pairs = (at) => {
    const n1 = words(u(at + 4)), size = (n1 + words(u(at + 6))) * 2, covered = new Set(); each(at + u(at + 2), (g) => { covered.add(g); });
    if (u(at) === 1) { const firsts = [...covered]; for (let i = 0; i < u(at + 8); i++) { const set = at + u(at + 10 + i * 2); for (let k = 0; k < u(set); k++) { const rec = set + 2 + k * (2 + size); if (!kept.has(firsts[i]) || !kept.has(u(rec))) t.fill(0, rec + 2, rec + 2 + size); } } return; }
    const c1 = new Map(), c2 = new Map(); each(at + u(at + 8), (g, c) => { c1.set(g, c); }); each(at + u(at + 10), (g, c) => { c2.set(g, c); });
    const used1 = new Set(), used2 = new Set(); for (const g of kept) { if (covered.has(g)) used1.add(c1.get(g) ?? 0); used2.add(c2.get(g) ?? 0); }
    const n = u(at + 14); for (let a = 0; a < u(at + 12); a++) for (let b = 0; b < n; b++) if (!used1.has(a) || !used2.has(b)) t.fill(0, at + 16 + (a * n + b) * size, at + 16 + (a * n + b + 1) * size);
  };
  const lookups = u(8);
  for (let i = 0; i < u(lookups); i++) {
    const at = lookups + u(lookups + 2 + i * 2);
    for (let k = 0; k < u(at + 4); k++) { let sub = at + u(at + 6 + k * 2), type = u(at); if (type === 9) { type = u(sub + 2); sub += t.readUInt32BE(sub + 4); } if (type === 2) pairs(sub); }
  }
  tables.set('GPOS', t);
}

const sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + ((b[i] << 24) | ((b[i + 1] ?? 0) << 16) | ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0))) >>> 0; return s; };
const padded = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);

/** The plain TrueType file, for tools that read no WOFF2. */
export function writeTtf({ flavor, tables }) {
  const names = [...tables.keys()].sort(), n = names.length, p = 2 ** Math.floor(Math.log2(n)), dir = Buffer.alloc(12 + n * 16); let at = dir.length; const parts = [dir];
  const head = Buffer.from(tables.get('head')); head.writeUInt32BE(0, 8); tables.set('head', head);
  dir.writeUInt32BE(flavor, 0); [n, p * 16, Math.log2(p), (n - p) * 16].forEach((v, i) => dir.writeUInt16BE(v, 4 + i * 2));
  names.forEach((name, i) => { const t = tables.get(name); dir.write(name, 12 + i * 16, 'latin1'); dir.writeUInt32BE(sum(t), 16 + i * 16); dir.writeUInt32BE(at, 20 + i * 16); dir.writeUInt32BE(t.length, 24 + i * 16); parts.push(padded(t)); at += (t.length + 3) & ~3; });
  const out = Buffer.concat(parts), headAt = names.reduce((o, name, i) => (name === 'head' ? out.readUInt32BE(20 + i * 16) : o), 0);
  out.writeUInt32BE((0xb1b0afba - sum(out)) >>> 0, headAt + 8); return out;
}

const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];
const base128 = (v) => { const out = [v & 127]; while ((v >>>= 7)) out.unshift((v & 127) | 128); return out; };
const u255 = (v) => (v < 253 ? [v] : v < 506 ? [255, v - 253] : v < 762 ? [254, v - 506] : [253, v >> 8, v & 255]);

/** The outlines in the layout of WOFF2, which compresses better: https://www.w3.org/TR/WOFF2/#glyf_table_format */
function transformGlyf(tables) {
  const glyf = tables.get('glyf'), loca = tables.get('loca'), n = tables.get('maxp').readUInt16BE(4), S = { contours: [], points: [], flags: [], coords: [], composite: [], boxes: [], code: [] }, bits = Buffer.alloc(((n + 31) >> 5) * 4);
  const triplet = (dx, dy, on) => {
    const ax = Math.abs(dx), ay = Math.abs(dy), off = on ? 0 : 128, sx = dx >= 0 ? 1 : 0, sy = dy >= 0 ? 2 : 0;
    if (dx === 0 && ay < 1280) { S.flags.push(off + ((ay & 0xf00) >> 7) + (dy >= 0 ? 1 : 0)); S.coords.push(ay & 255); }
    else if (dy === 0 && ax < 1280) { S.flags.push(off + 10 + ((ax & 0xf00) >> 7) + sx); S.coords.push(ax & 255); }
    else if (ax < 65 && ay < 65) { S.flags.push(off + 20 + ((ax - 1) & 0x30) + (((ay - 1) & 0x30) >> 2) + sx + sy); S.coords.push((((ax - 1) & 15) << 4) | ((ay - 1) & 15)); }
    else if (ax < 769 && ay < 769) { S.flags.push(off + 84 + 12 * (((ax - 1) & 0x300) >> 8) + (((ay - 1) & 0x300) >> 6) + sx + sy); S.coords.push((ax - 1) & 255, (ay - 1) & 255); }
    else if (ax < 4096 && ay < 4096) { S.flags.push(off + 120 + sx + sy); S.coords.push(ax >> 4, ((ax & 15) << 4) | (ay >> 8), ay & 255); }
    else { S.flags.push(off + 124 + sx + sy); S.coords.push(ax >> 8, ax & 255, ay >> 8, ay & 255); }
  };
  for (let g = 0; g < n; g++) {
    const start = loca.readUInt32BE(g * 4), end = loca.readUInt32BE(g * 4 + 4);
    if (start === end) { S.contours.push(0, 0); continue; }
    const k = glyf.readInt16BE(start), box = glyf.subarray(start + 2, start + 10); S.contours.push((k >> 8) & 255, k & 255); let p = start + 10;
    if (k < 0) {
      bits[g >> 3] |= 128 >> (g & 7); S.boxes.push(...box); const from = p; let flags = 0x20, code = false;
      while (flags & 0x20) { flags = glyf.readUInt16BE(p); if (flags & 0x100) code = true; p += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0); }
      S.composite.push(...glyf.subarray(from, p));
      if (code) { const size = glyf.readUInt16BE(p); S.coords.push(...u255(size)); S.code.push(...glyf.subarray(p + 2, p + 2 + size)); }
      continue;
    }
    const ends = Array.from({ length: k }, (_, i) => glyf.readUInt16BE(p + i * 2)), total = ends.at(-1) + 1; p += k * 2;
    ends.forEach((e, i) => S.points.push(...u255(i ? e - ends[i - 1] : e + 1)));
    const size = glyf.readUInt16BE(p), code = glyf.subarray(p + 2, p + 2 + size); p += 2 + size; const flags = [];
    while (flags.length < total) { const f = glyf[p++]; flags.push(f); if (f & 8) for (let r = glyf[p++]; r > 0; r--) flags.push(f); }
    const axis = (short, same) => flags.map((f) => { if (f & short) { const v = glyf[p++]; return f & same ? v : -v; } if (f & same) return 0; p += 2; return glyf.readInt16BE(p - 2); });
    const xs = axis(2, 16), ys = axis(4, 32); let x = 0, y = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    flags.forEach((f, i) => { x += xs[i]; y += ys[i]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); triplet(xs[i], ys[i], f & 1); });
    S.coords.push(...u255(size)); S.code.push(...code);
    if ([x0, y0, x1, y1].some((v, i) => v !== box.readInt16BE(i * 2))) { bits[g >> 3] |= 128 >> (g & 7); S.boxes.push(...box); }
  }
  // the overlap flag of the first point is not kept: it only tells how to fill, and these outlines do not overlap
  const boxes = Buffer.concat([bits, Buffer.from(S.boxes)]), list = [S.contours, S.points, S.flags, S.coords, S.composite, boxes, S.code].map((b) => Buffer.from(b)), top = Buffer.alloc(36);
  top.writeUInt16BE(n, 4); top.writeUInt16BE(1, 6); list.forEach((b, i) => top.writeUInt32BE(b.length, 8 + i * 4));
  return Buffer.concat([top, ...list]);
}

export function writeWoff2({ flavor, tables }) {
  const names = [...tables.keys()].filter((t) => t !== 'loca').sort(); names.splice(names.indexOf('glyf') + 1, 0, 'loca'); // loca follows glyf
  const dir = [], parts = []; const full = writeTtf({ flavor, tables }).length;
  for (const name of names) {
    const table = tables.get(name), known = KNOWN.indexOf(name), moved = name === 'glyf' ? transformGlyf(tables) : name === 'loca' ? Buffer.alloc(0) : null;
    dir.push(known < 0 ? 63 : known, ...(known < 0 ? Buffer.from(name, 'latin1') : []), ...base128(table.length), ...(moved ? base128(moved.length) : [])); parts.push(moved ?? table);
  }
  const plain = Buffer.concat(parts), data = brotliCompressSync(plain, { params: { [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT, [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 22, [constants.BROTLI_PARAM_SIZE_HINT]: plain.length } });
  const top = Buffer.alloc(48), body = padded(Buffer.concat([Buffer.from(dir), data])); top.write('wOF2', 'latin1'); top.writeUInt32BE(flavor, 4); top.writeUInt32BE(48 + body.length, 8); top.writeUInt16BE(names.length, 12);
  top.writeUInt32BE(full, 16); top.writeUInt32BE(data.length, 20); top.writeUInt16BE(1, 24);
  return Buffer.concat([top, body]);
}

export function subset(woff, characters = CHARACTERS) {
  const font = readWoff(woff), map = readCmap(font.tables.get('cmap')), kept = new Map(), missing = [];
  onlyTabularDigits(font.tables, map);
  for (const c of new Set(characters)) { const code = c.codePointAt(0), g = map.get(code); if (g) kept.set(code, g); else missing.push('U+' + code.toString(16)); }
  for (const t of ['FFTM', 'DSIG', 'meta', 'fpgm', 'prep', 'cvt ', 'gasp']) font.tables.delete(t);
  const post = Buffer.from(font.tables.get('post').subarray(0, 32)); post.writeUInt32BE(0x00030000, 0); font.tables.set('post', post); // no glyph names
  font.tables.set('cmap', writeCmap(kept)); keepKerning(font.tables, kept.values()); const outlines = keepOutlines(font.tables, kept.values());
  return { font, missing, ...outlines, characters: kept.size };
}

if (process.argv[1] === import.meta.filename) {
  const [input, output, characters] = process.argv.slice(2), { font, missing, kept, count, characters: n } = subset(readFileSync(input), characters);
  const data = writeWoff2(font); writeFileSync(output, data); writeFileSync(output.replace(/woff2$/, 'ttf'), writeTtf(font));
  console.log(`${output}: ${data.length} bytes, ${n} characters, ${kept} of ${count} glyphs${missing.length ? `, not in the font: ${missing.join(' ')}` : ''}`);
}
