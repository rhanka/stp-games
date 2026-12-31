import { half } from '../../../gl3d/bake';
import { MODEL_FLOATS, type Model } from '../../../gl3d/scene';
import type { Renderer3D } from '../../../gl3d/types';
import { mix } from '../far3d';
import { clamp, ease } from '../maths';
import { Sculptor } from '../sculptor';
import { COMBE_COURSE } from './course';
import { drawModel } from './render';
import { treeHeight, type Course } from './track';
import { drawSpruce } from './trees';

const shoulders = [19, 22, 26, 31, 39, 50, 65, 84, 110];
const columns = (cells: number) => [...shoulders.map(x => -x).reverse(), ...Array.from({ length: cells + 1 }, (_, i) => i * 36 / cells - 18), ...shoulders];
const FINE_COLUMNS = columns(48), LOW_COLUMNS = columns(12);
const smooth = (d: number) => ease(.5 + d / 8);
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

function cover(course: Course, across: number, s: number) {
  let bowl = 0, ice = 0, crust = 0;
  for (const b of course.snowBands) {
    const w = smooth(Math.min(s - b.start - b.entry * across, b.end + b.exit * across - s));
    if (b.surface === 'powder') bowl = Math.max(bowl, w);
    else if (b.surface === 'ice') ice = Math.max(ice, w);
    else if (b.surface === 'crust') crust = Math.max(crust, w);
  }
  return [Math.max(bowl, smooth(Math.abs(across) - course.powderEdge)) * (1 - ice) * (1 - crust), ice, crust];
}

function fence(o: Sculptor, course: Course, s: number, offset: number) {
  const pos = (t: number) => {
    const at = s + t * 8, x = course.centre(at) + offset;
    return [x, course.ground(x, at) + .93 - .23 * Math.sin(t * Math.PI), -at] as const;
  };
  for (let i = 0; i < 3; i++) {
    const [ax, ay, az] = pos(i / 3), [bx, by, bz] = pos((i + 1) / 3), span = Math.hypot(bx - ax, bz - az);
    o.at((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az))
      .paint(0x9b7463).box(0, 0, 0, .041, .039, Math.hypot(span, by - ay) + .005, Math.atan2(by - ay, span));
  }
}

export type StripDecorator = (o: SnowSculptor, course: Course, k: number, fine: boolean) => void;

function* build(o: SnowSculptor, course: Course, k: number, fine: boolean, decorate?: StripDecorator, late?: StripDecorator): Generator<void, Model> {
  o.clear();
  const s0 = k * course.strip, end = s0 + course.strip, spans = fine ? 42 : 8, across = fine ? FINE_COLUMNS : LOW_COLUMNS;
  const extraRows = course.jumps.filter((p) => p.s > s0 && p.s < end)
    .flatMap((p) => p.kind === 'cliff' ? [p.s - .3, p.s + .3, p.s + 3.8] : [p.s - .3, p.s + .3]);
  const rows = [...Array.from({ length: spans + 1 }, (_, i) => s0 + i * course.strip / spans), ...extraRows].sort((a, b) => a - b);
  const width = across.length;
  const stripCliffs = course.jumps.filter((p) => p.kind === 'cliff' && p.s > s0 - 5 && p.s < end);
  const shadows = [k - 1, k, k + 1].flatMap((strip) => course.featuresAt(strip).filter((f) => f.kind === 'tree')).map(tree => {
    const h = treeHeight(tree), y = course.ground(tree.x, tree.s);
    let len = h / .4;
    for (let i = 0; i < 3; i++) len = (y + h - course.ground(tree.x - .76 * len, tree.s - .48 * len)) / .4;
    const dx = -.76 * len, ds = -.48 * len;
    return { ...tree, dx, ds, span: dx ** 2 + ds ** 2 };
  });
  for (const [j, s] of rows.entries()) {
    const c = course.centre(s);
    const nearby = shadows.filter(tree => s <= tree.s + 2 && s >= tree.s + tree.ds - 2);
    const cliffs = stripCliffs.filter((p) => s >= p.s + .1 && s <= p.s + 4);
    across.forEach((u, i) => {
      const x = c + u, nx = -course.grade(x, s, .4, true), nz = course.grade(x, s, .4);
      const wave = Math.sin(u * 2.9 + s * .51) * Math.sin(s * .33 + u * .43);
      const rock = cliffs.some((p) => Math.abs(u - p.xOffset) <= p.halfWidth + 1.4) || (Math.abs(u) > 27 && Math.abs(nx) > .6 && wave > -.34);
      const [powder, ice, crust] = cover(course, u, s);
      let shade = course.shade?.(x, s) ?? 0;
      for (const tree of nearby) {
        const dx = x - tree.x, ds = s - tree.s;
        if (dx > 2 || dx < tree.dx - 2) continue;
        const t = clamp((dx * tree.dx + ds * tree.ds) / tree.span, 0, 1);
        const radius = (.27 + 1.95 * clamp((1 - t) * 1.33, 0, 1) * clamp((t - .04) * 9, 0, 1) * (.89 + .11 * Math.cos(t * 43 + tree.tone))) * tree.size;
        shade = Math.max(shade, .86 * (1 - t * .26) * smooth(4.5 - Math.hypot(dx - t * tree.dx, ds - t * tree.ds) / radius * 8));
      }
      o.paint(rock ? mix(0x55667e, 0x9aa8ba, .43 + .43 * wave) : mix(mix(0xe3edf8, 0xf1f7fc, powder), 0xb5d1e4, ice), rock ? 'stone' : 'matte');
      const n = o.vertex(x, course.ground(x, s), -s, nx, 1, nz);
      o.snow(n, powder, ice, crust, shade, rock);
      if (i && j) { o.triangle(n, n - 1, n - width - 1); o.triangle(n - width, n, n - width - 1); }
    });
    yield;
  }

  for (const feature of course.featuresAt(k)) {
    const { x, s, size, tone, kind } = feature;
    if (kind === 'tree') {
      if (fine || Math.abs(x - course.centre(s)) < 26) drawSpruce(o, feature, fine && Math.abs(x - course.centre(s)) < 16, course);
    } else if (kind === 'rock') {
      o.at(x, course.ground(x, s) - .13, -s, s, size);
      for (const [col, r0, y0, r1, y1] of [[0x536884, .62, 0, .83, .28], [0x8192a5, .83, .28, .62, .53], [0xe1ebf4, .62, .53, 0, .67]]) {
        o.paint(col).ring(r0, y0, r1, y1, 7, .27);
      }
    } else if (kind !== 'light' && kind !== 'cliff') {
      const color = tone === 2 ? 0xffb947 : tone ? 0xef8d77 : 0x78c0c3, gy = course.ground(x, s);
      o.at(x, gy, -s, .42 * Math.sin(s), size);
      for (const [col, r0, y0, r1, y1] of [[0x605647, .044, 0, .031, 1.07], [kind === 'fence' ? 0xe5bd84 : color, .036, 1.07, .029, 1.59], [0xfff2de, .03, 1.59, .022, 1.69]]) {
        o.paint(col).ring(r0, y0, r1, y1, 5);
      }
      if (kind === 'fence' && tone) fence(o, course, s, x - course.centre(s));
      if (kind === 'gate') {
        const side = Math.sign(x - course.centre(s));
        o.at(x, gy, -s, .14 * side).paint(color).box(side * .25, 1.34, 0, .51, .43, .042, 0, side * -.09);
        o.paint(0xfff4df).box(side * .31, 1.34, 0, .075, .41, .049);
      }
    }
    yield;
  }

  decorate?.(o, course, k, fine);
  late?.(o, course, k, fine);
  return o.model();
}

