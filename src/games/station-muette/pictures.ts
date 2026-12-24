/** The station at night, and its hall: later.ts has the call. What is on the bench is in 3D: benches/. */
import type { Renderer } from '../../gl/types';
import { bend, blend, faded, glow, grain, ink, oval, planks, shadeDown, strand, vignette, water, WORLD } from '../../narrative/paint';
import type { Picture } from '../../narrative/picture';

const WIDE = WORLD.right - WORLD.left;
export const DARK = ink('#07090d');
const STONE = ink('#3a414a');
const BRASS = ink('#b98d47');
export const LAMP = ink('#ffc873');
const PAPER = ink('#e9dcbc');
const OAK = ink('#5a3a24');
const [GREEN, RED] = [ink('#8fe08a'), ink('#ff6a4a')];

export function sky(r: Renderer, bottom: number, time: number) {
  shadeDown(r, WORLD.left, WORLD.top, WIDE, bottom - WORLD.top, [[0, ink('#05080f')], [0.65, ink('#12202f')], [1, ink('#2b4152')]], 50);
  for (let i = 0; i < 60; i++) r.circle(WORLD.left + grain(i, 1) * WIDE, WORLD.top + grain(i, 2) * (bottom - WORLD.top - 40), 0.35 + 0.6 * grain(i, 3), [0.9, 0.95, 1, 0.35 + 0.3 * Math.sin(time * 0.8 + i * 2)]);
}
export function sea(r: Renderer, top: number, time: number, moon: number) {
  water(r, top, [[0, ink('#22384a')], [0.3, ink('#0f1c28')], [1, ink('#05080c')]], ink('#8fb4c8'), time, [{ x: moon, color: ink('#dfeaf2'), width: 16, strength: 0.5 }]);
}

const nuit: Picture = {
  spots: { entrer: { x: 146, y: 106, width: 60, height: 66 } },
  draw(r, { time }) {
    sky(r, 150, time);
    glow(r, 300, 34, 70, ink('#cfe0ee'), 0.35);
    r.circle(300, 34, 11, ink('#eef2ee'));
    sea(r, 148, time, 300);
    // The rock, then the station: a long low house, its tower and its mast.
    r.poly([40, 206, 62, 178, 108, 168, 262, 170, 306, 186, 336, 210, 300, 222, 84, 224], ink('#11151a'));
    r.poly([62, 178, 108, 168, 262, 170, 306, 186, 262, 182, 110, 182], ink('#252c33'));
    r.rect(86, 104, 190, 70, STONE);
    shadeDown(r, 86, 104, 190, 70, [[0, faded(DARK, 0.7)], [1, faded(DARK, 0.25)]], 20);
    for (let i = 0; i < 64; i++) r.rect(88 + grain(i, 4) * 178, 108 + Math.floor(grain(i, 5) * 11) * 6, 9, 0.7, faded(DARK, 0.45));
    r.poly([78, 106, 284, 106, 262, 82, 100, 82], ink('#161b22'));
    r.rect(224, 44, 40, 62, blend(STONE, DARK, 0.45));
    r.poly([218, 46, 270, 46, 244, 26], ink('#12161c'));
    r.line(244, 28, 244, -30, 1.6, ink('#1b222a'));
    for (const y of [-22, -10, 2]) r.line(234, y, 254, y, 1, ink('#1b222a'));
    // One lit window, the door, and the cable that goes down into the sea.
    glow(r, 112, 134, 52, LAMP, 0.55 + 0.04 * Math.sin(time * 3));
    r.rect(101, 122, 22, 24, blend(LAMP, [1, 1, 1, 1], 0.2));
    r.line(112, 122, 112, 146, 1.4, DARK);
    r.line(101, 134, 123, 134, 1.4, DARK);
    for (const x of [226, 250]) r.rect(x, 122, 18, 22, ink('#0b0f14'));
    planks(r, 160, 118, 32, 56, OAK, 4, true);
    r.rect(160, 118, 32, 56, ink('#1a1310'), { stroke: 2.4 });
    glow(r, 176, 112, 26, LAMP, 0.7);
    r.circle(176, 112, 2.6, LAMP);
    r.circle(186, 148, 1.6, BRASS);
    strand(r, bend([276, 160], [330, 170], [372, 214], 12), 3.6, ink('#0c1014'));
    vignette(r, DARK, 0.5);
  },
};

const LAMPS = [98, 126, 154, 200] as const;

