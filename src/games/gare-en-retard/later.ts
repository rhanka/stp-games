/** The turn of the story and all that comes after it, with what is looked at closer: loaded while the round goes, and kept offline with the game. */
import type { Color, Renderer } from '../../gl/types';
import type { Later } from '../../narrative/game';
import { bend, blend, faded, glow, grain, ink, oval, planks, shadeAcross, shadeDown, strand, vignette, WORLD } from '../../narrative/paint';
import type { Picture, Seen } from '../../narrative/picture';
import { BRASS, DARK, geranium, goat, LAMP, MOON, PAPER, person, portrait, SHINE, STEEL, STICKERS, sticker, suitcase, TALL, VIEWS, WIDE, WOOL } from './pictures';

const NIGHT = [[0, ink('#04081c')], [0.35, ink('#0d1a42')], [0.7, ink('#2a4080')], [1, ink('#7f97cf')]] as const;
const COPPER = ink('#d98a4e');

// 1. Outside

function night(r: Renderer, see: Seen, horizon: number) {
  shadeDown(r, WORLD.left, WORLD.top, WIDE, horizon - WORLD.top, NIGHT, 80);
  shadeDown(r, WORLD.left, horizon, WIDE, WORLD.bottom - horizon, [[0, ink('#7f97cf')], [1, ink('#1b2a5c')]], 30);
  for (let i = 0; i < 150; i++) {
    const y = WORLD.top + grain(i, 2) ** 1.3 * (horizon - WORLD.top) * 0.9;
    r.circle(WORLD.left + grain(i, 1) * WIDE, y, 0.3 + 0.8 * grain(i, 4) ** 2, [1, 0.98, 0.92, 0.45 + 0.35 * Math.sin(see.time * 0.9 + i * 2.1)]);
  }
}
function moon(r: Renderer, x: number, y: number, size: number) {
  glow(r, x, y, size * 7, MOON, 0.55);
  r.circle(x, y, size, ink('#f4f7ff'));
  for (const [dx, dy, s] of [[-0.35, -0.2, 0.24], [0.3, 0.25, 0.3], [0.1, -0.5, 0.15]] as const) r.circle(x + dx * size, y + dy * size, s * size, ink('#d3def5'));
}
/** A bank of clouds, silver above and blue under. `y` is its top. */
function clouds(r: Renderer, y: number, seed: number, see: Seen, top: Color, under: Color, size = 1, speed = 1.4) {
  const step = 27 * size;
  const count = Math.ceil(WIDE / step) + 3;
  const move = (see.time * speed) % step;
  const turn = Math.floor((see.time * speed) / step);
  for (let i = 0; i < count; i++) {
    const kind = i - turn + 4000;
    const x = WORLD.left - step + i * step + move;
    const wide = (24 + 16 * grain(kind, seed)) * size;
    const high = (11 + 12 * grain(kind, seed + 1)) * size;
    oval(r, x, y + 11 * size, wide, high, top);
    oval(r, x + 3 * size, y + 15 * size, wide * 0.95, high * 0.92, blend(top, under, 0.45));
    oval(r, x + 2 * size, y + 21 * size, wide * 1.1, high, under);
  }
  shadeDown(r, WORLD.left, y + 21 * size, WIDE, WORLD.bottom - y, [[0, under], [1, blend(under, ink('#0a1230'), 0.7)]], 24);
}
/** Falls close by, and never ends. */
function waterfall(r: Renderer, x: number, width: number, top: number, bottom: number, see: Seen) {
  shadeAcross(r, x, top, width, bottom - top, [[0, ink('#8fb1e8', 0.25)], [0.3, ink('#dfeaff', 0.85)], [0.7, ink('#f6faff', 0.9)], [1, ink('#8fb1e8', 0.25)]], 14);
  for (let i = 0; i < 34; i++) {
    const y = top + ((grain(i, 3) * (bottom - top) + see.time * (70 + 50 * grain(i, 4))) % (bottom - top));
    const long = Math.min(bottom - y, 14 + 26 * grain(i, 6));
    r.rect(x + grain(i, 5) * (width - 2), y, 1 + grain(i, 7) * 1.6, long, i % 3 ? [1, 1, 1, 0.5] : ink('#6f94d6', 0.5));
  }
  for (let i = 0; i < 9; i++) r.circle(x + width * (0.1 + 0.8 * grain(i, 8)), bottom - 4 + Math.sin(see.time * 2 + i) * 2, 6 + 8 * grain(i, 9), [0.94, 0.97, 1, 0.16]);
}

