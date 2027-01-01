/** A plot, read by a theme: walls with their windows, balconies, shops and signs, then the roof. */
import { widthOf, write } from './letters';
import { chance, dim, hex, type Paint, pick, type V } from './mason';
import type { Site } from './street';

/** One side of a plot. */
export interface Front {
  /** The number of the plot: it chooses its paints. */
  readonly id: number;
  /** Height of its walls. */
  readonly high: number;
  readonly a: readonly [x: number, z: number];
  readonly b: readonly [x: number, z: number];
  /** Height of the ground. */
  readonly low: number;
  /** In the first row: signs, shops, light on the pavement. */
  readonly near: boolean;
  /** 1 when the race goes from `a` to `b`, else -1: who comes sees one jamb of each window, and never the other. */
  readonly along: number;
  /** Seen from afar only. */
  readonly plain: boolean;
  /** Built after the year of the theme: a house of the time takes its place. */
  readonly old: boolean;
  /** Metres of roof that its end shows to who comes: none where the next side has a roof of its own, or it hangs in the sky behind a narrow house. */
  readonly end: number;
}

const WHITE = hex(0xffffff);
const BOARD = hex(0x0d0e1a);

/** Places on a wall: `u` metres from its first corner, `y` over the ground, `o` out of it. */
function frameOf({ a, b, low, along }: Front) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [tx, tz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const out: V = [tz, 0, -tx];
  const at = (u: number, y: number, o = 0): V => [a[0] + tx * u + out[0] * o, low + y, a[1] + tz * u + out[2] * o];
  /** Against the race: the side of what stands out that is seen. */
  const back: V = [-tx * along, 0, -tz * along];
  return { long, out, back, at };
}

/** A wall without anything on it. */
export function plain({ m, theme }: Site, front: Front): void {
  const { at, long, out } = frameOf(front);
  m.base = at(0, 0);
  m.use(theme.wall, 0, front.id % 7);
  m.face(dim(pick(theme.walls, chance(front.id, 5)), 0.9), out, at(0, -2), at(long, -2), at(long, front.high), at(0, front.high));
}

