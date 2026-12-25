/** The other rooms of the cannery, loaded while the round goes. */
import type { Color, Renderer } from '../../gl/types';
import type { Later } from '../../narrative/game';
import { bend, blend, faded, glow, grain, ink, oval, planks, shadeAcross, shadeDown, strand, vignette, WORLD } from '../../narrative/paint';
import type { Picture, Seen } from '../../narrative/picture';
import { BRASS, FROST, icons, lamp, NIGHT, PAPER, room, SHINE, weather, WIDE } from './pictures';

const TINTS = ['#f1e6cc', '#e8c9a0', '#bcd9d6', '#f0b9a4', '#d9d2ea'];

/** A label on the floor or in the wind. */
function label(r: Renderer, x: number, y: number, tilt: number, seed: number) {
  const [a, b] = [Math.cos(tilt) * 7, Math.sin(tilt) * 7];
  r.poly([x - a + b * 0.5, y - b - a * 0.5, x + a + b * 0.5, y + b - a * 0.5, x + a - b * 0.5, y + b + a * 0.5, x - a - b * 0.5, y - b + a * 0.5], ink(TINTS[seed % TINTS.length]));
  r.line(x - a * 0.6, y - b * 0.6, x + a * 0.5, y + b * 0.5, 0.9, ink('#7d7263'));
}

const atelier: Picture = {
  spots: { 'lire-registre': { x: 20, y: 86, width: 66, height: 52 }, 'soulever-etiquettes': { x: 100, y: 128, width: 128, height: 52 }, 'voir-affiche': { x: 268, y: 58, width: 74, height: 82 } },
  draw(r, see: Seen) {
    const { time } = see;
    const isSwept = see.has('soulever-etiquettes');
    room(r, ink('#c98d62'), 122, 168);
    // The desk, and the register under its lamp.
    planks(r, 8, 128, 88, 8, ink('#a86d3e'), 1);
    for (const x of [13, 85]) r.rect(x, 136, 6, 42, ink('#5d3a22'));
    r.poly([26, 128, 52, 124, 52, 101, 26, 105], PAPER);
    r.poly([80, 128, 52, 124, 52, 101, 80, 105], blend(PAPER, NIGHT, 0.1));
    r.line(52, 101, 52, 124, 1, faded(NIGHT, 0.5));
    for (let i = 0; i < 4; i++) for (const side of [-1, 1]) r.line(52 + side * 5, 106 + i * 4.6, 52 + side * (21 - 5 * grain(i + side, 3)), 109 + i * 4.6, 1, ink('#5a6f86'));
    // The press.
    r.rect(122, 58, 88, 80, ink('#263c42'), { radius: 4 });
    shadeAcross(r, 127, 63, 78, 34, [[0, ink('#4f8084')], [0.5, ink('#39666b')], [1, ink('#22444b')]], 14);
    r.rect(118, 98, 96, 9, ink('#9fb1b3'), { radius: 2 });
    r.rect(118, 118, 96, 10, ink('#5e7478'), { radius: 2 });
    const roll = time * 0.5;
    r.circle(204, 80, 15, BRASS, { stroke: 3.4 });
    // 1.257: a fifth of a turn.
    for (let i = 0; i < 5; i++) r.line(204, 80, 204 + Math.cos(roll + i * 1.257) * 14, 80 + Math.sin(roll + i * 1.257) * 14, 2, BRASS);
    r.circle(204, 80, 3.6, SHINE);
    for (let i = 0; i < 4; i++) label(r, 135 + i * 17, 114, 0.05 * (i % 2 ? 1 : -1), i);
    // Pots of glue.
    for (let i = 0; i < 3; i++) {
      const x = 226 + i * 15;
      r.rect(x, 106, 12, 15, ink(['#d8402f', '#e0a52f', '#355f8f'][i]), { radius: 2 });
      r.rect(x - 1, 103, 14, 4, PAPER, { radius: 1.5 });
      r.line(x + 6, 103, x + 9, 91, 1.6, ink('#a86d3e'));
    }
    planks(r, 222, 121, 46, 4, ink('#8c5a34'), 1);
    // The poster of the sky.
    r.rect(270, 58, 70, 80, ink('#5d3a22'), { radius: 1 });
    r.rect(273, 61, 64, 74, ink('#a9d9e8'));
    glow(r, 292, 82, 22, ink('#ffdc6b'), 0.7);
    r.circle(292, 82, 8, ink('#ffc736'));
    for (const [dx, dy, size] of [[-9, 0, 6], [0, -4, 8.4], [10, 0, 6.4]]) r.circle(318 + dx, 97 + dy, size, [1, 1, 1, 1]);
    for (let i = 0; i < 3; i++) r.rect(279, 114 + i * 6, 52 - i * 9, 2.4, ink('#27506b'));
    // Labels to the ankles, or all in a ball in the corner.
    if (isSwept) {
      planks(r, 100, 172, 130, 7, ink('#8c5a34'), 1);
      oval(r, 250, 180, 24, 5, faded(NIGHT, 0.5));
      for (let i = 0; i < 46; i++) label(r, 250 + Math.cos(i * 2.4) * (3 + i * 0.4), 164 + Math.sin(i * 2.4) * (3 + i * 0.32), i * 1.7, i);
    } else {
      const isBlown = see.air === 'vent';
      for (let i = 0; i < 210; i++) {
        const [far, x] = [grain(i, 3), grain(i, 5)];
        const heap = Math.max(0, 1 - Math.abs(x * 380 - 170) / 74) * 30;
        const lift = isBlown ? Math.abs(Math.sin(time * 1.4 + i)) * 12 * grain(i, 9) : 0;
        label(r, -10 + x * 380 + (isBlown ? Math.sin(time * 2 + i) * 5 : 0), 178 + far * 54 - heap * (1 - far) - lift, i * 1.3 + lift * 0.1, i);
      }
    }
    lamp(r, 60, 40, see);
    weather(r, see);
    vignette(r, NIGHT, 0.48);
  },
};

/** Barnabé: a cloud with too much inside, or a small one that goes round. */
export function cloud(r: Renderer, x: number, y: number, s: number, see: Seen, isFull: boolean, tone = ink(isFull ? '#76879a' : '#e6eef2'), isSorry = isFull) {
  const { time } = see;
  const puff = 1 + 0.025 * Math.sin(time * 1.4);
  const parts = [[-34, 6, 18], [-19, -8, 22], [4, -14, 25], [25, -4, 20], [38, 8, 14], [-8, 12, 24], [16, 13, 21]] as const;
  for (const [dx, dy, size] of parts) r.circle(x + dx * s, y + (dy + 3) * s, (size * puff + 1.5) * s, blend(tone, NIGHT, 0.35));
  for (const [dx, dy, size] of parts) r.circle(x + dx * s, y + dy * s, size * puff * s, tone);
  for (const [dx, dy, size] of parts.slice(1, 4)) r.circle(x + (dx - 3) * s, y + (dy - 5) * s, size * 0.62 * s, blend(tone, [1, 1, 1, 1], 0.2));
  const isDazzled = see.air === 'soleil';
  for (const side of [-1, 1]) {
    if (isDazzled) r.line(x + (side * 10 - 3) * s, y, x + (side * 10 + 3) * s, y, 1.6 * s, NIGHT);
    else {
      r.circle(x + side * 10 * s, y, 4.2 * s, [1, 1, 1, 1]);
      r.circle(x + (side * 10 + 0.8) * s, y + 1 * s, 2.2 * s, NIGHT);
      if (isFull) r.line(x + (side * 10 - 4) * s, y - (5.5 - side) * s, x + (side * 10 + 4) * s, y - (5.5 + side) * s, 1.5 * s, NIGHT);
    }
    r.circle(x + side * 18 * s, y + 7 * s, 3.2 * s, ink('#f0897e', 0.5));
  }
  strand(r, bend([x - 5 * s, y + 10 * s], [x, y + (isSorry ? 6 : 14) * s], [x + 5 * s, y + 10 * s], 6), 1.6 * s, NIGHT);
}

