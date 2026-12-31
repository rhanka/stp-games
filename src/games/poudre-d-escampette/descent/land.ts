import { half } from '../../../gl3d/bake';
import { MODEL_FLOATS, type Model } from '../../../gl3d/scene';
import { clamp, ease } from '../maths';
import type { Renderer3D } from '../../../gl3d/types';
import { mix } from '../far3d';
import { Sculptor } from '../sculptor';
import { drawSpruce } from './trees';
import { COMBE_COURSE } from './course';
import { drawModel } from './render';
import { treeHeight, type Course, type SnowBand } from './track';

const shoulders = [19, 22, 26, 31, 39, 50, 65, 84, 110];
const columns = (cells: number) => [
  ...shoulders.map(x => -x).reverse(),
  ...Array.from({ length: cells + 1 }, (_, i) => i * 36 / cells - 18),
  ...shoulders,
];
const FINE_COLUMNS = columns(48);
const LOW_COLUMNS = columns(12);
const smooth = (d: number) => ease(0.5 + d / 8);

const [ROCK, SNOW] = [half(1), half(2)];

export class SnowSculptor extends Sculptor {
  /** Surface coverage and shadow for the descent shader's terrain page. */
  snow(vertex: number, powder: number, ice: number, crust: number, shade: number, rock: boolean) {
    const at = vertex * MODEL_FLOATS * 2;
    this.shorts[at + 13] = half(shade);
    this.shorts[at + 15] = rock ? ROCK : 0;
    this.shorts[at + 16] = half(powder);
    this.shorts[at + 17] = half(ice);
    this.shorts[at + 18] = half(crust);
    this.shorts[at + 19] = SNOW;
  }
}

// The rules still read the four surfaces at their exact boundaries. Their visual edges overlap by a few metres.
function cover(course: Course, across: number, s: number) {
  let bowl = 0, ice = 0, crust = 0;
  const weight = (b: SnowBand) => smooth(Math.min(s - b.start - b.entry * across, b.end + b.exit * across - s));
  for (const band of course.snowBands) {
    const w = weight(band);
    if (band.surface === 'powder') bowl = Math.max(bowl, w);
    else if (band.surface === 'ice') ice = Math.max(ice, w);
    else if (band.surface === 'crust') crust = Math.max(crust, w);
  }
  const powder = Math.max(bowl, smooth(Math.abs(across) - course.powderEdge));
  return [powder * (1 - ice) * (1 - crust), ice, crust];
}

// Rope along the shoulder, sagging between bamboo posts.
function fence(o: Sculptor, course: Course, s: number, offset: number) {
  const position = (t: number) => {
    const at = s + t * 8;
    const x = course.centre(at) + offset;
    return [x, course.ground(x, at) + .93 - .23 * Math.sin(t * Math.PI), -at] as const;
  };
  for (let i = 0; i < 3; i++) {
    const [ax, ay, az] = position(i / 3);
    const [bx, by, bz] = position((i + 1) / 3);
    const span = Math.hypot(bx - ax, bz - az);
    o.at((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az));
    o.paint(0x9b7463).box(0, 0, 0, .041, .039, Math.hypot(span, by - ay) + .005, Math.atan2(by - ay, span));
  }
}

export type StripDecorator = (o: SnowSculptor, course: Course, k: number, fine: boolean) => void;