export function facade(site: Site, front: Front): void {
  const { m, theme, detail, glows, language } = site;
  const { house, lit, real, shops, signs, trim } = theme;
  const { id, near, along, high } = front;
  const { long, out, back, at } = frameOf(front);
  const wall = pick(theme.walls, chance(id, 5));
  const face = (paint: Paint, u0: number, u1: number, y0: number, y1: number, o: number) => m.face(paint, out, at(u0, y0, o), at(u1, y0, o), at(u1, y1, o), at(u0, y1, o));
  const under = (paint: Paint, u0: number, u1: number, y: number, o0: number, o1: number) => m.face(paint, [0, -1, 0], at(u0, y, o0), at(u1, y, o0), at(u1, y, o1), at(u0, y, o1));
  const jamb = (paint: Paint, u: number, y0: number, y1: number, o0: number, o1: number) => m.face(paint, back, at(u, y0, o0), at(u, y1, o0), at(u, y1, o1), at(u, y0, o1));
  /** What stands out of a wall: its front, what is seen from below, and the end that who comes sees. */
  const slab = (paint: Paint, u0: number, u1: number, y0: number, y1: number, o: number, end = false) => {
    face(paint, u0, u1, y0, y1, o);
    under(paint, u0, u1, y0, 0, o);
    if (end) jamb(paint, along > 0 ? u0 : u1, y0, y1, 0, o);
  };
  const stone = () => m.use(theme.wall, 0, id % 7);

  m.base = at(long / 2, high / 2);
  const storeys = Math.max(1, Math.round((high - house.ground) / house.storey));
  const tall = (high - house.ground) / storeys;
  const bays = Math.max(1, Math.round(long / house.bay));
  const bay = long / bays;
  const wide = Math.min(house.window[0], bay * 0.62);
  /** The windows are holes in the wall: near the eye. */
  const cut = detail > 1;
  stone();
  if (!cut) face(wall, 0, long, house.ground, high, 0);
  for (let k = 0; k < storeys; k++) {
    const y0 = house.ground + k * tall;
    const w0 = y0 + tall * 0.1;
    const w1 = w0 + Math.min(house.window[1], tall * 0.78);
    if (cut) {
      stone();
      face(wall, 0, long, y0, w0, 0);
      face(wall, 0, long, w1, y0 + tall, 0);
      for (let i = 0; i <= bays; i++) face(wall, i ? (i - 0.5) * bay + wide / 2 : 0, i < bays ? (i + 0.5) * bay - wide / 2 : long, w0, w1, 0);
    }
    const running = storeys > 3 && (k === 1 || k === storeys - 2);
    for (let i = 0; i < bays; i++) {
      const middle = (i + 0.5) * bay;
      const [u0, u1] = [middle - wide / 2, middle + wide / 2];
      const light = chance(id, k, i, 11) < lit.share;
      const deep = cut ? -house.deep : 0.02;
      if (cut) {
        stone();
        jamb(dim(wall, 0.93), along > 0 ? u1 : u0, w0, w1, deep, 0);
        // By day one would see the sky between the wall and the glass, when the eye looks back: before the start and on the podium.
        if (!theme.night && detail > 2) {
          const u = along > 0 ? u0 : u1;
          m.face(dim(wall, 0.93), [-back[0], 0, -back[2]], at(u, w0, deep), at(u, w1, deep), at(u, w1, 0), at(u, w0, 0));
        }
        under(dim(wall, 0.9), u0, u1, w1, deep, 0);
      } else if (!theme.night && detail > 0) {
        stone();
        face(trim, u0 - 0.16, u1 + 0.16, w0 - 0.05, w1 + 0.25, 0.01);
      }
      if (light || !theme.night || cut) {
        if (light) m.use('enamel', lit.glow * (0.5 + chance(id, k, i) * 0.9));
        else m.use('glass');
        face(light ? pick(lit.paints, chance(id, i, k, 3)) : pick(theme.glass, chance(i, k, id)), u0, u1, w0, w1, deep);
      }
      if (!cut) continue;
      if (light || !theme.night) {
        m.use('satin');
        face(theme.frame, middle - 0.04, middle + 0.04, w0, w1, deep + 0.03);
        face(theme.frame, u0, u1, w0 + (w1 - w0) * 0.7, w0 + (w1 - w0) * 0.7 + 0.07, deep + 0.03);
      }
      if (detail > 2 || !theme.night) {
        stone();
        slab(trim, u0 - 0.24, u1 + 0.24, w1 + 0.06, w1 + 0.26, k < 2 ? 0.26 : 0.12);
      }
      if (!running && k < Math.min(storeys - 1, 4)) { // a small rail before each window
        m.use('satin');
        face(theme.rail, u0, u1, w0 + 0.84, w0 + 0.91, 0.12);
        const bar = (wide - 0.03) / 6;
        if (detail > 2) for (let j = 0; j <= 6; j++) face(theme.rail, u0 + bar * j, u0 + bar * j + 0.03, w0 + 0.05, w0 + 0.86, 0.12);
        else face(theme.rail, u0, u1, w0 + 0.3, w0 + 0.55, 0.12);
      }
    }
    if (running) {
      stone();
      slab(trim, 0, long, y0 - 0.12, y0 + 0.1, 0.85, cut);
      m.use('satin');
      if (detail > 0) face(theme.rail, 0, long, y0 + 0.98, y0 + 1.06, 0.8);
      const bars = Math.round(long / 0.3);
      if (detail > 2) for (let j = 0; j <= bars; j++) face(theme.rail, ((long - 0.04) * j) / bars, ((long - 0.04) * j) / bars + 0.04, y0 + 0.1, y0 + 1, 0.8);
      else if (detail > 0) face(theme.rail, 0, long, y0 + 0.36, y0 + 0.66, 0.8);
      if (real) {
        stone();
        face(dim(wall, 0.74), 0, long, y0 - 0.62, y0 - 0.12, 0.05);
      }
      if (signs.hanging && near && (k === 1 || id % 2)) {
        m.use('enamel', 1.7);
        face(pick(signs.paints, chance(id, 21)), 0, long, y0 - 0.21, y0 - 0.1, 0.87);
      }
    } else if (cut) {
      stone();
      slab(trim, 0, long, y0 - 0.1, y0 + 0.06, 0.1);
    } else if (real && detail) {
      stone();
      face(trim, 0, long, y0 - 0.1, y0 + 0.08, 0.06);
    }
  }
  stone();
  slab(trim, 0, long, high - 0.3, high + 0.04, 0.6, detail > 0);
  if (real) face(dim(wall, 0.72), 0, long, high - 0.85, high - 0.3, 0.05);

  // The ground is darker at the foot of the wall.
  if (real && near) {
    m.use('felt');
    for (const [tone, o] of [[0.82, 1.6], [0.6, 0.6]]) m.face(dim(theme.road.pavement[0], tone), [0, 1, 0], at(0, 0.14 + o * 0.005, o), at(long, 0.14 + o * 0.005, o), at(long, 0.15), at(0, 0.15));
    stone();
  }

  // The ground floor: shops.
  const count = Math.max(1, Math.round(long / 8.7));
  const room = long / count;
  const top = house.ground - 1.1;
  /** The fronts of the first row are open today, near and far. */
  const open = cut || (real && near && detail > 0);
  const lintel = house.ground - 0.35;
  face(wall, 0, long, lintel, house.ground, 0);
  for (let i = 0; i < count; i++) {
    const [a0, a1] = [i * room + 0.45, (i + 1) * room - 0.45];
    const inside = chance(id, i, 8);
    const paint = pick(shops.paints, chance(id, i, 31));
    stone();
    if (a1 - a0 < 1) {
      face(wall, i * room, (i + 1) * room, -2, lintel, 0);
      continue;
    }
    face(wall, a0 - 0.45, a0, -2, lintel, 0.1);
    face(wall, a1, a1 + 0.45, -2, lintel, 0.1);
    m.use('satin');
    slab(paint, a0, a1, top, lintel, 0.14);
    face(paint, a0, a1, -2, 0.55, 0);
    m.use('enamel', lit.shops * (0.6 + inside * 0.7));
    face(theme.night ? dim(pick(lit.paints, inside), 0.55) : real ? pick(theme.glass, inside) : hex(0x9a7a50), a0, a1, 0.55, top, cut ? -0.25 : 0);
    if (real && open) {
      // What is in the window, and, near the eye, lamps on their rail.
      m.use('matte');
      face(hex(0x947148), a0, a1, 0.55, 1.35, cut ? -0.18 : 0.06);
      if (cut) {
        face(theme.rail, a0, a1, 2.82, 2.9, -0.16);
        m.use('matte', 0.5);
        for (let u = a0 + 0.7; u < a1 - 0.3; u += 1.6) face(hex(0xffd48d), u, u + 0.24, 2.62, 2.82, -0.16);
      }
    }
    if (open) {
      m.use('satin');
      if (detail > 2) for (let u = a0 + 0.3, j = 0; u < a1 - 0.7; u += 0.9, j++) face(pick(theme.crowd.paints, chance(j, i, id)), u, u + 0.45, 0.55, 0.9 + chance(id, i, j) * 1.3, -0.2);
      const parts = Math.max(2, Math.round((a1 - a0) / 2));
      const post = (a1 - a0 - 0.12) / parts;
      for (let j = 0; j <= parts; j++) face(paint, a0 + post * j, a0 + post * j + 0.12, 0.55, top, real ? 0.12 : 0);
      face(paint, a0, a1, top - 0.62, top - 0.54, real ? 0.12 : 0);
    }
    if (!near) continue;
    const word = pick(signs.words[language], chance(id, i, 41));
    const color = pick(signs.paints, chance(id, i, 51));
    const [size, middle] = [0.5, (a0 + a1) / 2];
    const reach = widthOf(word, size) / 2;
    if (reach * 2 < a1 - a0 && detail > 0) {
      m.use('enamel', signs.glow);
      // Seen from the street, a wall goes from right to left.
      if (cut) write(m, word, size, 0.08, color, out, (u, v) => at(middle + reach - u, top + 0.12 + v, 0.2));
      else face(color, middle - reach, middle + reach, top + 0.25, top + 0.4, 0.2);
    }
    if (theme.night && detail > 0) glows.push({ at: at(middle, 0.16, 3), size: 8, paint: color, strength: 0.2, flat: true });
    if (open && chance(id, i, 61) < shops.awnings) {
      const stripe = pick(shops.stripes, chance(id, i, 71));
      const parts = Math.max(3, Math.round((a1 - a0) / (cut ? 0.6 : 1.2)));
      m.use('cloth', theme.night ? 0.5 : 0);
      for (let j = 0; j < parts; j++) {
        const [u0, u1] = [a0 + ((a1 - a0) * j) / parts, a0 + ((a1 - a0) * (j + 1)) / parts];
        const cloth = j % 2 ? WHITE : stripe;
        m.face(cloth, [out[0], 1, out[2]], at(u0, top, 0.15), at(u1, top, 0.15), at(u1, top - 0.75, 1.7), at(u0, top - 0.75, 1.7));
        face(cloth, u0, u1, top - 1, top - 0.75, 1.7);
      }
    }
  }

  if (!near || !signs.hanging || long < 7) return;
  for (let i = 0; i < Math.max(1, Math.floor(long / 13)); i++) {
    const word = pick(signs.words[language], chance(id, i, 82));
    const size = 1.15 + chance(id, i, 83) * 0.7;
    const drop = word.length * size * 1.35 + 0.6;
    const u = 2 + chance(id, i, 81) * (long - 4);
    const y = Math.min(high - 0.5, 7 + drop + chance(id, i, 84) * 6);
    if (y - drop < 4) continue;
    const [color, edge] = [pick(signs.paints, chance(id, i, 85)), pick(signs.paints, chance(id, i, 86))];
    const [o0, o1] = [0.5, 1 + size];
    const side = u - along * 0.17;
    const proud = side - along * 0.02;
    m.use('satin');
    jamb(BOARD, side, y - drop, y, o0, o1);
    face(BOARD, u - 0.17, u + 0.17, y - drop, y, o1);
    m.use('enamel', signs.glow);
    // Who comes along the wall reads from the street to the wall on one side of the road, and from the wall to the street on the other.
    if (detail > 0) {
      write(m, word, size, size * 0.13, color, back, (x, v) => at(proud, y - size - 0.35 + v, along > 0 ? o1 - 0.3 - x : o0 + 0.3 + x), true);
      for (const [p, q, v0, v1] of [[o0, o0 + 0.07, y - drop, y], [o1 - 0.07, o1, y - drop, y], [o0, o1, y - 0.07, y], [o0, o1, y - drop, y - drop + 0.07]]) jamb(edge, proud, v0, v1, p, q);
      glows.push({ at: at(u, y - drop / 2, (o0 + o1) / 2), size: drop * 1.7, paint: color, strength: 0.2 }, { at: at(u, 0.16, 4.5), size: 11, paint: color, strength: 0.3, flat: true });
    } else jamb(color, proud, y - drop + 0.5, y - 0.5, o0 + 0.5, o1 - 0.5);
  }
}

