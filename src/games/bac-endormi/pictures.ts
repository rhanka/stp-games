/** The two banks of the river, from dusk to night. Each picture follows what the player has done: `see.has`. */
import type { Color, Renderer } from '../../gl/types';
import { bend, blend, faded, glow, grain, hanging, ink, lantern, type Lit, oval, planks, ridge, shadeAcross, shadeDown, strand, vignette, water, WORLD } from '../../narrative/paint';
import type { Picture, Seen } from '../../narrative/picture';

const WIDE = WORLD.right - WORLD.left;
const EMBER = ink('#ffb765');
const RIM = ink('#ffcf94');
const DEEP = ink('#0a101d');
const WOOD = ink('#5d4431');
const OLD_WOOD = ink('#43352c');
const IRON = ink('#7f8b9c');
const DARK = ink('#05070d');
const GRASS = ink('#1d2c26');
const REED = ink('#33452f');
const PAPER = ink('#e8d6b0');

// 1. The sky, the river and the banks

const DUSK = [[0, ink('#141b38')], [0.3, ink('#2f3560')], [0.55, ink('#7b4c70')], [0.76, ink('#d97f5d')], [0.92, ink('#ffc27b')], [1, ink('#ffd998')]] as const;
const RIVER = [[0, ink('#e39a68')], [0.1, ink('#a96367')], [0.32, ink('#4c426b')], [0.65, ink('#1f2a4c')], [1, ink('#0c1428')]] as const;
const NIGHT = [[0, ink('#050a1b')], [0.5, ink('#101c3d')], [0.85, ink('#283561')], [1, ink('#46466f')]] as const;
const BLACK_WATER = [[0, ink('#2b3057')], [0.2, ink('#161f41')], [1, ink('#040814')]] as const;

function sky(r: Renderer, horizon: number, see: Seen, night = false) {
  shadeDown(r, WORLD.left, WORLD.top, WIDE, horizon - WORLD.top + 1, night ? NIGHT : DUSK, 90);
  for (let i = 0; i < (night ? 110 : 34); i++) {
    const y = WORLD.top + grain(i, 2) ** 1.4 * (horizon - WORLD.top) * (night ? 0.85 : 0.45);
    const shine = 0.35 + 0.35 * Math.sin(see.time * 0.8 + i * 2.1);
    r.circle(WORLD.left + grain(i, 1) * WIDE, y, 0.35 + 0.6 * grain(i, 4), [1, 0.95, 0.85, shine * (night ? 1 : 0.7)]);
  }
  if (night) return;
  // Long clouds, lit from under.
  for (let i = 0; i < 13; i++) {
    const y = horizon - 26 - grain(i, 11) * 92;
    const x = WORLD.left + ((grain(i, 12) * 700 + see.time * 0.7) % 700);
    const long = 40 + grain(i, 13) * 80;
    oval(r, x, y, long, 2.2 + grain(i, 14) * 2.6, [0.16, 0.13, 0.26, 0.28]);
    oval(r, x + 4, y + 1.7, long * 0.8, 1.1, [1, 0.62, 0.45, 0.42]);
  }
}

function river(r: Renderer, horizon: number, see: Seen, lights: readonly Lit[] = []) {
  water(r, horizon, RIVER, ink('#ffd2a0'), see.time, lights);
}

function farBank(r: Renderer, horizon: number) {
  ridge(r, horizon + 2, 34, 1.4, ink('#5a4263'), horizon + 1, 0.04);
  ridge(r, horizon + 2, 18, 4.1, ink('#342c4b'), horizon + 1, 0.22);
}

/** Grass and earth in front, with blades against the light. */
function bank(r: Renderer, y: number, from = WORLD.left, to = WORLD.right, tone: Color = GRASS) {
  shadeDown(r, from, y, to - from, WORLD.bottom - y, [[0, blend(tone, EMBER, 0.12)], [0.18, tone], [1, DEEP]]);
  const count = Math.round((to - from) / 4);
  for (let i = 0; i < count; i++) {
    const x = from + i * 4 + grain(i, 21) * 4;
    const high = 4 + grain(i, 22) * 8;
    r.poly([x - 1, y + 2, x + 1.2, y + 2, x + (grain(i, 23) - 0.5) * 6, y - high], blend(tone, EMBER, 0.05 + 0.25 * grain(i, 24)));
  }
}

function reeds(r: Renderer, x: number, y: number, width: number, height: number, count: number, see: Seen, seed: number) {
  oval(r, x + width / 2, y, width * 0.62, 5, [0.03, 0.05, 0.1, 0.55]);
  for (let i = 0; i < count; i++) {
    const at = x + (i / count) * width + grain(i, seed) * 5;
    const high = height * (0.6 + 0.4 * grain(i, seed + 1));
    const sway = Math.sin(see.time * 0.8 + i) * 1.6 + (grain(i, seed + 2) - 0.5) * 12;
    const tone = blend(REED, RIM, 0.05 + 0.28 * grain(i, seed + 3));
    strand(r, bend([at, y], [at, y - high * 0.6], [at + sway, y - high], 6), 1.7, tone, 0.7);
    if (i % 3 === 0) r.line(at + sway * 0.8, y - high * 0.9, at + sway, y - high - 5, 3, ink('#6b4226'));
  }
}

// 2. Things

/** A duck that swims, from the side. */
function duck(r: Renderer, x: number, y: number, size: number, see: Seen, left = false) {
  const way = left ? -1 : 1;
  const top = y + Math.sin(see.time * 1.1 + x) * 0.5 * size;
  oval(r, x, y + 5.5 * size, 11 * size, 1.5 * size, [0.04, 0.06, 0.13, 0.5]);
  r.poly([x - way * 8 * size, top + 1 * size, x - way * 14 * size, top - 5 * size, x - way * 5 * size, top - 3 * size], ink('#3d3a3c'));
  oval(r, x, top, 10 * size, 5 * size, ink('#8c8279'));
  oval(r, x - way * 1.5 * size, top - 1 * size, 6.5 * size, 3.2 * size, ink('#5b5550'), -way * 0.15);
  oval(r, x + way * 6 * size, top - 1 * size, 4.6 * size, 4.4 * size, ink('#7a4630'));
  r.poly([x + way * 5 * size, top - 1 * size, x + way * 9.5 * size, top - 2 * size, x + way * 10.5 * size, top - 9 * size, x + way * 6 * size, top - 9 * size], ink('#1f6a55'));
  r.rect(x + way * 7.6 * size - 2.6 * size, top - 3.4 * size, 5.2 * size, 1.2 * size, ink('#f0e8d8'));
  r.circle(x + way * 8.4 * size, top - 9.5 * size, 3.8 * size, ink('#247a60'));
  r.circle(x + way * 7.6 * size, top - 11 * size, 1.9 * size, [0.65, 0.95, 0.75, 0.35]);
  r.poly([x + way * 11 * size, top - 10.6 * size, x + way * 17 * size, top - 8.6 * size, x + way * 11 * size, top - 7.4 * size], ink('#e6a13c'));
  r.circle(x + way * 9.6 * size, top - 10.4 * size, 0.8 * size, DARK);
}

function lily(r: Renderer, x: number, y: number, size: number, open: boolean) {
  oval(r, x, y + 2 * size, 17 * size, 5 * size, [0.03, 0.06, 0.12, 0.5]);
  oval(r, x, y, 16 * size, 5 * size, ink('#2d5a44'));
  oval(r, x - 2 * size, y - 0.7 * size, 13 * size, 3.6 * size, ink('#4b7d59'));
  r.poly([x, y, x + 16 * size, y - 1.5 * size, x + 15 * size, y + 2.6 * size], ink('#1a2949'));
  if (open) {
    for (const [far, wide, tone] of [[11, 3.4, '#d98ba6'], [8, 3.2, '#f2b3c4'], [4.5, 2.8, '#ffdfe4']] as const) {
      for (let i = 0; i < 7; i++) {
        const angle = Math.PI + (i / 6) * Math.PI;
        const [px, py] = [x + Math.cos(angle) * far * size, y - 2 * size + Math.sin(angle) * far * 0.95 * size];
        r.poly([x - 1.5 * size, y - 1 * size, (x + px) / 2 - Math.sin(angle) * wide * size, (y + py) / 2 + Math.cos(angle) * wide * size, px, py,
          (x + px) / 2 + Math.sin(angle) * wide * size, (y + py) / 2 - Math.cos(angle) * wide * size], ink(tone));
      }
    }
    r.circle(x, y - 3 * size, 2 * size, ink('#ffc857'));
    return;
  }
  strand(r, [[x, y], [x + 1 * size, y - 6 * size]], 1.6 * size, ink('#5a7a4c'));
  for (const [dx, tone] of [[-3, '#7f9a64'], [3, '#6a8757'], [0, '#e6a2b6']] as const) {
    r.poly([x + dx * size - 2.4 * size, y - 6 * size, x + 1 * size, y - 19 * size, x + dx * size + 2.4 * size, y - 6 * size], ink(tone));
  }
}