/** A whole station on its wheels. `x` and `y` are the middle of its floor, `tilt` that of its rails. */
function station(r: Renderer, x: number, y: number, s: number, tilt: number, see: Seen, { smoke = false, door = 0, wall = '#6e7fae' } = {}) {
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const at = (dx: number, dy: number): [number, number] => [x + (dx * cos - dy * sin) * s, y + (dx * sin + dy * cos) * s];
  const box = (left: number, top: number, width: number, height: number, color: Color) =>
    r.poly([...at(left, top), ...at(left + width, top), ...at(left + width, top + height), ...at(left, top + height)], color);
  const [face, trim] = [ink(wall), ink('#dfe8ff')];
  if (smoke) for (let i = 0; i < 9; i++) {
    const [sx, sy] = at(30, -76);
    const age = (i + ((see.time * 0.6) % 1)) / 9;
    r.circle(sx - age * 74 * s, sy - Math.sqrt(age) * 34 * s, (4 + age * 13) * s, ink('#e4ecff', 0.34 * (1 - age)));
  }
  // The frame and the wheels.
  box(-62, 2, 124, 7, ink('#1c2340'));
  for (const dx of [-48, -30, -6, 12, 34, 50]) {
    r.circle(...at(dx, 11), 6.4 * s, ink('#0e1329'));
    r.circle(...at(dx, 11), 4.6 * s, STEEL, { stroke: 1.2 * s });
  }
  // The walls: the hall, and the room above it.
  box(-58, -34, 116, 37, face);
  box(-58, -8, 116, 11, blend(face, ink('#27376a'), 0.6));
  box(-22, -62, 48, 30, blend(face, ink('#ffffff'), 0.06));
  box(36, -34, 22, 37, faded(ink('#141d44'), 0.35));
  box(14, -62, 12, 30, faded(ink('#141d44'), 0.3));
  // The roofs, silver where the moon is.
  const roof = ink('#26315f');
  r.poly([...at(-66, -33), ...at(-22, -46), ...at(-22, -33)], roof);
  r.poly([...at(66, -33), ...at(26, -46), ...at(26, -33)], blend(roof, DARK, 0.25));
  r.poly([...at(-29, -61), ...at(2, -80), ...at(33, -61)], roof);
  for (const [a, b] of [[at(-66, -33), at(-22, -46)], [at(-29, -61), at(2, -80)]]) r.line(...a, ...b, 1.7 * s, trim);
  r.line(...at(2, -80), ...at(33, -61), 0.9 * s, faded(trim, 0.45));
  r.line(...at(26, -46), ...at(66, -33), 0.9 * s, faded(trim, 0.45));
  box(24, -77, 9, 16, ink('#4b3a52'));
  box(22.6, -79, 12, 3.4, ink('#6b5470'));
  // Seven windows.
  for (const [dx, dy, w, h] of [[-52, -25, 11, 13], [-36, -25, 11, 13], [-20, -25, 11, 13], [18, -25, 11, 13], [40, -25, 11, 13], [-13, -55, 11, 13], [7, -55, 11, 13]] as const) {
    const [gx, gy] = at(dx + w / 2, dy + h / 2);
    glow(r, gx, gy, 17 * s, LAMP, 0.55);
    box(dx - 1, dy - 1, w + 2, h + 2, ink('#3a3550'));
    box(dx, dy, w, h, ink('#ffd673'));
    box(dx, dy, w, h * 0.45, ink('#fff0b4'));
    box(dx + w / 2 - 0.5, dy, 1, h, ink('#6b4d35'));
    box(dx - 1, dy + h + 1, w + 2, 2.4, ink('#8d5b3e'));
    for (let i = 0; i < 4; i++) r.circle(...at(dx + 1.5 + i * 2.8, dy + h - 0.4), 1.5 * s, i % 2 ? ink('#e2705c') : ink('#5f8f5c'));
  }
  // The clock and the door of the platform.
  r.circle(...at(2, -68), 4.4 * s, PAPER);
  r.line(...at(2, -68), ...at(2, -71), 0.8 * s, DARK);
  r.line(...at(2, -68), ...at(4, -67), 0.8 * s, DARK);
  box(-3, -26, 14, 29, ink('#1c4636'));
  if (door) box(-3 + 14 * (1 - door), -26, 14 * door, 29, ink('#ffe9ac'));
}

/** Where nobody expected to be. */
const nuages: Picture = {
  spots: { 'se-retourner': { x: 128, y: 132, width: 104, height: 48 } },
  draw(r, see) {
    night(r, see, 150);
    moon(r, 74, 66, 17);
    clouds(r, 128, 3, see, ink('#c9d8fb'), ink('#6c83c0'), 0.8, 0.8);
    // The mountain, and the rails that climb it.
    const slope = -0.27;
    const ground = (x: number) => 150 + (x - 200) * slope;
    r.poly([60, 320, 96, 236, 132, 190, 178, 164, 236, 142, 286, 124, 330, 92, 366, 70, 404, 26, 450, 6, 512, -40, 512, 320], ink('#1a2450'));
    for (let i = 0; i < 26; i++) {
      const x = 170 + i * 13.4;
      const y = ground(x) + 14 + 60 * grain(i, 3);
      r.poly([x, y, x + 12 + 14 * grain(i, 4), y - 4 - 9 * grain(i, 5), x + 24, y + 12], ink('#c9d8fb', 0.10 + 0.16 * grain(i, 6)));
    }
    for (let i = 0; i < 12; i++) {
      const x = 262 + i * 21;
      const base = ground(x) + 6 + 14 * grain(i, 8);
      for (let tier = 0; tier < 3; tier++) r.poly([x - 8 + tier * 2, base - tier * 8, x + 8 - tier * 2, base - tier * 8, x, base - 15 - tier * 8], ink(tier === 2 ? '#3c5191' : '#131b3f'));
    }
    for (const dy of [0, 5]) r.line(40, ground(40) + dy, 512, ground(512) + dy, 1.8, dy ? ink('#5d6c9c') : ink('#e6eeff'));
    for (let i = 0; i < 40; i++) r.line(44 + i * 12, ground(44 + i * 12) - 1, 47 + i * 12, ground(47 + i * 12) + 8, 2, ink('#2b3563'));
    for (let i = 0; i < 6; i++) r.line(60 + i * 24, ground(60 + i * 24) + 6, 60 + i * 24, 230, 3.4, ink('#1f2954'));
    // It climbs, without a hurry.
    const way = Math.min(1, see.time / 60) * 16 - 8;
    const x = 196 + way;
    glow(r, x, ground(x) - 40, 130, LAMP, 0.32);
    station(r, x, ground(x) - 14, 1.02, Math.atan(slope), see, { smoke: true });
    clouds(r, 176, 9, see, ink('#eef4ff'), ink('#8fa6dc'), 1.25, 3);
    clouds(r, 204, 17, see, ink('#ffffff'), ink('#a9bdea'), 1.7, 5);
    vignette(r, ink('#030614'), 0.5);
  },
};

