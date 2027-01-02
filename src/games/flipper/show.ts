/** 3D trail, bubbles and sparks, and the slot for what floats over the round, loaded with later.ts. */
import { spoken } from '../../core/i18n';
import type { Color, RectOptions, Renderer, TextOptions } from '../../gl/types';
import type { Mesh } from '../../gl3d/shapes';
import type { EyeView, Renderer3D } from '../../gl3d/types';
import { cutOf, dim, hex } from './kit';
import { arrowAt, VEILS } from './lamps';
import { ENDED, left, TIME } from './motion';
import { CLEAR } from './order3d';
import { AXIS, BALL, type Ball, type Part, PIVOT, type Rail } from './physics';
import { ORIGIN, UNIT, VIEW } from './place';
import { FILM, type Round } from './rules';
import { texts as SHOW_TEXTS } from './stories/show';

/** Projects a place of the table into logical view coordinates. False when not yet framed or behind the eye. */
export type PointAt = (x: number, y: number, z: number, out: [number, number]) => boolean;
const flatAt: PointAt = (x, _y, z, out) => {
  out[0] = ORIGIN.x + UNIT * x;
  out[1] = ORIGIN.y + UNIT * z;
  return true;
};
/** The same in 3D, for the eye that `eye()` gives. */
export const through = (eye: () => EyeView | null | undefined): PointAt => (x, y, z, out) => {
  const now = eye();
  if (!now) return false;
  const { view: v, projection: p } = now;
  const e0 = v[0] * x + v[4] * y + v[8] * z + v[12];
  const e1 = v[1] * x + v[5] * y + v[9] * z + v[13];
  const e2 = v[2] * x + v[6] * y + v[10] * z + v[14];
  const e3 = v[3] * x + v[7] * y + v[11] * z + v[15];
  const c0 = p[0] * e0 + p[4] * e1 + p[8] * e2 + p[12] * e3;
  const c1 = p[1] * e0 + p[5] * e1 + p[9] * e2 + p[13] * e3;
  const c3 = p[3] * e0 + p[7] * e1 + p[11] * e2 + p[15] * e3;
  if (c3 <= 0) return false;
  out[0] = (c0 / c3 + 1) * (VIEW.width / 2);
  out[1] = (1 - c1 / c3) * (VIEW.height / 2);
  return true;
};

/** The trail: speed that asks for it, places kept. */
const FAST = 22;
const TRAIL = 8;
/** Bubbles come at a lower speed than a trail of light. */
const BUBBLES = 9;
const SPARKS = 40;
const GREEN = hex('5fd08a');
const AMBER = hex('ffb347');
const VIOLET = hex('b05cff');
const WAIT_COLOR = hex('ffd966');
const INK = hex('1d140e');
const GAIN_COLOR = hex('fff4d2');
const CHAIN_COLOR = hex('ffe600');
const SIDES = [-1, 1] as const;
const GAINS = 3;
const LIFE = 0.9;
const FADE = 0.3;
const RISE = 8;
const GAIN_SIZE = 24;
const TREASURE_SIZE = 30;
const CHAIN_SIZE = 24;
const BAR_W = 36;
const BAR_H = 4;
const BAR_GAP = 12;
const LABEL: TextOptions = { weight: 'label' };
const BAR_OPT: RectOptions = { radius: 2 };
const CHAIN_LABELS = ['', '×1', '×2', '×3', '×4', '×5', '×6', '×7', '×8', '×9', '×10'] as const;
const SEP = { fr: ' ', en: ',' } as const;
const formatGain = (points: number) => `+${String(Math.round(points)).replace(/\B(?=(\d{3})+(?!\d))/g, spoken(SEP))}`;

interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; color: Color }
interface Gain { text: string; x: number; y: number; z: number; age: number; big: boolean }

