/** An afternoon of today, in sandstone and zinc. */
import { folk } from './bricksDay';
import { flags } from './bricksFlags';
import { band, lantern } from './bricksTown';
import { chance, hex, mix, type Paint, paints, pick } from '../mason';
import { type Barrier, every, type Extra } from '../street';
import type { Theme } from '../theme';

const WHITE = hex(0xf4f2ec);

/** Boards of a race today: white, a coloured line, and a red one now and then. */
const boards = (paint: Paint, line: Paint, other: Paint): Barrier => (site, from, to, side) => {
  const { m, at, edge } = site;
  const red = Math.round(from / 6) % 5 === 0;
  const [a, b] = [side * edge(from, side), side * edge(to, side)];
  m.use('satin');
  band(site, red ? other : paint, from, to, side, 0, 0.95);
  band(site, red ? paint : line, from, to, side, 0.36, 0.64, 0.01);
  m.face(hex(0x9a9ea2), [0, 1, 0], at(from, a, 0.95), at(to, b, 0.95), at(to, b + side * 0.2, 0.95), at(from, a + side * 0.2, 0.95));
};

/** Newspapers, then posters: the two small green houses of the pavement. */
const kiosks = (green: Paint): Extra => (site) => {
  const { m, theme, detail, at, edge, way } = site;
  if (detail === 0) return;
  every(site, 47, (s, i) => {
    const side = i % 2 ? 1 : -1;
    const [x, y, z] = at(s, side * (edge(s, side) + 2.4), 0.1);
    m.base = [x, y, z];
    m.use('satin');
    const posters = i % 4 < 2;
    m.turn((ring, k) => (ring === 1 ? (posters ? pick(theme.shops.stripes, chance(i, k)) : mix(green, WHITE, 0.6)) : green), [x, y, z], posters ? [[0.78, 0], [0.68, 0.5], [0.68, 3], [0.92, 3.1], [0.8, 3.4], [0.2, 4.2], [0, 4.8]] : [[1.15, 0], [1.1, 1], [1.1, 2.3], [1.55, 2.4], [1.3, 2.75], [0.3, 3.5], [0, 4.2]], detail > 1 ? 10 : 6);
    if (detail < 2) return;
    const [wayX, , wayZ] = way(s);
    const turn = Math.atan2(-wayX, -wayZ);
    for (let k = 0; k < 6; k++) {
      const angle = turn - 1.2 + k * 0.48;
      const r = posters ? 0.7 : 1.13;
      m.box(pick(theme.crowd.paints, chance(k, i)), [x + Math.sin(angle) * r, y + 1.3 + (k % 2) * 0.8, z + Math.cos(angle) * r], [0.36, 0.6, 0.04], angle, 'f');
    }
  }, 20);
};

export const TODAY: Theme = {
  id: 'today',
  mood: {
    key: { direction: [-0.45, 0.72, 0.52], color: [2.5, 2.12, 1.62], soft: 0.14 },
    shadow: 0.94,
    sky: [0.46, 0.53, 0.64],
    bounce: [0.42, 0.37, 0.31],
    rim: { direction: [0.6, 0.35, -0.7], color: [0.25, 0.3, 0.4] },
    window: { direction: [0.35, 0.45, -0.8], outer: 0.86, inner: 0.98, color: [1.6, 1.8, 2.1] },
    occlusion: { radius: 1.6, strength: 0.6 },
    haze: { color: [0.62, 0.72, 0.86], density: 0.0016, start: 60, most: 0.6, sun: [0.1, 0.07, 0.03] },
    exposure: 0.9,
    saturation: 1.12,
    vignette: 0.2,
    shine: 0,
    backdrop: { top: [0.1, 0.24, 0.56], middle: [0.55, 0.72, 0.92], bottom: [0.8, 0.84, 0.86], horizon: 0.52 },
  },
  year: 9999,
  night: false,
  road: { coat: [hex(0x54565a), 'felt'], pavement: [hex(0xa8a297), 'felt'], line: hex(0xe9e8e2), glow: 0, wet: null, kerbs: [hex(0xc8322c), hex(0xece9e2)] },
  walls: paints(0xcdbb98, 0xd6c6a5, 0xc6b38e, 0xd9cbad, 0xc2b091),
  wall: 'matte',
  trim: hex(0xe2d5ba),
  glass: paints(0x2b3540, 0x323d48, 0x232b35, 0x3d4a56),
  frame: hex(0xe9e6df),
  rail: hex(0x1d1f22),
  roof: { paints: paints(0x7d8791, 0x737d88, 0x87909a), material: 'satin', high: 3.4, inset: 1.5 },
  house: { storey: 3.15, ground: 4.7, bay: 2.9, window: [1.25, 2.3], deep: 0.28, added: 0 },
  lit: { share: 0.06, glow: 0.55, paints: paints(0xffdf9e), shops: 0.5 },
  shops: { paints: paints(0x1f3b34, 0x5a1f22, 0x22304a, 0x2a2a2c, 0x6a4a24, 0x35503a), awnings: 0.42, stripes: paints(0x9a2a2c, 0x28493c, 0xd9cdb5, 0x2b3c5c) },
  signs: { paints: paints(0xe8c877), glow: 0.15, hanging: false, words: { fr: ['CAFÉ', 'LIVRES', 'FLEURS', 'MODE', 'HÔTEL', 'PAIN'], en: ['CAFE', 'BOOKS', 'FLOWERS', 'FASHION', 'HOTEL', 'BREAD'] } },
  lamp: lantern(3, hex(0x25332f), 0.2),
  barrier: boards(hex(0xe8e6e0), hex(0x23508e), hex(0xc8322c)),
  person: folk(0, 0.15, 1.05),
  crowd: { density: 1, paints: paints(0x34465e, 0xa8402f, 0xd9d4c8, 0x4c6b52, 0x26282c, 0xc79a3c, 0x6d7f94, 0x8a5a6a) },
  extras: [flags(paints(0x23408e, 0xf2efe6, 0xc8302c)), kiosks(hex(0x24483a))],
  clouds: { paint: [1, 1, 1], strength: 0.09 },
};
