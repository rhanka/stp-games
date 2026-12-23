/** The other rooms of the cannery, loaded while the round goes. */
import type { Renderer } from '../../gl/types';
import type { Later } from '../../narrative/game';
import { bend, blend, faded, glow, grain, ink, oval, planks, shadeAcross, shadeDown, strand, vignette, WORLD } from '../../narrative/paint';
import type { Picture, Seen } from '../../narrative/picture';
import { BRASS, FROST, lamp, NIGHT, PAPER, room, SHINE, weather, WIDE } from './pictures';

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
export function cloud(r: Renderer, x: number, y: number, s: number, see: Seen, isFull: boolean, tone = ink(isFull ? '#76879a' : '#e6eef2')) {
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
  strand(r, bend([x - 5 * s, y + 10 * s], [x, y + (isFull ? 6 : 14) * s], [x + 5 * s, y + 10 * s], 6), 1.6 * s, NIGHT);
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

const verriere: Picture = {
  spots: {
    'monter-sur-la-glace': { x: 16, y: 56, width: 48, height: 58 }, 'voir-vitre': { x: 68, y: 56, width: 52, height: 58 }, 'voir-bottes': { x: 124, y: 56, width: 52, height: 58 },
    'parler-barnabe': NEST, 'sortir-orage': NEST, 'porte-toit': { x: 268, y: 56, width: 76, height: 124 },
    'compter-fleurs': { x: 16, y: 120, width: 104, height: 60 }, 'ecouter-girouettes': { x: 124, y: 120, width: 52, height: 60 }, 'voir-porte-toit': { x: 180, y: 120, width: 84, height: 60 },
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
      r.poly([18, 69, 56, 58, 58, 71], ink('#d8402f'));
      for (let i = 0; i < 3; i++) oval(r, 34 + i * 8, 68 - i * 1.6, 3, 1.2, PAPER, -0.25);
      strand(r, [[58, 65], [66, 63], [67, 67]], 1.8, ink('#5d3a22'));
    }
    // The puddle, or the rink.
    oval(r, 76, 190, 86, 14, ink(air === 'gel' ? '#d5f0fb' : '#4f8fb5'));
    oval(r, 70, 187, 70, 9, air === 'gel' ? [1, 1, 1, 0.7] : ink('#8cc4dd', 0.5));
    // The flowers in their tray.
    FLOWERS.forEach((which, i) => flower(r, 22 + i * 9.4, 162 - (i % 2) * 5, 0.95, which, air === 'averse', time));
    r.rect(14, 160, 108, 16, ink('#b5653d'), { radius: 2 });
    r.rect(12, 157, 112, 5, ink('#d98a57'), { radius: 1 });
    // The pipe that brings the sounds of the roof.
    r.rect(147, 128, 6, 44, BRASS);
    r.rect(149, 128, 1.4, 44, SHINE);
    oval(r, 150, 142, 17, 13, BRASS);
    oval(r, 150, 142, 12.5, 9.4, ink('#4a2b1c'));
    if (air === 'vent') for (let i = 0; i < 3; i++) {
      const far = (time * 9 + i * 7) % 21;
      r.circle(150, 142, 13 + far, faded(SHINE, 0.45 - far * 0.02), { stroke: 1.2 });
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
      oval(r, x, 184, 48, 6, ink('#5a9dc0', 0.75));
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
    // The heel is far, the toe is near.
    const [mud, ridge] = [ink('#2a1c14'), ink('#5b4028')];
    for (const x of [142, 218]) {
      oval(r, x, 56, 15, 13, mud);
      oval(r, x, 116, 21, 35, mud);
      for (let i = 0; i < 6; i++) r.line(x - 14, 92 + i * 9.4, x + 14, 92 + i * 9.4, 3, ridge);
      for (let i = 0; i < 2; i++) r.line(x - 9, 52 + i * 8, x + 9, 52 + i * 8, 3, ridge);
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

export default { atelier, verriere, chambre, vitre, bottes, 'fleurs-ouvertes': fleurs } satisfies Later;