/** A sun, a bird, a leaf or a wave, as they are painted and carved on both banks. */
export function sign(r: Renderer, which: string, x: number, y: number, size: number, color: Color, width = size * 0.13) {
  if (which === 'soleil') {
    r.circle(x, y, size * 0.46, color);
    for (let i = 0; i < 8; i++) {
      const [a, b] = [Math.cos((i / 8) * Math.PI * 2), Math.sin((i / 8) * Math.PI * 2)];
      r.line(x + a * size * 0.65, y + b * size * 0.65, x + a * size, y + b * size, width, color);
    }
  } else if (which === 'oiseau') {
    strand(r, bend([x - size, y - size * 0.35], [x - size * 0.4, y - size * 0.75], [x, y + size * 0.3]), width, color, width * 1.5);
    strand(r, bend([x + size, y - size * 0.35], [x + size * 0.4, y - size * 0.75], [x, y + size * 0.3]), width, color, width * 1.5);
  } else if (which === 'feuille') {
    r.poly([x - size, y + size * 0.2, x - size * 0.4, y - size * 0.5, x + size * 0.4, y - size * 0.55, x + size, y - size * 0.1, x + size * 0.3, y + size * 0.45, x - size * 0.4, y + size * 0.5], color);
    r.line(x - size * 1.25, y + size * 0.4, x + size * 0.7, y - size * 0.1, width * 0.7, [0.05, 0.07, 0.1, 0.55]);
  } else {
    for (const dy of [-0.3, 0.35]) for (const dx of [-0.67, 0, 0.67]) {
      strand(r, bend([x + (dx - 0.33) * size, y + dy * size], [x + dx * size, y + (dy - 0.6) * size], [x + (dx + 0.33) * size, y + dy * size], 6), width, color);
    }
  }
}

type Player = 'gus' | 'rosa' | 'omar' | 'lili';
const COATS: Readonly<Record<Player, readonly [coat: string, hair: string, skin: string, height: number]>> = {
  gus: ['#8c3a37', '#2a1d18', '#c68a62', 1.06], rosa: ['#2f6470', '#74331f', '#e0ab84', 0.86], omar: ['#8a6a2c', '#1b1a20', '#96623f', 1.02], lili: ['#5a4682', '#caa35b', '#edc29b', 0.95],
};
const BRASS = ink('#d8a546');

/** One of the band, against the light, standing or sitting. `y` is the ground. */
function player(r: Renderer, who: Player, x: number, y: number, size: number, see: Seen, { seated = false, plays = false } = {}) {
  const [coatInk, hair, skin, tall] = COATS[who];
  const s = size * tall;
  const beat = plays ? Math.sin(see.time * 5 + x) * 0.7 * s : Math.sin(see.time * 1.1 + x) * 0.25 * s;
  const coat = ink(coatInk);
  const shade = blend(coat, DEEP, 0.5);
  const hip = y - (seated ? 9 : 20) * s;
  const neck = hip - 21 * s + beat * 0.4;
  oval(r, x, y, 11 * s, 2 * s, [0, 0, 0.03, 0.45]);
  // Legs
  const trousers = ink('#1b2133');
  for (const side of [-1, 1]) {
    if (seated) {
      r.line(x + side * 3 * s, hip, x + side * 6.5 * s, hip + 1 * s, 5 * s, trousers);
      r.line(x + side * 6.5 * s, hip + 1 * s, x + side * 6.5 * s, y - 1 * s, 4.4 * s, trousers);
    } else r.line(x + side * 2.8 * s, hip - 2 * s, x + side * 3.4 * s, y - 1.5 * s, 4.8 * s, trousers);
    r.rect(x + side * (seated ? 6.5 : 3.4) * s - 3 * s + side * s, y - 3 * s, 6.4 * s, 3 * s, ink('#0c0e16'), { radius: 1.4 * s });
  }
  // Coat
  r.poly([x - 6.6 * s, neck + 3 * s, x + 6.6 * s, neck + 3 * s, x + 8 * s, hip + 5 * s, x - 8 * s, hip + 5 * s], shade);
  r.poly([x - 6.6 * s, neck + 3 * s, x + 2 * s, neck + 3 * s, x + 1 * s, hip + 5 * s, x - 8 * s, hip + 5 * s], coat);
  r.rect(x - 6.6 * s, neck, 13.2 * s, 6 * s, coat, { radius: 3 * s });
  r.line(x - 6.7 * s, neck + 4 * s, x - 8 * s, hip + 4 * s, 0.9 * s, faded(RIM, 0.75));
  // Scarf, head and hair
  r.rect(x - 3.6 * s, neck - 2.4 * s, 7.2 * s, 4 * s, blend(coat, RIM, 0.45), { radius: 1.8 * s });
  const head = neck - 7 * s;
  oval(r, x, head, 4.5 * s, 5.4 * s, ink(skin));
  oval(r, x + 1.5 * s, head + 0.5 * s, 3 * s, 4.7 * s, [0.12, 0.05, 0.08, 0.22]);
  oval(r, x, head - 3 * s, 4.9 * s, 3.4 * s, ink(hair));
  if (who === 'rosa') r.circle(x + 1 * s, head - 7 * s, 2.7 * s, ink(hair));
  if (who === 'lili') for (const side of [-1, 1]) strand(r, bend([x + side * 4.4 * s, head - 2 * s], [x + side * 6 * s, head + 4 * s], [x + side * 5 * s, head + 9 * s], 5), 3 * s, ink(hair), 1.5 * s);
  if (who === 'gus') r.rect(x - 5.6 * s, head - 5.6 * s, 11.2 * s, 2.2 * s, ink('#20283d'), { radius: 1 * s });
  if (who === 'gus') r.rect(x - 4 * s, head - 8.6 * s, 8 * s, 4 * s, ink('#2b3552'), { radius: 1.6 * s });
  if (who === 'omar') oval(r, x, head + 3.4 * s, 3.5 * s, 2.4 * s, ink(hair));
  for (const side of [-1, 1]) r.circle(x + side * 1.7 * s, head + 0.3 * s, 0.55 * s, DARK);
  strand(r, bend([x - 1.5 * s, head + 2.6 * s], [x, head + 3.6 * s], [x + 1.5 * s, head + 2.6 * s], 4), 0.5 * s, ink('#5a2b25'));
  oval(r, x - 3.8 * s, head - 1 * s, 0.7 * s, 3.4 * s, faded(RIM, 0.6));
  instrument(r, who, x, neck, hip, s, coat, ink(skin), beat, see, plays);
}

