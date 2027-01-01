/** The pictures of a race: the camera, the riders in their clothes, the powder, the light behind a boost, the marks in the snow. */
import { perspective } from '../../../gl3d/matrix';
import { MODEL_FLOATS, type Model } from '../../../gl3d/renderer';
import { half } from '../../../gl3d/bake';
import type { EyeView, Renderer3D } from '../../../gl3d/types';
import { CREW, dress, SIGNED, signed, thin } from './crew';
import { decorate } from './decor';
import { blendPoses, JOINTS, POSES, type Rig } from './rig';
import type { Rigs } from './rigs';
import { DT, type Race, type Rider, speedOf } from '../race';
import { RIDERS } from '../riders';
import { chance, clamp, crossAt, ease, type Frame, frameAt, isGap, liftAt, newCross, newFrame, newLift, read, type Under, underAt } from '../ribbon';
import { createRidge } from './ridge';
import { look } from './light';

const near = (v: number, to: number, rate: number, dt: number) => v + (to - v) * (1 - Math.exp(-rate * dt));
const { sin, cos, atan2, hypot, max, min, abs, PI } = Math, TAU = PI * 2;
const F: Frame = newFrame(), G: Frame = newFrame(), C = newCross(), L = newLift(), U: Under = { a: 0, d: 0, deck: false };
type V = [number, number, number];
const unit = (v: V): V => { const d = hypot(...v) || 1; return [v[0] / d, v[1] / d, v[2] / d]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const color = (hex: number, a: number): [number, number, number, number] => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, a];

const MARKS = 46, BAND = MARKS * 2;
/** One sheet, one call: the tracks of all the riders in the snow (page 3 of the shader). It is long, and sent only when a track has grown. */
function sheetFor(riders: number): Model & { revision: number } {
  const vertices = new Float32Array(riders * BAND * MODEL_FLOATS), indices: number[] = [];
  for (let r = 0; r < riders; r++) {
    const first = r * BAND, last = first + BAND;
    for (let i = first; i + 3 < last; i += 2) indices.push(i, i + 1, i + 3, i, i + 3, i + 2);
  }
  return { vertices, indices: Uint32Array.from(indices), revision: 0 };
}
/** The soft disc under each rider (page 4): a few points, sent in each frame. */
function discsFor(riders: number): Model & { revision: number } {
  const vertices = new Float32Array(riders * 4 * MODEL_FLOATS), shorts = new Uint16Array(vertices.buffer), indices: number[] = [];
  for (let r = 0; r < riders; r++) {
    const first = r * 4;
    indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
    for (let i = 0; i < 4; i++) { const at = (first + i) * MODEL_FLOATS * 2; shorts[at + 16] = half(i % 2 ? 1 : -1); shorts[at + 17] = half(i < 2 ? 1 : -1); shorts[at + 19] = half(4); }
  }
  return { vertices, indices: Uint32Array.from(indices), revision: 0 };
}

/** `rigs`: for the eye, near by and far away. */
interface Figure { rigs: readonly Rig[]; own: Rig['poses'] | null; /** Clothes that are ready, and wait for a moment when nobody sees the change. */ next: { readonly rigs: readonly Rig[]; readonly own: Rig['poses'] } | null; /** Time behind the dense centre of the dressing cloud. */ covered: number; readonly weights: Float32Array<ArrayBuffer>; readonly world: Float32Array<ArrayBuffer>; readonly trail: number[][]; readonly tail: Tail; /** The track has grown since it was last drawn. */ grown: boolean; sign: number; swing: number; swingV: number; lastY: number }
interface Flake { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; kind: 0 | 1 | 2 | 3; tint: number; seed: number }