/** Floating gains and the chain multiplier bar drawn over the table in 2D and 3D. */
export function createShow(round: Round) {
  const { byId } = round.sim.world;
  const gains = Array.from({ length: GAINS }, (): Gain => ({ text: '', x: 0, y: 0, z: 0, age: ENDED, big: false }));
  let nextGain = 0;
  const proj: [number, number] = [0, 0];
  const ink: [number, number, number, number] = [INK[0], INK[1], INK[2], 1];
  const fill: [number, number, number, number] = [GAIN_COLOR[0], GAIN_COLOR[1], GAIN_COLOR[2], 1];
  const barBg: [number, number, number, number] = [INK[0], INK[1], INK[2], 0.72];
  const barFg: [number, number, number, number] = [CHAIN_COLOR[0], CHAIN_COLOR[1], CHAIN_COLOR[2], 1];

  let eye: EyeView | null | undefined;
  const solidAt = through(() => eye);

  const tableId = round.sim.world.table.id;
  return {
    loose: Object.hasOwn(SHOW_TEXTS.loose, tableId) ? SHOW_TEXTS.loose[tableId] : '',
    final: Object.hasOwn(SHOW_TEXTS.final, tableId) ? SHOW_TEXTS.final[tableId] : SHOW_TEXTS.commonFinal,
    see() {
      let treasureId = '';
      for (const e of round.events) {
        if (e.type === 'treasure') {
          treasureId = e.id;
          continue;
        }
        if (e.type !== 'gain') continue;
        const g = gains[nextGain];
        nextGain = (nextGain + 1) % GAINS;
        const d = byId[e.id]?.def;
        let ax = 0;
        let az = 8;
        if (d?.at) {
          ax = d.at[0];
          az = d.at[1];
        } else if (d?.p || d?.mouth) {
          const [a, b] = (d.p ?? d.mouth)!;
          ax = (a[0] + b[0]) / 2;
          az = (a[1] + b[1]) / 2;
        } else if (d?.path) {
          ax = d.path[0][0];
          az = d.path[0][2];
        }
        const x = Math.max(-3.8, Math.min(3.8, ax));
        g.x = x;
        g.y = d?.mouth ? 0.6 : 0.1;
        g.z = Math.max(5 - Math.sqrt(Math.max(0, 14.44 - x * x)) + 0.4, Math.min(13.5, az - 1));
        g.text = formatGain(e.points);
        g.big = e.id === treasureId;
        if (g.big) treasureId = '';
        g.age = 0;
      }
    },
    update(dt: number) {
      for (let i = 0; i < GAINS; i++) if (gains[i].age < LIFE) gains[i].age += dt;
    },
    /** `from`: the eye of the view in 3D, null before its first frame, and undefined for the flat view. */
    draw(r: Renderer, from?: EyeView | null) {
      eye = from;
      this.flat(r, from === undefined ? flatAt : solidAt);
    },
    flat(r: Renderer, at: PointAt) {
      for (let i = 0; i < GAINS; i++) {
        const g = gains[i];
        if (g.age >= LIFE || !at(g.x, g.y, g.z, proj)) continue;
        const size = g.big ? TREASURE_SIZE : GAIN_SIZE;
        const alpha = Math.min(1, (LIFE - g.age) / FADE);
        const rise = r.reducedMotion ? 0 : RISE * (g.age / LIFE);
        const half = r.measureText(g.text, size, LABEL) / 2;
        const px = Math.max(half + 2, Math.min(VIEW.width - half - 2, proj[0]));
        const py = Math.max(size / 2 + 2, Math.min(VIEW.height - size / 2 - 2, proj[1] - rise));
        ink[3] = alpha * 0.85;
        fill[3] = alpha;
        r.text(g.text, px + 1, py + 1, size, ink, LABEL);
        r.text(g.text, px, py, size, fill, LABEL);
      }
      const inFinal = round.final > 0;
      if ((!inFinal && (round.chain <= 1 || round.window <= 0)) || !at(AXIS, 0.05, 20.0, proj)) return;
      const share = inFinal
        ? Math.max(0, Math.min(1, r.reducedMotion ? Math.ceil((round.final / FILM.final) * 4) / 4 : round.final / FILM.final))
        : Math.max(0, Math.min(1, (r.reducedMotion ? Math.ceil(round.window) : round.window) / FILM.chain));
      const cx = Math.max(BAR_W / 2, Math.min(VIEW.width - BAR_W / 2, proj[0]));
      const cy = Math.max(CHAIN_SIZE / 2, Math.min(VIEW.height - BAR_GAP - BAR_H, proj[1]));
      const label = CHAIN_LABELS[Math.min(10, (round.window > 0 ? round.chain : 1) * (round.double > 0 ? 2 : 1))];
      ink[3] = 0.85;
      r.text(label, cx + 1, cy + 1, CHAIN_SIZE, ink, LABEL);
      r.text(label, cx, cy, CHAIN_SIZE, barFg, LABEL);
      r.rect(cx - BAR_W / 2, cy + BAR_GAP, BAR_W, BAR_H, barBg, BAR_OPT);
      if (share > 0) r.rect(cx - BAR_W / 2, cy + BAR_GAP, BAR_W * share, BAR_H, barFg, BAR_OPT);
    },
  };
}

