import { half } from '../../../gl3d/bake';
import { MODEL_FLOATS } from '../../../gl3d/scene';
import { clamp } from '../maths';
import type { Model } from '../../../gl3d/renderer';
import type { Renderer3D } from '../../../gl3d/types';
import { mix } from '../far3d';
import { Sculptor } from '../sculptor';
import { drawSpruce } from './trees';
import { centre, ground, HALF_WIDTH, LENGTH, LIPS, STRIP, treesAt } from './course';

const COLUMNS = [-110, -82, -63, -49, -38, -30, -26,
  ...Array.from({ length: 65 }, (_, i) => i * .75 - 24), 26, 30, 38, 49, 63, 82, 110];
const smooth = (d: number) => {
  const t = clamp(0.5 + d / 8, 0, 1);
  return t * t * (3 - 2 * t);
};

// The rules still read the four surfaces at their exact boundaries. Their visual edges overlap by a few metres.
function cover(across: number, s: number) {
  const ice = smooth(Math.min(s - 1010 - 0.38 * across, 1160 + 0.65 * across - s));
  const crust = smooth(Math.min(s - 1325 + 0.7 * across, 1570 + 0.8 * across - s));
  const powder = Math.max(smooth(Math.min(s - 335 - 0.75 * across, 850 - 0.55 * across - s)), smooth(Math.abs(across) - 18));
  return [powder * (1 - ice) * (1 - crust), ice, crust];
}

const gate = (o: Sculptor, s: number, across: number, color: number) => {
  const x = centre(s) + across;
  o.at(x, ground(x, s), -s, 0.42 * Math.sin(s), 1);
  o.paint(0x374d61).ring(.038, .02, .027, 1.05, 6, 0, 0.021);
  o.paint(color).ring(.028, 1.05, .032, 1.64, 6, 0, 0.021);
  o.paint(0xfff2e3).ring(.033, 1.64, .022, 1.73, 6, 0, 0.021);
};

// Rope along the outside of the marked course. Each span follows the shoulder and sags between posts.
function fence(o: Sculptor, s: number, side: number) {
  const offset = side * (HALF_WIDTH + .8);
  gate(o, s, offset, 0xeea283);
  const position = (t: number) => {
    const at = s + t * 8;
    const x = centre(at) + offset;
    return [x, ground(x, at) + .93 - .23 * Math.sin(t * Math.PI), -at] as const;
  };
  for (let i = 0; i < 4; i++) {
    const [ax, ay, az] = position(i / 4);
    const [bx, by, bz] = position((i + 1) / 4);
    const span = Math.hypot(bx - ax, bz - az);
    o.at((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az));
    o.paint(0x9b7463).box(0, 0, 0, .032, .031, Math.hypot(span, by - ay) + .005, Math.atan2(by - ay, span));
  }
}