export function createPlay(race: Race, seat: number) {
  const crafts = race.riders.map((r) => RIDERS[r.id].craft), ridge = createRidge(race.track, decorate(race.shut)), sheet = sheetFor(race.riders.length), discs = discsFor(race.riders.length);
  let slow = false;
  const figures = race.riders.map((): Figure => ({ rigs: [], own: null, next: null, covered: 0, weights: new Float32Array(POSES), world: new Float32Array(JOINTS * 4), trail: [], tail: newTail(), grown: false, sign: 0, swing: 0, swingV: 0, lastY: 0 }));
  /** The riders put their clothes on, the person first, a few milliseconds in each frame. */
  function* clothe(rigs: Rigs) {
    for (const i of [seat, ...race.riders.keys()].filter((v, k, all) => all.indexOf(v) === k)) {
      const recipe = CREW[race.riders[i].id], { near: close, far } = rigs[crafts[i]], plain = yield* dress(far, recipe, crafts[i], false), beside = yield* thin(plain, 2700);
      yield;
      const pair = i === seat ? [yield* dress(close, recipe, crafts[i], true), beside] : [beside, yield* thin(plain)];
      figures[i].next = { own: signed(plain.poses, recipe.hold), rigs: pair };
      yield;
    }
  }
  let clothes: ReturnType<typeof clothe> | undefined, dressed = false;
  function goOnDressing(rigs: Rigs | undefined) {
    if (dressed || !rigs) return;
    clothes ??= clothe(rigs);
    const began = performance.now();
    do dressed = !!clothes.next().done; while (!dressed && performance.now() - began < 5);
  }
  const flakes: Flake[] = [];
  let seed = 1;
  const area = { x: 0, y: 0, width: 1, height: 1 }, projection = new Float32Array(16), view = new Float32Array(16);
  const camera = { views: [{ projection, view, area } as EyeView] };
  const cam = { back: 6.6, high: 2.2, side: 0, fov: 64, f: [0, -.2, -1] as V, up: [0, 1, 0] as V, at: null as V | null, shake: 0, eye: [0, 0, 0] as V };

  /** The ground under a rider in the world, with its two ways. */
  function floor(r: Rider) {
    const way = race.track.ways[r.way];
    frameAt(way, r.s, F); crossAt(way, r.s, r.a, C); liftAt(way, r.s, r.a, L);
    const [ux, uy] = [C.x - C.s * L.h, C.y + C.c * L.h];
    const n: V = [-C.s * F.bx + C.c * F.nx, -C.s * F.by + C.c * F.ny, -C.s * F.bz + C.c * F.nz], b: V = [C.c * F.bx + C.s * F.nx, C.c * F.by + C.s * F.ny, C.c * F.bz + C.s * F.nz];
    // A ramp and a bump tilt what lies on them.
    const t = unit([F.tx + n[0] * L.ds, F.ty + n[1] * L.ds, F.tz + n[2] * L.ds]), side = unit([b[0] + n[0] * L.da, b[1] + n[1] * L.da, b[2] + n[2] * L.da]);
    return { p: [F.x + F.bx * ux + F.nx * uy, F.y + F.by * ux + F.ny * uy, F.z + F.bz * ux + F.nz * uy] as V, n: unit(cross(side, t)), b: side, t, k: abs(C.k), void: isGap(way, r.s) };
  }

  function puff(p: V, v: V, size: number, life: number, kind: 0 | 1 | 2, tint = 0xffffff) {
    if (flakes.length > (slow ? 60 : 190)) return;
    flakes.push({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], age: 0, life, size, kind, tint, seed: (seed += 7) % 97 });
  }

  /** A rider changes far away, behind the eye, or in a cloud of snow that hides it; nobody near by does while the person is in the air. */
  function change(i: number, unseen: boolean) {
    const fig = figures[i], r = race.riders[i];
    if (!fig.next || !(unseen || !race.riders[seat].air)) return;
    Object.assign(fig, fig.next, { next: null });
    if (unseen) return;
    // Reveal the dressed rider as the cloud starts to disperse.
    fig.covered = .12;
    for (const high of [.28, 1.58]) {
      flakes.push({ x: r.x, y: r.y + high, z: r.z, vx: r.vx, vy: r.vy + .8, vz: r.vz, age: 0, life: .5, size: 3.2, kind: 3, tint: 0xffffff, seed: 0 });
    }
    for (let k = 0; k < 20; k++) {
      const a = k * 2.4, high = .15 + 1.7 * k / 19, out = .15 + .3 * chance(k, i, 51);
      flakes.push({ x: r.x + cos(a) * out, y: r.y + high, z: r.z + sin(a) * out, vx: r.vx + cos(a) * .9, vy: r.vy + .8, vz: r.vz + sin(a) * .9, age: 0, life: .5 + .3 * chance(k, i, 52), size: 1, kind: 1, tint: 0xffffff, seed: (seed += 7) % 97 });
    }
  }

  return {
    camera: cam,
    prime(low: boolean) { slow = low; ridge.prime(race.riders[seat].s, race.riders[seat].way, low); },
    /** After each step of the race. */
    step(calm: boolean) {
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        if ((f.age += DT) >= f.life) { flakes.splice(i, 1); continue; }
        f.x += f.vx * DT; f.y += f.vy * DT; f.z += f.vz * DT;
        f.vy -= (f.kind === 2 ? -1 : f.kind ? 3 : 7) * DT; f.vx *= .985; f.vz *= .985;
      }
      race.riders.forEach((r, i) => {
        const fig = figures[i], ground = r.air ? null : floor(r), tick = Math.round(race.time * 60);
        if (ground && tick % 2 === 0 && r.fall <= 0) { fig.trail.push([...ground.p, ...ground.b, r.edge, ground.n[0], ground.n[1], ground.n[2]]); fig.grown = true; } else if (r.air && fig.trail.length && fig.trail.at(-1)!.length) { fig.trail.push([]); fig.grown = true; }
        while (fig.trail.length > MARKS) fig.trail.shift();
        if (calm || Math.hypot(r.x - race.riders[seat].x, r.z - race.riders[seat].z) > 60) return;
        const v = speedOf(r), own = CREW[r.id].glow;
        if (ground && v > 6) {
          const many = (.12 + abs(r.edge) * 1.5 + (r.fall > 0 ? 2 : 0)) * v / 22, [n, b, t] = [ground.n, ground.b, ground.t], e = -Math.sign(r.edge || (tick % 2 ? 1 : -1));
          for (let k = many + chance(tick, i, 3); k > 1; k--) {
            const a = chance(tick, k * 9 + i, 5), d = chance(tick, k * 7 + i, 6), out = e * (1 + 4.5 * abs(r.edge) * a), up = 1 + 3.4 * d * (.4 + abs(r.edge)), keep = v * (.25 + .4 * a);
            puff([ground.p[0] + b[0] * e * .15 - t[0] * (.3 + d), ground.p[1] + b[1] * e * .15 + .1 - t[1] * (.3 + d), ground.p[2] + b[2] * e * .15 - t[2] * (.3 + d)],
              [t[0] * keep + b[0] * out + n[0] * up, t[1] * keep + b[1] * out + n[1] * up, t[2] * keep + b[2] * out + n[2] * up], a > .45 ? .35 + .6 * a : .05 + .07 * d, .5 + .35 * d, a > .45 ? 1 : 0);
          }
        }
        // A blast: a short wake, wide and low, one colour on each side of the tail. It goes with the rider, so that it never stands up as a column.
        if (r.boost > 0 && tick % 2 === 0) {
          frameAt(race.track.ways[r.way], r.s, F);
          for (const k of [-1, 1]) { const w = k * (.25 + .3 * chance(tick, i, 8)); puff([r.x + F.bx * w - r.vx * .02, r.y + .12, r.z + F.bz * w - r.vz * .02], [r.vx * .8 + F.bx * k * 2.2, r.vy * .8, r.vz * .8 + F.bz * k * 2.2], r.flame > 0 ? .7 : .48, r.flame > 0 ? .26 : .19, 2, own[k < 0 ? 0 : 1]); }
        }
      });
      for (const e of race.events) {
        const r = race.riders[e.seat];
        if (!r) continue;
        if (e.id === 'land' || e.id === 'fall' || e.id === 'bump') {
          const g = floor(r), many = e.id === 'bump' ? 6 : 10 + min(20, (e.n ?? 6) * 2.4);
          if (e.seat === seat) cam.shake = min(1, .25 + (e.n ?? 4) * .05);
          if (!calm) for (let k = 0; k < many; k++) {
            const a = k / many * TAU, s = 2 + 3.5 * chance(k, seed, 1), up = 1.4 + 3 * chance(k, seed, 2), q = .35;
            puff([g.p[0] + g.b[0] * cos(a) * .4, g.p[1] + .1, g.p[2] + g.b[2] * cos(a) * .4], [r.vx * q + (g.b[0] * cos(a) + g.t[0] * sin(a)) * s + g.n[0] * up, r.vy * q + (g.b[1] * cos(a) + g.t[1] * sin(a)) * s + g.n[1] * up, r.vz * q + (g.b[2] * cos(a) + g.t[2] * sin(a)) * s + g.n[2] * up], k % 3 ? .5 + .5 * chance(k, 3, seed) : .1, .55 + .4 * chance(k, 4, seed), k % 3 ? 1 : 0);
          }
        }
      }
    },
    /** Returns whether the snow in sight is whole: until then something must hide it. */
    draw(r3: Renderer3D, dt: number, when: number, rigs: Rigs | undefined, far: Model | undefined): boolean {
      goOnDressing(rigs);
      const me = race.riders[seat], calm = r3.reducedMotion, { width, height } = r3, aspect = width / height, way = race.track.ways[me.way];
      const v = speedOf(me), zoom = clamp((v - 12) / 24, 0, 1), big = me.air && (me.kick?.big || me.airTime + me.hang > 2), share = me.air ? me.airTime / max(.2, me.airTime + me.hang) : 0;
      // The way of the run a little ahead, and the way that the rider really goes.
      frameAt(way, min(me.s + 7, way.to), F);
      const go: V = v > 4 ? unit([me.vx, me.vy, me.vz]) : [F.tx, F.ty, F.tz], follow = me.air ? .3 : .22;
      // The eye dives less than the slope: the horizon stays in the picture, and the slope shows how steep it is.
      const f = unit([F.tx + (go[0] - F.tx) * follow, (F.ty + (go[1] - F.ty) * (me.air ? .42 : follow)) * .88, F.tz + (go[2] - F.tz) * follow]);
      for (let i = 0; i < 3; i++) cam.f[i] = near(cam.f[i], f[i], calm ? 4 : 6.5, dt);
      cam.f = unit(cam.f);
      const at = me.s - way.from, steep = max(read(way.left.angle, at), read(way.right.angle, at)), tilt = calm ? 0 : steep > 1.05 ? .3 : .2;
      const roll = me.roll * tilt, [cr, sr] = [cos(roll), sin(roll)], up: V = [-sr * F.bx + cr * (.35 * F.nx), cr * (.65 + .35 * F.ny), -sr * F.bz + cr * (.35 * F.nz)];
      for (let i = 0; i < 3; i++) cam.up[i] = near(cam.up[i], up[i], 4.5, dt);
      cam.up = unit(cam.up);
      const tube = steep > 2.6;
      cam.back = near(cam.back, calm ? 5.4 : race.time < 1.2 ? 6.6 : (tube ? 4.3 : 4.9) + zoom * .9 + (me.boost > 0 ? .8 : 0) + (big ? 2.4 * sin(PI * min(1, share * 1.2)) : me.air ? .7 : 0), 3.2, dt);
      cam.high = near(cam.high, tube ? 1.5 : big && !calm ? 1.15 + 2.5 * ease((share - .3) / .5) : 2.15 - .35 * (calm ? 0 : zoom), big ? 2.6 : 3.2, dt);
      cam.side = near(cam.side, calm || !me.air ? 0 : big ? 2.1 * sin(PI * share) * (me.spin + me.flip < 0 ? -1 : 1) : 0, 2.2, dt);
      cam.fov = near(cam.fov, calm ? 66 : 62 + zoom * 15 + (me.boost > 0 ? 7 : 0), 3.4, dt);
      cam.shake = near(cam.shake, 0, 5, dt);
      const right = unit(cross(cam.f, cam.up)), p: V = [me.x, me.y, me.z], shake = calm ? 0 : cam.shake * .09;
      if (!cam.at) cam.at = [...p];
      // Only what shakes is smoothed: along the run the camera never lags.
      const lag: V = [p[0] - cam.at[0], p[1] - cam.at[1], p[2] - cam.at[2]], along = lag[0] * cam.f[0] + lag[1] * cam.f[1] + lag[2] * cam.f[2];
      for (let i = 0; i < 3; i++) { cam.at[i] += cam.f[i] * along; cam.at[i] = near(cam.at[i], p[i], 11, dt); }
      const eye: V = [0, 1, 2].map((i) => cam.at![i] - cam.f[i] * cam.back + cam.up[i] * cam.high + right[i] * cam.side + shake * sin(when * (.05 + i * .013) + i)) as V;
      // Over the snow, and under the roof of a tube.
      let es = me.s - cam.back;
      const ew = es < way.from && way.from > 0 ? race.track.ways.find((w) => es >= w.from && es < w.to && (w.index === 0 || w.to === way.from)) ?? way : way;
      es = clamp(es, ew.from, ew.to); frameAt(ew, es, G);
      if (!isGap(ew, es)) {
        const X = (eye[0] - G.x) * G.bx + (eye[1] - G.y) * G.by + (eye[2] - G.z) * G.bz, Y = (eye[0] - G.x) * G.nx + (eye[1] - G.y) * G.ny + (eye[2] - G.z) * G.nz;
        underAt(ew, es, X, Y, U); crossAt(ew, es, U.a, C); const h = liftAt(ew, es, U.a, L).h, low = .75 + h - U.d;
        if (low > 0) for (let i = 0; i < 3; i++) eye[i] += low * ([G.bx, G.by, G.bz][i] * -C.s + [G.nx, G.ny, G.nz][i] * C.c);
      }
      const aim: V = [0, 1, 2].map((i) => cam.at![i] + cam.f[i] * (tube ? 7 : 8.5) + cam.up[i] * (big && !calm ? .6 - 1.1 * share : .75)) as V;
      cam.eye = eye;
      area.width = width; area.height = height;
      perspective(projection, cam.fov * PI / 180 * (aspect > 1 ? .8 : 1), aspect, .14, 2400);
      const fo = unit([aim[0] - eye[0], aim[1] - eye[1], aim[2] - eye[2]]), ri = unit(cross(fo, cam.up)), u = cross(ri, fo);
      view.set([ri[0], u[0], -fo[0], 0, ri[1], u[1], -fo[1], 0, ri[2], u[2], -fo[2], 0, -(ri[0] * eye[0] + ri[1] * eye[1] + ri[2] * eye[2]), -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]), fo[0] * eye[0] + fo[1] * eye[1] + fo[2] * eye[2], 1]);

      const low = slow = r3.level === 'low' || r3.level === 'plain';
      r3.begin(camera, look);
      if (far) { r3.push(); r3.translate(...eye); r3.still('far', () => far, () => {}, far); r3.pop(); }
      // A lesson begins anywhere: there the snow comes strip by strip, as before the start.
      const missing = ridge.draw(r3, me.s, me.way, low, race.time > 0 && race.riders.length > 1);

      race.riders.forEach((r, i) => {
        const fig = figures[i];
        fig.covered = max(0, fig.covered - dt);
        const gone = hypot(r.x - eye[0], r.y - eye[1], r.z - eye[2]);
        const behind = (r.x - eye[0]) * fo[0] + (r.y - eye[1]) * fo[1] + (r.z - eye[2]) * fo[2] < -2;
        change(i, i !== seat && (behind || gone > 90));
        if (i !== seat && gone > 190) { disc(i, r, null); return; }
        const ground = floor(r);
        if (fig.grown) { fig.grown = false; marks(i, eye); sheet.revision++; }
        disc(i, r, ground);
        if (behind || fig.covered > 0) return;
        // Nobody stands between the eye and the rider one follows.
        if (i === seat || hypot(r.x - eye[0], r.y + .9 - eye[1], r.z - eye[2]) > 3.7) rider(r3, r, fig, i, dt, crafts[i], i === seat ? Number(low) : Number(low || gone > 15));
      });
      discs.revision++;
      r3.still('marks', () => sheet, () => {}, sheet, true);
      r3.still('discs', () => discs, () => {}, discs, true);

      for (const q of flakes) {
        const t = q.age / q.life, d = (q.x - eye[0]) * fo[0] + (q.y - eye[1]) * fo[1] + (q.z - eye[2]) * fo[2];
        if (d < .9) continue;
        if (q.kind === 3) r3.halo(q.x, q.y, q.z, q.size, [.97, .95, 1, 1 - ease(t)]);
        else if (q.kind === 2) r3.halo(q.x, q.y, q.z, q.size * (1 - .55 * t), color(q.tint, .62 * (1 - t)));
        else if (q.kind === 1) { const s = q.size * (.8 + 1.9 * t); r3.halo(q.x, q.y, q.z, s, [1, .95, .97, .62 * (1 - t) * clamp((d - 1.4) / 2, 0, 1)], 'mist', s, q.seed, q.age); } else r3.halo(q.x, q.y, q.z, q.size, [1, .93, .86, .85 * (1 - t)]);
      }
      // What falls from the sky goes by faster and faster.
      if (!calm) for (let i = 0; i < (low ? 16 : 34); i++) {
        const k = Math.floor(me.s / 14) + (i % 3), d = k * 14 + 14 * chance(k, i, 41) - me.s + 3;
        if (d < 1 || d > 34) continue;
        const a = TAU * chance(k, i, 42), q = 1.4 + 4.6 * chance(k, i, 43);
        const c: V = [0, 1, 2].map((j) => eye[j] + fo[j] * (d + 1) + ri[j] * cos(a) * q + u[j] * sin(a) * q * .9) as V;
        r3.push(); r3.translate(...c); r3.rotateY(-atan2(cam.f[0], -cam.f[2])); r3.rotateX(Math.asin(cam.f[1])); r3.box(0, 0, 0, .018, .018, .05 + v * .032 * (me.boost > 0 ? 1.7 : 1), [1, .96, .95, .34 + .3 * zoom], 0); r3.pop();
      }
      return !missing;
    },
  };

  /** The soft disc under a rider, on the snow whatever its slope; nothing over a void. */
  function disc(i: number, r: Rider, ground: ReturnType<typeof floor> | null) {
    const from = i * 4 * MODEL_FLOATS, k = 1 / (1 + r.over * .12), w = ground && !ground.void ? (.75 + .5 * r.over * .06) * k + .25 : 0, long = w && 1.15 * k + .2;
    for (let c = 0; c < 4; c++) for (let j = 0; j < 3; j++) {
      // On a round wall its middle stands a little higher, so that its sides stay out of the snow.
      discs.vertices[from + c * MODEL_FLOATS + j] = ground ? ground.p[j] + ground.n[j] * (.03 + .5 * ground.k * w * w) + ground.b[j] * w * (c % 2 ? 1 : -1) + ground.t[j] * long * (c < 2 ? 1 : -1) : 0;
    }
  }

  function marks(i: number, eye: V) {
    const { trail } = figures[i], s = new Uint16Array(sheet.vertices.buffer), n = trail.length, from = i * BAND;
    if (n < 3) return;
    const wide = crafts[i] === 'board' ? .17 : .27;
    for (let k = 0; k < MARKS; k++) {
      const q = trail[min(k, n - 1)], on = q.length ? q : trail.slice(0, min(k, n - 1)).reverse().find((x) => x.length) ?? trail.find((x) => x.length);
      if (!on) return;
      const alpha = q.length && k < n ? min(1, k / 12) * (.75 + .25 * abs(on[6])) * clamp(hypot(on[0] - eye[0], on[1] - eye[1], on[2] - eye[2]) / 3 - .5, 0, 1) : 0;
      for (const e of [0, 1]) {
        const at = (from + k * 2 + e) * MODEL_FLOATS, d = (e * 2 - 1) * wide;
        sheet.vertices.set([on[0] + on[3] * d + on[7] * .022, on[1] + on[4] * d + on[8] * .022, on[2] + on[5] * d + on[9] * .022], at);
        s[at * 2 + 16] = half(e * 2 - 1); s[at * 2 + 17] = half(alpha); s[at * 2 + 19] = half(3);
      }
    }
  }

  function stance(r3: Renderer3D, r: Rider, free: number) {
    frameAt(race.track.ways[r.way], r.s, F);
    r3.push();
    r3.translate(r.x, r.y, r.z);
    r3.rotateY(-atan2(F.tx, -F.tz)); r3.rotateX(Math.asin(clamp(F.ty, -1, 1))); r3.rotateZ(r.roll);
    r3.rotateY(-r.heading); r3.rotateX(r.pitch); r3.rotateZ(-r.edge * .2 * free);
  }

  /** Somebody in two colours, as long as the models are on their way, or for good when they do not come. */
  function stranger(r3: Renderer3D, r: Rider, [one, two]: readonly [number, number]) {
    const low = .22 * r.crouch;
    stance(r3, r, 1);
    r3.translate(0, .86, 0); r3.rotateY(-r.spin); r3.rotateX(r.flip); r3.translate(0, -.86, 0);
    r3.box(0, .05, 0, 1.5, .03, .28, color(two, 1));
    for (const side of [-1, 1]) { r3.box(side * .22, .45 - low / 2, 0, .17, .8 - low, .2, color(0x2b2440, 1)); r3.box(side * .33, 1.15 - low, 0, .13, .6, .15, color(one, 1)); }
    r3.box(0, 1.15 - low, 0, .46, .62, .28, color(one, 1), .1);
    r3.sphere(0, 1.64 - low, 0, .19, color(two, 1));
    r3.pop();
  }

  function rider(r3: Renderer3D, r: Rider, fig: Figure, i: number, dt: number, craft: 'board' | 'skis', light: number) {
    const recipe = CREW[r.id], { weights } = fig, rig = fig.rigs[light], v = speedOf(r);
    if (!rig || !fig.own) { stranger(r3, r, recipe.glow); return; }
    const { joints } = rig.model;
    const fall = r.fall > 0 ? sin(PI * clamp(1 - r.fall / .95, .06, 1) ** .52) ** .58 : 0, land = r.air ? 0 : clamp(r.landed / .3, 0, 1) * (1 - fall), free = 1 - fall - land;
    fig.sign = near(fig.sign, Number(r.air && r.signed && r.hang > .3), 9, dt);
    const carve = r.air ? 0 : clamp(abs(r.edge) / .9, 0, 1) * free, posture = craft === 'board' ? -r.edge : r.edge, fast = clamp((v - 14) / 10, 0, 1), on = r.air ? 0 : free - carve, grab = Number(r.air && r.grab && !r.signed);
    const turning = r.air && abs(r.spinV) + abs(r.flipV) > 2 ? 1 : 0;
    const wanted = [(1 - r.crouch) * on, posture < 0 ? carve : 0, posture > 0 ? carve : 0, r.crouch * fast * on, r.crouch * (1 - fast) * on + (r.air ? turning * .55 * (1 - grab) : 0), r.air ? free * (1 - grab) * (1 - turning * .55) : 0, free * grab, land, fall];
    const own = fig.sign > .04;
    if (own) { for (let k = 0; k < POSES; k++) wanted[k] *= 1 - fig.sign; wanted[SIGNED] = fig.sign; }
    for (let k = 0; k < POSES; k++) weights[k] = near(weights[k], wanted[k], own ? 20 : 14, dt);
    blendPoses(own ? fig.own : rig.poses, weights, joints, fig.world);
    // What hangs free follows late: it is pulled by the speed and by the change of height.
    const pull = clamp(v / 26, 0, 1.2), wind = .9 * pull + (r.air ? .35 : 0), goal = wind + .16 * sin(race.time * (7 + i) + i) * pull - clamp(r.vy * .02, -.5, .5);
    fig.swingV = fig.swingV * (1 - 5 * dt) + (goal - fig.swing) * 60 * dt; fig.swing += fig.swingV * dt;
    for (const [joint, parent, pivot, swing, rest] of recipe.loose ?? []) hang(joints, joint, parent, pivot, parent === 2 ? .15 * sin(race.time * 9 + i) * pull - .1 : rest + fig.swing * swing, joint === 12 || joint === 20 ? (joint === 12 ? -1 : 1) * (r.air ? .55 : .1 + .2 * pull) : 0);
    if (recipe.scarf) drape(joints, fig.tail, fig.swing * .95, r.air ? r.spin : 0, race.time, dt);

    stance(r3, r, free);
    r3.scale(recipe.size);
    const t = r.signed ? ease(1 - r.hang / max(.6, r.airTime + r.hang)) : 0, [flip, spin, turn, plank = 0] = recipe.turns, lean = recipe.lean ?? [0, 0, 0];
    r3.translate(0, .86, 0);
    r3.rotateY(-r.spin); r3.rotateX(r.flip);
    if (own) { r3.rotateX(t * flip * TAU); r3.rotateY(-t * spin * TAU); r3.rotateX(lean[0] * fig.sign); r3.rotateY(-t * turn * TAU); }
    r3.translate(0, -.86, 0);
    // The board alone may turn under the feet.
    if (own && plank && craft === 'board') spinBoard(joints, t * plank * TAU, fig.sign);
    r3.still(`rider-${i}-${light}`, () => rig.model, () => {}, rig.model);
    r3.pop();
  }
}