function* build(o: SnowSculptor, course: Course, k: number, fine: boolean, decorate?: StripDecorator): Generator<void, Model> {
  o.clear();
  const s0 = k * course.strip;
  const end = s0 + course.strip;
  const spans = fine ? 42 : 8;
  const across = fine ? FINE_COLUMNS : LOW_COLUMNS;
  const extraRows = course.jumps
    .filter((p) => p.s > s0 && p.s < end)
    .flatMap((p) => p.kind === 'cliff' ? [p.s - 0.3, p.s + 0.3, p.s + 3.8] : [p.s - 0.3, p.s + 0.3]);
  const rows = [...Array.from({ length: spans + 1 }, (_, i) => s0 + i * course.strip / spans), ...extraRows].sort((a, b) => a - b);
  const width = across.length;
  const trees = [k - 1, k, k + 1].flatMap((strip) => course.featuresAt(strip).filter((f) => f.kind === 'tree'));
  const shadows = trees.map(tree => {
    const height = treeHeight(tree);
    const y = course.ground(tree.x, tree.s);
    let length = height / .4;
    for (let i = 0; i < 3; i++) {
      length = (y + height - course.ground(tree.x - .76 * length, tree.s - .48 * length)) / .4;
    }
    const dx = -.76 * length, ds = -.48 * length;
    return { ...tree, dx, ds, span: dx ** 2 + ds ** 2 };
  });
  for (const [j, s] of rows.entries()) {
    const c = course.centre(s);
    const nearby = shadows.filter(tree => s <= tree.s + 2 && s >= tree.s + tree.ds - 2);
    across.forEach((u, i) => {
      const x = c + u;
      const nx = -course.grade(x, s, .4, true);
      const nz = course.grade(x, s, .4);
      const wave = Math.sin(u * 2.9 + s * 0.51) * Math.sin(s * 0.33 + u * 0.43);
      const cliffRock = course.jumps.some((p) =>
        p.kind === 'cliff' && s >= p.s + 0.1 && s <= p.s + 4.0 && Math.abs(u - p.xOffset) <= p.halfWidth + 1.4
      );
      const rock = cliffRock || (Math.abs(u) > 27 && Math.abs(nx) > 0.60 && wave > -0.34);
      const [powder, ice, crust] = cover(course, u, s);
      let shade = 0;
      for (const tree of nearby) {
        const [dx, ds] = [x - tree.x, s - tree.s];
        if (dx > 2 || dx < tree.dx - 2) continue;
        const t = clamp((dx * tree.dx + ds * tree.ds) / tree.span, 0, 1);
        const crown = clamp((1 - t) * 1.33, 0, 1) * clamp((t - .04) * 9, 0, 1);
        const bough = .89 + .11 * Math.cos(t * 43 + tree.tone);
        const radius = (.27 + 1.95 * crown * bough) * tree.size;
        const d = Math.hypot(dx - t * tree.dx, ds - t * tree.ds) / radius;
        shade = Math.max(shade, .86 * (1 - t * .26) * (smooth(3.4 - d * 8 + 1.1)));
      }
      if (course.moguls && s >= course.moguls.sStart && s <= course.moguls.sEnd && Math.abs(u) < 12) {
        const m = course.moguls.sample(x, s);
        shade = Math.max(shade, m.trough * 0.38);
      }
      o.paint(rock ? mix(0x55667e, 0x9aa8ba, 0.43 + 0.43 * wave)
        : mix(mix(0xe3edf8, 0xf1f7fc, powder), 0xb5d1e4, ice), rock ? 'stone' : 'matte');
      const n = o.vertex(x, course.ground(x, s), -s, nx, 1, nz);
      o.snow(n, powder, ice, crust, shade, rock);
      if (i && j) {
        o.triangle(n, n - 1, n - width - 1);
        o.triangle(n - width, n, n - width - 1);
      }
    });
    yield;
  }

  for (const feature of course.featuresAt(k)) {
    const { x, s, size, tone, kind } = feature;
    if (kind === 'tree') {
      drawSpruce(o, feature, fine && Math.abs(x - course.centre(s)) < 16, course);
    } else if (kind === 'rock') {
      o.at(x, course.ground(x, s) - .13, -s, s, size);
      o.paint(0x536884).ring(.62, 0, .83, .28, 7, .27);
      o.paint(0x8192a5).ring(.83, .28, .62, .53, 7, .27);
      o.paint(0xe1ebf4).ring(.62, .53, 0, .67, 7, .27);
    } else if (kind === 'cliff') {
      // Dark rocky crag jutting under the cliff lip so the drop is readable from far away.
      const y = course.ground(x, s + 2.2);
      o.at(x, y, -(s + 0.2));
      o.paint(0x475970, 'stone').box(0, tone * 0.45, 0, size * 1.9, tone * 0.92, 2.2);
      o.paint(0x6d7f96, 'stone').box(-size * 0.55, tone * 0.42, -0.4, size * 0.65, tone * 0.85, 1.5);
      o.paint(0x5a6c83, 'stone').box(size * 0.55, tone * 0.38, -0.3, size * 0.65, tone * 0.78, 1.6);
    } else if (kind === 'light') {
      // Floodlight mast for the night snowpark.
      const side = Math.sign(x - course.centre(s)) || 1;
      o.at(x, course.ground(x, s), -s);
      o.paint(0x1f2735, 'steel').box(0, 4.1, 0, .20, 8.2, .20);
      o.paint(0x283244, 'steel').box(-side * .85, 7.85, 0, 1.7, .14, .16);
      o.paint(0xf3f7ff, 'matte', 1.4).box(-side * 1.35, 7.72, 0, .95, .26, .42);
    } else {
      const color = tone === 2 ? 0xffb947 : tone ? 0xef8d77 : 0x78c0c3;
      o.at(x, course.ground(x, s), -s, .42 * Math.sin(s), size);
      o.paint(0x605647).ring(.044, 0, .031, 1.07, 5);
      o.paint(kind === 'fence' ? 0xe5bd84 : color).ring(.036, 1.07, .029, 1.59, 5);
      o.paint(0xfff2de).ring(.03, 1.59, .022, 1.69, 5);
      if (kind === 'fence' && tone) fence(o, course, s, x - course.centre(s));
      if (kind === 'gate') {
        const side = Math.sign(x - course.centre(s));
        o.at(x, course.ground(x, s), -s, .14 * side);
        o.paint(color).box(side * .25, 1.34, 0, .51, .43, .042, 0, side * -.09);
        o.paint(0xfff4df).box(side * .31, 1.34, 0, .075, .41, .049);
      }
    }
    yield;
  }

  decorate?.(o, course, k, fine);

  if (course.length >= s0 && course.length < end) {
    for (const side of [-1, 1]) {
      const x = course.centre(course.length) + side * 10;
      o.at(x, course.ground(x, course.length), -course.length);
      o.paint(0x18556b).box(0, 2.15, 0, 0.25, 4.3, 0.28);
    }
    o.at(course.centre(course.length), course.ground(course.centre(course.length) + 10, course.length) + 3.85, -course.length);
    for (let i = 0; i < 20; i++) for (let row = 0; row < 2; row++) {
      o.paint((i + row) % 2 ? 0x174960 : 0xf5f6e9, 'cloth').box(i - 9.5, row * 0.37, 0, 1, 0.37, 0.13);
    }
  }
  return o.model();
}