const FALL = { x: 172, width: 30 };
const balcon: Picture = {
  spots: {
    'lire-signaux': { x: 14, y: 56, width: 58, height: 46 }, signal: { x: 14, y: 104, width: 58, height: 62 },
    lancer: { x: 90, y: 92, width: 112, height: 72 }, 'parler-yael': { x: 218, y: 92, width: 62, height: 74 }, guetter: { x: 284, y: 88, width: 58, height: 66 },
  },
  draw(r, see) {
    night(r, see, 140);
    moon(r, 122, 48, 15);
    const gone = see.has('signal') ? Math.min(150, see.time * 7) : 0;
    clouds(r, 142, 5, see, ink('#d8e4ff'), ink('#7088c6'), 1, 1);
    r.poly([WORLD.left, -70, -60, -70, -36, 60, -52, 170, -30, 310, WORLD.left, 310], ink('#131b3d'));
    waterfall(r, FALL.x, FALL.width, WORLD.top, 206, see);
    // The twin, wide open to the night.
    const y = gone;
    r.rect(224, -40 + y, 300, 250, ink('#5a6a9c'));
    shadeDown(r, 224, -40 + y, 300, 250, [[0, ink('#6e80b6', 0.9)], [1, ink('#2c3766', 0.9)]], 30);
    r.poly([206, -38 + y, 520, -38 + y, 520, -70 + y, 236, -70 + y], ink('#212c58'));
    r.line(206, -38 + y, 520, -38 + y, 3, ink('#dfe8ff'));
    r.line(224, -36 + y, 224, 210 + y, 1.8, ink('#dfe8ff', 0.75));
    for (const [wx, wy, w, h] of [[234, 66, 44, 74], [306, 38, 36, 42], [370, 38, 36, 42]] as const) {
      glow(r, wx + w / 2, wy + h / 2 + y, 66, LAMP, 0.55);
      r.rect(wx - 3, wy - 3 + y, w + 6, h + 6, ink('#33305a'));
      shadeDown(r, wx, wy + y, w, h, [[0, ink('#fff2bd')], [1, ink('#ffc35c')]], 12);
      r.rect(wx + w / 2 - 1, wy + y, 2, h, ink('#6b4d35'));
    }
    geranium(r, 324, 88 + y, 0.8);
    person(r, 250, 172 + y, 1.55, see, { coat: '#d7863c', hair: '#2a1b1c', skin: '#9a6545', arms: see.has('lancer') ? 'wave' : 'up' });
    if (see.has('lancer')) {
      strand(r, bend([243, 122 + y], [250, 132 + y], [258, 122 + y], 6), 5, WOOL);
      strand(r, bend([256, 122 + y], [262, 140 + y], [259, 154 + y], 6), 4.6, WOOL);
    }
    // Her lantern.
    const flash = see.has('vannes') && see.has('lancer') && !gone ? [0.4, 1.9, 1.9, 0.4, 0.4] : null;
    let on = gone > 0;
    if (flash) {
      let t = see.time % 9;
      for (const long of flash) {
        if (t > 0 && t < long) on = true;
        t -= long + 0.6;
      }
    }
    lanternOf(r, 313, 118 + y, 1.15, on);
    for (let i = 0; i < 13; i++) r.rect(218 + i * 24, 140 + y, 3, 34, ink('#1a2247'));
    r.rect(210, 137 + y, 310, 5, ink('#aebce6'), { radius: 2 });
    r.rect(210, 172 + y, 310, 9, ink('#27315f'));
    clouds(r, 186, 15, see, ink('#f3f7ff'), ink('#93aae0'), 1.3, 2.4);
    // Your own balcony, warm from behind.
    r.poly([WORLD.left, 196, 92, 176, 104, 310, WORLD.left, 310], ink('#4b3527'));
    for (let i = 0; i < 6; i++) r.line(-120 + i * 40, 192 - i * 4, -150 + i * 46, 310, 1.2, DARK);
    for (let i = 0; i < 9; i++) r.rect(-126 + i * 26, 138, 4, 54, ink('#2a1d18'));
    r.poly([WORLD.left, 141, 94, 133, 94, 138, WORLD.left, 147], ink('#a56e42'));
    r.line(WORLD.left, 141.4, 94, 133.4, 1.3, SHINE);
    lanternOf(r, 44, 128, 1.45, see.has('signal'));
    r.rect(20, 66, 48, 28, blend(BRASS, DARK, 0.45), { radius: 2 });
    r.rect(21.4, 67.4, 45.2, 24, BRASS, { radius: 2 });
    for (let i = 0; i < 4; i++) r.rect(26, 71 + i * 5, 36 - (i % 2) * 9, 1.5, ink('#51381a'));
    r.line(44, 92, 44, 104, 2, STEEL);
    vignette(r, ink('#030614'), 0.5);
  },
};
function lanternOf(r: Renderer, x: number, y: number, s: number, on: boolean) {
  if (on) glow(r, x, y, 62 * s, ink('#ffdf8e'), 0.95);
  strand(r, bend([x - 7 * s, y - 13 * s], [x, y - 26 * s], [x + 7 * s, y - 13 * s], 8), 1.6 * s, STEEL);
  r.poly([x - 8 * s, y - 12 * s, x + 8 * s, y - 12 * s, x + 4 * s, y - 18 * s, x - 4 * s, y - 18 * s], ink('#38415c'));
  r.rect(x - 8 * s, y - 12 * s, 16 * s, 22 * s, ink('#1d2338'), { radius: 1.5 * s });
  r.rect(x - 6 * s, y - 10 * s, 12 * s, 18 * s, on ? ink('#fff3c4') : ink('#46506e'), { radius: 1 * s });
  if (!on) r.rect(x - 5 * s, y - 9 * s, 3 * s, 15 * s, ink('#8f9cc0', 0.6));
  r.rect(x - 10 * s, y + 9 * s, 20 * s, 4 * s, ink('#38415c'), { radius: 1 * s });
}