const PETALS = { blue: '#4b86d6', yellow: '#f2c230', red: '#db4238' } as const;
/** In no order that helps: the story tells how many of each. */
export const FLOWERS = ['red', 'blue', 'red', 'yellow', 'blue', 'red', 'blue', 'red', 'yellow', 'red', 'blue'] as const;

function flower(r: Renderer, x: number, y: number, s: number, which: keyof typeof PETALS, isOpen: boolean, time: number) {
  const top = [x + Math.sin(time * 0.9 + x) * 1.2 * s, y - 20 * s] as const;
  strand(r, bend([x, y], [x - 2 * s, y - 10 * s], top, 6), 1.5 * s, ink('#3f8a55'));
  oval(r, x + 4 * s, y - 7 * s, 4.6 * s, 1.9 * s, ink('#58a868'), -0.5);
  if (isOpen) {
    for (let i = 0; i < 6; i++) r.circle(top[0] + Math.cos(i * 1.047) * 4.6 * s, top[1] + Math.sin(i * 1.047) * 4.6 * s, 3.4 * s, ink(PETALS[which]));
    r.circle(...top, 2.9 * s, ink(which === 'yellow' ? '#8a5a24' : '#ffe08a'));
  } else {
    // Shut: a green bud, and a tongue.
    oval(r, ...top, 2.8 * s, 4.6 * s, ink('#4c9a5e'));
    r.rect(top[0] - 0.9 * s, top[1] + 2 * s, 1.8 * s, 4 * s, ink('#ef8a8f'), { radius: 0.9 * s });
  }
}

const NEST = { x: 180, y: 56, width: 84, height: 58 };

const ROOF_DOOR = { x: 268, y: 56, width: 76, height: 124 };
/** Fills what lies between two curves: `poly` takes convex shapes only. */
function between(r: Renderer, one: readonly [number, number][], other: readonly [number, number][], color: Color) {
  for (let i = 1; i < one.length; i++) r.poly([...one[i - 1], ...one[i], ...other[i], ...other[i - 1]], color);
}
const verriere: Picture = {
  spots: {
    'monter-sur-la-glace': { x: 14, y: 56, width: 52, height: 58 }, 'voir-vitre': { x: 68, y: 56, width: 52, height: 58 }, 'voir-bottes': { x: 124, y: 56, width: 52, height: 58 },
    'parler-barnabe': NEST, 'sortir-orage': NEST, 'porte-toit': ROOF_DOOR,
    'compter-fleurs': { x: 16, y: 120, width: 104, height: 60 }, 'ecouter-girouettes': { x: 124, y: 120, width: 52, height: 60 }, 'voir-porte-toit': ROOF_DOOR,
  },
  draw(r, see) {
    const { air, time } = see;
    // The night through the glass, the grass, then the frame.
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 216, [[0, ink('#0b1732')], [0.6, ink('#27507a')], [1, ink('#6d94a8')]], 60);
    for (let i = 0; i < 46; i++) r.circle(WORLD.left + grain(i, 3) * WIDE, WORLD.top + grain(i, 4) * 130, 0.4 + 0.7 * grain(i, 5), [1, 1, 0.9, 0.7]);
    r.rect(WORLD.left, 98, WIDE, 34, ink('#2f5a4c'));
    if (air === 'brume') r.rect(WORLD.left, 24, WIDE, 108, [0.86, 0.93, 0.95, 0.5]);
    const frame = ink('#d3e2d6');
    for (let x = -148; x < 510; x += 56) {
      r.rect(x + 11, 24, 4, 108, frame);
      r.line(x + 13, 26, 180 + (x - 167) * 0.55, WORLD.top, 3, frame);
    }
    r.rect(WORLD.left, 22, WIDE, 5, frame);
    r.rect(WORLD.left, 74, WIDE, 2.4, frame);
    for (const [x, y] of [[84, 40], [140, 34], [250, 44]]) r.line(x, y + 20, x + 14, y, 2, [1, 1, 1, 0.2]);
    // The pane that somebody has touched, and the boots behind the next one.
    if (air === 'brume') strand(r, [[80, 82], [108, 82], [94, 90], [80, 98], [108, 98]], 2, ink('#33566b'));
    for (const side of [-1, 1]) {
      oval(r, 148 + side * 8, 107, 4, 6.4, ink('#17352c'));
      r.circle(148 + side * 8, 98, 3, ink('#17352c'));
    }
    planks(r, WORLD.left, 130, WIDE, 12, ink('#8d5a38'), 2);
    shadeDown(r, WORLD.left, 142, WIDE, WORLD.bottom - 142, [[0, ink('#3f5c57')], [0.4, ink('#6a857a')], [1, ink('#1d3033')]], 40);
    for (let i = -14; i < 15; i++) r.line(180 + i * 26, 142, 180 + i * 66, WORLD.bottom, 0.8, faded(NIGHT, 0.35));
    for (const y of [154, 172, 198, 232]) r.line(WORLD.left, y, WORLD.right, y, 0.8, faded(NIGHT, 0.35));
    // The cupboard, and the umbrella out of reach.
    planks(r, 16, 76, 48, 70, ink('#a4623a'), 3, true);
    r.rect(13, 72, 54, 6, ink('#c98350'), { radius: 1 });
    for (const x of [37, 43]) r.circle(x, 112, 1.6, SHINE);
    if (!see.has('monter-sur-la-glace')) {
      // Open, as somebody has left it: five panels, then the stick and its hook.
      strand(r, [[41, 42], [41, 66], [44, 70], [48, 67]], 1.8, ink('#5d3a22'));
      const rim = (i: number): [number, number] => [21 + i * 8, 62 - 3 * Math.sin((i / 5) * Math.PI)];
      for (let i = 0; i < 5; i++) {
        const [[a, b], [c, d]] = [rim(i), rim(i + 1)];
        const cloth = ink(i % 2 ? '#f1e6cc' : '#d8402f');
        between(r, bend([a, b], [a + (41 - a) * 0.1, 45], [41, 41], 6), bend([c, d], [c + (41 - c) * 0.1, 45], [41, 41], 6), cloth);
        r.poly([a, b, a + 2.6, (b * 2 + d) / 3, a, b + 2.4], cloth);
        r.poly([c, d, c - 2.6, (d * 2 + b) / 3, c, d + 2.4], cloth);
      }
      r.line(41, 37, 41, 42, 1.6, ink('#5d3a22'));
    }
    // The puddle, or the rink.
    oval(r, 76, 190, 86, 14, ink(air === 'gel' ? '#d5f0fb' : '#4f8fb5'));
    oval(r, 70, 187, 70, 9, air === 'gel' ? [1, 1, 1, 0.7] : ink('#8cc4dd', 0.5));
    // The flowers in their tray.
    FLOWERS.forEach((which, i) => flower(r, 22 + i * 9.4, 162 - (i % 2) * 5, 0.95, which, air === 'averse', time));
    r.rect(14, 160, 108, 16, ink('#b5653d'), { radius: 2 });
    r.rect(12, 157, 112, 5, ink('#d98a57'), { radius: 1 });
    // The pipe that brings the sounds of the roof, and its horn, to listen to them.
    const pipe = [[172, 22], [172, 138], ...bend([172, 138], [172, 152], [160, 152], 5)] as const;
    strand(r, pipe, 6, blend(BRASS, NIGHT, 0.25));
    strand(r, pipe, 2, SHINE);
    for (const y of [40, 92]) r.rect(167, y, 10, 4, BRASS, { radius: 1 });
    const upper = bend([163, 149], [142, 148], [130, 132], 7);
    const lower = bend([130, 172], [142, 156], [163, 155], 7);
    between(r, upper, [...lower].reverse(), BRASS);
    strand(r, bend([161, 150.5], [143, 149.5], [133, 138], 7), 1.6, SHINE);
    oval(r, 130, 152, 5, 20.5, SHINE);
    oval(r, 129.5, 152, 3.4, 17.5, ink('#4a2b1c'));
    if (air === 'vent') for (let i = 0; i < 3; i++) {
      const far = (time * 9 + i * 7) % 21;
      strand(r, bend([126 - far, 140 - far * 0.6], [118 - far * 1.2, 152], [126 - far, 164 + far * 0.6], 6), 1.4, faded(SHINE, 0.7 - far * 0.03));
    }
    // The door of the roof, up its two steps, and three tubes beside the lock.
    r.rect(272, 50, 68, 118, ink('#3a2a26'), { radius: 3 });
    if (see.has('porte-toit')) {
      shadeDown(r, 277, 55, 58, 113, [[0, ink('#1b3358')], [1, ink('#7fa9c4')]], 20);
      for (let i = 0; i < 6; i++) r.rect(281, 150 - i * 15, 50, 4, ink('#a98a68'));
    } else {
      planks(r, 277, 55, 58, 113, ink('#b98a3e'), 4, true);
      [30, 22, 15].forEach((long, i) => {
        const sway = air === 'vent' ? Math.sin(time * 4 + i) * 2 : 0;
        r.line(300 + i * 11, 78, 300 + i * 11 + sway, 86, 0.8, NIGHT);
        r.rect(297.6 + i * 11 + sway, 86, 5, long, ink('#d77b45'), { radius: 1.6 });
      });
      r.circle(285, 118, 4, SHINE);
    }
    r.rect(264, 168, 84, 7, ink('#8b9a92'), { radius: 1 });
    r.rect(258, 175, 96, 7, ink('#6f7f78'), { radius: 1 });
    if (see.has('sortir-orage')) cloud(r, 222 + Math.sin(time * 0.8) * 20, 82 + Math.cos(time * 1.6) * 6, 0.5, see, false);
    else {
      const isPushed = see.has('comprendre');
      const [x, y] = [isPushed ? 216 : 236, 92 + Math.sin(time * 0.8) * 2];
      for (let i = 0; i < 16; i++) {
        const fall = (time * 0.9 + grain(i, 3)) % 1;
        r.line(x - 44 + i * 5.6, y + 30 + fall * 58, x - 44.6 + i * 5.6, y + 35 + fall * 58, 1.1, ink('#a9daf2', 0.75));
      }
      strand(r, bend([x + 30, 184], [x - 40, 178], [140, 190], 8), 9, ink('#4f8fb5'), 14);
      cloud(r, x, y, isPushed ? 1.06 : 1.22, see, true);
      if (isPushed && Math.sin(time * 1.7) > 0.4) strand(r, [[x + 6, y + 26], [x - 2, y + 38], [x + 6, y + 38], [x - 1, y + 52]], 2.6, ink('#ffd84a'), 0.8);
    }
    weather(r, see);
    vignette(r, NIGHT, 0.45);
  },
};

