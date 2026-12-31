import { half } from '../../../gl3d/bake';
import { MODEL_FLOATS } from '../../../gl3d/scene';
import { clamp } from '../maths';
import type { Model } from '../../../gl3d/renderer';
import type { Renderer3D } from '../../../gl3d/types';
import { mix } from '../far3d';
import { Sculptor } from '../sculptor';
import { drawSpruce } from './trees';
import { centre, ground, LENGTH, LIPS, STRIP, featuresAt, treesAt, treeHeight } from './course';

const shoulders = [19, 22, 26, 31, 39, 50, 65, 84, 110];
const columns = (cells: number) => [
  ...shoulders.map(x => -x).reverse(),
  ...Array.from({ length: cells + 1 }, (_, i) => i * 36 / cells - 18),
  ...shoulders,
];
const FINE_COLUMNS = columns(48);
const COARSE_COLUMNS = columns(20);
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

const pole = (o: Sculptor, x: number, s: number, size: number, color: number) => {
  o.at(x, ground(x, s), -s, 0.42 * Math.sin(s), size);
  o.paint(0x605647).ring(.044, 0, .031, 1.07, 5);
  o.paint(color).ring(.036, 1.07, .029, 1.59, 5);
  o.paint(0xfff2de).ring(.03, 1.59, .022, 1.69, 5);
};

// Rope along the shoulder, sagging between bamboo posts.
function fence(o: Sculptor, s: number, offset: number) {
  const position = (t: number) => {
    const at = s + t * 8;
    const x = centre(at) + offset;
    return [x, ground(x, at) + .93 - .23 * Math.sin(t * Math.PI), -at] as const;
  };
  for (let i = 0; i < 3; i++) {
    const [ax, ay, az] = position(i / 3);
    const [bx, by, bz] = position((i + 1) / 3);
    const span = Math.hypot(bx - ax, bz - az);
    o.at((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az));
    o.paint(0x9b7463).box(0, 0, 0, .041, .039, Math.hypot(span, by - ay) + .005, Math.atan2(by - ay, span));
  }
}

function build(k: number, close: boolean): Model {
  const o = new Sculptor();
  const s0 = k * STRIP;
  const end = s0 + STRIP;
  // Keep an exact row at each lip even when it falls between the regular samples.
  const spans = close ? 42 : 10;
  const across = close ? FINE_COLUMNS : COARSE_COLUMNS;
  const rows = [...Array.from({ length: spans + 1 }, (_, i) => s0 + i * STRIP / spans),
    ...LIPS.filter((s) => s > s0 && s < end).flatMap((s) => [s - 0.3, s + 0.3])].sort((a, b) => a - b);
  const width = across.length;
  const fields = new Uint16Array(rows.length * width * 5);
  const trees = [...treesAt(k - 1), ...treesAt(k), ...treesAt(k + 1)];
  const shadows = trees.map(tree => {
    const height = treeHeight(tree);
    const y = ground(tree.x, tree.s);
    let length = height / .4;
    for (let i = 0; i < 3; i++) {
      length = (y + height - ground(tree.x - .76 * length, tree.s - .48 * length)) / .4;
    }
    return { ...tree, dx: -.76 * length, ds: -.48 * length };
  });
  rows.forEach((s, j) => {
    const c = centre(s);
    const nearby = shadows.filter(tree => s <= tree.s + 2 && s >= tree.s + tree.ds - 2);
    across.forEach((u, i) => {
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
        if (dx > 2 || dx < tree.dx - 2) continue;
        const t = clamp((dx * tree.dx + ds * tree.ds) / (tree.dx ** 2 + tree.ds ** 2), 0, 1);
        const crown = clamp((1 - t) * 1.33, 0, 1) * clamp((t - .04) * 9, 0, 1);
        const bough = .89 + .11 * Math.cos(t * 43 + tree.tone);
        const radius = (.27 + 1.95 * crown * bough) * tree.size;
        const d = Math.hypot(dx - t * tree.dx, ds - t * tree.ds) / radius;
        shade = Math.max(shade, .86 * (1 - t * .26) * (smooth(3.4 - d * 8 + 1.1)));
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

  for (const feature of featuresAt(k)) {
    const { x, s, size, tone, kind } = feature;
    if (kind === 'tree') {
      drawSpruce(o, feature, close && Math.abs(x - centre(s)) < 16);
    } else if (kind === 'rock') {
      o.at(x, ground(x, s) - .13, -s, s, size);
      o.paint(0x536884).ring(.62, 0, .83, .28, 7, .27);
      o.paint(0x8192a5).ring(.83, .28, .62, .53, 7, .27);
      o.paint(0xe1ebf4).ring(.62, .53, 0, .67, 7, .27);
    } else {
      const color = tone === 2 ? 0xffb947 : tone ? 0xef8d77 : 0x78c0c3;
      pole(o, x, s, size, kind === 'fence' ? 0xe5bd84 : color);
      if (kind === 'fence' && tone) fence(o, s, x - centre(s));
      if (kind === 'gate') {
        const side = Math.sign(x - centre(s));
        o.at(x, ground(x, s), -s, .14 * side);
        o.paint(color).box(side * .25, 1.34, 0, .51, .43, .042, 0, side * -.09);
        o.paint(0xfff4df).box(side * .31, 1.34, 0, .075, .41, .049);
      }
    }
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
    return (k + 1) * STRIP >= s - 5 && k * STRIP <= s + 18;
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