// 2. Under the floor

const TAPS = [['r-roue', 226], ['r-carre', 258], ['r-etoile', 290], ['r-croix', 322]] as const;
/** The tank of each tap, from left to right, with its tonnes. */
const TANKS = [['r-croix', 2], ['r-roue', 3], ['r-etoile', 1], ['r-carre', 5]] as const;

function tap(r: Renderer, which: string, x: number, y: number, s: number, tone: Color) {
  r.circle(x, y, 11 * s, blend(tone, DARK, 0.55));
  if (which === 'r-roue') {
    r.circle(x, y, 8.4 * s, tone, { stroke: 2.6 * s });
    for (const a of [0.4, 1.45, 2.5]) r.line(x - Math.cos(a) * 8 * s, y - Math.sin(a) * 8 * s, x + Math.cos(a) * 8 * s, y + Math.sin(a) * 8 * s, 1.7 * s, tone);
  } else if (which === 'r-carre') {
    r.rect(x - 7.4 * s, y - 7.4 * s, 14.8 * s, 14.8 * s, tone, { radius: 1.4 * s });
    r.rect(x - 2.6 * s, y - 2.6 * s, 5.2 * s, 5.2 * s, DARK);
  } else if (which === 'r-croix') {
    r.rect(x - 9 * s, y - 2.6 * s, 18 * s, 5.2 * s, tone, { radius: 1.6 * s });
    r.rect(x - 2.6 * s, y - 9 * s, 5.2 * s, 18 * s, tone, { radius: 1.6 * s });
  } else for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    r.poly([x + Math.cos(a) * 10 * s, y + Math.sin(a) * 10 * s, x + Math.cos(a + 0.63) * 4.4 * s, y + Math.sin(a + 0.63) * 4.4 * s, x, y, x + Math.cos(a - 0.63) * 4.4 * s, y + Math.sin(a - 0.63) * 4.4 * s], tone);
  }
  r.circle(x, y, 1.8 * s, SHINE);
}
const PIPES: Readonly<Record<string, string>> = { 'r-roue': '#d9774a', 'r-carre': '#d9b35a', 'r-etoile': '#6ba38f', 'r-croix': '#8c97b8' };
/** Taps above, tanks below, and what goes from one to the other. */
function plumbing(r: Renderer, left: number, top: number, s: number, emptied: boolean, see: Seen) {
  const place = (x: number, y: number): [number, number] => [left + (x - 206) * s, top + y * s];
  const tank = (at: number) => 222 + at * 34.4;
  TANKS.forEach(([which, tonnes], at) => {
    const from = TAPS.find(([id]) => id === which)![1];
    const [a, b, c, d] = [place(from, 10), place(from, 32 + at * 4), place(tank(at), 38 + at * 4), place(tank(at), 62)];
    const line = [...bend(a, b, [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], 8), ...bend([(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], c, d, 8)];
    const tone = ink(PIPES[which]);
    strand(r, line, 7.4 * s, DARK);
    strand(r, line, 5.4 * s, blend(tone, DARK, 0.3));
    strand(r, line.map(([x, y]) => [x - 1.1 * s, y - 0.8 * s] as [number, number]), 1.7 * s, blend(tone, SHINE, 0.5));
    const high = 14 + tonnes * 5.6;
    const [x, y] = place(tank(at) - 14, 102 - high);
    r.rect(x - 1.4 * s, y - 1.4 * s, 30.8 * s, (high + 2.8) * s, DARK, { radius: 4 * s });
    shadeAcross(r, x, y, 28 * s, high * s, [[0, ink('#5e6a80')], [0.35, ink('#a9b5cb')], [1, ink('#2b3243')]], 9);
    const drained = emptied && (which === 'r-carre' || which === 'r-croix');
    r.rect(x + 8 * s, y + 3 * s, 12 * s, (high - 6) * s, ink('#10182b'), { radius: 2 * s });
    if (!drained) r.rect(x + 9 * s, y + 4 * s, 10 * s, (high - 8) * s, ink('#5fa7dc'), { radius: 1.5 * s });
    r.rect(x + 9 * s, y + (drained ? high - 7 : 4 + Math.sin(see.time * 2 + at) * 0.4) * s, 10 * s, 1.6 * s, ink('#d9f1ff'));
    // One dot for a tonne.
    for (let i = 0; i < tonnes; i++) r.circle(x + (4 + i * 5) * s, y + (high + 4.6) * s, 1.5 * s, SHINE);
  });
  for (const [which, x] of TAPS) tap(r, which, ...place(x, 0), s * 1.15, ink(PIPES[which]));
}

const machines: Picture = {
  spots: {
    'lire-jauge': { x: 16, y: 58, width: 58, height: 58 }, compteur: { x: 84, y: 60, width: 94, height: 58 },
    vannes: { x: 204, y: 56, width: 140, height: 46 }, 'suivre-tuyaux': { x: 204, y: 104, width: 140, height: 76 },
  },
  draw(r, see) {
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 260, [[0, DARK], [0.5, ink('#241a1c')], [1, ink('#4a2a20')]], 50);
    for (let i = 0; i < 12; i++) r.rect(WORLD.left + i * 58, WORLD.top, 11, 250, ink('#160f12'));
    for (let i = 0; i < 48; i++) r.circle(WORLD.left + 5.5 + Math.floor(i / 4) * 58, -20 + (i % 4) * 46, 1.4, ink('#7a4a38'));
    r.rect(WORLD.left, 34, WIDE, 9, ink('#8a3324'));
    r.line(WORLD.left, 34.6, WORLD.right, 34.6, 1, ink('#e8785a', 0.6));
    // The rails under all this, and the light that comes from there.
    shadeDown(r, WORLD.left, 176, WIDE, 134, [[0, ink('#1a1013')], [1, DARK]], 14);
    glow(r, 116, 190, 170, ink('#ff9d55'), 0.55);
    const runs = see.has('signal') ? see.time * 60 : 0;
    for (let i = 0; i < 24; i++) r.rect(WORLD.left + ((i * 28 + runs) % 672), 188, 13, 10, ink('#4a2d20'));
    r.rect(WORLD.left, 184, WIDE, 4, ink('#c9b8ac'));
    // The drum and its cable.
    const angle = runs / 34;
    strand(r, bend([WORLD.left, 176], [40, 170], [112, 128]), 5.4, ink('#2c2a30'));
    strand(r, bend([WORLD.left, 174.6], [40, 168.6], [112, 126.6]), 1.6, ink('#9a98a6'));
    r.circle(122, 156, 34, DARK);
    r.circle(122, 156, 31, ink('#8a3324'));
    r.circle(122, 156, 31, ink('#e8785a', 0.5), { stroke: 1.2 });
    for (let i = 0; i < 6; i++) r.line(122, 156, 122 + Math.cos(angle + i * 1.047) * 28, 156 + Math.sin(angle + i * 1.047) * 28, 4.4, ink('#4d1d18'));
    r.circle(122, 156, 9, STEEL);
    r.circle(122, 156, 4, DARK);
    // The gauge.
    r.circle(45, 86, 27, ink('#5e3a1e'));
    r.circle(45, 86, 24, BRASS);
    r.circle(45, 86, 20.5, PAPER);
    for (let i = 0; i < 13; i++) {
      const a = 2.6 + (i / 12) * 4.2;
      r.line(45 + Math.cos(a) * 15, 86 + Math.sin(a) * 15, 45 + Math.cos(a) * 18.5, 86 + Math.sin(a) * 18.5, i % 3 ? 0.8 : 1.6, DARK);
    }
    const weight = 2.6 + ((see.has('vannes') ? 4 : 11) / 12) * 4.2 + Math.sin(see.time * 3) * 0.012;
    r.line(45, 86, 45 + Math.cos(weight) * 15, 86 + Math.sin(weight) * 15, 2, WOOL);
    r.circle(45, 86, 2.6, DARK);
    r.rect(29, 110, 32, 7, BRASS, { radius: 1 });
    // The counter, in enamel.
    r.rect(86, 64, 90, 44, ink('#1c1417'), { radius: 4 });
    r.rect(88.6, 66.600, 84.800, 38.800, COPPER, { radius: 3 });
    const figures = see.has('compteur') ? '750' : '400';
    [...figures].forEach((figure, i) => {
      r.rect(95 + i * 25, 71, 21, 30, DARK, { radius: 2 });
      shadeDown(r, 96.4 + i * 25, 72.4, 18.2, 27.2, [[0, ink('#a89c8a')], [0.5, ink('#fff8e8')], [1, ink('#a89c8a')]], 9);
      digit(r, figure, 105.500 + i * 25, 86, 7.4);
    });
    r.circle(180, 72, 4, see.has('compteur') ? ink('#a8ff9d') : ink('#6a2a22'));
    if (see.has('compteur')) glow(r, 180, 72, 24, ink('#a8ff9d'), 0.7);
    plumbing(r, 206, 80, 1, see.has('vannes'), see);
    if (see.has('vannes') && !see.has('signal')) for (let i = 0; i < 40; i++) {
      const t = (grain(i, 3) + see.time * 1.3) % 1;
      r.rect(206 + grain(i, 4) * 130, 184 + t * 70, 1.6, 16, ink('#cfeaff', 0.55 * (1 - t)));
    }
    vignette(r, DARK, 0.62);
  },
};
/** Seven strokes, as on an enamel plate. */
function digit(r: Renderer, figure: string, x: number, y: number, s: number) {
  const on = { 0: 'abcdef', 4: 'bcfg', 5: 'acdfg', 7: 'abc' }[figure]!;
  const w = s * 0.72;
  const lines: Readonly<Record<string, readonly [number, number, number, number]>> = {
    a: [-w, -s, w, -s], b: [w, -s, w, 0], c: [w, 0, w, s], d: [-w, s, w, s], e: [-w, 0, -w, s], f: [-w, -s, -w, 0], g: [-w, 0, w, 0],
  };
  for (const key of on) {
    const [a, b, c, d] = lines[key];
    r.line(x + a, y + b, x + c, y + d, s * 0.3, DARK);
    r.circle(x + a, y + b, s * 0.15, DARK);
    r.circle(x + c, y + d, s * 0.15, DARK);
  }
}