const chambre: Picture = {
  spots: { 'prendre-moufles': { x: 22, y: 58, width: 76, height: 80 }, 'frotter-plaque': { x: 124, y: 58, width: 108, height: 76 }, 'fouiller-caisse': { x: 248, y: 104, width: 94, height: 76 } },
  draw(r, see) {
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 232, [[0, ink('#42697f')], [0.5, ink('#9dc7d8')], [1, ink('#d8eef4')]], 60);
    for (let x = WORLD.left; x < WORLD.right; x += 42) r.rect(x, WORLD.top, 1.6, 232, ink('#6f9db1', 0.55));
    shadeDown(r, WORLD.left, 162, WIDE, WORLD.bottom - 162, [[0, ink('#b7d8e3')], [0.4, ink('#e9f6fa')], [1, ink('#6d95a8')]], 30);
    for (let i = 0; i < 30; i++) oval(r, WORLD.left + i * 23, 163 + 3 * grain(i, 3), 18, 5 + 4 * grain(i, 4), ink('#f5fcff'));
    // Blocks of ice, tins that nobody has opened, and the cracks of the floor.
    for (const [x, y, s] of [[-20, 176, 30], [14, 186, 22], [150, 182, 26], [178, 190, 17], [214, 180, 20]]) {
      r.rect(x, y - s, s * 1.3, s, ink('#8fc4d8'), { radius: 2 });
      r.poly([x, y - s, x + s * 0.3, y - s * 1.25, x + s * 1.6, y - s * 1.25, x + s * 1.3, y - s], ink('#e4f6fc'));
      r.poly([x + s * 1.3, y - s, x + s * 1.6, y - s * 1.25, x + s * 1.6, y - s * 0.25, x + s * 1.3, y], ink('#6ba4bd'));
      r.line(x + s * 0.2, y - s * 0.25, x + s * 0.6, y - s * 0.8, 1.6, [1, 1, 1, 0.65]);
    }
    for (let i = 0; i < 3; i++) {
      r.rect(72 + i * 4, 176 - i * 8, 32, 8, ink(['#d8402f', '#e0a52f', '#2f7f83'][i]), { radius: 2 });
      oval(r, 88 + i * 4, 180 - i * 8, 7, 2, PAPER);
    }
    for (let i = 0; i < 18; i++) {
      const [x, y] = [WORLD.left + grain(i, 11) * WIDE, 192 + grain(i, 12) * 50];
      strand(r, [[x, y], [x + 14, y + 4], [x + 22, y - 1], [x + 40, y + 6]], 0.9, ink('#7fb2c6', 0.7), 0.3);
      r.line(x + 14, y + 4, x + 10, y + 13, 0.7, ink('#7fb2c6', 0.6));
    }
    // The rail, its hooks, and the mittens.
    r.rect(WORLD.left, 50, WIDE, 5, ink('#5e7682'));
    for (const x of [34, 60, 86, 116, 242, 272, 302, 332]) strand(r, bend([x, 54], [x + 1, 70], [x + 7, 63], 7), 2, ink('#5e7682'));
    if (!see.has('prendre-moufles')) {
      strand(r, bend([36, 65], [60, 80], [84, 65]), 1.4, ink('#f0b02f'));
      for (const [x, side] of [[42, 1], [78, -1]]) {
        r.rect(x - 9, 76, 18, 9, PAPER, { radius: 3 });
        oval(r, x + side * 11, 97, 5, 8, ink('#b8322a'), side * 0.5);
        r.rect(x - 11, 84, 22, 32, ink('#d8402f'), { radius: 10 });
        for (const dx of [-5, 0, 5]) r.circle(x + dx, 95 + Math.abs(dx) * 0.5, 1.4, PAPER);
      }
    }
    // The plate under its frost.
    r.rect(128, 66, 100, 62, ink('#74482a'), { radius: 4 });
    r.rect(132, 70, 92, 54, ink('#c98a4c'), { radius: 2 });
    if (see.has('frotter-plaque')) (['yellow', 'red', 'blue'] as const).forEach((which, i) => flower(r, 151 + i * 27, 118, 1.35, which, true, 0));
    else for (let i = 0; i < 70; i++) r.circle(134 + grain(i, 3) * 88, 72 + grain(i, 4) * 50, 5 + 5 * grain(i, 5), ink('#eefaff', 0.62));
    // The crate of sardines.
    planks(r, 256, 124, 78, 46, ink('#a8683d'), 4);
    for (const x of [256, 329]) r.rect(x, 121, 6, 51, ink('#7c4a2b'));
    r.poly([256, 124, 334, 124, 326, 114, 264, 114], ink('#4c2e1e'));
    if (!see.has('fouiller-caisse')) r.poly([276, 124, 318, 124, 322, 107, 299, 111, 281, 105], ink('#f4f1e2', 0.9));
    oval(r, 294, 147, 15, 5, ink('#dfe8ea'));
    r.poly([306, 147, 317, 141, 317, 153], ink('#dfe8ea'));
    r.circle(284, 146, 1.3, NIGHT);
    for (let i = 0; i < 24; i++) r.poly([WORLD.left + i * 28, 55, WORLD.left + 9 + i * 28, 55, WORLD.left + 4.5 + i * 28, 63 + 12 * grain(i, 6)], faded(FROST, 0.85));
    weather(r, see);
    vignette(r, ink('#143246'), 0.4);
  },
};