function instrument(r: Renderer, who: Player, x: number, neck: number, hip: number, s: number, coat: Color, skin: Color, beat: number, see: Seen, plays: boolean) {
  const arm = (side: number, toX: number, toY: number) => {
    strand(r, [[x + side * 6 * s, neck + 3 * s], [(x + side * 9 * s + toX) / 2, (neck + 10 * s + toY) / 2], [toX, toY]], 3.4 * s, blend(coat, side < 0 ? RIM : DEEP, 0.2));
    r.circle(toX, toY, 1.7 * s, skin);
  };
  if (who === 'gus') {
    const top = hip - 7 * s;
    r.rect(x - 12 * s, top, 24 * s, 13 * s, ink('#7d2f2c'), { radius: 1.5 * s });
    shadeAcross(r, x - 12 * s, top + 2 * s, 24 * s, 9 * s, [[0, ink('#c55b46')], [0.4, ink('#a24035')], [1, ink('#4c1c22')]], 12);
    for (let i = 0; i < 6; i++) r.line(x + (-12 + i * 4) * s, top + 2 * s, x + (-10 + i * 4) * s, top + 11 * s, 0.7 * s, PAPER);
    r.rect(x - 12.5 * s, top + 10.6 * s, 25 * s, 2 * s, BRASS, { radius: 1 * s });
    oval(r, x, top, 12.5 * s, 3.4 * s, BRASS);
    oval(r, x, top - 0.4 * s, 11.2 * s, 2.7 * s, PAPER);
    const strike = plays ? Math.abs(Math.sin(see.time * 5)) * 5 * s : 2 * s;
    for (const side of [-1, 1]) {
      arm(side, x + side * 9 * s, top - 7 * s);
      r.line(x + side * 9 * s, top - 7 * s, x + side * 2.5 * s, top - 1.5 * s - (side < 0 ? strike : 5 * s - strike), 1 * s, ink('#e9c48e'));
    }
  } else if (who === 'rosa') {
    arm(-1, x - 7 * s, hip - 6 * s);
    strand(r, bend([x + 1 * s, neck - 3.5 * s], [x + 11 * s, neck - 3 * s], [x + 9 * s, hip - 3 * s]), 2.4 * s, ink('#9a6b24'), 4.5 * s);
    r.rect(x - 3.5 * s, neck + 5 * s, 13 * s, 17 * s, BRASS, { radius: 6 * s, stroke: 3.8 * s });
    for (let i = 0; i < 3; i++) r.rect(x + (0.2 + i * 2.2) * s, neck + 9 * s, 1.5 * s, 7 * s, ink('#fce3a0'), { radius: 0.7 * s });
    strand(r, bend([x + 8.5 * s, hip - 2 * s], [x + 15 * s, neck + 8 * s], [x + 12 * s, neck - 8 * s]), 4.5 * s, BRASS, 7 * s);
    oval(r, x + 12 * s, neck - 11 * s + beat, 10 * s, 5.4 * s, ink('#f0c566'), -0.12);
    oval(r, x + 12 * s, neck - 11.6 * s + beat, 7.8 * s, 3.8 * s, ink('#6a4314'), -0.12);
    arm(1, x + 5 * s, neck + 9 * s);
  } else if (who === 'omar') {
    const pull = plays ? Math.sin(see.time * 3) * 2.5 * s : 0;
    const [left, right] = [x - 10 * s - pull, x + 10 * s + pull];
    for (let i = 0; i < 8; i++) {
      const at = left + 4 * s + (i / 8) * (right - left - 8 * s);
      r.rect(at, neck + 6 * s + (i % 2) * s, (right - left - 8 * s) / 8 + 0.3, 14 * s - (i % 2) * 2 * s, i % 2 ? ink('#6d1f28') : ink('#b9424a'));
    }
    r.rect(left, neck + 5 * s, 5 * s, 16 * s, ink('#241b20'), { radius: 1.4 * s });
    r.rect(right - 5 * s, neck + 5 * s, 5 * s, 16 * s, ink('#241b20'), { radius: 1.4 * s });
    for (let i = 0; i < 5; i++) {
      r.rect(right - 3.8 * s, neck + (6.5 + i * 2.7) * s, 3 * s, 1.9 * s, PAPER);
      r.circle(left + 2.5 * s, neck + (7.5 + i * 2.7) * s, 0.8 * s, BRASS);
    }
    arm(-1, left + 1 * s, neck + 13 * s);
    arm(1, right - 1 * s, neck + 13 * s);
  } else {
    const [y, end] = [neck - 3.6 * s, x + 17 * s];
    arm(-1, x + 5 * s, y + 1.4 * s);
    arm(1, x + 11 * s, y + 1.8 * s);
    r.line(x - 1.5 * s, y - 0.4 * s, end, y + 1.6 * s, 1.7 * s, ink('#d8e1ec'));
    for (let i = 0; i < 5; i++) r.circle(x + (6 + i * 2) * s, y + (0.3 + i * 0.25) * s, 0.45 * s, ink('#3b4557'));
  }
}

/** The ferry from the side, `x` and `y` in the middle of its deck. */
function ferry(r: Renderer, x: number, y: number, size: number, { covered = false, dark = 0.0 } = {}) {
  const hull = blend(ink('#7a4b34'), DEEP, dark);
  r.poly([x - 66 * size, y, x + 66 * size, y, x + 56 * size, y + 19 * size, x - 56 * size, y + 19 * size], hull);
  for (let i = 1; i < 4; i++) r.line(x - (66 - i * 2.4) * size, y + i * 4.7 * size, x + (66 - i * 2.4) * size, y + i * 4.7 * size, 0.7 * size, blend(hull, DARK, 0.55));
  r.rect(x - 69 * size, y - 3 * size, 138 * size, 4.6 * size, blend(ink('#d9a25f'), DEEP, dark), { radius: 2 * size });
  r.line(x - 68 * size, y - 2.7 * size, x + 68 * size, y - 2.7 * size, 0.7 * size, faded(RIM, 0.8 - dark));
  if (covered) {
    const cloth = ink('#3c6a55');
    const top = bend([x - 62 * size, y - 1 * size], [x - 50 * size, y - 42 * size], [x, y - 31 * size]).concat(bend([x, y - 31 * size], [x + 48 * size, y - 34 * size], [x + 62 * size, y - 1 * size]));
    for (let i = 1; i < top.length; i++) {
      const tone = blend(blend(cloth, RIM, Math.max(0, 0.35 - i * 0.03)), DEEP, (i / top.length) * 0.45 + (i % 3 === 0 ? 0.12 : 0));
      r.poly([...top[i - 1], ...top[i], top[i][0], y + 6 * size + (i % 2) * 3 * size, top[i - 1][0], y + 6 * size + ((i + 1) % 2) * 3 * size], tone);
    }
    strand(r, top, 1.1 * size, faded(RIM, 0.6));
    return;
  }
  for (const at of [-40, 34]) {
    r.rect(x + (at - 13) * size, y - 11 * size, 26 * size, 3 * size, blend(WOOD, DEEP, dark));
    for (const leg of [-10, 9]) r.rect(x + (at + leg) * size, y - 8 * size, 2.4 * size, 6 * size, blend(OLD_WOOD, DEEP, dark));
  }
  r.rect(x - 1.5 * size, y - 42 * size, 3 * size, 40 * size, blend(WOOD, DEEP, dark));
  r.line(x, y - 40 * size, x + 14 * size, y - 40 * size, 2.4 * size, blend(WOOD, DEEP, dark));
  bell(r, x + 12 * size, y - 38 * size, size * 0.62);
}

function bell(r: Renderer, x: number, y: number, s: number, swing = 0) {
  const at = (dx: number, dy: number): [number, number] => [x + dx * s * Math.cos(swing) - dy * s * Math.sin(swing), y + dx * s * Math.sin(swing) + dy * s * Math.cos(swing)];
  r.circle(...at(0, 19), 2.6 * s, ink('#6b4312'));
  const side = [[3, 0], [6, 3], [7.5, 10], [11.5, 16.5]] as const;
  for (let i = 1; i < side.length; i++) {
    const [[a, b], [c, d]] = [side[i - 1], side[i]];
    r.poly([...at(-a, b), ...at(a, b), ...at(c, d), ...at(-c, d)], ink('#a8752a'));
    r.poly([...at(-a, b), ...at(-a * 0.1, b), ...at(-c * 0.1, d), ...at(-c, d)], ink('#dca94c'));
    r.poly([...at(-a * 0.75, b), ...at(-a * 0.4, b), ...at(-c * 0.4, d), ...at(-c * 0.75, d)], ink('#fbe3a4', 0.8));
  }
  r.line(...at(-11.5, 16.5), ...at(11.5, 16.5), 2.4 * s, ink('#e9bd62'));
}

function padlock(r: Renderer, x: number, y: number, s: number) {
  r.circle(x, y - 6 * s, 6.5 * s, IRON, { stroke: 2.2 * s });
  r.rect(x - 9 * s, y - 5 * s, 18 * s, 15 * s, ink('#9a7430'), { radius: 2.5 * s });
  shadeDown(r, x - 8 * s, y - 4 * s, 16 * s, 13 * s, [[0, ink('#f0cd7e')], [0.5, ink('#c0923f')], [1, ink('#7d5a20')]], 8);
  for (const at of [-5, 0, 5]) {
    r.rect(x + (at - 1.9) * s, y - 2 * s, 3.8 * s, 9 * s, ink('#241a0c'), { radius: 1 * s });
    r.rect(x + (at - 1.4) * s, y + 1 * s, 2.8 * s, 3 * s, PAPER);
  }
}

function flags(r: Renderer, x: number, y: number, width: number, height: number, see: Seen) {
  ['soleil', 'oiseau', 'feuille', 'vague'].forEach((which, i) => flag(r, which, x, y + i * (height + 2), width, height, see, i));
}
const CLOTHS: Readonly<Record<string, string>> = { soleil: '#c8503e', oiseau: '#d9cbb0', feuille: '#3f7f63', vague: '#2f5f93' };
function flag(r: Renderer, which: string, x: number, y: number, width: number, height: number, see: Seen, order: number) {
  const cloth = ink(CLOTHS[which]);
  const parts = 10;
  const wave = (at: number) => Math.sin(see.time * 3.2 - at * 0.85 + order) * (at / parts) * 2.6;
  for (let i = 0; i < parts; i++) {
    const [a, b] = [x + (i / parts) * width, x + ((i + 1) / parts) * width + 0.4];
    r.poly([a, y + wave(i), b, y + wave(i + 1), b, y + height + wave(i + 1), a, y + height + wave(i)], blend(cloth, i % 4 < 2 ? RIM : DEEP, 0.12));
  }
  sign(r, which, x + width / 2, y + height / 2 + wave(5), height * 0.34, which === 'oiseau' ? ink('#26304d') : ink('#fff0cf'));
}

