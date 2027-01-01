/** The five riders on the page of the game: the chosen one stands, jumps, shows the figure that bears their name, and lands. */
import { signal } from '@preact/signals';
import type { ShowcaseView } from '../../core/contract';
import { orbit, perspective } from '../../gl3d/matrix';
import type { EyeView, SceneLook } from '../../gl3d/types';
import { CREW, dress, SIGNED, signed } from './descent/crew';
import { drape, hang, newTail, spinBoard } from './descent/play';
import { blendPoses, JOINTS, POSES, type Rig } from './descent/rig';
import { createFiles } from './descent/rigs';
import { look as evening } from './descent/light';
import { DOTS } from './hud';
import { clamp, ease } from './ribbon';
import { isRider, type RiderId, RIDERS } from './riders';

const { sin, cos, abs, PI } = Math, TAU = PI * 2;
/** Where one stands to look, and the colour behind. */
const VIEW: Readonly<Record<RiderId, readonly [turn: number, color: number]>> = { sacha: [-2.5, 0x8a45ad], tonnerre: [2.65, 0x23806a], plume: [-2.5, 0x1f8fa2], banquise: [-2.5, 0x3d7cc4], tuba: [2.7, 0xc93f78] };
const [UP, DOWN, LONG] = [.75, 2.55, 4.2];

export function createShow(): ShowcaseView {
  const files = createFiles(), changed = signal(0), weights = new Float32Array(POSES), world = new Float32Array(JOINTS * 4), dressed = new Map<RiderId, { rig: Rig; poses: Rig['poses'] }>(), tail = newTail();
  const projection = new Float32Array(16), view = new Float32Array(16), area = { x: 0, y: 0, width: 1, height: 1 }, eye: EyeView = { projection, view, area };
  let waiting: ReturnType<typeof setInterval> | undefined, last = 0, sign = 0, swing = 0, swingV = 0, shown: RiderId | null = null, began = 0;
  const wake = () => { if (files.rigs()) { clearInterval(waiting); waiting = undefined; changed.value++; } };
  return {
    changed,
    draw3d(r3, options, angle) {
      const id = isRider(options.qui) ? options.qui : 'sacha', recipe = CREW[id], { craft } = RIDERS[id], rigs = files.rigs(), [turn, back] = VIEW[id], tint = (k: number) => [(back >> 16) / 255 * k, ((back >> 8) & 255) / 255 * k, (back & 255) / 255 * k] as [number, number, number];
      const now = performance.now() / 1000, calm = r3.reducedMotion, dt = Math.min(.05, now - last);
      last = now;
      if (shown !== id) { shown = id; began = now; }
      const t = calm ? 0 : (now - began) % LONG, air = t > UP && t < DOWN, k = clamp((t - UP) / (DOWN - UP), 0, 1);
      const low = ease((t - .38) / .25) * (1 - ease((t - UP + .06) / .12)), land = clamp(1 - abs(t - DOWN - .1) / .2, 0, 1), high = air ? 4 * k * (1 - k) * .95 : 0;
      const q = ease(clamp((k - .05) / .87, 0, 1)), [flip, spin, roll, plank = 0] = recipe.turns, lean = recipe.lean ?? [0, 0, 0];
      const { width, height } = r3, wide = ease(clamp((t - .45) / .5, 0, 1)) * (1 - ease(clamp((t - DOWN + .2) / .6, 0, 1))), far = (4.6 + 1.3 * wide) * (.5 + .5 * recipe.size) * Math.max(1, .8 * height / width), from = turn + angle;
      area.width = width; area.height = height;
      perspective(projection, .5, width / height, .1, 100);
      orbit(view, sin(from) * far, 1.02 * recipe.size + high * .55, cos(from) * far, from, -.02, 0);
      const look: SceneLook = { whole: true, mood: { ...evening.mood!, haze: undefined,
        key: { direction: [sin(from + .75), .8, cos(from + .75)], color: [1.7, 1.45, 1.16], soft: .1 }, sky: [.62, .66, .86], bounce: [.46, .42, .5], exposure: 1.1, saturation: 1.12, vignette: .1, shine: 0,
        rim: { direction: [sin(from + 3.7), .5, cos(from + 3.7)], color: [1.1, .85, .95] },
        backdrop: { top: tint(.5), middle: tint(1), bottom: tint(1.3).map((c) => Math.min(1, c + .1)) as [number, number, number], horizon: .62 },
      } };
      r3.begin({ views: [eye] }, look);
      r3.cylinder(0, -.06, 0, 1.25, .1, [.9, .88, 1, 1]);
      if (!rigs) {
        waiting ??= setInterval(wake, 120);
        // Somebody in two colours until the models have come.
        r3.box(0, .9, 0, .5, 1, .32, DOTS[id], .14); r3.sphere(0, 1.6, 0, .2, DOTS[id]);
        return;
      }
      let one = dressed.get(id);
      if (!one) {
        const work = dress(rigs[craft].near, recipe, craft, true);
        let next = work.next();
        while (!next.done) next = work.next();
        const rig = next.value;
        dressed.set(id, one = { rig, poses: signed(rig.poses, recipe.hold) });
      }
      const { rig, poses } = one, { joints } = rig.model;
      sign += (Number(air && k > .06 && k < .9) - sign) * (1 - Math.exp(-15 * dt));
      weights.fill(0); weights[SIGNED] = sign;
      const free = 1 - sign;
      weights[4] = low * free; weights[7] = land * free; weights[5] = (air ? .8 : 0) * free; weights[0] = Math.max(0, free - weights[4] - weights[7] - weights[5]);
      blendPoses(poses, weights, joints, world);
      const pull = .32 + .3 * Number(air), goal = pull + .14 * sin(t * 7) - (air ? 1 - 2 * k : 0) * .5;
      swingV = swingV * (1 - 5 * dt) + (goal - swing) * 60 * dt; swing += swingV * dt;
      for (const [joint, parent, pivot, s, rest] of recipe.loose ?? []) hang(joints, joint, parent, pivot, parent === 2 ? .15 * sin(t * 8) * pull - .1 : rest + swing * s, joint === 12 || joint === 20 ? (joint === 12 ? -1 : 1) * (.16 + .5 * sign) : 0);
      // The breeze of the picture blows from in front of them.
      if (recipe.scarf) drape(joints, tail, .4 + swing * .8, PI / 2, now, dt);
      if (plank && craft === 'board') spinBoard(joints, q * plank * TAU, sign);
      r3.push(); r3.translate(0, high, 0); r3.scale(recipe.size); r3.translate(0, .86, 0);
      if (air || sign > .03) { r3.rotateX(q * flip * TAU); r3.rotateY(-q * spin * TAU); r3.rotateX(lean[0] * sign); r3.rotateY(-q * roll * TAU); }
      r3.translate(0, -.86, 0); r3.still(`show-${id}`, () => rig.model, () => {}, rig.model); r3.pop();
    },
    draw2d(r, options) {
      const id = isRider(options.qui) ? options.qui : 'sacha', x = r.width / 2, y = r.height;
      r.clear([.35, .2, .55, 1]);
      r.circle(x, y * .32, y * .13, DOTS[id]); r.rect(x - y * .15, y * .47, y * .3, y * .36, DOTS[id], { radius: y * .06 }); r.rect(x - y * .34, y * .86, y * .68, y * .05, [1, .8, .2, 1], { radius: y * .025 });
    },
    describe: ({ qui }) => ({ value: isRider(qui) ? qui : 'sacha' }),
    dispose() { clearInterval(waiting); files.dispose(); },
  };
}
