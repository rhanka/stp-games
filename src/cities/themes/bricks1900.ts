/** Bricks of a street around 1900: plane trees and gas lamps in turn, and between them what waits along the pavement. */
import { chance, dim, hex, type Paint, pick, type V } from '../mason';
import { every, type Extra, type Person, type Site } from '../street';
import { ball, folk } from './bricksDay';

const [CREAM, BRASS, TYRE, GLASS] = [hex(0xf1e6cc), hex(0xd9a441), hex(0x2a2624), hex(0x46545a)];
const LEAVES = [hex(0x7f9e4c), hex(0x688a42), hex(0x93ab5c)];
const HORSES = [hex(0x5a3520), hex(0x3a2618), hex(0x9a7650), hex(0xc8c0b2)];

/** A place along the pavement: x to its right, y up, z against the race. */
type Put = (x: number, y: number, z: number) => V;
interface Spot { readonly site: Site; readonly put: Put; readonly turn: number; readonly i: number }

function plane({ site: { m, detail }, put, i }: Spot): void {
  m.use('wood');
  m.turn((ring) => (ring % 2 ? hex(0xd8c9a4) : hex(0xb3a17c)), put(0, 0, 0), detail > 1 ? [[0.26, 0], [0.2, 1.4], [0.18, 2.7], [0.14, 4.6]] : [[0.24, 0], [0.16, 4.6]], detail > 1 ? 6 : 3);
  m.use('leaf');
  for (let k = 0; k < (detail > 1 ? 3 : 1); k++) ball(m, LEAVES[(i + k) % 3], put(Math.sin(k * 2.4 + i) * 0.7, 5.7 + k * 1.3, Math.cos(k * 2.4 + i) * 0.7), 2.1 - k * 0.3, detail > 1 ? 7 : 5, 0.9);
}

/** Posters all around, under a small dome. */
function column({ site: { m, theme, detail }, put, i }: Spot): void {
  const green = hex(0x2c5a44);
  m.use('satin');
  m.turn((ring, k) => (ring === 1 ? pick([...theme.shops.stripes, CREAM], chance(i, k >> 1)) : green), put(0, 0, 0), [[0.85, 0], [0.75, 0.6], [0.75, 3.1], [1, 3.2], [0.85, 3.5], [0.25, 4.2], [0, 4.8]], detail > 1 ? 10 : 6);
}

function wheels({ site: { m, detail }, put }: Spot, paint: Paint, all: readonly (readonly [x: number, z: number, radius: number])[]): void {
  m.use('wood');
  const sides = detail > 1 ? 8 : 6;
  for (const [x, z, r] of all) {
    const rim = (k: number) => put(x, r + Math.sin((k / sides) * Math.PI * 2) * r, z + Math.cos((k / sides) * Math.PI * 2) * r);
    for (let k = 0; k < sides; k++) m.bar(TYRE, rim(k), rim(k + 1), 0.1);
    if (detail > 1) for (let k = 0; k < 3; k++) m.bar(paint, rim(k), rim(k + 4), 0.06);
  }
}
function horse({ site: { m }, put, turn, i }: Spot, x: number, z: number): void {
  const coat = pick(HORSES, chance(i, x, 2));
  m.use('fur');
  for (const [y, along, size] of [[1.2, 0, [0.52, 0.62, 1.5]], [1.75, -0.9, [0.24, 0.75, 0.4]], [1.98, -1.25, [0.2, 0.26, 0.6]]] as const) m.box(coat, put(x, y, z + along), size, turn, 'lrufb');
  for (const side of [-0.17, 0.17]) for (const along of [-0.6, 0.6]) m.box(dim(coat, 0.75), put(x + side, 0.45, z + along), [0.12, 0.9, 0.14], turn, 'lrfb');
}

function cab(spot: Spot): void {
  const { site: { m }, put, turn, i } = spot;
  const body = pick([hex(0x24483a), hex(0x7a2c22), hex(0x2a3a5c)], chance(i, 1));
  m.use('enamel');
  m.box(body, put(0, 1.4, 1), [1.2, 1.35, 1.6], turn, 'lrufb');
  m.use('wood');
  m.box(dim(body, 0.7), put(0, 2.12, 1), [1.35, 0.1, 1.8], turn, 'lruf');
  wheels(spot, hex(0xb5472f), [[0.68, 1.6, 0.55], [-0.68, 1.6, 0.55], [0.66, -0.2, 0.42], [-0.66, -0.2, 0.42]]);
  horse(spot, 0, -2);
}