const COLOURS = ['#e2574c', '#f0a43a', '#4fae8b', '#5a8fd8', '#c96fb0'];
/** Lanterns along a cord. `lit` says how much each one shines. */
function garland(r: Renderer, from: readonly [number, number], to: readonly [number, number], fall: number, count: number, size: number, lit: (index: number) => number) {
  const cord = bend(from, [(from[0] + to[0]) / 2, Math.max(from[1], to[1]) + fall], to, count * 3);
  strand(r, cord, 0.9, ink('#17141d'));
  for (let i = 0; i < count; i++) {
    const [x, y] = cord[Math.min(cord.length - 1, i * 3 + 2)];
    r.line(x, y, x, y + size * 0.6, 0.6, ink('#17141d'));
    lantern(r, x, y + size * 1.9, size, ink(COLOURS[i % COLOURS.length]), lit(i));
  }
}
const OFF = () => 0;

/** The wood of a wall, by the light of a lamp. */
function wall(r: Renderer, x: number, y: number, boards: Color = ink('#6b4a33')) {
  planks(r, WORLD.left, WORLD.top, WIDE, 400, boards, 40, true);
  shadeDown(r, WORLD.left, WORLD.top, WIDE, 400, [[0, faded(DARK, 0.75)], [0.5, faded(DARK, 0.25)], [1, faded(DARK, 0.45)]], 40);
  glow(r, x, y, 190, EMBER, 0.42);
}

function floor(r: Renderer, y: number, tone: Color) {
  shadeDown(r, WORLD.left, y, WIDE, WORLD.bottom - y, [[0, blend(tone, DEEP, 0.55)], [0.4, tone], [1, DEEP]]);
  for (let i = 0; i < 6; i++) r.line(WORLD.left, y + 6 + i * i * 4, WORLD.right, y + 6 + i * i * 4, 0.9, faded(DARK, 0.6));
  for (let i = -14; i < 15; i++) r.line(180 + i * 22, y, 180 + i * 62, WORLD.bottom, 0.6, faded(DARK, 0.3));
}

// 3. The scenes

const deuxRives: Picture = {
  spots: { partir: { x: 82, y: 108, width: 96, height: 50 } },
  draw(r, see) {
    const HORIZON = 112;
    sky(r, HORIZON, see);
    glow(r, 196, HORIZON, 120, ink('#ffd58c'), 0.6);
    r.circle(196, HORIZON - 7, 12, ink('#fff0c4'));
    farBank(r, HORIZON);
    river(r, HORIZON, see, [{ x: 196, color: ink('#ffe3a6'), width: 26, strength: 0.8 }, { x: 288, color: EMBER, width: 12 }]);
    // The bank of the oven, on the right.
    ridge(r, 132, 20, 2.2, ink('#1d2231'), 134, 0.1);
    shadeDown(r, 254, 121, 200, 180, [[0, ink('#232a38')], [0.3, ink('#151b28')], [1, DEEP]]);
    for (let i = 0; i < 9; i++) r.poly([212 + i * 1.6 - i * i * 0.9, 150 + i * 15, 255, 121, 255, 165 + i * 15, 212 + i * 1.6 - i * i * 0.9, 165 + i * 15], blend(ink('#1a202d'), DEEP, i / 9));
    r.rect(268, 88, 46, 36, ink('#3a2a26'));
    planks(r, 268, 90, 46, 34, ink('#5a4030'), 8, true);
    r.poly([260, 92, 291, 68, 322, 92], ink('#211a22'));
    r.line(260, 92, 291, 68, 1.4, faded(RIM, 0.7));
    glow(r, 291, 106, 42, EMBER, 0.6);
    r.rect(282, 97, 18, 16, ink('#ffd486'));
    r.line(291, 97, 291, 113, 1.3, ink('#33241f'));
    r.line(282, 105, 300, 105, 1.3, ink('#33241f'));
    oval(r, 338, 122, 17, 16, ink('#5c4038'));
    r.rect(319, 121, 40, 10, ink('#171c29'));
    oval(r, 336, 119, 7, 6, ink('#ff9a4a'));
    glow(r, 336, 119, 26, ink('#ff9a4a'), 0.6);
    garland(r, [246, 78], [410, 70], 12, 9, 4, OFF);
    r.line(246, 124, 246, 74, 2.4, ink('#1a1520'));
    // The bank of the willow, on the left.
    for (const x of [92, 116, 138]) r.rect(x, 146, 4, 26, ink('#231b1b'));
    ferry(r, 134, 131, 0.62, { covered: true });
    planks(r, 66, 143, 82, 6, ink('#7a563b'), 1);
    r.line(66, 143, 148, 143, 0.8, RIM);
    bank(r, 152, WORLD.left, 88, ink('#1b2723'));
    r.poly([87, 152, 96, 154, 112, 176, 122, 214, 126, 330, 87, 330], ink('#121b1c'));
    strand(r, bend([176, 130], [212, 154], [246, 122]), 1.1, ink('#2a2024'));
    r.poly([-16, 172, 14, 172, 9, 60, 20, -70, -6, -70, -6, 60], ink('#17131a'));
    strand(r, bend([8, 70], [40, 40], [78, 52]), 7, ink('#17131a'), 2);
    r.line(9.5, 60, 13.5, 168, 1.2, faded(RIM, 0.5));
    (['gus', 'rosa', 'omar', 'lili'] as const).forEach((who, i) => player(r, who, 26 + i * 18.5, 163 + (i % 2) * 5, 0.78, see));
    hanging(r, -110, -30, 210, 118, 52, ink('#141d20'), ink('#5f7347'), see.time, 5);
    reeds(r, 150, 244, 190, 46, 30, see, 31);
    vignette(r, DEEP);
  },
};

const ponton: Picture = {
  spots: {
    bache: { x: 46, y: 72, width: 128, height: 46 },
    embarquer: { x: 84, y: 124, width: 96, height: 46 },
    cadenas: { x: 186, y: 80, width: 46, height: 44 },
    marches: { x: 196, y: 136, width: 66, height: 46 },
    canards: { x: 268, y: 92, width: 78, height: 54 },
  },
  draw(r, see) {
    const HORIZON = 88;
    sky(r, HORIZON, see);
    glow(r, 292, HORIZON, 110, ink('#ffd58c'), 0.55);
    farBank(r, HORIZON);
    river(r, HORIZON, see, [{ x: 292, color: ink('#ffe3a6'), width: 26, strength: 0.65 }]);
    strand(r, bend([176, 106], [250, 118], [330, 90]), 1.4, ink('#2b2026'));
    const bob = see.has('cadenas') ? Math.sin(see.time * 0.9) * 2 : 0;
    oval(r, 112, 134, 76, 7, [0.02, 0.03, 0.08, 0.55]);
    ferry(r, 110, 112 + bob, 1, { covered: !see.has('bache') });
    // Ducks: three on the water, the tail of a fourth one behind the reeds.
    duck(r, 282, 122, 0.72, see);
    duck(r, 314, 110, 0.58, see, true);
    duck(r, 312, 138, 0.86, see, true);
    r.poly([345, 128, 354, 124, 351, 133], ink('#8c8279'));
    r.poly([343, 121, 351, 125, 348, 130], ink('#3d3a3c'));
    reeds(r, 345, 168, 60, 66, 26, see, 41);
    reeds(r, 372, 190, 130, 96, 38, see, 45);
    // The landing stage, in perspective, with the steps that go down under the water.
    for (let i = 0; i < 5; i++) {
      const under = i > 1;
      const y = 150 + i * 6.6;
      r.poly([200 + i * 9, y, 246 + i * 10, y, 252 + i * 10, y + 5.4, 204 + i * 9, y + 5.4], under ? faded(blend(ink('#7a5a3e'), ink('#1f2a4c'), 0.55), 0.85 - i * 0.1) : ink('#94704d'));
      if (!under) r.line(200 + i * 9, y, 246 + i * 10, y, 0.9, RIM);
      else r.line(196 + i * 9, y + 1, 250 + i * 10, y + 1, 0.6, [1, 0.85, 0.7, 0.3]);
    }
    for (const x of [-60, 20, 92, 168]) shadeDown(r, x, 168, 9, 70, [[0, ink('#4b372b')], [1, DEEP]]);
    for (let i = 0; i < 9; i++) {
      const [y, high] = [150 + i * i * 0.9 + i * 3, 4 + i * 1.8];
      r.poly([WORLD.left, y, 198 - i * 2, y, 196 - i * 2, y + high, WORLD.left, y + high], blend(ink('#8a6547'), DEEP, 0.08 + 0.08 * grain(i, 3) + i * 0.045));
      r.line(WORLD.left, y + high, 196 - i * 2, y + high, 0.9, faded(DARK, 0.75));
      r.line(WORLD.left, y + 0.5, 197 - i * 2, y + 0.5, 0.5, faded(RIM, 0.35));
    }
    // The post, its chain and the padlock.
    shadeAcross(r, 200, 82, 13, 78, [[0, ink('#a67a50')], [0.3, ink('#6f4f37')], [1, ink('#2a1f20')]], 7);
    oval(r, 206.5, 82, 6.5, 2.2, ink('#b98c5e'));
    if (!see.has('cadenas')) {
      for (let i = 0; i < 9; i++) r.circle(176 + i * 3.4, 113 + Math.sin((i / 8) * Math.PI) * 9, 2.6, IRON, { stroke: 1.1 });
      if (see.has('bache')) padlock(r, 207, 109, 1.05);
    }
    if (see.has('cadenas') && see.has('treuil') && see.has('mat')) glow(r, 130, 140, 70, EMBER, 0.55);
    hanging(r, -140, -60, 250, 104, 46, ink('#121a1e'), ink('#5f7347'), see.time, 8);
    vignette(r, DEEP);
  },
};