// 3. The end

const LIGHTS = ['#ff6f61', '#ffc54d', '#6fdc9a', '#64b5ff', '#d98bff'];
const arrivee: Picture = {
  draw(r, see) {
    const open = Math.min(1, see.time / 2.6);
    night(r, see, 130);
    // The village, and everybody at once.
    r.poly([WORLD.left, 130, -80, 70, 10, 104, 90, 58, 190, 100, 280, 62, 380, 108, 450, 74, WORLD.right, 120, WORLD.right, 160, WORLD.left, 160], ink('#18244f'));
    for (let i = 0; i < 13; i++) {
      const [x, high] = [WORLD.left + i * 52, 42 + 30 * grain(i, 3)];
      const wall = blend(ink(['#b8654f', '#d09a56', '#7a6fa8', '#5b8a8e'][i % 4]), ink('#1a2148'), 0.42);
      r.rect(x, 150 - high, 46, high + 20, wall);
      r.poly([x - 4, 150 - high, x + 50, 150 - high, x + 23, 128 - high], blend(wall, DARK, 0.5));
      for (let j = 0; j < 4; j++) r.rect(x + 7 + (j % 2) * 20, 158 - high + Math.floor(j / 2) * 20, 11, 12, grain(i * 4 + j, 5) > 0.25 ? ink('#ffd77c') : ink('#2c3260'), { radius: 1 });
    }
    glow(r, 180, 142, 240, ink('#ffab5e'), 0.6);
    shadeDown(r, WORLD.left, 154, WIDE, 160, [[0, ink('#b9785a')], [0.4, ink('#75465a')], [1, ink('#231a38')]], 40);
    for (let i = 0; i < 70; i++) oval(r, WORLD.left + grain(i, 6) * WIDE, 162 + grain(i, 7) ** 1.3 * 130, 9, 2.4, ink('#ffe0b0', 0.11));
    const lit = (order: number) => Math.max(0, Math.min(1, see.time * 1.4 - 1.5 - order * 0.12));
    for (const [y, fall, seed] of [[18, 30, 0], [34, 40, 3], [4, 60, 5]] as const) {
      const cord = bend([WORLD.left, y], [180, y + fall * 2], [WORLD.right, y], 34);
      strand(r, cord, 0.9, DARK);
      cord.forEach(([x, cy], i) => {
        const tone = ink(LIGHTS[(i + seed) % 5]);
        glow(r, x, cy + 5, 17, tone, 0.75 * lit(Math.abs(i - 17)));
        r.circle(x, cy + 5, 3, blend(ink('#333956'), blend(tone, ink('#ffffff'), 0.35), lit(Math.abs(i - 17))));
      });
    }
    // Friends, a cake to come, and the one who waited for a train.
    const coats = ['#c0504d', '#3f7d8c', '#d9a441', '#6f5aa0', '#4f8a5b', '#b8637f'];
    const hairs = ['#2a1c1a', '#8a4a2a', '#d3a65c', '#1c1a22'];
    const skins = ['#e7b894', '#9a6545', '#c98f67', '#6f4632'];
    for (let i = 0; i < 17; i++) {
      const x = -66 + i * 30 + 6 * grain(i, 9);
      const hop = Math.abs(Math.sin(see.time * 3 + i * 1.7)) * 2.4 * open;
      if (Math.abs(x - 184) > 38) person(r, x, 172 + (i % 3) * 4 - hop, 0.98 + (i % 3) * 0.08, see, { coat: coats[i % 6], hair: hairs[(i * 3) % 4], skin: skins[(i * 5 + 1) % 4], arms: i % 3 === 0 ? 'up' : i % 3 === 1 ? 'wave' : 'down' });
    }
    person(r, 186, 184, 1.55, see, { coat: '#e2574c', hair: '#5a2b1e', skin: '#d79f78', arms: 'up' });
    r.poly([178, 112, 194, 112, 186, 97], ink('#ffc54d'));
    goat(r, 268, 198, 1.2, see, false, false);
    for (let i = 0; i < 60; i++) {
      const t = (grain(i, 12) + see.time * 0.09) % 1;
      r.rect(WORLD.left + grain(i, 11) * WIDE + Math.sin(see.time * 2 + i) * 5, -20 + t * 210, 3, 2, ink(LIGHTS[i % 5], 0.9 * open));
    }
    // The door of the platform opens on it.
    const half = open * open * (3 - 2 * open) * 200;
    if (open < 1) {
      for (const side of [-1, 1]) {
        const x = side < 0 ? 180 - half - 330 : 180 + half;
        r.rect(x, WORLD.top, 330, TALL, ink('#1b4636'));
        r.rect(side < 0 ? x + 290 : x + 6, 10, 34, 200, ink('#28614a'));
        r.rect(side < 0 ? x + 327 : x, WORLD.top, 3, TALL, ink('#ffe9ac'));
      }
    }
    r.rect(WORLD.left, WORLD.top, 116, TALL, ink('#10251f'));
    r.rect(394, WORLD.top, 116, TALL, ink('#10251f'));
    vignette(r, ink('#0a0618'), 0.42);
  },
};