/** Where the two halves of a scarf point, in the frame of the rider: the second one follows the first. */
interface Tail { readonly one: V; readonly two: V }
export const newTail = (): Tail => ({ one: [0, -1, .3], two: [0, -1, .2] });
/**
 * A scarf is cloth: it hangs down when nothing blows, streams behind at full speed, comes late in a turn and in a spin, and ripples.
 * `blow`: 0 to 1; `spin`: how far the body has turned away from its way.
 */
export function drape(m: Float32Array, { one, two }: Tail, blow: number, spin: number, time: number, dt: number) {
  const k = clamp(blow, 0, 1), to: V = [sin(spin) * k + .16 * k * sin(time * 5.7), .22 * k * k - 1 + .9 * k + .12 * k * sin(time * 9.1), cos(spin) * k + .12];
  for (let i = 0; i < 3; i++) { one[i] = near(one[i], to[i], 10, dt); two[i] = near(two[i], one[i], 6, dt); }
  const late: V = [two[0] + .3 * k * sin(time * 5.7 - 1.5), two[1] - .1 + .34 * k * sin(time * 9.1 - 1.7), two[2]];
  for (const [joint, parent, pivot, way, out] of [[3, 2, [-.091, 1.486, .114], one, 1], [4, 3, [-.13, 1.44, .3], late, .8]] as const) {
    // Seen from what holds it: never through the back, and a little to the side of who stands across the run, where the eye can see it.
    const P = parent * 12, [x, y, z] = [0, 1, 2].map((c) => m[P + c] * way[0] + m[P + 4 + c] * way[1] + m[P + 8 + c] * way[2]), b = max(z, out * (hypot(x, y, z) || 1));
    hang(m, joint, parent, pivot, atan2(y, hypot(x, b)), 0, atan2(x, b));
  }
}