const saule: Picture = {
  spots: { tronc: { x: 226, y: 62, width: 84, height: 112 } },
  draw(r, see) {
    const HORIZON = 104;
    sky(r, HORIZON, see);
    glow(r, 90, HORIZON, 120, ink('#ffd58c'), 0.6);
    farBank(r, HORIZON);
    river(r, HORIZON, see, [{ x: 90, color: ink('#ffe3a6'), width: 26, strength: 0.7 }]);
    if (see.has('mat')) {
      r.line(150, 104, 150, 70, 1.2, ink('#2b2026'));
      flags(r, 150, 71, 11, 5.6, see);
    }
    bank(r, 146);
    // The willow: a trunk with a thick bark, its roots, and the hollow of the carving.
    const left = bend([222, 192], [248, 130], [232, -40]);
    const right = bend([326, 196], [298, 130], [322, -40]);
    for (let i = 1; i < left.length; i++) {
      const [a, b, c, d] = [left[i - 1], left[i], right[i], right[i - 1]];
      for (let part = 0; part < 9; part++) {
        const at = (p: readonly [number, number], q: readonly [number, number], share: number) => [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share] as const;
        const tone = blend(blend(ink('#7d5b42'), ink('#1a1518'), 0.15 + part * 0.095), DARK, grain(i * 9 + part, 6) * 0.18);
        r.poly([...at(a, d, part / 9), ...at(a, d, (part + 1.05) / 9), ...at(b, c, (part + 1.05) / 9), ...at(b, c, part / 9)], tone);
      }
    }
    for (let i = 0; i < 30; i++) {
      const y = -30 + grain(i, 51) * 200;
      const x = 244 + grain(i, 52) * 62;
      strand(r, bend([x, y], [x + 4 * (grain(i, 53) - 0.5), y + 14], [x + 5 * (grain(i, 54) - 0.5), y + 28], 4), 1.1, faded(DARK, 0.5));
    }
    strand(r, left, 1.6, faded(RIM, 0.6));
    for (const [x, far] of [[214, 176], [236, 200], [300, 204], [340, 190]] as const) strand(r, bend([x < 270 ? 244 : 304, 170], [x, 178], [x + (x < 270 ? -26 : 30), far]), 11, ink('#241b1d'), 2);
    oval(r, 268, 116, 20, 27, ink('#c99a6a', 0.9));
    oval(r, 268, 117, 17.5, 24.5, ink('#8f6643'));
    sign(r, 'soleil', 268, 105, 10, ink('#3a2417'));
    sign(r, 'oiseau', 268, 127, 11, ink('#3a2417'));
    // The band, around a storm lamp.
    glow(r, 116, 168, 90, EMBER, 0.55);
    player(r, 'gus', 42, 180, 1.35, see, { seated: true });
    player(r, 'rosa', 88, 172, 1.35, see);
    player(r, 'omar', 142, 172, 1.35, see);
    player(r, 'lili', 190, 180, 1.35, see, { seated: true });
    r.rect(111, 178, 11, 15, ink('#ffdf98'), { radius: 3 });
    r.rect(109, 175, 15, 4, ink('#3a3036'), { radius: 1.5 });
    r.rect(109, 191, 15, 4, ink('#3a3036'), { radius: 1.5 });
    r.circle(116.5, 173, 5, ink('#3a3036'), { stroke: 1.2 });
    hanging(r, -140, -64, 330, 118, 60, ink('#141c1e'), ink('#6b8050'), see.time, 12);
    hanging(r, 330, -64, 180, 210, 34, ink('#0f1719'), ink('#4d623f'), see.time, 14);
    vignette(r, DEEP);
  },
};

const cabane: Picture = {
  spots: {
    fenetre: { x: 22, y: 62, width: 88, height: 78 },
    treuil: { x: 132, y: 88, width: 104, height: 88 },
    affiche: { x: 258, y: 60, width: 68, height: 88 },
  },
  draw(r, see) {
    wall(r, 184, 62);
    // The window, and the evening on the water.
    r.rect(18, 58, 96, 86, ink('#2a1d18'), { radius: 2 });
    shadeDown(r, 24, 64, 84, 34, [[0, ink('#3a3a66')], [0.6, ink('#a96367')], [1, ink('#ffc27b')]], 14);
    shadeDown(r, 24, 98, 84, 40, [[0, ink('#c98068')], [0.4, ink('#4c426b')], [1, ink('#1f2a4c')]], 14);
    for (let i = 0; i < 9; i++) r.rect(28 + grain(i, 3) * 60, 102 + i * 3.8, 8 + 12 * grain(i, 5), 0.9, ink('#ffd2a0', 0.4));
    lily(r, 44, 128, 0.62, true);
    lily(r, 86, 124, 0.6, true);
    lily(r, 68, 113, 0.5, false);
    r.rect(63.5, 62, 4, 78, ink('#3a2820'));
    r.rect(22, 98, 88, 3, ink('#3a2820'));
    r.rect(14, 140, 104, 6, ink('#7a5539'), { radius: 1 });
    r.line(14, 140.5, 118, 140.5, 0.8, RIM);
    floor(r, 176, ink('#4d3728'));
    // The winch: a drum of rope between two cheeks, on its frame.
    oval(r, 184, 184, 62, 7, [0, 0, 0, 0.5]);
    for (const x of [136, 218]) shadeAcross(r, x, 104, 14, 78, [[0, ink('#9a6f49')], [0.5, ink('#6a4a33')], [1, ink('#38261f')]], 7);
    r.rect(128, 176, 112, 9, ink('#5a3f2d'), { radius: 1 });
    shadeDown(r, 150, 112, 68, 50, [[0, ink('#d2ab72')], [0.35, ink('#a37a4c')], [1, ink('#3b2a21')]], 20);
    for (let i = 0; i < 13; i++) {
      const x = 150 + i * 5.2;
      strand(r, bend([x, 112], [x + 5, 137], [x + 2.6, 162], 6), 0.9, ink('#4b3422', 0.75));
      strand(r, bend([x + 1.4, 112], [x + 6.4, 137], [x + 4, 162], 6), 0.6, ink('#f0d3a0', 0.4));
    }
    const angle = see.has('treuil') ? see.time * 0.6 : 0;
    for (const x of [143, 225]) {
      r.circle(x, 137, 21, ink('#352720'));
      r.circle(x, 137, 21, IRON, { stroke: 2.6 });
      for (let i = 0; i < 6; i++) r.line(x, 137, x + Math.cos(angle + (i / 6) * Math.PI * 2) * 19, 137 + Math.sin(angle + (i / 6) * Math.PI * 2) * 19, 2.4, ink('#56606f'));
    }
    r.circle(225, 137, 8.5, ink('#a7b2c2'));
    r.rect(221, 133, 8, 8, DARK);
    if (see.has('treuil')) {
      r.line(225, 137, 225 + Math.cos(angle) * 27, 137 + Math.sin(angle) * 27, 5, ink('#aab4c4'));
      r.circle(225 + Math.cos(angle) * 27, 137 + Math.sin(angle) * 27, 6, ink('#c58a4c'));
      strand(r, bend([152, 128], [130, 146], [118, 160]).concat(bend([118, 160], [70, 176], [-60, 166])), 3, ink('#c79c63'));
    } else strand(r, bend([152, 150], [138, 188], [96, 186]).concat(bend([96, 186], [60, 184], [66, 192])), 3, ink('#b48a56'));
    // The notice.
    r.poly([262, 62, 322, 65, 320, 148, 259, 146], [0, 0, 0, 0.4]);
    r.poly([260, 60, 321, 62, 319, 146, 258, 144], PAPER);
    r.poly([260, 60, 321, 62, 320, 70, 260, 68], ink('#fff3d3'));
    sign(r, 'soleil', 289, 80, 11, ink('#a8422f'));
    sign(r, 'feuille', 289, 112, 9, ink('#35684f'));
    sign(r, 'vague', 289, 128, 12, ink('#2c5380'));
    r.circle(290, 64, 2, IRON);
    // The lamp, and what hangs on the wall.
    r.line(184, WORLD.top, 184, 44, 1.4, DARK);
    glow(r, 184, 52, 60, EMBER, 0.8);
    r.poly([170, 48, 198, 48, 191, 38, 177, 38], ink('#39444f'));
    oval(r, 184, 50, 8, 5, ink('#fff0c0'));
    for (let i = 0; i < 4; i++) r.circle(356 + i * 26, 92, 11, ink('#a37a4c'), { stroke: 3 });
    vignette(r, DARK, 0.7);
  },
};