// 4. What is looked at closer

const cloth = (r: Renderer, tone: Color, light: Color, x = 180, y = 90) => {
  r.rect(WORLD.left, WORLD.top, WIDE, TALL, tone);
  planks(r, WORLD.left, WORLD.top, WIDE, TALL, tone, 14);
  glow(r, x, y, 210, light, 0.5);
};

const closer: Record<string, Picture> = {
  'pres-gateau': {
    draw(r) {
      cloth(r, ink('#7d4f30'), LAMP);
      r.poly([62, 34, 300, 34, 326, 196, 36, 196], ink('#c3b190'));
      r.poly([74, 42, 288, 42, 308, 182, 54, 182], ink('#efe4cc'));
      r.poly([74, 42, 288, 42, 291, 58, 71, 58], ink('#b9a887'));
      // Against the edge, though it was put in the middle.
      oval(r, 216, 128, 82, 44, faded(DARK, 0.25));
      oval(r, 226, 120, 78, 43, ink('#e6d6d2'));
      r.rect(148, 104, 156, 18, ink('#e6d6d2'));
      oval(r, 226, 104, 78, 41, ink('#fffaf4'));
      for (let i = 0; i < 26; i++) r.circle(226 + Math.cos(i * 0.242) * 74, 104 + Math.sin(i * 0.242) * 38, 5, i % 2 ? ink('#ff9fb0') : ink('#ffd3da'));
      for (let i = 0; i < 5; i++) r.line(152 + i * 7, 60 + i * 5, 143 + i * 6, 66 + i * 6, 1.3, ink('#d5bfa8', 0.8));
      // LOU A 1 and what is left of a 6.
      const red = ink('#c23a48');
      const write = (points: readonly (readonly [number, number])[]) => strand(r, points, 4.4, red);
      write([[184, 80], [184, 96], [194, 96]]);
      r.circle(207, 88, 7, red, { stroke: 4 });
      write([[220, 80], [220, 92], [225, 96], [231, 92], [231, 80]]);
      write([[182, 126], [189, 108], [196, 126]]);
      write([[185, 120], [193, 120]]);
      write([[214, 112], [220, 108], [220, 126]]);
      oval(r, 276, 119, 13, 5, red, 0.5);
      oval(r, 282, 125, 9, 3, ink('#e58a92'), -0.4);
      vignette(r, DARK, 0.5);
    },
  },
  'pres-barometre': {
    draw(r, see) {
      cloth(r, ink('#5a5238'), LAMP);
      const [x, y] = [180, 92];
      r.circle(x + 4, y + 7, 92, faded(DARK, 0.5));
      r.circle(x, y, 90, ink('#4a2c18'));
      r.circle(x, y, 82, BRASS);
      r.circle(x, y, 78, blend(BRASS, DARK, 0.35));
      r.circle(x, y, 74, PAPER);
      const still = see.has('se-retourner');
      const notch = 0.21;
      const mark = -0.95;
      const angleOf = (count: number) => mark - count * notch;
      for (let i = -2; i < 15; i++) {
        const a = angleOf(i);
        const long = i % 5 ? 8 : 13;
        r.line(x + Math.cos(a) * 68, y + Math.sin(a) * 68, x + Math.cos(a) * (68 - long), y + Math.sin(a) * (68 - long), i % 5 ? 1.4 : 2.4, DARK);
      }
      const sunk = still ? 7 : 4 + Math.min(1.6, see.time * 0.12);
      if (still) for (let i = 1; i <= Math.min(7, Math.floor(see.time * 2.2)); i++) r.circle(x + Math.cos(angleOf(i)) * 51, y + Math.sin(angleOf(i)) * 51, 4, ink('#d5533b'));
      // A sun, and the storm that the hand comes near to.
      r.circle(x + 26, y + 22, 7, ink('#d59a2c'));
      for (let i = 0; i < 8; i++) r.line(x + 26 + Math.cos(i * 0.785) * 10, y + 22 + Math.sin(i * 0.785) * 10, x + 26 + Math.cos(i * 0.785) * 14, y + 22 + Math.sin(i * 0.785) * 14, 1.6, ink('#d59a2c'));
      for (const [dx, dy, s] of [[-34, 24, 8], [-25, 20, 10], [-16, 25, 8]]) r.circle(x + dx, y + dy, s, ink('#56607a'));
      strand(r, [[x - 24, y + 31], [x - 29, y + 39], [x - 23, y + 38], [x - 28, y + 47]], 2.2, ink('#d59a2c'));
      const [gold, black] = [mark, angleOf(sunk)];
      r.line(x, y, x + Math.cos(gold) * 62, y + Math.sin(gold) * 62, 4, ink('#d59a2c'));
      r.circle(x + Math.cos(gold) * 60, y + Math.sin(gold) * 60, 5, ink('#d59a2c'));
      r.line(x - Math.cos(black) * 16, y - Math.sin(black) * 16, x + Math.cos(black) * 58, y + Math.sin(black) * 58, 5, DARK);
      r.circle(x, y, 8, BRASS);
      strand(r, bend([x - 62, y - 14], [x - 54, y - 56], [x - 12, y - 64], 12), 6, [1, 1, 1, 0.35], 2);
      vignette(r, DARK, 0.5);
    },
  },
  'pres-autocollants': {
    draw(r) {
      cloth(r, ink('#4a4a50'), LAMP);
      suitcase(r, 180, 102, 3.1, false);
      for (const [which, dx, dy] of STICKERS) sticker(r, which, 180 + dx * 3.1, 102 + dy * 3.1 + 6, 2.9);
      vignette(r, DARK, 0.45);
    },
  },
  'pres-portraits': {
    draw(r) {
      cloth(r, ink('#4c4152'), LAMP);
      VIEWS.forEach((view, i) => portrait(r, 57 + i * 82, 92, 2.9, i, view));
      vignette(r, DARK, 0.45);
    },
  },
  'pres-plan': {
    draw(r, see) {
      cloth(r, ink('#3b2a20'), ink('#c8ffd0'));
      r.poly([54, 4, 308, 8, 304, 236, 50, 232], ink('#c9dcec'));
      for (let i = 0; i < 12; i++) r.line(60 + i * 21, 8, 59 + i * 21, 232, 0.5, ink('#6f95b8', 0.5));
      for (let i = 0; i < 11; i++) r.line(54, 14 + i * 21, 305, 17 + i * 21, 0.5, ink('#6f95b8', 0.5));
      const blue = ink('#1f3f66');
      r.circle(180, 88, 52, ink('#aac7de'));
      r.circle(180, 88, 52, blue, { stroke: 2.6 });
      for (const dx of [-7, 7]) r.line(180 + dx, 232, 180 + dx, 38, 2, blue);
      for (let i = 0; i < 9; i++) r.line(168, 146 + i * 10, 192, 146 + i * 10, 2.4, blue);
      // The station, its nose to the north, its door to the west.
      r.poly([162, 62, 180, 48, 198, 62, 198, 124, 162, 124], ink('#f4f8fb'));
      strand(r, [[162, 62], [180, 48], [198, 62], [198, 124], [162, 124], [162, 62]], 2.6, blue);
      r.rect(157, 82, 9, 21, WOOL, { radius: 1 });
      r.poly([152, 87, 152, 98, 141, 92.5], WOOL);
      // The square to the south, with its trees.
      r.rect(76, 164, 74, 48, ink('#e9d8a8'));
      r.rect(212, 164, 74, 48, ink('#e9d8a8'));
      r.line(76, 164, 286, 164, 2, blue);
      for (const x of [88, 113, 138, 224, 249, 274]) r.circle(x, 188, 7, ink('#6fa07a'));
      // The north.
      r.line(278, 62, 278, 28, 2.6, blue);
      r.poly([270, 36, 286, 36, 278, 20], blue);
      strand(r, [[272.500, 78], [272.500, 67], [283.500, 78], [283.500, 67]], 2.4, blue);
      if (see.has('tourner')) glow(r, 180, 88, 60, ink('#8dff9f'), 0.2);
      vignette(r, DARK, 0.5);
    },
  },
  'pres-tuyaux': {
    draw(r, see) {
      shadeDown(r, WORLD.left, WORLD.top, WIDE, TALL, [[0, ink('#1b1417')], [1, ink('#4a2a20')]], 50);
      glow(r, 180, 200, 200, ink('#ff9d55'), 0.4);
      plumbing(r, 32, 30, 2.02, see.has('vannes'), see);
      vignette(r, DARK, 0.4);
    },
  },
  'pres-grille': {
    draw(r, see) {
      shadeDown(r, WORLD.left, WORLD.top, WIDE, TALL, [[0, ink('#231a18')], [0.35, ink('#0f0d14')], [1, ink('#1f2740')]], 60);
      // Ribs of iron under the floor, stones that go by: a strange cellar.
      for (let i = 0; i < 9; i++) r.line(WORLD.left + i * 80, 40, WORLD.left + 26 + i * 80, 240, 5, ink('#2a2126'));
      for (let i = 0; i < 26; i++) {
        const x = WORLD.left + ((grain(i, 3) * 660 + see.time * 95) % 660);
        r.rect(x, 192 + grain(i, 4) * 60, 26 + 34 * grain(i, 5), 2, ink('#7d8fc0', 0.22));
      }
      r.rect(WORLD.left, 178, WIDE, 9, ink('#4b3a35'));
      r.line(WORLD.left, 178.6, WORLD.right, 178.6, 1, ink('#b48f73', 0.6));
      const move = see.move;
      const [kx, ky] = move?.there ? [move.x, move.y + 12] : [0.66 * 360, 0.69 * 240 + 8];
      glow(r, kx, ky, 46, SHINE, 0.5);
      r.circle(kx - 12, ky, 6.4, BRASS, { stroke: 3 });
      r.line(kx - 6, ky, kx + 15, ky, 3.4, BRASS);
      for (const dx of [8, 13]) r.line(kx + dx, ky, kx + dx, ky + 6, 3, BRASS);
      if (move) {
        const sway = Math.sin(see.time * 2) * 5;
        strand(r, bend([move.x - 8, WORLD.top], [move.x + sway, move.y * 0.4], [move.x, move.y - 13], 14), 1.9, WOOL);
        r.rect(move.x - 9, move.y - 15, 18, 13, ink('#d2323a'), { radius: 5 });
        for (const side of [-1, 1]) {
          r.rect(move.x + side * 6.5 - 3, move.y - 9, 6, 9, WOOL);
          r.rect(move.x + side * 6.5 - 3, move.y - 1, 6, 5, ink('#e8edf5'));
        }
      }
      for (let i = 0; i < 17; i++) {
        const x = WORLD.left + i * 42;
        r.line(x, WORLD.top, x + 10, 30, 11, DARK);
        r.line(x - 2, WORLD.top, x + 8, 30, 3, ink('#8d8377'));
      }
      r.rect(WORLD.left, 26, WIDE, 9, ink('#5d554d'));
      vignette(r, DARK, 0.5);
    },
  },
  'pres-lancer': {
    draw(r, see) {
      night(r, see, 150);
      moon(r, 176, 44, 24);
      clouds(r, 158, 5, see, ink('#d8e4ff'), ink('#7088c6'), 1.1, 1.4);
      // Yaël, and her warm door.
      r.rect(292, WORLD.top, 230, 260, ink('#4d5c90'));
      r.line(292, WORLD.top, 292, 190, 2, ink('#dfe8ff'));
      glow(r, 330, 90, 90, LAMP, 0.6);
      r.rect(306, 40, 52, 120, ink('#ffd98a'));
      const move = see.move;
      const caught = move?.there ?? false;
      person(r, 270, 178, 2, see, { coat: '#d7863c', hair: '#2a1b1c', skin: '#9a6545', arms: 'up' });
      for (let i = 0; i < 12; i++) r.rect(232 + i * 25, 148, 4, 42, ink('#1a2247'));
      r.rect(224, 143, 300, 6, ink('#aebce6'), { radius: 2 });
      r.rect(224, 186, 300, 12, ink('#27315f'));
      clouds(r, 198, 15, see, ink('#f3f7ff'), ink('#93aae0'), 1.4, 3);
      r.poly([WORLD.left, 186, 62, 178, 70, 310, WORLD.left, 310], ink('#4b3527'));
      r.poly([WORLD.left, 176, 64, 166, 64, 172, WORLD.left, 183], ink('#a56e42'));
      if (!move) return;
      // The scarf follows its key.
      const line = move.trail.filter((_, i) => i % 2 === 0);
      const [hx, hy] = line[0];
      if (Math.hypot(move.x - hx, move.y - hy) > 4) {
        strand(r, line, 9, blend(WOOL, DARK, 0.35));
        strand(r, line, 6, WOOL);
      } else {
        for (let i = 0; i < 4; i++) oval(r, hx - 10, hy + 8 + i * 5, 14, 5, i % 2 ? WOOL : blend(WOOL, DARK, 0.3));
      }
      r.circle(move.x, move.y, 6, WOOL);
      r.poly([move.x - 2, move.y + 2, move.x + 2, move.y + 2, move.x + 6, move.y + 14, move.x - 6, move.y + 14], BRASS);
      if (caught) glow(r, move.x, move.y, 50, SHINE, 0.7);
      vignette(r, ink('#030614'), 0.4);
    },
  },
};

const later: Later = { pictures: { nuages, machines, balcon, arrivee, ...closer } };
export default later;