const glint: [number, number, number, number] = [0, 0, 0, 0];
const halo = (r: Renderer3D, x: number, y: number, z: number, size: number, color: Color, alpha: number, flat?: boolean) => {
  for (let i = 0; i < 3; i++) glint[i] = color[i];
  glint[3] = alpha;
  r.halo(x, y, z, size, glint, flat, size, flat ? 0 : Math.min(size, CLEAR)); // turned to the eye, at its true depth
};

/** Three small lamps ahead of a ball travelling up or back down a ramp. */
export function railLamps(r: Renderer3D, { pts }: Rail, index: number, speed: number) {
  for (let i = 1; i < 4; i++) {
    const at = pts[Math.min(pts.length - 1, index + (speed < 0 ? -3 : 3) * i)];
    if (at) halo(r, at[0], at[1] + 0.12, at[2], 0.8, AMBER, 0.55 / i, true);
  }
}

/** Trail, bubbles and sparks in 3D, created once later.ts has loaded. */
export function createDust(round: Round, wake: Color, bubbles?: boolean) {
  const { sim } = round;
  const { world } = sim;
  const { parts, byId } = world;
  /** The sun is on it: darker than it looks. */
  const [red, green, blue] = dim(wake, 0.42);
  const glint: [number, number, number, number] = [0, 0, 0, 0];

  // Places used again and again.
  const fast = bubbles ? BUBBLES : FAST;
  const trail = Array.from({ length: TRAIL }, () => ({ x: 0, y: 0, z: 0 }));
  let trailed = 0;
  let trailEnd = 0;
  let leadBall: Ball | null = null;
  let time = 0;
  const sparks = Array.from({ length: SPARKS }, (): Spark => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: ENDED, color: GREEN }));
  let nextSpark = 0;
  /** Returns the live ball nearest to the flippers, optionally restricted to balls on the floor. */
  const nearest = (freeOnly: boolean): Ball | null => {
    let best: Ball | null = null;
    let least = Infinity;
    for (let i = 0; i < sim.balls.length; i++) {
      const q = sim.balls[i];
      if (!q.live || (freeOnly && (q.rail || q.hole))) continue;
      const d = (q.x - AXIS) * (q.x - AXIS) + (q.z - PIVOT.z) * (q.z - PIVOT.z);
      if (d < least) {
        least = d;
        best = q;
      }
    }
    return best;
  };
  /** They only decorate: their chances are not those of the round. */
  const burst = (x: number, y: number, z: number, count: number, color: Color, speed = 3) => {
    for (let i = 0; i < count; i++) {
      const s = sparks[nextSpark];
      nextSpark = (nextSpark + 1) % SPARKS;
      const a = nextSpark * 2.4;
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = Math.cos(a) * speed * (0.6 + 0.4 * ((i * 7) % 5) / 4);
      s.vz = Math.sin(a) * speed * (0.6 + 0.4 * ((i * 3) % 5) / 4);
      s.vy = 2.4 + (i % 3);
      s.age = 0;
      s.color = color;
    }
  };
  /** The height of the lowest thing over a place of the floor, or so near that a bubble would touch it. */
  const roofOver = (x: number, z: number) => {
    let low = Infinity;
    for (const { part, pts } of world.rails) if (!part.def.ride) for (const [px, py, pz] of pts) {
      if (py > 0.8 && py < low && Math.hypot(px - x, pz - z) < 0.45 + (part.def.wide ?? 0.9) / 2) low = py;
    }
    // The caps of the bumpers lean over the ball that touches them.
    for (const { def: { kind, at } } of parts) if (kind === 'bumper' && Math.hypot(at![0] - x, at![1] - z) < 0.95) low = Math.min(low, 0.9);
    return low;
  };

  return {
    see(wayTo: ReadonlyMap<string, Part>) {
      for (const { type, id, x, z } of sim.events) {
        const part = byId[id];
        if (!part || type !== 'hit' || (part.kind !== 'bumper' && part.kind !== 'target')) continue;
        burst(x, 0.5, z, 4, wake);
      }
      for (const e of round.events) {
        if (e.type === 'goal') {
          const to = wayTo.get(e.id);
          if (!to) continue;
          const lamp = arrowAt(world, to.id); // on its lamp, for the ball may be hidden
          burst(lamp.x, 0.4, lamp.z, 10, GREEN);
        } else if (e.type === 'treasure') {
          const lamp = arrowAt(world, e.id);
          burst(lamp.x, 0.4, lamp.z, 10, VIOLET);
        } else if (e.type === 'told') {
          burst(0, 1, 6, 24, AMBER, 6);
        }
      }
    },
    update(dt: number) {
      time += dt;
      for (const s of sparks) {
        if (s.age > TIME.spark) continue;
        s.age += dt;
        s.vy -= 12 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
      }
      const first = nearest(true);
      if (first !== leadBall) {
        leadBall = first;
        trailed = 0;
      }
      if (first && first.vx * first.vx + first.vz * first.vz > fast * fast) {
        const at = trail[trailEnd];
        trailEnd = (trailEnd + 1) % TRAIL;
        at.x = first.x;
        at.y = first.r;
        at.z = first.z;
        trailed = Math.min(TRAIL, trailed + 1);
      } else trailed = Math.max(0, trailed - 1);
    },
    solid(
      r: Renderer3D,
      bead?: Mesh,
      drawBall?: (r: Renderer3D, x: number, y: number, z: number, radius: number, mesh?: Mesh) => void,
      glide?: (q: Ball) => { readonly x: number; readonly y: number; readonly z: number },
    ) {
      // Flat halos reuse the existing shadow batch: no extra mesh batch, upload, or translucent pass.
      const wait = round.waitAt;
      if (wait && drawBall) {
        const pulse = r.reducedMotion ? 0.9 : 0.6 + 0.4 * Math.cos((2 * Math.PI * time) / 1.2);
        glint[0] = WAIT_COLOR[0];
        glint[1] = WAIT_COLOR[1];
        glint[2] = WAIT_COLOR[2];
        glint[3] = 0.75 * pulse;
        r.halo(wait[0], wait[1] + 0.08, wait[2], BALL * (r.reducedMotion ? 4.8 : 4.2 + 0.8 * pulse), glint, true);
        drawBall(r, wait[0], wait[1] + BALL, wait[2], BALL, bead);
      }
      if (round.loose && glide) {
        const near = nearest(false);
        glint[0] = GAIN_COLOR[0];
        glint[1] = GAIN_COLOR[1];
        glint[2] = GAIN_COLOR[2];
        for (let i = 0; i < sim.balls.length; i++) {
          const q = sim.balls[i];
          if (!q.live) continue;
          const p = glide(q);
          glint[3] = q === near ? 0.85 : 0.425;
          r.halo(p.x, q.rail ? p.y + 0.06 : 0.06, p.z, q.r * 3.2, glint, true);
        }
      }
      if (r.reducedMotion) return;
      const veil = VEILS[cutOf(r.level)];
      for (let i = 1; i <= trailed; i++) {
        const at = trail[(trailEnd + TRAIL - i) % TRAIL];
        if (bubbles) {
          // They burst under what lies over the ball.
          const roof = roofOver(at.x, at.z) - 0.3;
          for (const s of SIDES) {
            const high = at.y + 0.09 * i * (1.4 + s * 0.4);
            if (high < roof) halo(r, at.x + s * (0.1 + 0.025 * i), high, at.z + 0.1 * s, 0.34 - 0.02 * i, wake, 0.9 - 0.08 * i);
          }
          continue;
        }
        glint[0] = red;
        glint[1] = green;
        glint[2] = blue;
        glint[3] = 0.16 * (1 - i / (TRAIL + 1)) * veil.strong;
        r.push();
        r.translate(at.x, 0.08, at.z);
        r.scale(0.62 - 0.045 * i);
        r.material('matte');
        r.glow(0.6);
        r.mesh(veil.mesh, 0, 0, 0, glint);
        r.pop();
      }
      r.push();
      r.material('matte');
      r.glow(0.6);
      for (const { x, y, z, age, color } of sparks) {
        if (age >= TIME.spark) continue;
        const size = 0.17 * left(age, TIME.spark);
        const high = Math.max(0.08, y);
        r.box(x, high, z, size, size, size, color, 0);
        halo(r, x, high, z, 0.5, color, 0.6 * left(age, TIME.spark));
      }
      r.pop();
    },
  };
}