const four: Picture = {
  spots: {
    gants: { x: 160, y: 78, width: 54, height: 74 },
    mat: { x: 256, y: 58, width: 80, height: 122 },
  },
  draw(r, see) {
    const HORIZON = 116;
    sky(r, HORIZON, see);
    farBank(r, HORIZON);
    river(r, HORIZON, see);
    bank(r, 150);
    garland(r, [120, 50], [296, 40], 16, 8, 5, OFF);
    garland(r, [296, 40], [520, 60], 18, 8, 5, OFF);
    // The oven: a dome of bricks, and its fire.
    oval(r, 78, 182, 92, 9, [0, 0, 0, 0.45]);
    const [cx, base] = [78, 182];
    for (let row = 0; row < 16; row++) {
      const y = base - row * 7.4;
      const half = 80 * Math.sqrt(Math.max(0.02, 1 - ((row * 7.4) / 115) ** 2));
      for (let i = -9; i < 9; i++) {
        const x = cx + (i + (row % 2) / 2) * 10;
        if (x + 10 < cx - half || x > cx + half) continue;
        const [from, to] = [Math.max(x, cx - half), Math.min(x + 9.3, cx + half)];
        if (to <= from) continue;
        const light = Math.max(0, 1 - Math.hypot(x - cx, y - 150) / 70);
        r.rect(from, y - 6.7, to - from, 6.4, blend(blend(ink('#7a4a3a'), ink('#2a1d24'), 0.25 + 0.5 * ((x - cx + half) / (2 * half)) + 0.15 * grain(row * 20 + i, 9)), EMBER, light * 0.4));
      }
    }
    oval(r, cx, 152, 32, 27, ink('#241419'));
    r.rect(cx - 32, 152, 64, 30, ink('#241419'));
    const flicker = 0.85 + 0.15 * Math.sin(see.time * 6) * Math.sin(see.time * 3.7);
    glow(r, cx, 168, 105, ink('#ff8a3c'), 0.6 * flicker);
    for (let i = 0; i < 9; i++) {
      const high = 14 + 16 * grain(i, 71) * (0.75 + 0.25 * Math.sin(see.time * 5 + i * 2));
      const x = cx - 22 + i * 5.5;
      r.poly([x - 5, 178, x + 5, 178, x + 1.5 * Math.sin(see.time * 4 + i), 178 - high], ink(i % 2 ? '#ffb84d' : '#ff7f3a', 0.9));
    }
    r.rect(cx - 27, 176, 54, 5, ink('#3a2018'), { radius: 2 });
    r.rect(cx - 48, 180, 96, 8, ink('#6b4a40'), { radius: 1 });
    r.rect(cx + 18, 40, 16, 40, ink('#4c302d'));
    for (let i = 0; i < 5; i++) r.circle(cx + 28 + Math.sin(see.time * 0.5 + i) * 6 + i * 4, 30 - i * 15, 8 + i * 4, [0.75, 0.68, 0.75, 0.10]);
    // The gloves on their peg.
    r.rect(180, 60, 12, 124, ink('#59402f'));
    r.line(180.5, 60, 180.5, 184, 1.2, faded(RIM, 0.8));
    if (!see.has('gants')) {
      r.line(178, 88, 200, 84, 6, ink('#d9ab70'));
      r.line(178, 87, 200, 83, 1.2, ink('#ffe6b8'));
      strand(r, [[192, 86], [180, 102]], 1.2, PAPER);
      strand(r, [[192, 86], [200, 104]], 1.2, PAPER);
      for (const [x, tilt] of [[178, 0.12], [201, -0.12]] as const) {
        oval(r, x, 122, 9.5, 18, ink('#a24838'), tilt);
        oval(r, x - 2, 121, 6, 14, ink('#cb6a50'), tilt);
        oval(r, x + 9, 119, 3.8, 9, ink('#a24838'), tilt - 0.5);
        r.rect(x - 8.5, 102, 17, 7, PAPER, { radius: 2 });
      }
    } else r.circle(186, 87, 3.2, DARK);
    // The mast.
    r.line(262, 190, 262, -40, 5, ink('#4d382c'));
    r.line(260.4, 190, 260.4, -40, 1, faded(RIM, 0.8));
    if (see.has('mat')) flags(r, 265, 58, 54, 27, see);
    else {
      strand(r, bend([264, 40], [274, 110], [266, 160]), 1, PAPER);
      r.rect(280, 160, 60, 22, ink('#53392a'), { radius: 2 });
      ['soleil', 'oiseau', 'feuille', 'vague'].forEach((which, i) => {
        r.rect(282 + i * 14, 138 + (i % 2) * 3, 13, 26, ink(CLOTHS[which]), { radius: 2 });
        r.rect(282 + i * 14, 138 + (i % 2) * 3, 4, 26, [1, 0.9, 0.75, 0.18], { radius: 2 });
        sign(r, which, 288.5 + i * 14, 150 + (i % 2) * 3, 4.6, which === 'oiseau' ? ink('#26304d') : ink('#fff0cf'));
      });
      planks(r, 278, 162, 64, 22, ink('#7a5539'), 3);
    }
    vignette(r, DEEP);
  },
};

/** On board: the river goes by, crooked as long as the weight is badly shared. */
function deck(r: Renderer, see: Seen, horizon: number) {
  const lean = see.has('places') ? 0 : 0.055 + Math.sin(see.time * 0.9) * 0.012;
  shadeDown(r, WORLD.left, WORLD.top, WIDE, horizon + 90, DUSK.map(([at, color]) => [at * 0.82, color] as const), 80);
  const line = (x: number, y: number) => y + (x - 180) * lean;
  const slope = (y: number, high: number, color: Color) => r.poly([WORLD.left, line(WORLD.left, y), WORLD.right, line(WORLD.right, y), WORLD.right, line(WORLD.right, y) + high, WORLD.left, line(WORLD.left, y) + high], color);
  const hill = (x: number) => 13 + 7 * Math.sin(x * 0.021) + 4 * Math.sin(x * 0.057 + 1) + 1.6 * Math.sin(x * 0.31);
  for (let x = WORLD.left; x < WORLD.right; x += 5) {
    r.poly([x, line(x, horizon) - hill(x), x + 5.2, line(x + 5, horizon) - hill(x + 5), x + 5.2, line(x + 5, horizon) + 2, x, line(x, horizon) + 2], ink('#3a2f4e'));
  }
  for (let i = 0; i < 40; i++) {
    const at = i / 40;
    slope(horizon + i * 3, 3.6, at < 0.2 ? blend(ink('#e39a68'), ink('#4c426b'), at * 5) : blend(ink('#4c426b'), ink('#141d38'), (at - 0.2) / 0.8));
  }
  for (let i = 0; i < 46; i++) {
    const y = horizon + 3 + grain(i, 3) * 80;
    const x = WORLD.left + ((grain(i, 7) * 660 + see.time * 6) % 660);
    r.rect(x, line(x, y), 10 + 24 * grain(i, 5), 1, ink('#ffd2a0', 0.12 + 0.2 * grain(i, 9)));
  }
}

function boards(r: Renderer, y: number) {
  planks(r, WORLD.left, y, WIDE, WORLD.bottom - y, ink('#7b5a40'), 13);
  shadeDown(r, WORLD.left, y, WIDE, WORLD.bottom - y, [[0, faded(DARK, 0.05)], [1, faded(DARK, 0.75)]], 30);
}

function bench(r: Renderer, x: number, y: number, width: number) {
  oval(r, x + width / 2, y + 23, width * 0.55, 4, [0, 0, 0, 0.45]);
  for (const at of [6, width - 13]) r.rect(x + at, y + 6, 7, 17, ink('#3f2c22'));
  planks(r, x, y, width, 8, ink('#a87a50'), 1);
  r.line(x, y + 0.4, x + width, y + 0.4, 1, RIM);
}