// Looked at closer

/** The pane, with the line that a finger has left in the mist. */
const vitre: Picture = {
  draw(r) {
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 380, [[0, ink('#6e8fa0')], [0.5, ink('#b9cfd6')], [1, ink('#7c9ba6')]], 60);
    const line = [[104, 46], [256, 46], [180, 98], [104, 150], [256, 150]] as const;
    const wet = ink('#27485d');
    strand(r, line, 7, wet);
    for (const [x, y] of line.slice(1, 4)) r.circle(x, y, 9, wet);
    r.circle(104, 46, 13, wet, { stroke: 5 });
    r.poly([276, 150, 253, 137, 253, 163], wet);
    for (let i = 0; i < 16; i++) r.line(20 + i * 22, 60 + 120 * grain(i, 3), 20 + i * 22, 82 + 130 * grain(i, 3), 1.6, ink('#4f7488', 0.5));
    for (const x of [22, 332]) r.rect(x, WORLD.top, 8, 380, ink('#d3e2d6'));
    vignette(r, NIGHT, 0.35);
  },
};

const bottes: Picture = {
  draw(r) {
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 380, [[0, ink('#17392f')], [1, ink('#3d7a56')]], 60);
    for (let i = 0; i < 190; i++) {
      const [x, y] = [WORLD.left + grain(i, 3) * WIDE, 10 + grain(i, 4) * 190];
      strand(r, bend([x, y], [x + 1, y - 7], [x + 5, y - 14], 4), 1.4, blend(ink('#5fa370'), NIGHT, 0.5 * grain(i, 5)), 0.4);
    }
    // Somebody came up to the pane, larger at each step, and stood there: the heels are far, the toes are near.
    const [mud, ridge] = [ink('#2a1c14'), ink('#5b4028')];
    for (const [x, y, s] of [[262, 14, 0.26], [222, 27, 0.36], [240, 48, 0.5], [146, 128, 0.95], [212, 128, 0.95]] as const) {
      r.rect(x - 11 * s, y - 45 * s, 22 * s, 21 * s, mud, { radius: 8 * s });
      between(r, bend([x - 10 * s, y - 20 * s], [x - 31 * s, y + 40 * s], [x, y + 40 * s], 8), bend([x + 10 * s, y - 20 * s], [x + 31 * s, y + 40 * s], [x, y + 40 * s], 8), mud);
      for (let i = 0; i < 5; i++) r.line(x - (9 + i) * s, y + (-10 + i * 9) * s, x + (9 + i) * s, y + (-10 + i * 9) * s, 3 * s, ridge);
      for (let i = 0; i < 2; i++) r.line(x - 7 * s, y + (-39 + i * 8) * s, x + 7 * s, y + (-39 + i * 8) * s, 3 * s, ridge);
    }
    r.rect(WORLD.left, 172, WIDE, 9, ink('#d3e2d6'));
    for (const x of [40, 300]) r.line(x, 130, x + 44, 40, 5, [1, 1, 1, 0.14]);
    vignette(r, NIGHT, 0.45);
  },
};

const fleurs: Picture = {
  draw(r, { time }) {
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 380, [[0, ink('#24495f')], [1, ink('#7fa7a4')]], 60);
    for (let i = 0; i < 60; i++) r.line(WORLD.left + grain(i, 3) * WIDE, grain(i, 4) * 150, WORLD.left + grain(i, 3) * WIDE - 3, 13 + grain(i, 4) * 150, 1, [0.8, 0.93, 1, 0.5]);
    FLOWERS.forEach((which, i) => {
      if (i % 2) r.line(42 + i * 27.6, 122, 42 + i * 27.6, 160, 3.4, ink('#3f8a55'));
      flower(r, 42 + i * 27.6, i % 2 ? 122 : 162, 2.35, which, true, time);
    });
    r.rect(WORLD.left, 158, WIDE, 60, ink('#b5653d'));
    r.rect(WORLD.left, 153, WIDE, 8, ink('#d98a57'));
    shadeDown(r, WORLD.left, 216, WIDE, WORLD.bottom - 216, [[0, ink('#3f5c57')], [1, NIGHT]], 20);
    vignette(r, NIGHT, 0.4);
  },
};

// The maps

const [LAND, INK] = [ink('#d8bd7c'), ink('#5a4630')];

/** The cape, from the left corner of the sheet. */
function cape(r: Renderer, x: number, y: number, s: number) {
  r.poly([[62, 0], [98, 0], [104, 22], [98, 44], [84, 62], [76, 60], [64, 42], [55, 20]].flatMap(([dx, dy]) => [x + dx * s, y + dy * s]), LAND);
  for (let i = 0; i < 8; i++) strand(r, bend([x + 8 * s, y + (8 + i * 9) * s], [x + 28 * s, y + (4 + i * 9) * s], [x + 46 * s, y + (8 + i * 9) * s], 5), 0.6 * s, ink('#4f8190', 0.5));
}
function lighthouse(r: Renderer, x: number, y: number, s: number) {
  r.poly([x - 4 * s, y, x + 4 * s, y, x + 2.6 * s, y - 15 * s, x - 2.6 * s, y - 15 * s], PAPER);
  for (const up of [4, 10]) r.rect(x - 3.4 * s, y - (up + 2) * s, 6.8 * s, 2.6 * s, ink('#d8402f'));
  r.rect(x - 3 * s, y - 19 * s, 6 * s, 4 * s, SHINE);
  r.poly([x - 4 * s, y - 19 * s, x + 4 * s, y - 19 * s, x, y - 23 * s], INK);
}
function house(r: Renderer, x: number, y: number, s: number, tone = '#e7cfa3') {
  r.rect(x - 5 * s, y - 8 * s, 10 * s, 8 * s, ink(tone));
  r.poly([x - 6.6 * s, y - 8 * s, x + 6.6 * s, y - 8 * s, x, y - 14.5 * s], ink('#b5503a'));
  r.rect(x - 1.6 * s, y - 5 * s, 3.2 * s, 5 * s, INK);
}
const rock = (r: Renderer, x: number, y: number, s: number) => r.poly([x - 7 * s, y, x - 4 * s, y - 7 * s, x + 1 * s, y - 9 * s, x + 7 * s, y], ink('#6f7a80'));