type Glint = [number, number, number, number];
const PUFF: Glint = [1, 0.98, 0.95, 0];
/** Puffs that rise from a funnel, bend to the left and fade. `share`: how much of them is seen. */
export function smoke(r: Renderer3D, x: number, y: number, z: number, time: number, count: number, size: number, share = 0.55) {
  for (let i = 0; i < count; i++) {
    const t = (time * 0.55 + i / count) % 1;
    PUFF[3] = share * Math.sin(Math.PI * Math.min(1, t * 1.4 + 0.12));
    r.halo(x - t * 0.9 * size, y + t * 1.5 * size, z - 0.2 * t, (0.45 + 1.5 * t) * size, PUFF);
  }
}

const FLAKE: Glint = [1, 1, 1, 0];
/** Falls over the table and what is behind it. */
export function snow(r: Renderer3D, cold: number, time: number) {
  FLAKE[3] = 0.85 * cold;
  if (cold > 0) for (let i = 0; i < 46; i++) {
    const fall = (i * 0.618 + time * (0.13 + 0.02 * (i % 4))) % 1;
    r.halo(((i * 37) % 53) / 2.9 - 9 + 0.3 * Math.sin(time + i), 7 - 7 * fall, ((i * 23) % 47) / 4.6 - 5, 0.13 + 0.05 * (i % 3), FLAKE);
  }
}

const STAR: Glint = [0.9, 0.95, 1, 0];
/** Far behind the table, as many as the night lets see: from 0 to 1. */
export function stars(r: Renderer3D, night: number, time: number) {
  if (night > 0) for (let i = 0; i < 34; i++) {
    STAR[3] = night * (0.5 + 0.35 * Math.sin(time * 1.3 + i * 2.7));
    r.halo(((i * 47) % 61) / 1.6 - 19, 3.4 + ((i * 29) % 37) / 6, -13, 0.2 + 0.13 * (i % 3), STAR);
  }
}

const GATE: [number, number, number, number] = [0.66, 0.56, 0.04, 0];
/** The amber veil in front of the treasure cave. */
export function caveVeil(r: Renderer3D, x: number, z: number, glow: number) {
  const veil = VEILS[cutOf(r.level)];
  GATE[3] = 0.2 * glow * veil.strong;
  r.push();
  r.translate(x, 0.5, z + 0.24);
  r.rotateX(1.35);
  r.scale(0.64, 1, 0.98);
  r.material('matte');
  r.glow(0.8);
  r.mesh(veil.mesh, 0, 0, 0, GATE);
  r.pop();
}