const avant: Picture = {
  spots: {
    'peser-devant': { x: 22, y: 72, width: 140, height: 62 },
    places: { x: 96, y: 138, width: 132, height: 44 },
    gouttes: { x: 252, y: 78, width: 92, height: 84 },
  },
  draw(r, see) {
    deck(r, see, 92);
    // The rail.
    for (let i = -4; i < 14; i++) r.rect(i * 44 - 4, 104, 5, 44, ink('#6d4d38'));
    r.rect(WORLD.left, 100, WIDE, 6, ink('#a67a52'), { radius: 2 });
    r.line(WORLD.left, 100.6, WORLD.right, 100.6, 1, RIM);
    boards(r, 146);
    const settled = see.has('places');
    bench(r, 20, 152, 96);
    bench(r, 150, 152, 92);
    player(r, 'gus', 48, 174, 1.55, see, { seated: true });
    if (settled) {
      player(r, 'lili', 90, 174, 1.55, see, { seated: true });
      player(r, 'rosa', 174, 174, 1.55, see, { seated: true });
      player(r, 'omar', 216, 174, 1.55, see, { seated: true });
    } else {
      player(r, 'lili', 128, 172, 1.55, see);
      // A crate that slides with the deck.
      const slide = Math.sin(see.time * 0.9) * 5;
      planks(r, 196 + slide, 132, 26, 21, ink('#8c6644'), 3);
    }
    // The bow, with the painted bell.
    r.rect(246, 74, 200, 96, ink('#4d3326'));
    planks(r, 250, 74, 190, 92, ink('#7d5238'), 6);
    r.line(248, 74, 440, 74, 3.4, ink('#c1925f'));
    bell(r, 298, 82, 1.25);
    [[262, 5.5], [284, 3.2], [306, 3.2], [328, 5.5]].forEach(([x, size]) => drop(r, x + 4, 136, size));
    if (settled) glow(r, 298, 104, 62, EMBER, 0.55);
    vignette(r, DEEP);
  },
};

function drop(r: Renderer, x: number, y: number, size: number) {
  const blue = ink('#a8d5ee');
  r.circle(x, y + size * 0.4, size, blue);
  r.poly([x - size * 0.88, y, x + size * 0.88, y, x, y - size * 1.9], blue);
  oval(r, x - size * 0.35, y + size * 0.4, size * 0.2, size * 0.42, [1, 1, 1, 0.8]);
}

const arriere: Picture = {
  spots: {
    'peser-derriere': { x: 30, y: 74, width: 158, height: 100 },
    cloche: { x: 232, y: 58, width: 76, height: 116 },
  },
  draw(r, see) {
    deck(r, see, 92);
    for (let i = -4; i < 14; i++) r.rect(i * 44 - 4, 104, 5, 44, ink('#6d4d38'));
    r.rect(WORLD.left, 100, WIDE, 6, ink('#a67a52'), { radius: 2 });
    r.line(WORLD.left, 100.6, WORLD.right, 100.6, 1, RIM);
    boards(r, 146);
    // The gallows of the bell.
    shadeAcross(r, 316, 20, 13, 158, [[0, ink('#a67a50')], [0.4, ink('#6f4f37')], [1, ink('#2f2222')]], 7);
    r.rect(236, 34, 92, 9, ink('#7a5539'), { radius: 1 });
    r.line(236, 34.5, 328, 34.5, 1, RIM);
    strand(r, [[316, 70], [286, 42]], 6, ink('#5d4431'));
    const swing = Math.sin(see.time * 1.2) * (see.has('places') ? 0.03 : 0.12);
    if (see.has('places')) glow(r, 268, 78, 70, EMBER, 0.6);
    r.line(268, 42, 268, 50, 3, IRON);
    bell(r, 268, 48, 2.3, swing);
    strand(r, bend([268 - swing * 40, 94], [270, 124], [266 + swing * 30, 150]), 2.4, ink('#d9b77e'));
    r.circle(266 + swing * 30, 153, 4, ink('#b58a52'));
    player(r, 'rosa', see.has('places') ? 72 : 88, 176, 1.75, see);
    player(r, 'omar', 144, 176, 1.75, see);
    r.rect(20, 154, 24, 20, ink('#4b372b'), { radius: 2 });
    for (let i = 0; i < 4; i++) oval(r, 32, 170 - i * 5, 17, 5, blend(ink('#c79c63'), DARK, i % 2 ? 0.12 : 0.35));
    vignette(r, DEEP);
  },
};

/** The surprise: the river is black, then the lanterns answer one another from the ferry to both banks, and small ones rise in the sky. */
const fete: Picture = {
  draw(r, see) {
    const HORIZON = 104;
    const t = see.time;
    const since = (start: number, long = 1.2) => Math.min(1, Math.max(0, (t - start) / long));
    const cords = [
      { from: [-150, 70], to: [70, 58], count: 11, first: 3.2, way: -1 },
      { from: [290, 58], to: [510, 72], count: 11, first: 3.2, way: 1 },
    ] as const;
    sky(r, HORIZON, see, true);
    r.circle(300, 24, 13, ink('#f3ead2'));
    r.circle(294, 21, 12, ink('#0a1430'));
    ridge(r, HORIZON + 2, 30, 1.4, ink('#0d1430'), HORIZON + 1, 0.05);
    ridge(r, HORIZON + 2, 15, 4.1, ink('#080d1f'), HORIZON + 1, 0.22);
    const lights: Lit[] = [{ x: 180, color: EMBER, width: 60, strength: 0.75 * since(1) }];
    for (const { from, to, count, first, way } of cords) for (let i = 0; i < count; i++) {
      const order = way > 0 ? i : count - 1 - i;
      lights.push({ x: from[0] + ((i + 0.7) / count) * (to[0] - from[0]), color: blend(ink(COLOURS[i % 5]), EMBER, 0.35), width: 8, strength: 0.75 * since(first + order * 0.45) });
    }
    water(r, HORIZON, BLACK_WATER, ink('#8fa0d8'), t, lights);
    for (const { from, to, count, first, way } of cords) garland(r, from, to, 20, count, 6.5, (i) => since(first + (way > 0 ? i : count - 1 - i) * 0.45));
    for (const x of [70, 290]) r.line(x, 112, x, 54, 3, ink('#0a0c16'));
    // Lanterns that the river carries.
    for (let i = 0; i < 16; i++) {
      const lit = since(6 + i * 0.5);
      if (!lit) continue;
      const [x, y] = [WORLD.left + ((grain(i, 81) * 660 + t * 2.2) % 660), 122 + grain(i, 82) * 72];
      const size = 1.6 + ((y - 122) / 72) * 3;
      glow(r, x, y, size * 8, EMBER, 0.6 * lit);
      r.rect(x - size, y - size * 2, size * 2, size * 2, faded(ink('#ffe0a0'), lit), { radius: size * 0.3 });
      r.rect(x - size * 1.5, y, size * 3, size * 0.5, ink('#2a1c18'));
      r.rect(x - size * 0.7, y + size, size * 1.4, size * 3, [1, 0.75, 0.4, 0.3 * lit], { radius: size * 0.5 });
    }
    // Others go up, further and further.
    for (let i = 0; i < 26; i++) {
      const rise = t - 8 - i * 0.7;
      if (rise < 0) continue;
      const y = 104 - (rise * (4.5 + 3 * grain(i, 91))) % 190;
      const x = 20 + grain(i, 92) * 320 + Math.sin(t * 0.4 + i) * 7;
      const size = 1.2 + 2 * grain(i, 93);
      glow(r, x, y, size * 6, EMBER, 0.5 * Math.min(1, rise / 2));
      r.poly([x - size, y - size, x + size, y - size, x + size * 0.7, y + size, x - size * 0.7, y + size], faded(ink('#ffd38a'), Math.min(1, rise / 2)));
    }
    // The ferry, awake.
    const y = 150 + Math.sin(t * 0.9) * 1.6;
    const on = since(1, 1.6);
    strand(r, bend([-150, 118], [180, 146], [510, 116]), 1.2, ink('#8d6d48'));
    glow(r, 180, y - 26, 118, EMBER, 0.62 * on);
    oval(r, 180, y + 22, 84, 6, [0, 0, 0.02, 0.6]);
    ferry(r, 180, y, 1.22, { dark: 0.35 - 0.3 * on });
    (['gus', 'rosa', 'omar', 'lili'] as const).forEach((who, i) => player(r, who, [120, 152, 208, 236][i], y - 1, 0.98, see, { plays: t > 2 }));
    garland(r, [104, y - 74], [256, y - 74], 12, 7, 4.4, (i) => since(1 + i * 0.28));
    for (const x of [104, 256]) r.line(x, y, x, y - 76, 2, ink('#2a1c18'));
    // Notes in the air.
    for (let i = 0; i < 7; i++) {
      const age = (t * 0.32 + i / 7) % 1;
      if (t < 2.5) break;
      const [x, top] = [130 + i * 17 + Math.sin(t + i * 2) * 5, y - 62 - age * 44];
      const tone = ink('#ffe9bd', Math.sin(age * Math.PI) * 0.9);
      oval(r, x, top, 2.4, 1.8, tone, -0.4);
      r.line(x + 2, top, x + 2, top - 8, 0.8, tone);
      r.line(x + 2, top - 8, x + 5, top - 6, 1.2, tone);
    }
    vignette(r, DARK, 0.4);
  },
};

