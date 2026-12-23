/** The other rooms of the cannery, loaded while the round goes. */
import type { Renderer } from '../../gl/types';
import type { Later } from '../../narrative/game';
import { blend, faded, glow, grain, ink, oval, planks, shadeAcross, vignette } from '../../narrative/paint';
import type { Picture, Seen } from '../../narrative/picture';
import { BRASS, lamp, NIGHT, PAPER, room, SHINE, weather } from './pictures';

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

export default { atelier } satisfies Later;