/** The old map: the village is where it was thirty years ago. */
function oldMap(r: Renderer, x: number, y: number, s: number) {
  r.rect(x - 4 * s, y - 4 * s, 138 * s, 80 * s, ink('#6b4229'), { radius: 1 });
  r.rect(x, y, 130 * s, 72 * s, ink('#9fc2bd'));
  cape(r, x, y, s);
  for (const [dx, dy] of [[66, 14], [73, 20], [67, 27]] as const) house(r, x + dx * s, y + dy * s, 0.62 * s);
  lighthouse(r, x + 80 * s, y + 56 * s, 0.7 * s);
  rock(r, x + 112 * s, y + 58 * s, 0.8 * s);
  const [cx, cy] = [x + 24 * s, y + 50 * s];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    r.poly([cx + Math.cos(a) * 11 * s, cy + Math.sin(a) * 11 * s, cx + Math.cos(a + 0.8) * 3 * s, cy + Math.sin(a + 0.8) * 3 * s, cx + Math.cos(a - 0.8) * 3 * s, cy + Math.sin(a - 0.8) * 3 * s], INK);
  }
  r.circle(cx, cy, 13 * s, INK, { stroke: 0.7 * s });
  // North, by its letter: it is the same in both languages.
  strand(r, [[cx - 2.4 * s, cy - 15 * s], [cx - 2.4 * s, cy - 21 * s], [cx + 2.4 * s, cy - 15 * s], [cx + 2.4 * s, cy - 21 * s]], 1.3 * s, INK);
}

const CHART = { x: 108, y: 56, width: 134, height: 70 };
const DESK = { x: 112, y: 130, width: 62, height: 50 };

const cartes: Picture = {
  spots: {
    'soulever-cartes': { x: 16, y: 56, width: 86, height: 74 }, 'voir-carte': CHART, 'poser-calque': CHART, 'aligner-calque': CHART,
    'lire-bulletin': DESK, 'mot-juste': DESK, 'lire-releve': { x: 180, y: 130, width: 62, height: 50 }, comprendre: { x: 250, y: 58, width: 92, height: 120 },
  },
  draw(r, see) {
    const { air, time } = see;
    const isWindy = air === 'vent';
    room(r, ink('#8c7a9c'), 136, 172);
    // Maps everywhere, even on the ceiling.
    for (let i = 0; i < 26; i++) {
      const [x, y, w, h] = [WORLD.left + i * 26, 4 + 26 * grain(i, 3), 30 + 14 * grain(i, 4), 24 + 14 * grain(i, 5)];
      const lift = isWindy ? 5 * Math.sin(time * 5 + i) : 0;
      r.poly([x, y, x + w, y, x + w + lift, y + h - Math.abs(lift), x + lift, y + h], blend(ink(TINTS[i % 5]), NIGHT, 0.22));
      strand(r, bend([x + 5, y + h * 0.7], [x + w * 0.5, y + 2], [x + w - 5, y + h * 0.6], 6), 1, ink('#6d8f93', 0.8));
      r.circle(x + 3, y + 2.4, 1.1, BRASS);
    }
    for (let i = 2; i >= 0; i--) {
      const [x, y] = [22 + i * 22, 62 + i * 3];
      const lift = isWindy ? 13 + 5 * Math.sin(time * 4 + i) : 0;
      if (i === 2) r.rect(x + 4, y + 26, 30, 21, blend(PAPER, BRASS, 0.3)); // what shows behind them
      r.poly([x, y, x + 34, y, x + 34 + lift * 0.6, y + 56 - lift * 2, x + lift * 0.6, y + 60 - lift * 1.6], ink(TINTS[i + 1]));
      for (let line = 0; line < 3; line++) strand(r, bend([x + 5, y + 12 + line * 10], [x + 17, y + 4 + line * 11], [x + 29, y + 13 + line * 9], 6), 1, INK);
      r.rect(x - 1 + lift * 0.6, y + 57 - lift * 1.8, 36, 3.4, ink('#74482a'), { radius: 1 });
      r.circle(x + 17, y + 2, 1.6, BRASS);
    }
    oldMap(r, 111, 58, 0.98);
    if (see.has('poser-calque')) r.rect(118, 60, 112, 62, [1, 1, 1, 0.3]);
    // The desk, yesterday's forecast, and the roll of the needle.
    planks(r, 104, 146, 144, 7, ink('#a86d3e'), 1);
    for (const x of [110, 236]) r.rect(x, 153, 6, 30, ink('#5d3a22'));
    r.poly([116, 147, 162, 147, 166, 132, 120, 132], PAPER);
    for (let i = 0; i < 3; i++) r.line(123 - i, 136 + i * 3.6, 160 - i - 8 * grain(i, 2), 136 + i * 3.6, 1.1, ink('#5a6f86'));
    r.poly([184, 147, 232, 147, 232, 133, 184, 133], ink('#dff0dc'));
    strand(r, [[186, 143], [200, 143], [206, 142], [212, 143], [215, 134.5], [218, 143], [231, 143]], 1.2, ink('#d8402f'));
    oval(r, 184, 140, 3, 7, ink('#b9cdb6'));
    // The needle that slept.
    r.rect(256, 70, 82, 104, ink('#5d3a22'), { radius: 5 });
    r.rect(260, 74, 74, 96, ink('#8c5a34'), { radius: 3 });
    r.circle(297, 108, 32, BRASS);
    r.circle(297, 108, 27.5, PAPER);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i * Math.PI) / 8;
      r.line(297 + Math.cos(a) * 20, 112 + Math.sin(a) * 20, 297 + Math.cos(a) * 24, 112 + Math.sin(a) * 24, 1.3, NIGHT);
    }
    r.circle(281, 100, 2.6, ink('#ffc736'));
    strand(r, [[314, 95], [310, 101], [314, 101], [311, 107]], 1.6, ink('#4b6fa8'));
    const a = see.has('comprendre') ? Math.PI * 1.02 : Math.PI * 1.5 + Math.sin(time * 0.6) * 0.03;
    r.line(297, 112, 297 + Math.cos(a) * 21, 112 + Math.sin(a) * 21, 2.4, ink('#d8402f'));
    r.circle(297, 112, 3.6, NIGHT);
    for (let i = 0; i < 3; i++) r.circle(279 + i * 18, 155, 6, i === 1 ? ink('#d8402f') : BRASS);
    lamp(r, 178, 14, see, 0.42);
    weather(r, see);
    vignette(r, NIGHT, 0.45);
  },
};

