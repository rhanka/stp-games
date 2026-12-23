// The boxes: each game photographed as a toy on a coloured table. Original scenes. A new game adds one entry here or in covers-more.mjs.
import { S, C, E, makeCamera, sdBox, sdBox2, sdCap, sdTrap, smin, smax, len2, len3, smooth, clamp, mix, mixC, lin, setC, fbm, noise, rnd, extrude } from './core.mjs';
import { man, P } from './pieces.mjs';
import { wood } from './chess.mjs';
import { texture, pick, T, outline, dist } from './tex.mjs';
import { more } from './covers-more.mjs';
const { abs, min, max, floor, sin, cos, PI, sqrt, atan2, pow } = Math;
const rot = (x, y, a) => [x * cos(a) + y * sin(a), -x * sin(a) + y * cos(a)];
const FONT = 'Caprasimo';
const glyph = (t, fill, size = 170, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><text x="100" y="${100 + size * 0.36}" font-family="${FONT}" font-size="${size}" text-anchor="middle" fill="${fill}">${t}</text>${extra}</svg>`;
const SUIT = {
  heart: 'M100 172C20 112 14 74 26 50 40 24 82 26 100 62 118 26 160 24 174 50 186 74 180 112 100 172z',
  spade: 'M100 24C176 84 186 106 178 130 168 158 130 158 110 134 112 154 120 166 132 176H68C80 166 88 154 90 134 70 158 32 158 22 130 14 106 24 84 100 24z',
  diamond: 'M100 18l62 82-62 82-62-82z',
  club: 'M100 22a38 38 0 0 1 32 58 38 38 0 1 1-22 54c2 20 10 32 22 42H68c12-10 20-22 22-42a38 38 0 1 1-22-54A38 38 0 0 1 100 22z',
};
const RED = '#b51f2a', INK = '#0b111c';
export const cardFace = (rank, suit, w = 230, h = 322) => {
  const c = suit === 'heart' || suit === 'diamond' ? RED : INK, fig = { V: 'V', D: 'D', R: 'R', J: 'V', Q: 'D', K: 'R' }[rank]; // the letters of a pack in French, then in English
  const s = (x, y, k) => `<path transform="translate(${x - 100 * k} ${y - 100 * k}) scale(${k})" d="${SUIT[suit]}" fill="${c}"/>`;
  const crown = { R: '<path d="M-52-52l-10-40 32 20 30-30 30 30 32-20-10 40z" fill="#e0a93b"/>', D: '<path d="M-44-56q4-30 22-26 8-22 22-22t22 22q18-4 22 26z" fill="#e0a93b"/><circle cx="0" cy="-84" r="7" fill="#c22f35"/>', V: '<path d="M-50-48q0-44 54-44 40 0 48 30l-30 14z" fill="#2f6f62"/><path d="M34-84q30-30 40-10-14 22-34 22z" fill="#e0a93b"/>' }[fig] ?? '';
  const body = fig ? `<g transform="translate(${w / 2 + 8} ${h * 0.62}) scale(.98)"><path d="M-60 96q0-66 60-66t60 66z" fill="${c}"/><path d="M-60 96q0-66 60-66l0 66z" fill="#fff" opacity=".14"/><circle r="50" cx="0" cy="-10" fill="#f3d3a4"/>${crown}<circle cx="-16" cy="-12" r="6" fill="${INK}"/><circle cx="16" cy="-12" r="6" fill="${INK}"/><path d="M-13 10q13 13 26 0" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/></g>` : s(w / 2 + 6, h * 0.64, 0.74);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fffaf0"/><rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="17" fill="none" stroke="#b9a988" stroke-width="4"/><text x="${rank === '10' ? 60 : 50}" y="92" font-family="Gabarito Black, Gabarito" font-weight="900" font-size="${rank === '10' ? 92 : 104}" ${rank === '10' ? 'letter-spacing="-6"' : ''} text-anchor="middle" fill="${c}">${rank}</text>${s(w - 48, 54, 0.36)}${body}</svg>`;
};
export const cardBack = (w = 230, h = 322, a = '#8c2433', b = '#a93445', g = '#e0a93b') => {
  let d = ''; for (let y = 0; y < 9; y++) for (let x = 0; x < 6; x++) { const X = 35 + x * 32 + (y % 2 ? 16 : 0), Y = 40 + y * 30; if (X < w - 26) d += `<path d="M${X} ${Y - 10}l8 10-8 10-8-10z" fill="${g}" opacity=".85"/>`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fffaf0"/><rect x="13" y="13" width="${w - 26}" height="${h - 26}" rx="16" fill="${a}"/><rect x="22" y="22" width="${w - 44}" height="${h - 44}" rx="10" fill="${b}"/>${d}<rect x="22" y="22" width="${w - 44}" height="${h - 44}" rx="10" fill="none" stroke="${g}" stroke-width="3"/></svg>`;
};
const butterfly = (c1, c2) => `<svg xmlns="http://www.w3.org/2000/svg" width="230" height="322" viewBox="0 0 230 322"><rect width="230" height="322" fill="#fffaf0"/><rect x="12" y="12" width="206" height="298" rx="16" fill="none" stroke="${c2}" stroke-width="5"/><g transform="translate(115 166)"><g fill="${c1}"><path d="M0-10C-30-96-104-84-94-30-88 6-40 18 0 10z"/><path d="M0-10C30-96 104-84 94-30 88 6 40 18 0 10z"/></g><g fill="${c2}"><path d="M0 8C-60 6-86 40-64 72-44 98-12 66 0 26z"/><path d="M0 8C60 6 86 40 64 72 44 98 12 66 0 26z"/><circle cx="-60" cy="-36" r="13" fill="#fffaf0"/><circle cx="60" cy="-36" r="13" fill="#fffaf0"/><circle cx="-46" cy="54" r="8" fill="#fffaf0"/><circle cx="46" cy="54" r="8" fill="#fffaf0"/></g><path d="M0-44V66" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M0-44q-6-34-30-44M0-44q6-34 30-44" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/></g></svg>`;
const mark = { leaf: '<path d="M50 150C40 70 96 40 158 42 160 110 128 160 50 150zM50 150L112 90" fill="#fff" stroke="#2f7d3f" stroke-width="7"/>', drop: '<path d="M100 26c34 44 52 66 52 94a52 52 0 0 1-104 0c0-28 18-50 52-94z" fill="#fff"/>', sun: '<circle cx="100" cy="100" r="34" fill="#fff"/><g stroke="#fff" stroke-width="15" stroke-linecap="round"><path d="M100 30v14M100 156v14M30 100h14M156 100h14M51 51l10 10M139 139l10 10M149 51l-10 10M61 139l-10 10"/></g>', stone: '<path d="M44 140l14-66 48-26 44 34 10 58z" fill="#fff"/>' };
const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">${inner}</svg>`;

const IV1 = lin('#f4dbae'), IV2 = lin('#cf9f63'), NV1 = lin('#5a342b'), NV2 = lin('#2f1915'), BRASS = lin('#e3b04c');
const paint = (hex, gloss = 0.42) => { const c = lin(hex); return () => setC(c, gloss); };
const ivory = (x, y, z) => { const g = fbm(x * 5, y * 0.8, z * 5, 3), l = 0.5 + 0.5 * sin((x * 1.3 + z * 0.8 + g * 1.6) * 17); setC(mixC(IV1, IV2, clamp(0.1 + l * 0.4 + g * 0.3)), 0.42); C.wrap = 0.3; };
const decal = (t, u, v, base, gloss = 0.35) => { let c = base; if (u > 0 && u < 1 && v > 0 && v < 1) { pick(t, u, v); c = mixC(base, [T.r, T.g, T.b], T.a); } setC(c, gloss); };
// a hedgehog: `sleep` closes the eyes
export function hog(x, y, z, put, sleep) {
  const r = len3(x / 0.62, (y - 0.46) / 0.52, z / 0.66), body = (r - 1) * 0.5;
  if (body > 0.5) { put(body - 0.2, 0); return; }
  const a = atan2(x, y - 0.4), b = atan2(z, len2(x, y - 0.4)), back = smooth(0.62, 0.3, z / 0.66 + (y < 0.35 ? (0.35 - y) * 1.6 : 0));
  const sp = abs(sin(a * 9)) * abs(sin(b * 10 + floor(a * 9 / PI) * 1.57)); 
  put(body - back * 0.16 * pow(sp, 1.4) + (1 - back) * 0.03, 20);
  const f = len3(x / 0.44, (y - 0.4) / 0.4, (z - 0.36) / 0.36); put((f - 1) * 0.36, 21);
  put(len3(x / 1.2, y - 0.36, z - 0.76) - 0.075, 22);
  for (const s of [-1, 1]) {
    const ex = x - s * 0.17, ey = y - 0.5, ez = z - 0.655;
    if (sleep) { const q = len2(ex, ey - 0.035); put(max(len2(q - 0.055, ez - 0.01) - 0.014, ey - 0.035), 22); } else { put(len3(ex, ey, ez) - 0.052, 22); put(len3(ex - 0.012, ey - 0.02, ez - 0.045) - 0.016, 23); }
    put(len3(x - s * 0.33, y - 0.72, z - 0.3) - 0.1, 21);
    put(len3((x - s * 0.2) / 1.1, (y - 0.05) / 0.7, z - 0.42) * 0.8 - 0.11, 24);
    put(len3(x - s * 0.27, y - 0.36, z - 0.63) - 0.035, 25);
  }
}
export const hogPaint = (m, x, y, z) => { if (m === 20) { const t = noise(x * 20, y * 20, z * 20); setC(mixC(lin('#7d5538'), lin('#4c3020'), t), 0.1); } else if (m === 21) { setC(lin('#ffe0b5'), 0.12); C.wrap = 0.4; } else if (m === 22) setC(lin('#1a1e2a'), 0.7); else if (m === 23) setC([1, 1, 1], 0.2); else if (m === 24) setC(lin('#d79a63'), 0.1); else setC(lin('#f58d8d'), 0.05); };
const apple = (x, y, z, put) => { const r = len2(x, z); put(len2(r - 0.13, (y - 0.36) * 0.95) - 0.25 + 0.03 * smooth(0.3, 0, y), 30); put(sdCap(x, y, z, 0, 0.52, 0, 0.05, 0.76, 0, 0.022), 31); put(sdBox((x - 0.14) * 0.85 + (y - 0.7) * 0.5, -(x - 0.14) * 0.5 + (y - 0.7) * 0.85, z, 0.11, 0.012, 0.05, 0.012), 32); };
const applePaint = (m, x, y) => { if (m === 30) setC(mixC(lin('#d6323a'), lin('#e9893c'), smooth(0.45, 0.66, y) * 0.5), 0.55); else if (m === 31) setC(lin('#5b3a24'), 0.1); else setC(lin('#4f9a4f'), 0.3); };
const DISC = (x, y, z, R, h, k) => sdBox2(len2(x, z), y, R, h, k);

/** Two figures, with the letters of the language, and an ace. */
const solitaire = (king, queen) => ({ bg: ['#2f6b4a', '#235539'], cam: [0, 4.1, 5.0, 0, 0.1, 0.02, 33], build: async () => { const f = [await texture(cardFace(king, 'heart'), 230, 322), await texture(cardFace(queen, 'spade'), 230, 322), await texture(cardFace('A', 'diamond'), 230, 322)]; const back = await texture(cardBack(), 230, 322); const cards = [[-0.6, 0.02, 0.1, 0.3, f[0]], [0.0, 0.075, -0.04, 0.02, f[1]], [0.62, 0.13, 0.12, -0.28, f[2]]]; return {
    put: (x, y, z, put) => {
      cards.forEach(([cx, cy, cz, a], i) => { const [u, v] = rot(x - cx, z - cz, -a); const bend = 0.05 * u * u; put(extrude(sdBox2(u, v, 0.56, 0.785, 0.09), y - cy - 0.015 - bend, 0.012, 0.006) * 0.95, 10 + i); });
      for (let i = 0; i < 1; i++) put(sdBox(x - 0.72, y - 0.08, z + 1.55, 0.56, 0.08, 0.785, 0.03), 20);
    },
    paint: (m, x, y, z, nx, ny) => { if (m === 20) { if (ny > 0.6) decal(back, (x - 0.72) / 1.12 + 0.5, (z + 1.55) / 1.57 + 0.5, [0.95, 0.9, 0.82], 0.25); else setC(mixC([0.92, 0.87, 0.78], [0.6, 0.55, 0.48], (0.5 + 0.5 * sin(y * 260)) * 0.6), 0); return; } const [cx, , cz, a, t] = cards[m - 10], [u, v] = rot(x - cx, z - cz, -a); decal(t, u / 1.12 + 0.5, v / 1.57 + 0.5, [0.95, 0.9, 0.82], 0.16); C.wrap = 0.2; },
  }; } });
const SCENES = {
  echecs: { bg: ['#2f7566', '#1f5a50'], cam: [0, 1.75, 5.2, 0, 0.82, 0, 33], build: () => ({
    put: (x, y, z, put) => {
      put(sdBox(x, y + 0.0, z, 3.4, 0.09, 1.45, 0.03), 1);
      let q = man('n', (x + 0.18) * cos(0.45) + (z - 0.35) * sin(0.45), y - 0.09, -(x + 0.18) * sin(0.45) + (z - 0.35) * cos(0.45), 'w', true) ; put(q, P.m === 1 ? 6 : 4);
      q = man('k', (x - 0.82) / 1, y - 0.09, (z + 0.55) / 1, 'b'); put(q, P.m === 1 ? 6 : 5);
      q = man('p', x + 1.02, y - 0.09, z + 0.4, 'b'); put(q, 5);
    },
    paint: (m, x, y, z) => { if (m === 1) { const l = (floor(x / 0.92 + 0.5) + floor(z / 0.92 + 0.3)) & 1; setC(wood(x + (l ? 9 : 0), z, l ? lin('#f4a878') : lin('#995236'), l ? lin('#de8a58') : lin('#7a4130'), { plank: 60, joint: false }), 0.32); } else if (m === 4) ivory(x, y, z); else if (m === 5) setC(mixC(NV1, NV2, fbm(x * 8, y, z * 8, 3)), 0.5); else setC(BRASS, 0.75, 1); },
  }) },
  damier: { bg: ['#9c3a42', '#7c2830'], cam: [0, 1.9, 4.6, 0, 0.55, 0, 33], build: () => { const man2 = (x, y, z) => { const r = len2(x, z); let d = sdBox2(r, y - 0.13, 0.5, 0.13, 0.06); d = max(d, -(len2(r - 0.33, y - 0.27) - 0.035)); d = max(d, -(len2(r - 0.19, y - 0.27) - 0.03)); return d; }; return {
    put: (x, y, z, put) => {
      put(man2(x + 0.42, y, z + 0.2), 5); put(man2(x + 0.38, y - 0.26, z + 0.24), 4); put(man2(x + 0.44, y - 0.52, z + 0.19), 5); put(man2(x + 0.4, y - 0.78, z + 0.22), 4);
      const [a, b] = rot(x - 0.42, y - 0.42, 1.02); put(man2(a, b + 0.13, z - 0.05), 4); put(man2(x - 0.5, y, z - 0.95), 5);
      const r = len2(x + 0.4, z + 0.22), an = atan2(z + 0.22, x + 0.4), s = PI * 2 / 7, q = an - s * floor(an / s + 0.5); let c = max(abs(r - 0.17) - 0.022, abs(y - 1.14) - 0.09); c = max(c, -(len2(r * sin(q), y - 1.25) - 0.075)); put(c * 0.8, 6);
    },
    paint: (m, x, y, z) => { if (m === 4) ivory(x, y, z); else if (m === 5) setC(mixC(NV1, NV2, fbm(x * 8, y, z * 8, 3)), 0.5); else setC(BRASS, 0.75, 1); },
  }; } },
  reversi: { bg: ['#2c7a5b', '#1d5f45'], cam: [0, 2.3, 4.5, 0, 0.35, 0, 33], build: () => ({
    put: (x, y, z, put) => {
      const two = (px, py, pz) => { const r = len2(px, pz); put(sdBox2(r, py - 0.065, 0.46, 0.07, 0.05), 4); put(sdBox2(r, py + 0.065, 0.46, 0.07, 0.05), 5); };
      two(x + 1.0, y - 0.13, z + 0.6); two(x - 0.02, -(y - 0.13), z + 0.75); two(x - 1.02, y - 0.13, z + 0.5);
      const [a, b] = rot(x - 0.1, y - 0.62, 0.95); two(a, b, z - 0.35); two(x + 0.95, -(y - 0.13), z - 0.5);
    },
    paint: (m) => setC(m === 4 ? lin('#f08a2c') : lin('#25456f'), 0.5),
  }) },
  aligne: { bg: ['#d99b33', '#bf7d1e'], cam: [0.9, 1.75, 5.9, 0, 1.05, 0, 33], build: () => { const at = (i, j) => [(i - 1.5) * 0.5, 0.42 + j * 0.46]; const fill = { '0,0': 4, '1,0': 5, '2,0': 4, '3,0': 5, '1,1': 4, '2,1': 5, '3,1': 4, '2,2': 4, '0,1': 5 }; return {
    put: (x, y, z, put) => {
      let d = sdBox(x, y - 1.1, z, 1.1, 0.96, 0.13, 0.07);
      const i = clamp(Math.round(x / 0.5 + 1.5), 0, 3), j = clamp(Math.round((y - 0.42) / 0.46), 0, 3), [cx, cy] = at(i, j), r = len2(x - cx, y - cy);
      d = smax(d, -(r - 0.172), 0.03); put(d, 1);
      put(sdBox(x, y - 0.06, z, 1.28, 0.07, 0.42, 0.05), 1);
      const f = fill[i + ',' + j]; if (f) { put(sdBox2(r, z, 0.2, 0.05, 0.03), f); if (f === 4) put(sdBox2(abs(r - 0.1), abs(z) - 0.055, 0.02, 0.01, 0.005), 7); else { const a = (x - cx + y - cy) * 0.7071, b = (x - cx - y + cy) * 0.7071; put(Math.min(sdBox(a, b, abs(z) - 0.055, 0.105, 0.025, 0.012, 0.008), sdBox(b, a, abs(z) - 0.055, 0.105, 0.025, 0.012, 0.008)), 8); } }
      const [px, py] = at(2, 4.35), q = len2(x - px, y - py); put(sdBox2(q, z, 0.2, 0.05, 0.03), 4); put(sdBox2(abs(q - 0.1), abs(z) - 0.055, 0.02, 0.01, 0.005), 7);
    },
    paint: (m) => setC(m === 1 ? lin('#2f6fb0') : m === 4 ? lin('#f4e3c4') : m === 5 ? lin('#e4572e') : m === 7 ? lin('#a8702f') : lin('#ffe6c8'), m === 1 ? 0.42 : 0.5),
  }; } },
  demineur: { bg: ['#5f8f4a', '#4a7838'], cam: [0, 2.7, 4.9, 0, 0.42, 0.1, 33], build: async () => { const two = await texture(glyph('2', '#2c5f9e'), 128, 128), one = await texture(glyph('1', '#2f7d3f'), 128, 128); return {
    put: (x, y, z, put) => {
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const lx = x - i * 0.94, lz = z + 0.35 - j * 0.94, flat = i === 0 && j >= 0 || (i === 1 && j === 1);
        if (max(abs(lx), abs(lz)) > 1.3) continue;
        put(flat ? sdBox(lx, y - 0.06, lz, 0.44, 0.06, 0.44, 0.05) : sdBox(lx, y - 0.2, lz, 0.44, 0.2, 0.44, 0.12), flat ? (i === 1 ? 2 : j === 1 ? 3 : 4) : 1);
      }
      hog(x * 1.3, (y - 0.12) * 1.3, (z + 0.35) * 1.3, (d, m) => put(d / 1.3, m), true);
      put(sdCap(x + 0.94, y, z - 0.59, 0, 0.35, 0, 0, 1.12, 0, 0.028), 5); put(sdBox(x + 0.73, y - 0.98, z - 0.59, 0.2, 0.12, 0.012, 0.012), 6);
    },
    paint: (m, x, y, z, nx, ny) => { if (m >= 20) return hogPaint(m, x, y, z); if (m === 1) setC(mixC(lin('#5fae55'), lin('#4b9544'), noise(x * 6, 1, z * 6)), 0.34); else if (m === 2 || m === 3) { const cx = m === 2 ? 0.94 : 0; decal(m === 2 ? two : one, (x - cx) / 0.7 + 0.5, (z - 0.59) / 0.7 + 0.5, lin('#fbefd6'), 0.25); } else if (m === 4) setC(lin('#fbefd6'), 0.2); else if (m === 5) setC(lin('#6b4a36'), 0.2); else setC(lin('#d6323a'), 0.3); },
  }; } },
  sudoku: { bg: ['#5a5f9e', '#43477f'], cam: [0.5, 3.3, 4.7, 0, 0.35, 0, 33], build: async () => { const g = []; for (let k = 1; k <= 9; k++) g.push(await texture(glyph(k, k % 2 ? '#7a3b22' : '#25456f'), 128, 128)); const order = [5, 3, 8, 1, 7, 2, 6, 9, 4]; return {
    put: (x, y, z, put) => {
      put(sdBox(x, y - 0.03, z, 1.5, 0.05, 1.5, 0.04), 40);
      const i = clamp(Math.round(x / 0.93), -1, 1), j = clamp(Math.round(z / 0.93), -1, 1), k = i + 1 + (j + 1) * 3;
      { const [a, b] = rot(x, y - 0.95, 0.16); put(sdBox(a, b, z, 0.4, 0.2, 0.4, 0.09), 14); }
      if (k === 4) put(sdBox(x, y - 0.07, z, 0.36, 0.02, 0.36, 0.01), 41);
      else put(sdBox(x - i * 0.93, y - 0.28, z - j * 0.93, 0.4, 0.2, 0.4, 0.09), 10 + k);
    },
    paint: (m, x, y, z, nx, ny) => { if (m === 40) setC(wood(x, z, lin('#6b3d28'), lin('#472517'), { plank: 30, joint: false }), 0.4); else if (m === 41) setC(lin('#2a160d'), 0); else { const k = m - 10, i = (k % 3) - 1, j = floor(k / 3) - 1; const base = wood(x + k * 3, z, lin('#f1d3a0'), lin('#d9ac6c'), { plank: 30, seed: k, joint: false }); if (ny > 0.7) decal(g[order[k] - 1], (x - i * 0.93) / 0.62 + 0.5, (z - j * 0.93) / 0.62 + 0.5, base, 0.3); else setC(base, 0.3); } },
  }; } },
  briques: { bg: ['#3f86b5', '#2c6d9a'], cam: [0.2, 1.8, 5.6, 0.02, 0.76, 0, 33], build: () => { const col = ['#e0483e', '#f08a2c', '#f2c230', '#4f9a4f', '#2f78bd', '#8b5aa8']; const map = [[0, 1, 2], [3, 4, 5], [1, 5, 0]]; return {
    put: (x, y, z, put) => {
      const j = clamp(Math.round((y - 0.2) / 0.42), 0, 2), o = j % 2 ? 0.26 : -0.05, i = clamp(Math.round((x - o) / 0.86), -1, 1);
      const gone = j === 2 && i === 1;
      if (!gone) { put(sdBox(x - o - i * 0.86, y - 0.2 - j * 0.42, z + 0.55, 0.405, 0.19, 0.3, 0.07), 10 + map[j][i + 1]); }
      else put(0.3, 99);
      const [a, b] = rot(x - 1.02, y - 1.62, 0.6); put(sdBox(a, b, z + 0.3, 0.38, 0.18, 0.28, 0.07), 12);
      put(len3(x - 0.45, y - 0.3, z - 0.75) - 0.3, 6);
      put(sdBox(x + 0.55, y - 0.14, z - 1.0, 0.62, 0.14, 0.17, 0.13), 7);
    },
    paint: (m) => { if (m === 6) setC([0.78, 0.8, 0.84], 0.95, 1); else if (m === 7) setC(lin('#fff3dc'), 0.5); else setC(lin(col[m - 10] ?? '#5aa7cf'), 0.55); },
  }; } },
  saut: { bg: ['#4f9a5a', '#3b8048'], cam: [0, 2.5, 5.3, 0, 0.5, 0.3, 33], build: () => ({
    put: (x, y, z, put) => {
      const bank = abs(z - 0.1) - 0.95 - 0.08 * sin(x * 2.3); put(max(y - 0.16, -bank * 0.7), 1);
      put(y - 0.05 - 0.01 * sin(x * 6 + z * 9), 2);
      const lx = sdCap(x, y - 0.16, z - 0.1, -1.05, 0, 0, 1.05, 0, 0, 0.24); put(max(lx, abs(x) - 1.12), 3);
      hog(x * 1.18, (y - 0.37) * 1.18, (z - 0.12) * 1.18, (d, m) => put(d / 1.18, m), false);
      for (const [bx, bz, r] of [[-1.35, -1.5, 0.42], [1.45, -1.7, 0.5], [0.35, -2.1, 0.42]]) { put(smin(smin(len3(x - bx, y - r * 0.7, z - bz) - r, len3(x - bx - r * 0.7, y - r * 0.5, z - bz - 0.1) - r * 0.7, 0.1), len3(x - bx + r * 0.7, y - r * 0.5, z - bz - 0.1) - r * 0.72, 0.1) + 0.02 * sin(x * 24) * sin(y * 24) * sin(z * 24), 4); }
      for (const [fx, fz, c] of [[-1.1, 1.45, 5], [1.2, 1.6, 6], [0.3, 1.85, 5]]) { const r = len2(x - fx, z - fz), a = atan2(z - fz, x - fx); put(max(r - 0.1 - 0.05 * cos(a * 5), abs(y - 0.2) - 0.025) * 0.7, c); put(len3(x - fx, y - 0.23, z - fz) - 0.045, 7); }
    },
    paint: (m, x, y, z, nx, ny, nz) => { if (m >= 20) return hogPaint(m, x, y, z); if (m === 1) setC(mixC(lin('#79c06a'), lin('#5ba84f'), fbm(x * 3, 2, z * 3, 3)), 0); else if (m === 2) setC(lin('#3f9fcb'), 0.8); else if (m === 3) { const end = abs(nx) > 0.75, r = len2(y - 0.16, z - 0.1); setC(end ? mixC(lin('#eac592'), lin('#b9854c'), 0.5 + 0.5 * sin(r * 70)) : mixC(lin('#9a6238'), lin('#744323'), fbm(x * 2, y * 14, z * 14, 3)), 0.12); } else if (m === 4) setC(mixC(lin('#3f8f4f'), lin('#2c6d3b'), noise(x * 9, y * 9, z * 9)), 0.08); else setC(m === 5 ? lin('#fff6e6') : m === 6 ? lin('#f58da0') : lin('#f2c230'), 0.1); },
  }) },
  serpent: { bg: ['#d06a4c', '#b55236'], cam: [0.3, 2.9, 5.0, 0, 0.32, 0.1, 33], build: () => { const pts = []; for (let i = 0; i <= 26; i++) { const t = i / 26, x = 0.95 * sin(t * 8.2 + 2.6) * (1 - t * 0.45), z = -1.45 + t * 2.15; pts.push([x, z]); } return {
    put: (x, y, z, put) => {
      let d = 9, k = 0; for (let i = 0; i < 26; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], r = 0.1 + 0.13 * smooth(0, 0.45, i / 26); if (abs(z - az) > 1.1) continue; const q = sdCap(x, y - r, z, ax, 0, az, bx, 0, bz, r); if (q < d) { d = q; k = i; } }
      put(d, k % 4 < 2 ? 1 : 2);
      const [hx, hz] = pts[26]; const px = x - hx - 0.02, pz = z - hz - 0.05; put(len3(px, (y - 0.36) / 0.9, pz / 1.12) * 0.9 - 0.29, 1);
      for (const s of [-1, 1]) { put(len3(px - s * 0.16, y - 0.6, pz - 0.08) - 0.11, 3); put(len3(px - s * 0.17, y - 0.63, pz - 0.165) - 0.055, 4); }
      put(sdBox(px, y - 0.28, pz - 0.42, 0.028, 0.012, 0.13, 0.01), 5);
      apple((x - 0.82) * 1.12, y * 1.12, (z - 1.0) * 1.12, (q, m) => put(q / 1.12, m));
    },
    paint: (m, x, y, z) => { if (m >= 30) return applePaint(m, x, y); setC(m === 1 ? lin('#3f9a55') : m === 2 ? lin('#8fce5c') : m === 3 ? [0.95, 0.95, 0.92] : m === 4 ? lin('#1a1e2a') : lin('#d6323a'), m === 5 ? 0.1 : 0.5); },
  }; } },
  cascade: { bg: ['#2f8a86', '#1f6f6d'], cam: [0.7, 1.9, 5.3, 0, 0.98, 0, 33], build: async () => { const g = {}; for (const k in mark) g[k] = await texture(wrap(mark[k]), 128, 128); const map = { '-1,0': 'leaf', '0,0': 'leaf', '1,0': 'drop', '-1,1': 'sun', '1,1': 'leaf', '-1,2': 'sun', '0,3': 'drop', '1,3': 'drop', '1,4': 'drop' }; const col = { leaf: '#4f9a4f', drop: '#2f78bd', sun: '#f0a92c', stone: '#8b94a3' }; const names = Object.keys(col); return {
    put: (x, y, z, put) => { for (const key in map) { const [i, j] = key.split(',').map(Number); const lift = j >= 3 ? 0.16 : 0; put(sdBox(x - i * 0.52, y - 0.27 - j * 0.52 - lift, z, 0.25, 0.25, 0.25, 0.07), 10 + names.indexOf(map[key])); } },
    paint: (m, x, y, z, nx, ny, nz) => { const n = names[m - 10], base = lin(col[n]); if (nz > 0.7) { const lift = y > 1.68 ? 0.16 : 0; const i = Math.round(x / 0.52), j = floor((y - lift) / 0.52); decal(g[n], (x - i * 0.52) / 0.42 + 0.5, 0.5 - (y - lift - 0.27 - j * 0.52) / 0.42, base, 0.5); } else setC(base, 0.5); },
  }; } },
  solitaire: solitaire('R', 'D'),
  'solitaire-en': solitaire('K', 'Q'),
  paires: { bg: ['#c0607c', '#a34763'], cam: [0, 2.1, 5.0, 0, 0.72, 0, 33], build: async () => { const f = await texture(butterfly('#3f7fc4', '#f0a92c'), 230, 322), b = await texture(cardBack(230, 322, '#25456f', '#2f5a91', '#e0a93b'), 230, 322); const cards = [[-0.66, 0.05, 0.12, 0.42, f, -0.14], [0.66, 0.05, 0.12, -0.42, f, 0.14]]; return {
    put: (x, y, z, put) => {
      // two cards leaning, one lying in front
      cards.forEach(([cx, , cz, yaw, , lean], i) => { let [u, w] = rot(x - cx, z - cz, yaw); let v = y - 0.82; [v, w] = rot(v, w, 0.26); [u, v] = rot(u, v, lean); put(extrude(sdBox2(u, v, 0.56, 0.785, 0.09), w, 0.014, 0.007), 10 + i); });
      const [u, v] = rot(x - 0.05, z - 1.15, 0.5); put(extrude(sdBox2(u, v, 0.5, 0.7, 0.08), y - 0.02, 0.014, 0.007), 20);
    },
    paint: (m, x, y, z, nx, ny, nz) => { if (m === 20) { const [u, v] = rot(x - 0.05, z - 1.15, 0.5); decal(b, u / 1.0 + 0.5, v / 1.4 + 0.5, [0.95, 0.9, 0.82], 0.25); return; } const [cx, , cz, yaw, t, lean] = cards[m - 10]; let [u, w] = rot(x - cx, z - cz, yaw); let v = y - 0.82; [v, w] = rot(v, w, 0.26); [u, v] = rot(u, v, lean); if (w > 0) decal(t, u / 1.12 + 0.5, 0.5 - v / 1.57, [0.95, 0.9, 0.82], 0.16); else setC([0.9, 0.86, 0.78], 0.1); },
  }; } },
  nombres: { bg: ['#d98236', '#bf6a22'], cam: [0.25, 2.5, 5.4, 0, 0.55, 0, 33], build: async () => { const g = []; for (const [k, c] of [['7', '#b0402f'], ['5', '#25456f'], ['+', '#2f7d3f']]) g.push(await texture(glyph(k, c), 128, 128)); const tiles = [[-0.95, 0.22, 0.0, 0.18, '#ffe3b0', 0.4], [0.02, 0.17, 0.28, -0.1, '#cfe8c4', 0.3], [0.98, 0.22, 0.02, -0.2, '#cfe3f4', 0.4]]; const tx = [0, 2, 1]; return {
    put: (x, y, z, put) => {
      tiles.forEach(([cx, h, cz, a, , s], i) => { const [u, v] = rot(x - cx, z - cz, a); put(sdBox(u, y - h * 0.7, v, s + 0.02, h * 0.7, s + 0.02, 0.1), 10 + i); });
      const r = len2(x - 0.05, y - 1.02), a = atan2(y - 1.02, x - 0.05), q = a - (PI * 2 / 6) * floor(a / (PI * 2 / 6) + 0.5), px = r * cos(q) - 0.33, py = r * sin(q); put(len3(px / 1.25, py, (z + 0.95) / 0.55) * 0.55 - 0.115, 20); put(len3(x - 0.05, y - 1.02, (z + 0.9) / 0.8) * 0.8 - 0.17, 21);
      put(sdCap(x, y, z, 0.05, 0, -0.95, 0.05, 0.75, -0.95, 0.045), 22); put(len3((x - 0.32) / 1.7, (y - 0.33) / 0.9 - (x - 0.32) * 0.6, z + 0.95) * 0.6 - 0.07, 22);
    },
    paint: (m, x, y, z, nx, ny) => { if (m >= 20) { setC(m === 20 ? lin('#e4506a') : m === 21 ? lin('#f2c230') : lin('#4f9a4f'), 0.4); return; } const [cx, , cz, a, c, s] = tiles[m - 10], [u, v] = rot(x - cx, z - cz, a); if (ny > 0.7) decal(g[tx[m - 10]], u / (s * 1.7) + 0.5, v / (s * 1.7) + 0.5, lin(c), 0.4); else setC(lin(c), 0.4); },
  }; } },
};
Object.assign(SCENES, more({ glyph, wrap, decal, rot, apple, applePaint, BRASS }));
export const NAMES = Object.keys(SCENES);
export async function cover({ id, night = false } = {}) {
  const def = SCENES[id], o = await def.build(), [b1, b2] = def.bg.map(lin), c = def.cam, F = def.floor?.map(lin), dark = def.night ? 1 : 0;
  const st = { d: 9, m: 0 };
  const put = (d, m) => { if (d < st.d) { st.d = d; st.m = m; } };
  return {
    map: (x, y, z) => { st.d = smin(y, z + 3.4, 1.6); st.m = 0; o.put(x, y, z, put); S.m = st.m; S.d = st.d; return st.d; }, step: 0.8,
    shade: (m, x, y, z, nx, ny, nz) => { if (m === 0) { let c = mixC(b1, b2, smooth(-0.5, 2.5, y + noise(x, y, z) * 0.3)); const f = F ? smooth(0.42, 0.02, y) * (def.floorBack === undefined ? 1 : smooth(def.floorBack - 0.1, def.floorBack + 0.1, z)) : 0; if (f > 0) c = mixC(c, mixC(F[0], F[1], fbm(x * 2, z * 2, 3, 3)), f); setC(c, f > 0.5 ? def.floorGloss ?? 0.05 : 0.05); if (def.stars && y > 0.3) { const u = x * 7, v = y * 7, i = floor(u), j = floor(v), k = rnd(i, j, 5); if (k > 0.8) { const q = smooth(0.16, 0.04, len2(u - i - 0.5, v - j - 0.5) / (0.4 + k * 0.6)); C.er = q * 0.9; C.eg = q * 0.85; C.eb = q; } } return; } o.paint(m, x, y, z, nx, ny, nz); },
    env: (dx, dy, dz) => { const w = smooth(-0.3, 0.9, dy) * 0.55 + 0.12; E.r = w * mix(b1[0], 1, 0.55); E.g = w * mix(b1[1], 1, 0.55); E.b = w * mix(b1[2], 1, 0.6); const u = dx * -0.55 + dy * 0.62 + dz * 0.56; if (u > 0) { const s = (dx * 0.78 + dz * 0.62) / u, t = (dy * 0.75 - dz * 0.45 + dx * 0.4) / u; const k = smooth(0.42, 0.34, abs(s)) * smooth(0.5, 0.42, abs(t)) * smooth(0.02, 0.05, abs(s)) * 4.2; E.r += k; E.g += k * 0.95; E.b += k * 0.86; } },
    lights: [{ dir: [-0.5, 0.68, 0.535], color: def.sun ?? (dark ? [0.95, 1.05, 1.5] : [2.5, 2.2, 1.75]), k: 9, far: 9 }, ...(def.lamps ?? []).map(([x, y, z, color]) => ({ pos: [x, y, z], range: 1.1, color, k: 0 }))], ambient: dark ? { sky: [0.42, 0.48, 0.74], ground: [0.26, 0.26, 0.4] } : { sky: [0.5, 0.56, 0.66], ground: [0.3 + b1[0] * 0.5, 0.26 + b1[1] * 0.5, 0.24 + b1[2] * 0.5] },
    exposure: 0.9, saturation: 0.98, camera: makeCamera({ eye: [c[0], c[1], c[2]], target: [c[3], c[4], c[5]], fov: c[6] }), far: 30, near: 1, mirrorFrom: 0.4, aa: 6,
  };
}