/** Two rows of seats, one of them under the sky, and two horses. */
function omnibus(spot: Spot): void {
  const { site: { m, detail }, put, turn } = spot;
  m.use('enamel');
  m.box(hex(0x2f6a4c), put(0, 1.15, 1.2), [1.8, 1, 4], turn, 'lrufb');
  m.box(CREAM, put(0, 2.15, 1.2), [1.8, 1, 4], turn, 'lrufb');
  m.box(hex(0x2f6a4c), put(0, 3, 1.2), [1.9, 0.7, 4.2], turn, 'lrufb');
  m.use('satin');
  for (let k = 0; k < 4; k++) m.box(GLASS, put(0, 2.2, -0.3 + k), [1.84, 0.66, 0.72], turn, 'lr');
  m.box(GLASS, put(0, 2.2, 1.2), [1.3, 0.66, 4.04], turn, 'fb');
  m.box(BRASS, put(0, 3, 1.2), [1.94, 0.1, 4.24], turn, 'lrfb');
  if (detail > 1) for (let k = 0; k < 6; k++) site1900(spot.site, put(k % 2 ? 0.45 : -0.45, 2.75, -0.4 + k * 0.65), turn, k);
  wheels(spot, hex(0xe0b03c), [[0.98, 2.4, 0.6], [-0.98, 2.4, 0.6], [0.98, -0.2, 0.45], [-0.98, -0.2, 0.45]]);
  for (const x of [-0.45, 0.45]) horse(spot, x, -2.6);
}
/** Someone who sits up there. */
const site1900 = (site: Site, at: V, turn: number, seed: number) => site.theme.person({ ...site, detail: 2 }, at, [Math.sin(turn), 0, Math.cos(turn)], seed * 7 + 3);

/** One of the first ones: a bench on four thin wheels, a small bonnet, two brass lamps. */
function motor(spot: Spot): void {
  const { site: { m }, put, turn, i } = spot;
  const body = pick([hex(0xb5372a), hex(0x2f5d8a), hex(0xd9a441)], chance(i, 3));
  m.use('enamel');
  m.box(body, put(0, 0.85, 0.1), [1.25, 0.4, 2.7], turn, 'lrufb');
  m.box(body, put(0, 1.1, -0.95), [0.85, 0.5, 0.8], turn, 'lrufb');
  m.use('cloth');
  for (const z of [0.2, 1.2]) {
    m.box(hex(0x4a2c1c), put(0, 1.15, z), [1.15, 0.24, 0.6], turn, 'lrufb');
    m.box(hex(0x4a2c1c), put(0, 1.5, z + 0.32), [1.15, 0.6, 0.16], turn, 'lrufb');
  }
  m.use('satin', 0.2);
  for (const x of [-0.5, 0.5]) m.box(BRASS, put(x, 1.2, -1.4), [0.22, 0.28, 0.2], turn, 'lrufb');
  wheels(spot, TYRE, [[0.7, 1, 0.44], [-0.7, 1, 0.44], [0.7, -1, 0.44], [-0.7, -1, 0.44]]);
}

const [WAIT, ALONG] = [[plane, column, plane, plane, omnibus, plane, plane, motor, plane, plane, cab], 15] as const;
/** One thing in each place, trees above all: nothing stands in something else, and the eye counts them as it goes by. */
export const pavement: Extra = (site) => every(site, ALONG, (s, i) => {
  for (const side of [-1, 1]) {
    const make = WAIT[(((i + (side > 0 ? 5 : 0)) % WAIT.length) + WAIT.length) % WAIT.length];
    if (site.detail === 0 && make !== plane) continue;
    const [x, y, z] = site.at(s, side * (site.edge(s, side) + (make === plane || make === column ? 2.5 : 3.1)), 0.1);
    const [wx, , wz] = site.way(s);
    site.m.base = [x, y, z];
    make({ site, turn: Math.atan2(-wx, -wz), i: i * 2 + side + 1, put: (right, up, back) => [x - wz * right - wx * back, y + up, z + wx * right - wz * back] });
  }
}, ALONG / 2);

/** The public of the time: a parasol here, a child with a hoop there. */
export const promenade: Person = (site, at, back, seed) => {
  const { m, theme, detail } = site;
  const [x, y, z] = at;
  const kind = chance(seed, 20);
  if (detail === 3 && kind < 0.1) {
    const coat = pick([CREAM, hex(0x3f5f8a), hex(0xb5472f)], chance(seed, 21));
    m.base = at;
    m.use('cloth');
    m.turn(coat, at, [[0.24, 0.3], [0.16, 0.72], [0.17, 0.9], [0.05, 1]], 5);
    m.use('skin');
    m.turn(hex(0xe8bd94), [x, y + 0.98, z], [[0.05, 0], [0.12, 0.1], [0, 0.24]], 5);
    m.use('cloth');
    m.turn(CREAM, [x, y + 1.15, z], [[0.2, 0], [0.1, 0.05], [0, 0.12]], 6);
    m.use('wood');
    const hoop = (k: number): V => [x + back[2] * (0.5 + Math.sin(k) * 0.42), y + 0.42 + Math.cos(k) * 0.42, z - back[0] * (0.5 + Math.sin(k) * 0.42)];
    for (let k = 0; k < 8; k++) m.bar(hex(0xc98a3c), hoop((k * Math.PI) / 4), hoop(((k + 1) * Math.PI) / 4), 0.045);
    return;
  }
  strollers(site, at, back, seed);
  if (detail < 2 || kind < 0.82) return;
  const [top, paint] = [y + 2.05, pick([CREAM, hex(0xf0c6c0), hex(0xb9cfe0), theme.shops.stripes[0]], chance(seed, 22))];
  m.use('wood');
  m.bar(hex(0x6a4426), [x, y + 1.2, z], [x, top + 0.3, z], 0.04);
  m.use('cloth');
  m.turn((_, k) => (k % 2 ? paint : CREAM), [x, top, z], [[0.62, 0], [0.4, 0.22], [0, 0.32]], detail > 2 ? 8 : 6);
};
const strollers = folk(0.5, 0.85, 1);