const carte: Picture = {
  draw(r) {
    planks(r, WORLD.left, WORLD.top, WIDE, 380, ink('#6f4629'), 12);
    oldMap(r, 42, 14, 2.12);
    glow(r, 180, 80, 190, SHINE, 0.16);
    vignette(r, NIGHT, 0.4);
  },
};

const photo: Picture = {
  draw(r) {
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 380, [[0, ink('#4a3b4f')], [1, ink('#241d2b')]], 40);
    r.poly([40, 12, 322, 6, 326, 176, 44, 182], PAPER);
    r.poly([50, 21, 312, 16, 315, 160, 53, 165], ink('#d9b982'));
    r.poly([52, 112, 314, 108, 315, 160, 53, 165], ink('#a9824e'));
    lighthouse(r, 264, 108, 2.6);
    rock(r, 300, 110, 2);
    // The village on its carts, one behind the other, and the mayor in his boots.
    for (let i = 0; i < 4; i++) {
      const x = 84 + i * 42;
      house(r, x, 124 + (i % 2) * 5, 2.1, i % 2 ? '#e9d3a6' : '#f1e2c0');
      r.rect(x - 17, 124 + (i % 2) * 5, 34, 4, INK);
      for (const side of [-1, 1]) {
        r.circle(x + side * 10, 133 + (i % 2) * 5, 5.6, INK);
        r.circle(x + side * 10, 133 + (i % 2) * 5, 2.6, ink('#c39a62'));
      }
      r.line(x + 17, 126 + (i % 2) * 5, x + 26, 127, 1.4, INK);
    }
    r.rect(232, 124, 9, 14, INK, { radius: 3 });
    r.circle(236.5, 119, 4.4, ink('#f1e2c0'));
    r.rect(231, 112, 11, 5, INK);
    for (const dx of [0, 6]) r.rect(232 + dx, 137, 4, 11, ink('#6b4229'));
    for (let i = 0; i < 26; i++) r.circle(56 + grain(i, 3) * 250, 24 + grain(i, 4) * 130, 0.6 + grain(i, 5), [1, 0.96, 0.85, 0.45]);
    for (const [x, y] of [[36, 6], [318, 0]]) r.poly([x, y + 8, x + 16, y, x + 20, y + 8, x + 4, y + 16], ink('#efe0a4', 0.75));
    vignette(r, NIGHT, 0.35);
  },
};

/** The plate, near enough for a sleeve. */
const plaque: Picture = {
  draw(r, see) {
    planks(r, WORLD.left, WORLD.top, WIDE, 380, ink('#7fa9bb'), 9);
    r.rect(24, 26, 312, 152, ink('#74482a'), { radius: 8 });
    r.rect(32, 34, 296, 136, ink('#c98a4c'), { radius: 4 });
    for (const [x, y] of [[42, 44], [318, 44], [42, 160], [318, 160]]) r.circle(x, y, 3.4, SHINE);
    (['yellow', 'red', 'blue'] as const).forEach((which, i) => flower(r, 90 + i * 90, 152, 3, which, true, 0));
    if (!see.has('frotter-plaque')) for (let i = 0; i < 330; i++) {
      const [x, y] = [36 + grain(i, 3) * 288, 38 + grain(i, 4) * 128];
      if (!see.move?.trail.some(([a, b]) => Math.hypot(a - x, b - y) < 21)) r.circle(x, y, 9 + 9 * grain(i, 5), ink('#eefaff', 0.4));
    }
    vignette(r, ink('#143246'), 0.4);
  },
};

// The last places

const aveu: Picture = {
  spots: { promettre: { x: 110, y: 134, width: 140, height: 48 } },
  draw(r, see) {
    const { time } = see;
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 380, [[0, ink('#0b1732')], [0.5, ink('#24405f')], [1, ink('#0c1a2c')]], 60);
    for (let x = -148; x < 510; x += 56) r.line(x, WORLD.bottom, 180 + (x - 180) * 0.7, WORLD.top, 3, ink('#9fb8bb', 0.35));
    const flash = Math.max(0, Math.sin(time * 1.9)) ** 8;
    glow(r, 180, 96, 230, ink('#ffd84a'), 0.12 + 0.45 * flash);
    for (let i = 0; i < 26; i++) {
      const fall = (time * 0.7 + grain(i, 3)) % 1;
      r.line(66 + i * 9, 140 + fall * 90, 65 + i * 9, 148 + fall * 90, 1.5, ink('#a9daf2', 0.7));
    }
    [[92, 0], [262, 1.7], [142, 3.1]].forEach(([x, late]) => {
      if (Math.sin(time * 1.9 + late) > 0.2) strand(r, [[x, 128], [x - 12, 152], [x + 3, 152], [x - 9, 182]], 5, ink('#ffd84a'), 1);
    });
    cloud(r, 180, 84, 2.7, see, false, ink('#7f90a4'), true);
    vignette(r, NIGHT, 0.45);
  },
};

/** The round view of the spyglass, on the sea at night. */
const lunette = (draw: (r: Renderer, time: number) => void): Picture => ({
  draw(r, { time }) {
    r.rect(WORLD.left, WORLD.top, WIDE, 380, ink('#0b1428'));
    r.circle(180, 98, 92, BRASS);
    r.circle(180, 98, 86, ink('#24466b'));
    for (let i = 0; i < 26; i++) r.circle(180 + (grain(i, 3) - 0.5) * 120, 24 + grain(i, 4) * 48, 0.6 + 0.7 * grain(i, 5), [1, 1, 0.9, 0.8]);
    for (let i = 0; i < 16; i++) r.rect(110 + grain(i, 6) * 110 + 4 * Math.sin(time + i), 100 + grain(i, 7) * 48, 12 + 16 * grain(i, 8), 1.2, [0.75, 0.9, 1, 0.3]);
    draw(r, time);
    r.circle(180, 98, 92, BRASS, { stroke: 7 });
    r.circle(180, 98, 85.5, NIGHT, { stroke: 2 });
    vignette(r, NIGHT, 0.4);
  },
});
const oiseaux = lunette((r, time) => {
  oval(r, 180, 128, 70, 15, ink('#53656a'));
  oval(r, 180, 121, 64, 17, ink('#8a9a94'));
  for (let i = 0; i < 13; i++) {
    const [x, y, s] = [128 + (i % 7) * 16.6 + 8 * Math.floor(i / 7), 109 + Math.floor(i / 7) * 15 + 3 * grain(i, 3), 1 + 0.02 * Math.sin(time * 1.2 + i)];
    oval(r, x, y, 7.4 * s, 5 * s, PAPER);
    oval(r, x + 1.6, y - 1, 4.8, 3, ink('#c4d0d4'), -0.3);
    r.circle(x - 5, y - 3.4, 3, PAPER);
    r.line(x - 6, y - 3.2, x - 4, y - 3, 0.9, NIGHT); // an eye shut
  }
});
const pecheurs = lunette((r, time) => {
  for (let i = 0; i < 12; i++) {
    const [x, y] = [122 + (i % 4) * 36 + 12 * (Math.floor(i / 4) % 2), 88 + Math.floor(i / 4) * 24 + Math.sin(time + i)];
    glow(r, x, y - 8, 12, SHINE, 0.8);
    r.line(x, y - 8, x, y, 1, NIGHT);
    r.poly([x - 8, y, x + 8, y, x + 5, y + 5, x - 5, y + 5], ink('#0f2036'));
    r.circle(x, y - 8, 2, SHINE);
    r.rect(x - 1, y + 8, 2, 7, faded(SHINE, 0.35));
  }
});