export function createLand(course: Course = COMBE_COURSE, decorate?: StripDecorator) {
  const slots = Array.from({ length: 6 }, () => ({
    strip: -Infinity, fine: false, sculptor: new SnowSculptor(),
    model: { vertices: new Float32Array(0), indices: new Uint32Array(0), revision: 0 },
  }));
  const indexOf = (k: number) => (k + 6) % 6, at = (k: number) => slots[indexOf(k)];
  const inSight = (k: number, s: number) => (k + 1) * course.strip >= s - 5;
  let staging = new SnowSculptor();
  let lateDecorate: StripDecorator | undefined;
  let job: { strip: number; fine: boolean; build: Generator<void, Model> } | undefined;
  const start = (strip: number, fine: boolean) => ({ strip, fine, build: build(staging, course, strip, fine, decorate, lateDecorate) });

  function publish(strip: number, fine: boolean, built: Model) {
    const slot = at(strip), { model, sculptor } = slot;
    Object.assign(model, built);
    model.revision++;
    slot.sculptor = staging; staging = sculptor; slot.strip = strip; slot.fine = fine;
  }

  return {
    setDecorate(fn: StripDecorator) { lateDecorate = fn; },
    prime(s: number) {
      const here = Math.floor(s / course.strip);
      job = undefined;
      for (let k = here - 1; k <= here + 4; k++) {
        const work = build(staging, course, k, false, decorate, lateDecorate);
        let slice = work.next();
        while (!slice.done) slice = work.next();
        publish(k, false, slice.value);
      }
    },
    prepare(s: number, low: boolean) {
      const here = Math.floor(s / course.strip);
      if (job && (job.strip < here - 1 || low && job.fine)) job = undefined;
      for (let k = here; !job && k <= here + 4; k++) if (at(k).strip !== k && !inSight(at(k).strip, s)) job = start(k, false);
      for (let k = here - 1; !job && k <= here + 1; k++) if (at(k).strip === k && at(k).fine === low && inSight(k, s)) job = start(k, !low);
      for (let slice = 0; job && slice < 9; slice++) {
        const next = job.build.next();
        if (next.done) { publish(job.strip, job.fine, next.value); job = undefined; }
      }
    },
    draw(r: Renderer3D, s: number) {
      const here = Math.floor(s / course.strip);
      for (let k = here - 1; k <= here + 4; k++) {
        const index = indexOf(k), { strip, model } = slots[index];
        if (strip === k && inSight(k, s)) drawModel(r, `descent-snow-${index}`, model);
      }
    },
  };
}