/** The slope of the roof over one side, with its windows. Its flat top is over every eye. */
export function roof({ m, theme, detail }: Site, front: Front): void {
  const { roof: { high: rise, inset, material, paints }, house, lit, real, trim } = theme;
  const { long, out, back, at } = frameOf(front);
  const { id, along, high, end: deep } = front;
  const paint = pick(paints, chance(id, 7));
  m.base = at(long / 2, high);
  m.use(material, 0, id % 5);
  m.face(paint, [out[0], 0.4, out[2]], at(0, high), at(long, high), at(long, high + rise, -inset), at(0, high + rise, -inset));
  const end = along > 0 ? 0 : long;
  if (deep > 0) m.face(paint, back, at(end, high), at(end, high + rise, -inset), at(end, high + rise, -inset - deep), at(end, high, -deep));
  // The chimneys of a party wall: a thin stack across the house, and its pots.
  if (real) for (let u = along > 0 ? 0.5 : long - 0.5, k = 0; k < (long > 15 && detail > 0 ? 2 : 1); k++, u += along * 9) {
    const [low, top] = [high + rise * 0.5, high + rise + 1.2 + chance(id, k, 9)];
    const stack = (color: Paint, y0: number, y1: number, o0: number, o1: number) => {
      m.face(color, back, at(u, y0, o0), at(u, y1, o0), at(u, y1, o1), at(u, y0, o1));
      m.face(color, out, at(u, y0, o0), at(u + along * 0.6, y0, o0), at(u + along * 0.6, y1, o0), at(u, y1, o0));
    };
    m.use('matte');
    stack(dim(trim, 0.8), low, top, -0.9, -4.4);
    const pots = [0, 2, 2, 4][detail];
    for (let i = 0; i < pots; i++) stack(hex(0xa5623f), top, top + 0.55, -1.1 - (i * 3.4) / pots, -1 - ((i + 0.5) * 3.4) / pots);
  }
  const bays = Math.max(1, Math.round(long / house.bay));
  const wide = Math.min(house.window[0], (long / bays) * 0.6);
  const tall = rise * 0.62;
  const [y0, y1] = [high + 0.25, high + 0.25 + tall];
  for (let i = 0; i < bays; i++) {
    const light = chance(id, i, 13) < lit.share * 1.3;
    if (!light && detail < (theme.night ? 2 : 1)) continue;
    const u = (i + 0.5) * (long / bays);
    const quad = (color: Paint, half: number, low: number, up: number, o: number) => m.face(color, out, at(u - half, low, o), at(u + half, low, o), at(u + half, up, o), at(u - half, up, o));
    if (detail > 1) {
      m.use('matte');
      quad(trim, wide * 0.66, y0, y1, 0.02);
      m.face(trim, out, at(u - wide * 0.8, y1, 0.04), at(u + wide * 0.8, y1, 0.04), at(u, y1 + tall * 0.28, 0.04));
      const cheek = u - along * wide * 0.66;
      m.use(material);
      m.face(paint, back, at(cheek, y0, 0.02), at(cheek, y1, 0.02), at(cheek, y1, -inset));
    }
    if (real && detail === 1) {
      m.use('matte');
      quad(trim, wide * 0.66, y0, y1, 0.02);
    }
    if (light) m.use('enamel', lit.glow);
    else m.use('glass');
    quad(light ? pick(lit.paints, chance(i, id)) : theme.glass[0], wide * 0.48, y0 + 0.15, y0 + tall * 0.88, 0.05);
  }
}