const HATCH = { x: 128, y: 112, width: 56, height: 68 };

const toit: Picture = {
  spots: {
    'prendre-lunettes': { x: 16, y: 112, width: 72, height: 68 }, viser: { x: 128, y: 56, width: 116, height: 52 },
    'prendre-bocal': HATCH, 'charger-orage': HATCH, programme: { x: 188, y: 112, width: 52, height: 68 }, lancer: { x: 244, y: 112, width: 46, height: 68 },
    'regarder-nord': { x: 262, y: 56, width: 82, height: 50 }, 'regarder-sud': { x: 296, y: 112, width: 48, height: 68 },
  },
  draw(r, see) {
    const { air, time } = see;
    const isLoaded = see.has('charger-orage');
    const pale = isLoaded ? 1 : 0;
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 216, [[0, blend(ink('#0a1530'), ink('#34507f'), pale)], [0.6, blend(ink('#2a5178'), ink('#c98f8c'), pale)], [1, blend(ink('#6f95ab'), ink('#ffd09a'), pale)]], 60);
    if (!isLoaded) for (let i = 0; i < 70; i++) r.circle(WORLD.left + grain(i, 3) * WIDE, WORLD.top + grain(i, 4) * 170, 0.4 + 0.8 * grain(i, 5), [1, 1, 0.9, 0.7]);
    r.rect(WORLD.left, 118, WIDE, 40, ink(isLoaded ? '#5f86a0' : '#1f4668'));
    for (let i = 0; i < 40; i++) r.rect(WORLD.left + ((grain(i, 6) * 700 + time * 3) % 660), 120 + 34 * grain(i, 7), 14 + 14 * grain(i, 8), 0.9, [0.85, 0.95, 1, 0.35]);
    // The terrace and its rail.
    for (let i = 0; i < 28; i++) r.rect(WORLD.left + i * 24, 128, 2.6, 34, ink('#d3e2d6'));
    r.rect(WORLD.left, 126, WIDE, 4, ink('#d3e2d6'), { radius: 2 });
    if (air === 'gel') for (let i = 0; i < 66; i++) r.poly([WORLD.left + i * 10, 130, WORLD.left + 8 + i * 10, 130, WORLD.left + 4 + i * 10, 136 + 6 * grain(i, 3)], FROST);
    shadeDown(r, WORLD.left, 160, WIDE, WORLD.bottom - 160, [[0, ink('#7a5040')], [0.4, ink('#a06a4c')], [1, ink('#3a2430')]], 30);
    for (let i = -14; i < 15; i++) r.line(180 + i * 26, 160, 180 + i * 64, WORLD.bottom, 0.8, faded(NIGHT, 0.4));
    for (const y of [170, 186, 208, 238]) r.line(WORLD.left, y, WORLD.right, y, 0.8, faded(NIGHT, 0.4));
    // Three weathercocks: a hen, a fish, a boot.
    ([[26, 66], [58, 50], [92, 70]] as const).forEach(([x, y], i) => {
      const turn = Math.cos(time * (air === 'vent' ? 4 : 0.4) + i * 1.9);
      r.line(x, 126, x, y, 1.8, NIGHT);
      // A cock on its arrow, seen from the side, then from the front as it turns.
      const cock = [BRASS, ink('#8fc4d8'), ink('#d8402f')][i];
      const at = (dx: number, dy: number): [number, number] => [x + dx * turn, y + dy];
      r.line(...at(-15, 2), ...at(16, 2), 1.4, NIGHT);
      r.poly([...at(15, -1.5), ...at(21, 2), ...at(15, 5.5)], NIGHT);
      for (const [dx, dy] of [[-17, -17], [-19, -10], [-16, -4]]) strand(r, bend(at(-5, -4), at(-12, dy - 3), at(dx, dy), 5), 3.4, cock, 2);
      oval(r, ...at(-1, -5), Math.abs(9 * turn) + 1.6, 5.6, cock);
      strand(r, [at(4, -7), at(8, -15)], 6, cock, 4);
      r.circle(...at(8.4, -16.5), 3.2, cock);
      for (const dx of [6.5, 9]) r.circle(...at(dx, -20), 1.5, ink('#e3503f'));
      r.poly([...at(11, -18), ...at(15, -16), ...at(11, -15)], SHINE);
      r.circle(...at(9.4, -17), 0.7, NIGHT);
      r.circle(x, y + 6, 2.2, SHINE);
    });
    // Isa's chair, and her dark glasses.
    r.poly([26, 134, 32, 132, 48, 162, 42, 164], ink('#e0a52f'));
    r.poly([42, 160, 76, 156, 78, 162, 44, 166], ink('#d8402f'));
    for (const [a, b] of [[44, 38], [72, 78]]) r.line(a, 162, b, 180, 2.8, ink('#74482a'));
    if (!see.has('prendre-lunettes')) {
      for (const x of [55, 67]) oval(r, x, 155, 5.4, 4, NIGHT);
      r.line(55, 153, 67, 153, 1.6, NIGHT);
      r.line(53, 153, 56, 155.6, 1, [1, 1, 1, 0.7]);
    }
    // The launcher: a trumpet that has swallowed a clock.
    glow(r, 186, 110, 92, SHINE, isLoaded ? 0.5 : 0.24);
    const aimed = see.has('viser');
    for (const side of [-1, 1]) {
      const [x, y] = [186 + side * (aimed ? 56 : 24), aimed ? 74 : 54];
      strand(r, bend([186 + side * 8, 116], [186 + side * 10, 88], [x, y], 12), 11, blend(BRASS, NIGHT, 0.15), 15);
      strand(r, bend([184 + side * 8, 114], [184 + side * 10, 88], [x - 2, y], 12), 2.4, SHINE, 3);
      oval(r, x, y, 13, 6, ink('#8d4c2b'), side * (aimed ? 0.9 : 0.25));
      oval(r, x, y, 9, 3.8, isLoaded ? ink(side < 0 ? '#7da2e8' : '#ffd84a') : NIGHT, side * (aimed ? 0.9 : 0.25));
    }
    r.rect(130, 112, 112, 64, ink('#8d4c2b'), { radius: 12 });
    r.rect(133, 114, 106, 58, BRASS, { radius: 10 });
    r.rect(138, 116, 96, 4, SHINE, { radius: 2 });
    r.rect(140, 124, 34, 44, ink('#4a2b1c'), { radius: 5 });
    if (!see.has('prendre-bocal') || isLoaded) {
      r.rect(147, 134, 20, 28, ink(isLoaded ? '#56719f' : '#c8dade', 0.85), { radius: 4 });
      r.rect(149, 129, 16, 6, ink('#d8402f'), { radius: 1 });
      if (isLoaded) strand(r, [[160, 138], [154, 147], [160, 147], [155, 158]], 2.2, ink('#ffd84a'));
    }
    r.circle(212, 145, 20, ink('#5d3a22'));
    r.circle(212, 145, 17, PAPER);
    for (let i = 0; i < 12; i++) r.circle(212 + Math.cos(i * 0.5236) * 14, 145 + Math.sin(i * 0.5236) * 14, i % 3 ? 0.8 : 1.6, NIGHT);
    // Nearly six, and the red mark of the launch.
    r.line(212, 145, 212, 158, 1.8, ink('#d8402f'));
    r.line(212, 145, 216.6, 153.4, 2.4, NIGHT);
    // The great lever, then the spyglass.
    r.rect(254, 160, 26, 18, ink('#5d3a22'), { radius: 3 });
    r.line(267, 164, see.has('programme') ? 262 : 280, 122, 4, ink('#8b9a92'));
    r.circle(see.has('programme') ? 262 : 280, 122, 6, ink('#d8402f'));
    for (const x of [306, 336]) r.line(320, 116, x, 180, 3, ink('#74482a'));
    r.line(320, 116, 320, 176, 2.6, ink('#74482a'));
    r.line(302, 116, 338, 92, 10, ink('#2f7f83'));
    r.line(298, 119, 304, 115, 13, BRASS);
    r.line(334, 95, 341, 90, 14, BRASS);
    weather(r, see);
    vignette(r, NIGHT, isLoaded ? 0.25 : 0.45);
  },
};