function build(k: number, close: boolean): Model {
  const o = new Sculptor();
  const s0 = k * STRIP;
  const end = s0 + STRIP;
  // Keep an exact row at each lip even when it falls between the regular samples.
  const spans = close ? 48 : 16;
  const rows = [...Array.from({ length: spans + 1 }, (_, i) => s0 + i * STRIP / spans),
    ...LIPS.filter((s) => s > s0 && s < end).flatMap((s) => [s - 0.3, s + 0.3])].sort((a, b) => a - b);
  const width = COLUMNS.length;
  const fields = new Uint16Array(rows.length * width * 5);
  const trees = [...treesAt(k - 1), ...treesAt(k), ...treesAt(k + 1)];
  const shadows = trees.map(tree => ({ ...tree, dx: -5.8 * tree.size, ds: -3.6 * tree.size }));
  rows.forEach((s, j) => {
    const c = centre(s);
    const nearby = shadows.filter(tree => Math.abs(tree.s - s) < 12 * tree.size);
    COLUMNS.forEach((u, i) => {
      const x = c + u;
      const nx = (ground(x - 0.4, s) - ground(x + 0.4, s)) / 0.8;
      const nz = (ground(x, s + 0.4) - ground(x, s - 0.4)) / 0.8;
      const wave = Math.sin(u * 2.9 + s * 0.51) * Math.sin(s * 0.33 + u * 0.43);
      const rock = Math.abs(u) > 27 && Math.abs(nx) > 0.60 && wave > -0.34;
      const [powder, ice, crust] = cover(u, s);
      const tag = (i + j * width) * 5;
      let shade = 0;
      for (const tree of nearby) {
        const [dx, ds] = [x - tree.x, s - tree.s];
        if (Math.abs(dx) > 9 * tree.size) continue;
        const t = clamp((dx * tree.dx + ds * tree.ds) / (tree.dx ** 2 + tree.ds ** 2), 0, 1);
        const radius = (1.55 - t * .68) * tree.size;
        const d = Math.hypot(dx - t * tree.dx, ds - t * tree.ds) / radius;
        shade = Math.max(shade, .65 * (1 - t * .52) * (1 - clamp(d, 0, 1) ** 2) ** 1.5);
      }
      if (!rock) fields.set([half(powder), half(ice), half(crust), half(2), half(shade)], tag);
      o.paint(rock ? mix(0x7286a2, 0xadb9c9, 0.43 + 0.43 * wave)
        : mix(mix(0xe3edf8, 0xf1f7fc, powder), 0xb5d1e4, ice), rock ? 'stone' : 'matte');
      o.vertex(x, ground(x, s), -s, nx, 1, nz);
      const n = o.vertices - 1;
      if (i && j) {
        o.triangle(n, n - 1, n - width - 1);
        o.triangle(n - width, n, n - width - 1);
      }
    });
  });

  for (const tree of treesAt(k)) drawSpruce(o, tree, close && Math.abs(tree.x - centre(tree.s)) < 35);
  for (let s = Math.ceil(s0 / 13) * 13; s < end && s < LENGTH - 12; s += 13) {
    if (s < 9 || LIPS.some(lip => Math.abs(lip - s) < 13)) continue;
    const side = s % 2 ? 1 : -1;
    const across = side * (3.15 + 1.54 * (1 + Math.sin(s / 24)));
    gate(o, s, across, side < 0 ? 0xf5a89c : 0x8ed6cf);
  }
  for (let s = Math.ceil(s0 / 8) * 8; s < end && s < LENGTH - 20; s += 8) {
    if (s > 12 && s % 96 < 40 && !LIPS.some(lip => Math.abs(lip - s) < 22)) fence(o, s, s % 192 < 96 ? 1 : -1);
  }
  for (const lip of LIPS) if (lip >= s0 && lip < end) {
    for (const side of [-1, 1]) gate(o, lip, side * 6.5, 0xffa73e);
  }
  if (LENGTH >= s0 && LENGTH < end) {
    for (const side of [-1, 1]) {
      const x = centre(LENGTH) + side * 10;
      o.at(x, ground(x, LENGTH), -LENGTH);
      o.paint(0x18556b).box(0, 2.15, 0, 0.25, 4.3, 0.28);
    }
    o.at(centre(LENGTH), ground(centre(LENGTH) + 10, LENGTH) + 3.85, -LENGTH);
    for (let i = 0; i < 20; i++) for (let row = 0; row < 2; row++) {
      o.paint((i + row) % 2 ? 0x174960 : 0xf5f6e9, 'cloth').box(i - 9.5, row * 0.37, 0, 1, 0.37, 0.13);
    }
  }
  const model = o.model();
  const packed = new Uint16Array(model.vertices.buffer);
  for (let i = 0; i < rows.length * width; i++) {
    const v = i * MODEL_FLOATS * 2;
    packed.set(fields.subarray(i * 5, i * 5 + 4), v + 16);
    packed[v + 13] = fields[i * 5 + 4];
  }
  return model;
}

const NOTHING = () => {};

export function createLand() {
  const slots = Array.from({ length: 7 }, (_, i) => ({
    name: `descent-snow-${i}`,
    strip: Infinity,
    coarse: undefined as Model | undefined,
    fine: undefined as Model | undefined,
  }));
  const at = (k: number) => slots[(k + slots.length) % slots.length];
  function fine(s: number, k: number) {
    return (k + 1) * STRIP >= s - 5 && k * STRIP <= s + 24;
  }

  function prepare(s: number, count: number) {
    const here = Math.floor(s / STRIP);
    for (let k = here - 1; k <= here + 4 && count > 0; k++) {
      if ((k + 1) * STRIP < s - 5) continue;
      const slot = at(k);
      if (slot.strip !== k) {
        slot.coarse = slot.fine = undefined;
        slot.strip = k;
      }
      if (fine(s, k)) {
        if (slot.fine) continue;
        slot.fine = build(k, true);
      } else {
        if (slot.coarse) continue;
        slot.coarse = build(k, false);
      }
      count--;
    }
  }

  return {
    prepare,
    draw(r: Renderer3D, s: number) {
      const here = Math.floor(s / STRIP);
      for (let k = here - 1; k <= here + 4; k++) {
        const slot = at(k);
        if (slot.strip !== k || (k + 1) * STRIP < s - 5) continue;
        const model = (fine(s, k) ? slot.fine : slot.coarse) ?? slot.fine ?? slot.coarse;
        if (model) r.still(slot.name, () => model, NOTHING, model);
      }
    },
  };
}