/** Storeys that a later age has put on top, set back from the street. */
export function added({ m, theme, detail }: Site, front: Front): void {
  const { long, out, back, at } = frameOf(front);
  const { id, along } = front;
  const count = 2 + Math.floor(chance(id, 15) * (theme.house.added - 1));
  const low = front.high + theme.roof.high;
  const [u0, u1, tall] = [long * 0.14, long * 0.86, count * 3.4];
  const [set, deep] = [-4.5, 12];
  const wall = dim(pick(theme.walls, chance(id, 16)), 0.55);
  const neon = pick(theme.signs.paints, chance(id, 17));
  const end = along > 0 ? u0 : u1;
  const proud = end - along * 0.03;
  m.base = at(long / 2, low);
  m.use('satin');
  m.face(wall, out, at(u0, low, set), at(u1, low, set), at(u1, low + tall, set), at(u0, low + tall, set));
  m.face(wall, back, at(end, low, set), at(end, low + tall, set), at(end, low + tall, set - deep), at(end, low, set - deep));
  const step = detail > 1 ? 2 : 4;
  for (let k = 0; k < count; k++) {
    const [y0, y1] = [low + k * 3.4 + 1, low + k * 3.4 + 2.7];
    for (let u = u0 + 0.4, i = 0; u < u1 - step * 0.8; u += step, i++) {
      if (chance(id, k, i, 18) > 0.5) continue;
      m.use('enamel', 0.5 + chance(k, i, id) * 1.4);
      m.face(pick(theme.lit.paints, chance(k, i, id, 2)), out, at(u, y0, set + 0.03), at(u + step * 0.75, y0, set + 0.03), at(u + step * 0.75, y1, set + 0.03), at(u, y1, set + 0.03));
    }
    for (let o = set - 0.4, i = 0; o > set - deep + step * 0.8; o -= step, i++) {
      if (chance(id, k, i, 19) > 0.5) continue;
      m.use('enamel', 0.5 + chance(k, i, id, 4) * 1.4);
      m.face(pick(theme.lit.paints, chance(k, i, id, 5)), back, at(proud, y0, o), at(proud, y1, o), at(proud, y1, o - step * 0.75), at(proud, y0, o - step * 0.75));
    }
  }
  m.use('enamel', 2);
  m.face(neon, out, at(u0, low + tall - 0.2, set + 0.05), at(u1, low + tall - 0.2, set + 0.05), at(u1, low + tall, set + 0.05), at(u0, low + tall, set + 0.05));
  m.face(neon, out, at(end - 0.1, low, set + 0.05), at(end + 0.1, low, set + 0.05), at(end + 0.1, low + tall, set + 0.05), at(end - 0.1, low + tall, set + 0.05));
}