// 4. What is looked at closer

function surface(r: Renderer, see: Seen) {
  shadeDown(r, WORLD.left, WORLD.top, WIDE, WORLD.bottom - WORLD.top, [[0, ink('#8d5a68')], [0.35, ink('#4c426b')], [0.7, ink('#26335a')], [1, ink('#101a33')]]);
  for (let i = 0; i < 80; i++) {
    const y = WORLD.top + grain(i, 61) * 380;
    r.rect(WORLD.left + ((grain(i, 62) * 660 + see.time * 3) % 660), y, 20 + 50 * grain(i, 63), 1.3, ink('#ffd2a0', 0.05 + 0.16 * grain(i, 64)), { radius: 0.6 });
  }
}

const closer: Record<string, Picture> = {
  'pres-canards': {
    draw(r, see) {
      surface(r, see);
      duck(r, 78, 74, 1.5, see);
      duck(r, 150, 56, 1.15, see, true);
      duck(r, 182, 112, 1.8, see);
      // Only its tail: the fourth one.
      r.poly([240, 100, 263, 82, 261, 108], ink('#3d3a3c'));
      r.poly([241, 105, 270, 94, 268, 114], ink('#8c8279'));
      reeds(r, 256, 158, 60, 118, 24, see, 41);
      reeds(r, 292, 196, 200, 172, 64, see, 45);
      vignette(r, DEEP);
    },
  },
  'pres-marches': {
    draw(r, see) {
      surface(r, see);
      for (let i = 4; i >= 0; i--) {
        const under = i > 1;
        const [y, half] = [36 + i * 21, 74 + i * 11];
        const top = under ? blend(ink('#a47b54'), ink('#26335a'), 0.42 + i * 0.09) : ink('#b98b5f');
        r.poly([180 - half, y, 180 + half, y, 180 + half + 9, y + 12, 180 - half - 9, y + 12], top);
        r.rect(171 - half, y + 12, 2 * half + 18, 6.5, blend(top, DARK, 0.5));
        r.line(172 - half, y + 12, 188 + half, y + 12, 1.6, under ? [1, 0.85, 0.7, 0.35] : RIM);
        for (let vein = 0; vein < 5; vein++) r.line(150 - half * 0.5 + vein * 26, y + 2.5 + vein * 1.6, 176 - half * 0.5 + vein * 30, y + 2.5 + vein * 1.6, 0.7, faded(DARK, 0.3));
      }
      // The line of the water, over the third step.
      for (let i = 0; i < 3; i++) strand(r, Array.from({ length: 23 }, (_, at) => [WORLD.left + at * 30, 76 + i * 2 + Math.sin(see.time * 1.1 + at * 0.9 + i) * 1.6] as [number, number]), 1.3 - i * 0.3, [1, 0.88, 0.7, 0.75 - i * 0.2]);
      vignette(r, DEEP);
    },
  },
  'pres-nenuphars': {
    draw(r, see) {
      surface(r, see);
      lily(r, 92, 112, 2.1, true);
      lily(r, 262, 108, 2, true);
      lily(r, 178, 84, 1.8, false);
      vignette(r, DEEP);
      r.rect(WORLD.left, -4, WIDE, 9, ink('#3a2820'));
      for (const x of [-60, 344]) r.rect(x, WORLD.top, 76, 400, ink('#3a2820'));
    },
  },
  'pres-affiche': {
    draw(r) {
      wall(r, 180, 60);
      r.poly([84, 14, 284, 20, 278, 260, 78, 256], [0, 0, 0, 0.5]);
      r.poly([80, 8, 281, 13, 275, 254, 74, 250], PAPER);
      for (let i = 0; i < 24; i++) oval(r, 90 + grain(i, 3) * 175, 24 + grain(i, 4) * 200, 4 + 12 * grain(i, 5), 3 + 7 * grain(i, 6), [0.55, 0.38, 0.18, 0.06]);
      sign(r, 'soleil', 178, 50, 22, ink('#a8422f'));
      for (let i = 0; i < 3; i++) r.line(126, 79 + i * 5, 230 - i * 16, 80 + i * 5, 1.6, ink('#6a5638', 0.55));
      sign(r, 'feuille', 177, 105, 15, ink('#35684f'));
      sign(r, 'vague', 177, 126, 24, ink('#2c5380'));
      for (const [x, y] of [[88, 14], [273, 19]]) r.circle(x, y, 3.4, IRON);
      vignette(r, DARK);
    },
  },
  'pres-tronc': {
    draw(r) {
      shadeAcross(r, WORLD.left, WORLD.top, WIDE, 400, [[0, ink('#5d4331')], [0.45, ink('#8a6549')], [1, ink('#3a2923')]], 90);
      for (let i = 0; i < 120; i++) {
        const x = WORLD.left + grain(i, 101) * WIDE;
        const y = WORLD.top + grain(i, 102) * 360;
        const pull = (grain(i, 103) - 0.5) * 16;
        strand(r, bend([x, y], [x + pull, y + 26], [x - pull * 0.4, y + 56], 6), 1.6 + 2.6 * grain(i, 104), ink('#251815', 0.7), 1);
        strand(r, bend([x + 3, y], [x + pull + 3, y + 26], [x - pull * 0.4 + 3, y + 56], 6), 0.8, ink('#d1a273', 0.28));
      }
      for (const [which, x, y, size] of [['soleil', 0.31 * 360, 0.42 * 240, 21], ['oiseau', 0.66 * 360, 0.46 * 240, 25]] as const) {
        oval(r, x, y, size * 1.5, size * 1.4, ink('#c39162', 0.75));
        sign(r, which, x + 1, y + 1.2, size, ink('#f5cf9c'));
        sign(r, which, x, y, size, ink('#35200f'));
      }
      strand(r, bend([146, 104], [172, 98], [194, 106]), 2, ink('#35200f', 0.8), 1);
    },
  },
  'pres-gouttes': {
    draw(r) {
      planks(r, WORLD.left, WORLD.top, WIDE, 400, ink('#8a5b3d'), 13);
      glow(r, 180, 90, 170, EMBER, 0.4);
      bell(r, 180, 30, 2.3);
      [[84, 15], [152, 8], [208, 8], [276, 15]].forEach(([x, size]) => drop(r, x, 112, size));
      vignette(r, DARK);
    },
  },
};

export const pictures: Readonly<Record<string, Picture>> = { 'deux-rives': deuxRives, ponton, saule, cabane, four, avant, arriere, fete, ...closer };

/** The things of the bag and the flags, as line drawings. */
export const icons: Readonly<Record<string, string>> = {
  manivelle: 'M4 6h4v4H4zM8 8h6v9h4M20 17a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0',
  cheville: 'M5 16L15 6a2.4 2.4 0 0 1 3.5 3.500L8.5 19.500A2.4 2.4 0 0 1 5 16M8 13l3.5 3.5',
  'manivelle-solide': 'M3 5h4v4H3zM7 7h6v8h3M16 12h5v6h-5z',
  soleil: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  oiseau: 'M3 9c4-3 7-1 9 5 2-6 5-8 9-5',
  feuille: 'M4 20C5 9 11 4 20 4c0 9-5 15-14 14M4 20L14 10',
  vague: 'M2 9c3-4 5-4 7 0s4 4 7 0 4-3 6 0M2 16c3-4 5-4 7 0s4 4 7 0 4-3 6 0',
  'nb-canards': 'M3 13c1 5 13 6 15 0 .500-2-1-3-1-5M3 13c3 1 7 0 9-3 0-7 8-7 8-1l2 1-3 1',
  'nb-nenuphars': 'M12 17c-6 0-9-3-9-6 3 0 5 1 6 3-1-4 0-7 3-10 3 3 4 6 3 10 1-2 3-3 6-3 0 3-3 6-9 6M4 20h16',
  'nb-marches': 'M3 6h6v5h6v5h6M3 6v13h18',
};