/** Turns a free joint around its pivot, on top of its parent. `tip` lifts it behind, `open` lifts it to the side, `turn` takes what is behind to the side. */
export function hang(m: Float32Array, joint: number, parent: number, [px, py, pz]: readonly [number, number, number], tip: number, open: number, turn = 0) {
  const [ct, st, co, so, cy, sy] = [cos(tip), sin(tip), cos(open), sin(open), cos(turn), sin(turn)], P = parent * 12, J = joint * 12;
  // Ry(turn), Rz(open) then Rx(-tip): what hangs behind goes up with the wind.
  const r = [cy * co, -cy * so * ct - sy * st, -cy * so * st + sy * ct, so, co * ct, co * st, -sy * co, sy * so * ct - cy * st, sy * so * st + cy * ct], tr = [px, py, pz].map((c, i) => c - (r[i * 3] * px + r[i * 3 + 1] * py + r[i * 3 + 2] * pz));
  for (let i = 0; i < 3; i++) {
    const [a, b, c, d] = [m[P + i * 4], m[P + i * 4 + 1], m[P + i * 4 + 2], m[P + i * 4 + 3]];
    for (let k = 0; k < 3; k++) m[J + i * 4 + k] = a * r[k] + b * r[3 + k] + c * r[6 + k];
    m[J + i * 4 + 3] = a * tr[0] + b * tr[1] + c * tr[2] + d;
  }
}
/** The board leaves the boots, a hand under them, and turns flat. */
export function spinBoard(m: Float32Array, angle: number, out: number) {
  const J = 60, [c, s] = [cos(angle), sin(angle)];
  for (let i = 0; i < 3; i++) {
    const [a, b, d, e] = [m[J + i * 4], m[J + i * 4 + 1], m[J + i * 4 + 2], m[J + i * 4 + 3]];
    m[J + i * 4] = a * c - d * s; m[J + i * 4 + 2] = a * s + d * c; m[J + i * 4 + 3] = e - b * .22 * out;
  }
}