const hall: Picture = {
  spots: {
    regle: { x: 14, y: 56, width: 56, height: 62 }, 'mettre-ampoule': { x: 176, y: 56, width: 48, height: 44 }, brancher: { x: 84, y: 103, width: 140, height: 46 },
    fenetre: { x: 246, y: 56, width: 90, height: 66 }, registre: { x: 238, y: 130, width: 100, height: 50 },
  },
  draw(r, { has, time }) {
    const live = has('tourner');
    r.rect(WORLD.left, WORLD.top, WIDE, 260, ink('#1c2127'));
    for (let row = 0; row < 14; row++) for (let i = 0; i < 17; i++) {
      const x = WORLD.left + i * 42 - (row % 2) * 21;
      r.rect(x, WORLD.top + row * 18, 41, 17, blend(STONE, DARK, 0.42 + 0.22 * grain(row * 17 + i, 6)), { radius: 2 });
    }
    planks(r, WORLD.left, 184, WIDE, WORLD.bottom - 184, blend(OAK, DARK, 0.5), 7);
    glow(r, 156, 110, 170, LAMP, live ? 0.42 : 0.24);
    // The window on the sea.
    r.rect(250, 52, 82, 68, ink('#0e1720'));
    shadeDown(r, 252, 54, 78, 40, [[0, ink('#0b141e')], [1, ink('#30495a')]], 14);
    shadeDown(r, 252, 94, 78, 24, [[0, ink('#1d3140')], [1, ink('#0a1118')]], 8);
    r.circle(310, 66, 5, ink('#eef2ee'));
    for (let i = 0; i < 5; i++) r.rect(303 + Math.sin(time + i) * 2, 97 + i * 4, 14 - i, 1.3, ink('#dfeaf2', 0.5));
    r.poly([252, 118, 252, 108, 276, 104, 292, 112, 330, 109, 330, 118], ink('#0a0d11'));
    r.rect(250, 52, 82, 68, OAK, { stroke: 4 });
    r.line(291, 52, 291, 120, 3, OAK);
    // The rule on the wall.
    r.rect(19, 62, 48, 54, faded(DARK, 0.5));
    r.rect(17, 59, 48, 54, PAPER, { radius: 1 });
    for (let i = 0; i < 6; i++) r.rect(22, 66 + i * 7, i % 3 ? 36 : 22, 1.6, faded(DARK, 0.6));
    r.circle(41, 61, 1.8, RED);
    // The switchboard: a cabinet, four lamps, six sockets, four cables.
    r.rect(76, 46, 158, 120, faded(DARK, 0.5), { radius: 3 });
    planks(r, 74, 42, 156, 120, OAK, 7, true);
    r.rect(74, 42, 156, 120, blend(OAK, DARK, 0.5), { stroke: 4, radius: 3 });
    r.rect(82, 52, 140, 48, ink('#15161a'), { radius: 2 });
    LAMPS.forEach((x, i) => {
      const lit = live && (i < 3 || (has('mettre-ampoule') && (has('brancher') || Math.sin(time * 5) > -0.2)));
      const empty = i === 3 && !has('mettre-ampoule');
      if (lit) glow(r, x, 74, 24, i < 3 ? GREEN : RED, 0.75);
      r.circle(x, 74, 7.5, BRASS);
      r.circle(x, 74, 5.4, empty ? DARK : lit ? (i < 3 ? GREEN : RED) : ink('#3b2a26'));
      for (let mark = 0; mark <= i; mark++) r.rect(x - i * 2 + mark * 4 - 0.9, 87, 1.8, 6, PAPER);
    });
    for (let i = 0; i < 6; i++) {
      r.circle(96 + i * 22, 114, 6, BRASS);
      r.circle(96 + i * 22, 114, 3.2, DARK);
    }
    for (let i = 0; i < 4; i++) {
      const x = 102 + i * 32;
      const plugged = i === 1 && has('brancher');
      strand(r, plugged ? bend([x, 154], [x + 4, 176], [162, 116], 12) : bend([x, 154], [x - 10, 142], [x + 3, 134], 8), 3, i % 2 ? ink('#8c2f24') : ink('#2f3338'));
      if (plugged) r.circle(162, 114, 4.4, ink('#d8c9a0'));
      else r.rect(x + 1, 124, 4, 11, ink('#d8c9a0'), { radius: 1 });
      r.rect(x - 4, 152, 8, 6, BRASS, { radius: 1 });
    }
    // The counter, with the open logbook.
    planks(r, 232, 168, 290, 60, blend(OAK, LAMP, 0.08), 3);
    r.rect(232, 164, 290, 6, blend(OAK, LAMP, 0.25));
    oval(r, 290, 164, 46, 4, faded(DARK, 0.5));
    r.poly([248, 162, 290, 158, 290, 140, 254, 144], PAPER);
    r.poly([332, 162, 290, 158, 290, 140, 326, 144], blend(PAPER, DARK, 0.12));
    for (let i = 0; i < 4; i++) {
      r.line(257 - i, 147 + i * 3.4, 285, 144.5 + i * 3.4, 0.9, faded(DARK, 0.55));
      r.line(295, 144.5 + i * 3.4, 322 + i, 147 + i * 3.4, 0.9, faded(DARK, 0.55));
    }
    vignette(r, DARK, 0.62);
  },
};

export const pictures: Readonly<Record<string, Picture>> = { nuit, hall };

/** Paths in a box of 24. */
export const icons: Readonly<Record<string, string>> = {
  tournevis: 'M4 20l7-7M10 11l3 3M12 12l5-8 3 3-8 5',
  pince: 'M9 21l3-9 3 9M12 12l-3-5 2-4M12 12l3-5-2-4',
  fusible: 'M3 9h4v6H3zM17 9h4v6h-4zM7 10h10M7 14h10M8 12l2-1 2 2 2-2 2 1',
  manivelle: 'M5 17h5V7h6M16 5h5v4h-5zM3 15h4v4H3z',
  'manivelle-chaude': 'M5 17h5V7h6M16 5h5v4h-5zM3 15h4v4H3z',
  ampoule: 'M9 16a6 6 0 1 1 6 0v2H9zM9 21h6M10 11l2 2 2-2',
};
