/** The oven, the crossing, the feast and what is looked at closer: loaded while the round goes, and kept offline with the game. */
import type { Color, Renderer } from '../../gl/types';
import type { Later } from '../../narrative/game';
import { bend, blend, faded, glow, grain, ink, type Lit, oval, planks, ridge, shadeAcross, shadeDown, strand, vignette, water, WORLD } from '../../narrative/paint';
import type { Picture, Seen } from '../../narrative/picture';
import { bank, bell, BLACK_WATER, CLOTHS, COLOURS, DARK, DEEP, duck, DUSK, EMBER, farBank, ferry, flags, garland, IRON, lily, OFF, PAPER, player, reeds, RIM, river, sign, sky, wall, WIDE } from './pictures';

// 1. The oven, on board, then the other bank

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
      // In no useful order: the clues give it, never the crate.
      ['feuille', 'soleil', 'vague', 'oiseau'].forEach((which, i) => {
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

// 2. What is looked at closer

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
      r.poly([243, 95, 262, 98, 258, 109], ink('#3d3a3c'));
      r.poly([246, 97.5, 266, 100, 262, 108], ink('#8c8279'));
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
      [[84, 15], [152, 8], [208, 8], [276, 15]].forEach(([x, size]) => {
        drop(r, x, 106, size);
        // Its stroke, long or short, as the bell plays it.
        const half = size > 10 ? 27 : 5;
        r.rect(x - half, 135, half * 2, 9, ink('#2b1a12', 0.7), { radius: 4.5 });
        r.rect(x - half, 133.5, half * 2, 9, PAPER, { radius: 4.5 });
      });
      vignette(r, DARK);
    },
  },
};

const later: Later = { four, avant, arriere, fete, ...closer };
export default later;