export function createLand(course: Course = COMBE_COURSE, decorate?: StripDecorator) {
  const slots = Array.from({ length: 6 }, () => ({
    strip: -Infinity, fine: false, sculptor: new SnowSculptor(),
    model: { vertices: new Float32Array(0), indices: new Uint32Array(0), revision: 0 },
  }));
  const indexOf = (k: number) => (k + slots.length) % slots.length;
  const at = (k: number) => slots[indexOf(k)];
  const inSight = (k: number, s: number) => (k + 1) * course.strip >= s - 5;
  let staging = new SnowSculptor();
  let job: { strip: number; fine: boolean; build: Generator<void, Model> } | undefined;

  const start = (strip: number, fine: boolean) => ({ strip, fine, build: build(staging, course, strip, fine, decorate) });

  function publish(strip: number, fine: boolean, built: Model) {
    const slot = at(strip);
    const { model, sculptor } = slot;
    Object.assign(model, built);
    model.revision++;
    slot.sculptor = staging;
    staging = sculptor;
    slot.strip = strip;
    slot.fine = fine;
  }

  return {
    prime(s: number) {
      const here = Math.floor(s / course.strip);
      job = undefined;
      for (let k = here - 1; k <= here + 4; k++) {
        const work = build(staging, course, k, false, decorate);
        let slice = work.next();
        while (!slice.done) slice = work.next();
        publish(k, false, slice.value);
      }
    },
    prepare(s: number, low: boolean) {
      const here = Math.floor(s / course.strip);
      if (job && (job.strip < here - 1 || low && job.fine)) job = undefined;
      for (let k = here; !job && k <= here + 4; k++) {
        const { strip } = at(k);
        if (strip !== k && !inSight(strip, s)) job = start(k, false);
      }
      for (let k = here - 1; !job && k <= here + 1; k++) {
        const { strip, fine } = at(k);
        if (strip === k && fine === low && inSight(k, s)) job = start(k, !low);
      }
      for (let slice = 0; job && slice < 9; slice++) {
        const next = job.build.next();
        if (next.done) {
          publish(job.strip, job.fine, next.value);
          job = undefined;
        }
      }
    },
    draw(r: Renderer3D, s: number) {
      const here = Math.floor(s / course.strip);
      for (let k = here - 1; k <= here + 4; k++) {
        const index = indexOf(k);
        const { strip, model } = slots[index];
        if (strip === k && inSight(k, s)) drawModel(r, `descent-snow-${index}`, model);
      }
    },
  };
}