const matin: Picture = {
  draw(r, see) {
    const { time } = see;
    shadeDown(r, WORLD.left, WORLD.top, WIDE, 236, [[0, ink('#3f9bd6')], [0.7, ink('#b8e4ef')], [1, ink('#fff0c9')]], 60);
    glow(r, 60, 36, 150, ink('#ffdc6b'), 0.8);
    r.circle(60, 36, 17, ink('#ffd23f'));
    ['#e4574b', '#f39a3d', '#f7d84b', '#63b96c', '#4b8fd6', '#8a63b8'].forEach((tone, i) => r.circle(196, 172, 142 - i * 5.4, ink(tone, 0.6), { stroke: 5.6 }));
    r.rect(WORLD.left, 136, WIDE, 40, ink('#4a9cbf'));
    for (let i = 0; i < 40; i++) r.rect(WORLD.left + ((grain(i, 6) * 700 + time * 4) % 660), 138 + 22 * grain(i, 7), 12 + 14 * grain(i, 8), 1, [1, 1, 1, 0.5]);
    // Far away, the storm has the time of its life.
    cloud(r, -34, 118, 0.5, see, true, ink('#6d7c95'));
    strand(r, [[-32, 130], [-38, 137], [-31, 137], [-36, 146]], 2, ink('#ffd84a'));
    shadeDown(r, WORLD.left, 158, WIDE, WORLD.bottom - 158, [[0, ink('#8cc56b')], [1, ink('#3f7f4d')]], 30);
    for (let i = 0; i < 9; i++) house(r, 26 + i * 40, 164 - 5 * (i % 2), 2.3 + 0.4 * grain(i, 3), ['#f4e3bd', '#f2b8a0', '#cfe6e2'][i % 3]);
    // The garlands.
    for (let part = 0; part < 4; part++) {
      const points = bend([-10 + part * 100, 124], [40 + part * 100, 150], [90 + part * 100, 124], 10);
      strand(r, points, 0.9, INK);
      points.slice(1, 10).forEach(([x, y], i) => r.poly([x - 3, y, x + 3, y, x, y + 7], ink(['#d8402f', '#ffd23f', '#2f7f83'][i % 3])));
    }
    // Twenty kites.
    for (let i = 0; i < 20; i++) {
      const [x, y, s] = [92 + (i % 7) * 38 + 14 * grain(i, 3), 22 + Math.floor(i / 7) * 26 + 12 * grain(i, 4) + 3 * Math.sin(time * 1.4 + i), 4.6 + 2.4 * grain(i, 5)];
      strand(r, bend([x, y + s], [x - 8, y + s + 12], [x - 3 + 2 * Math.sin(time * 2 + i), y + s + 20], 6), 0.7, INK);
      r.poly([x, y - s * 1.3, x + s, y, x, y + s * 1.5, x - s, y], ink(['#d8402f', '#ffd23f', '#7a4fa3', '#2f7f83', '#ef7fa0'][i % 5]));
      r.poly([x, y - s * 1.3, x + s, y, x, y + s * 1.5], [1, 1, 1, 0.22]);
    }
    // The pair, the guests, and a small cloud with a bow tie.
    ([['#ffffff', '#6b3f2a', 166, 1.2], ['#27405f', '#2a1c1a', 194, 1.25], ['#e0a52f', '#8d5a38', 116, 1], ['#7a4fa3', '#33241f', 92, 0.94], ['#d8402f', '#c9a063', 262, 1], ['#2f7f83', '#4a2d20', 288, 0.95]] as const).forEach(([coat, hair, x, s], i) => {
      const y = 206 + Math.abs(Math.sin(time * 2.2 + i)) * -2;
      oval(r, x, 207, 11 * s, 2.6, faded(NIGHT, 0.25));
      r.poly([x - 4 * s, y - 25 * s, x + 4 * s, y - 25 * s, x + (i ? 7 : 12) * s, y, x - (i ? 7 : 12) * s, y], ink(coat));
      r.circle(x, y - 31 * s, 6 * s, ink(hair));
      r.circle(x, y - 29.6 * s, 4.9 * s, ink('#e9b996'));
      for (const side of [-1, 1]) {
        r.circle(x + side * 1.8 * s, y - 30 * s, 0.7 * s, NIGHT);
        r.line(x + side * 4 * s, y - 22 * s, x + side * 11 * s, y - (i > 1 ? 31 : 15) * s, 2.8 * s, ink(coat));
      }
    });
    for (let i = 0; i < 5; i++) r.circle(180 + Math.cos(i * 1.257) * 3.4, 186 + Math.sin(i * 1.257) * 3.4, 2.6, ink(i % 2 ? '#ef7fa0' : '#fff0c9'));
    const [x, y] = [228, 168 + Math.sin(time * 1.5) * 3];
    cloud(r, x, y, 0.56, see, false);
    for (const side of [-1, 1]) r.poly([x, y + 14, x + side * 9, y + 9, x + side * 9, y + 19], ink('#d8402f'));
    r.circle(x, y + 14, 2, ink('#8e2a24'));
  },
};

Object.assign(icons, {
  moufles: 'M7 20V9a4 4 0 0 1 8 0v3l2-2a1.800 1.800 0 0 1 2.600 2.500L15 18v2zM7 16.500h8', parapluie: 'M3 12a9 9 0 0 1 18 0zM12 3V2M12 12v6.500a2 2 0 0 1-4 0', lunettes: 'M3 9h18M4 9v3a3.500 3.500 0 0 0 7 0V9M13 9v3a3.500 3.500 0 0 0 7 0V9',
  'demi-calque-gauche': 'M4 4h10l-2 4 3 4-3 4 2 4H4zM7 9h3M7 13h4', 'demi-calque-droite': 'M20 4H11l-2 4 3 4-3 4 2 4h9zM14 9h3M15 13h2', calque: 'M4 4h16v16H4zM7 15l3-5 3 3 4-6',
  'bocal-vide': 'M8 3h8v3H8zM8 6c-2 1-3 2-3 4v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-9c0-2-1-3-3-4', 'bocal-orage': 'M8 3h8v3H8zM8 6c-2 1-3 2-3 4v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-9c0-2-1-3-3-4M13 9l-3 5h4l-3 5',
});

export default { atelier, verriere, chambre, cartes, aveu, toit, matin, vitre, bottes, 'fleurs-ouvertes': fleurs, 'carte-des-vents': carte, photo, plaque, 'lunette-nord': oiseaux, 'lunette-sud': pecheurs } satisfies Later;
