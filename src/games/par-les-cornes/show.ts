/** The five riders on the page of the game: the chosen one stands, jumps, shows the figure that bears their name, and lands. */
import { signal } from '@preact/signals';
import type { ShowcaseView } from '../../core/contract';
import { orbit, perspective } from '../../gl3d/matrix';
import type { EyeView, SceneLook } from '../../gl3d/types';
import { CREW, SIGNED } from './descent/crew';
import { drape, hang, newTail, spinBoard } from './descent/play';
import { blendPoses, JOINTS, POSES } from './descent/rig';
import { retainRigs, rigLoadFailed } from './descent/rigs';
import { type Outfit, titleOutfits, wardrobe } from './descent/wardrobe';
import { look as evening } from './descent/light';
import { clamp, ease } from './ribbon';
import { isRider, RIDERS, type RiderId } from './riders';

const { sin, cos, abs, PI } = Math, TAU = PI * 2;
/** Where one stands to look, and the colour behind. */
const VIEW: Readonly<Record<RiderId, readonly [turn: number, color: number]>> = { sacha: [-2.5, 0x8a45ad], tonnerre: [2.65, 0x23806a], plume: [-2.5, 0x1f8fa2], banquise: [-2.5, 0x3d7cc4], tuba: [2.7, 0xc93f78] };
const [UP, DOWN, LONG] = [.75, 2.55, 4.2];

export function createShow(clothes = wardrobe, fixed = false): ShowcaseView {
  const releaseRigs = clothes === wardrobe ? retainRigs() : undefined;
  const changed = signal(0), weights = new Float32Array(POSES), world = new Float32Array(JOINTS * 4), dressed = new Map<RiderId, Outfit>(), tail = newTail();
  const projection = new Float32Array(16), view = new Float32Array(16), area = { x: 0, y: 0, width: 1, height: 1 }, eye: EyeView = { projection, view, area };
  let waiting: ReturnType<typeof setTimeout> | undefined, last = 0, sign = 0, swing = 0, swingV = 0, shown: RiderId | null = null, began = 0, wanted = titleOutfits('sacha');
  return {
    changed,
    draw3d(r3, options, { angle, place, size }) {
      const id = isRider(options.qui) ? options.qui : 'sacha', recipe = CREW[id], [turn, back] = VIEW[id], tint = (k: number) => [(back >> 16) / 255 * k, ((back >> 8) & 255) / 255 * k, (back & 255) / 255 * k] as [number, number, number];
      const now = performance.now() / 1000, calm = fixed || r3.reducedMotion, dt = Math.min(.05, now - last);
      last = now;
      if (shown !== id) { shown = id; began = now; wanted = titleOutfits(id); }
      if (!clothes.prepare(wanted) && typeof window !== 'undefined' && !rigLoadFailed.peek()) waiting ??= setTimeout(() => { waiting = undefined; changed.value++; }, 24);
      const t = calm ? 0 : (now - began) % LONG, air = t > UP && t < DOWN, k = clamp((t - UP) / (DOWN - UP), 0, 1);
      const low = ease((t - .38) / .25) * (1 - ease((t - UP + .06) / .12)), land = clamp(1 - abs(t - DOWN - .1) / .2, 0, 1), high = air ? 4 * k * (1 - k) * .95 : 0;
      const q = ease(clamp((k - .05) / .87, 0, 1)), [flip, spin, roll, plank = 0] = recipe.turns, lean = recipe.lean ?? [0, 0, 0];
      const { width, height } = r3, wide = ease(clamp((t - .45) / .5, 0, 1)) * (1 - ease(clamp((t - DOWN + .2) / .6, 0, 1)));
      const far = (4.6 + 1.3 * wide) * (.5 + .5 * recipe.size) * Math.max(1, .8 * height / width) * (fixed ? 1.12 : 1) / size;
      const from = (fixed ? -2.5 : turn) + angle, side = place * far * Math.tan(.25) * width / height * 2;
      area.width = width; area.height = height;
      perspective(projection, .5, width / height, .1, 100);
      orbit(view, sin(from) * far - cos(from) * side, 1.02 * recipe.size + high * .55, cos(from) * far + sin(from) * side, from, -.02, 0);
      const look: SceneLook = { whole: true, mood: { ...evening.mood!, haze: undefined,
        key: { direction: [sin(from + .75), .8, cos(from + .75)], color: [1.7, 1.45, 1.16], soft: .1 }, sky: [.62, .66, .86], bounce: [.46, .42, .5], exposure: 1.1, saturation: 1.12, vignette: .1, shine: 0,
        rim: { direction: [sin(from + 3.7), .5, cos(from + 3.7)], color: [1.1, .85, .95] },
        backdrop: { top: tint(.5), middle: tint(1), bottom: tint(1.3).map((c) => Math.min(1, c + .1)) as [number, number, number], horizon: .62 },
      } };
      r3.begin({ views: [eye] }, look);
      r3.cylinder(0, -.06, 0, 1.25, .1, [.9, .88, 1, 1]);
      let one = dressed.get(id);
      if (!one) {
        one = clothes.copy(id, 'near');
        if (!one) { began = now; return; }
        dressed.set(id, one);
      }
      const { rig, own: poses } = one, { joints } = rig.model;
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
      if (plank && RIDERS[id].craft === 'board') spinBoard(joints, q * plank * TAU, sign);
      r3.push(); r3.translate(0, high, 0); r3.scale(recipe.size); r3.translate(0, .86, 0);
      if (air || sign > .03) { r3.rotateX(q * flip * TAU); r3.rotateY(-q * spin * TAU); r3.rotateX(lean[0] * sign); r3.rotateY(-q * roll * TAU); }
      r3.translate(0, -.86, 0); r3.still(`show-${id}`, () => rig.model, () => {}, rig.model); r3.pop();
    },
    draw2d(r) {
      r.clear([.35, .2, .55, 1]);
    },
    describe: ({ qui }) => ({ value: isRider(qui) ? qui : 'sacha' }),
    dispose() { clearTimeout(waiting); releaseRigs?.(); },
  };
}
