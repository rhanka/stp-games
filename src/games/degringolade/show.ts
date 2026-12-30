/** What moves: the machines on their springs, sparks, flames, wind. It reads the race and never writes in it. All is kept from one frame to the next. */
import { markRoad } from '../../cities/mark';
import { bake } from '../../gl3d/bake';
import { approach } from '../../gl3d/camera';
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { ARCHITECTURES, drawRaceMachine, type Action, type Flame, type Motion } from './kartMachines';
import { CHAINS, drawMachine, drawMachineAlive, drawWheel, LOOKS, PIPE, PIPES, WHEELS } from './karts3d';
import { clamp, createDice, type Dice, roll } from './maths';
import { type Kart, type KartId, LEVELS, type Race, type RaceEvent, stageOf } from './state';
import { hex, paint, Solid } from './solid';
import { armOf, FOAM, LANES } from './things';
import type { Part } from './world';
import { isWater, type Place, placeAt, read, slopeAt, type Track, wrap } from './track';

/** A little larger than in the rules: a machine must be seen. */
export const SIZE = 1.14;
const ACCENT = hex(0xff4f45);
/** Of the three stages of a slide: ice, acid, magenta. Each one also throws more, and further. */
export const STAGES: readonly Color[] = [hex(0x9fb4e8), hex(0xbfe9ff), hex(0xb8ff2e), hex(0xff3df0)];
const FLAMES: Readonly<Record<Kart['boosted'], Color>> = {
  one: STAGES[1], two: STAGES[2], three: STAGES[3], start: hex(0xffffff), pad: ACCENT, trick: hex(0xffe14a), draft: hex(0x9fc3ff), can: hex(0xffe14a),
};
const WHITE = hex(0xffffff);
const DUST = hex(0x6b6fa8);


interface Pose {
  spin: number;
  steer: number;
  lean: number;
  leaning: number;
  dive: number;
  diving: number;
  /** Radians of the nose away from the way it goes. */
  nose: number;
  /** Radians turned after a hit. */
  whirl: number;
  flame: number;
  /** Sideways swing of what floats behind the pilot, and the turn of the head. */
  sway: number;
  swaying: number;
  look: number;
  /** The motion of the machine's own part, and how long it has been on. */
  action: Action;
  age: number;
  /** Seconds left of the landing pose after a jump. */
  landed: number;
  readonly bounce: Float64Array;
  readonly bouncing: Float64Array;
}
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; full: number; size: number; color: Color; /** Above 0: a spark; 0: dust; under 0: paper. */ long: number }

export const MOST = 220;

export interface Show {
  readonly poses: readonly Pose[];
  readonly sparks: Spark[];
  next: number;
  clock: number;
  /** Only for the picture: the seed of the race has nothing to do with it. */
  readonly dice: Dice;
  /** Changes whenever the shadows must be drawn again. */
  shadows: number;
  readonly part: Part;
}

export const createShow = (race: Race, part: Part): Show => ({
  part,
  poses: race.karts.map(() => ({ spin: 0, steer: 0, lean: 0, leaning: 0, dive: 0, diving: 0, nose: 0, whirl: 0, flame: 0, sway: 0, swaying: 0, look: 0, action: 'rest' as Action, age: 0, landed: 0, bounce: new Float64Array(8), bouncing: new Float64Array(8) })),
  sparks: Array.from({ length: MOST }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, full: 1, size: 0.1, color: WHITE, long: 1 })), next: 0, clock: 0, shadows: 0, dice: createDice(1),
});

export const place: Place = { x: 0, y: 0, z: 0, wayX: 0, wayZ: -1 };

/** From a place of the machine (right, up, back), with a speed in the same frame. */
function spark(show: Show, track: Track, kart: Kart, nose: number, right: number, up: number, back: number, vr: number, vu: number, vb: number, life: number, size: number, color: Color, long: number): void {
  placeAt(place, track, kart.s, kart.d, kart.y);
  const [cos, sin] = [Math.cos(nose), Math.sin(nose)];
  // Forward of the machine: the way of the road, turned by the nose. Its right is (-fz, fx).
  const [fx, fz] = [place.wayX * cos - place.wayZ * sin, place.wayZ * cos + place.wayX * sin];
  const one = show.sparks[show.next];
  show.next = (show.next + 1) % MOST;
  one.x = place.x - fz * right * SIZE - fx * back * SIZE;
  one.y = place.y + up * SIZE;
  one.z = place.z + fx * right * SIZE - fz * back * SIZE;
  one.vx = place.wayX * kart.vs - fz * vr - fx * vb;
  one.vy = vu;
  one.vz = place.wayZ * kart.vs + fx * vr - fz * vb;
  one.life = one.full = life;
  one.size = size;
  one.color = color;
  one.long = long;
}

export function stepShow(show: Show, race: Race, track: Track, pulls: number, seat: number, dt: number): void {
  show.clock += dt;
  show.shadows++;
  const chance = () => roll(show.dice);
  const { karts } = race;
  for (let i = 0; i < karts.length; i++) {
    const [kart, pose] = [karts[i], show.poses[i]];
    const speed = kart.vs;
    pose.spin = (pose.spin + (speed / 0.38) * dt * (kart.boost > 0 ? 1.3 : 1)) % (Math.PI * 2);
    const bend = kart.curve - read(track.bend, kart.s);
    const steer = i === seat ? pulls / 100 : clamp(bend * 30, -1, 1);
    pose.steer = approach(pose.steer, kart.slide !== 0 ? -kart.slide * (0.5 - 0.3 * kart.deep) : steer * 0.42, 14, dt);
    const nose = kart.slide !== 0 ? kart.slide * (0.46 + 0.32 * kart.deep) : clamp(bend * 2.2, -0.12, 0.12);
    pose.nose = approach(pose.nose, nose, kart.slide !== 0 ? 11 : 7, dt);
    pose.whirl = kart.stun > 0 ? pose.whirl + dt * (Math.PI * 2 / 0.62) : 0;
    pose.flame = approach(pose.flame, kart.boost > 0 ? 1 : 0, kart.boost > 0 ? 24 : 9, dt);
    // The body on its springs: out of the bend, up in a boost.
    const lean = clamp(kart.curve * speed * 0.055, -0.16, 0.16);
    pose.leaning += ((lean - pose.lean) * 190 - pose.leaning * 13) * dt;
    pose.lean += pose.leaning * dt;
    const dive = kart.boost > 0 ? 0.07 : kart.wall > 0 ? -0.06 : 0;
    pose.diving += ((dive - pose.dive) * 170 - pose.diving * 11) * dt;
    pose.dive += pose.diving * dt;
    const pushed = clamp(kart.curve * speed * 0.42 + pose.nose * 0.5, -1.1, 1.1);
    pose.swaying += ((-pushed - pose.sway) * 60 - pose.swaying * 7) * dt;
    pose.sway += pose.swaying * dt;
    // The head goes first: it looks into the bend.
    pose.look = approach(pose.look, clamp(-pose.nose * 0.9 + kart.curve * 14, -0.75, 0.75), 9, dt);
    // The motion of the machine's own part: what the race is doing with it, and since when.
    const stage = kart.slide !== 0 ? stageOf(kart.charge) : 0;
    let action: Action;
    if (kart.stun > 0 || kart.wet > 0) action = 'hit';
    else if (kart.air) action = 'jump';
    else if (pose.action === 'jump' || pose.landed > 0) action = 'landing';
    else if (kart.boost > 0) action = 'boost';
    else if (kart.slide !== 0) action = stage >= 3 ? 'slide 3' : stage === 2 ? 'slide 2' : 'slide 1';
    else if (kart.vs > 2) action = 'speed';
    else action = 'rest';
    if (action === 'landing' && pose.action !== 'landing') pose.landed = 0.6;
    if (pose.landed > 0) pose.landed = Math.max(0, pose.landed - dt);
    if (action !== pose.action) {
      pose.action = action;
      pose.age = 0;
    } else pose.age += dt;
    const rough = Math.abs(kart.d) > read(track.half, kart.s) ? 3.4 : 0.9;
    const wheels = ARCHITECTURES[kart.kart].wheels;
    for (let wheel = 0; wheel < wheels.length; wheel++) {
      if (!kart.air) pose.bouncing[wheel] += (chance() - 0.5) * rough * Math.min(1, speed / 25) * 0.55;
      const rest = kart.air && kart.kart === 'bulldog' && wheels[wheel].z > 0 ? -0.08 : 0;
      pose.bouncing[wheel] += ((rest - pose.bounce[wheel]) * 700 - pose.bouncing[wheel] * 26) * dt;
      pose.bounce[wheel] = clamp(pose.bounce[wheel] + pose.bouncing[wheel] * dt, -0.14, 0.14);
    }
    // From a high bridge, the spray waits for the water.
    const deep = track.fork?.deep;
    if (deep && kart.wet > 0 && Math.abs(LEVELS[race.level].wet - kart.wet - deep / 13 - 0.05) < 0.06) {
      for (let n = 0; n < 6; n++) spark(show, track, kart, pose.nose, (chance() - 0.5) * 2.4, 0.4, 0.4, (chance() - 0.5) * 12, 4 + chance() * 8, (chance() - 0.5) * 12, 0.45 + 0.35 * chance(), 0.2, SPRAY, 1.6);
    }
    const dust = show.part.trail?.(track, kart.s, kart.d);
    // Sand or spray behind the wheels, more of it at full speed.
    if (dust && !kart.air && chance() < (speed / 60) * (i === seat ? 0.75 : 0.4)) {
      spark(show, track, kart, pose.nose, chance() < 0.5 ? -0.8 : 0.8, 0.15, 1.1, (chance() - 0.5) * 4, 1 + chance() * 2, speed * 0.75, 0.3 + chance() * 0.25, 0.2 + chance() * 0.25, dust, 0);
    }
    if (kart.slide !== 0 && !kart.air) {
      const stage = kart.charge < 0.55 ? 0 : kart.charge < 1.35 ? 1 : kart.charge < 2.35 ? 2 : 3;
      const count = stage === 0 ? (chance() < 0.4 ? 1 : 0) : i === seat ? stage + 1 : 1;
      for (let n = 0; n < count; n++) {
        const outer = chance() < 0.72 ? -kart.slide : kart.slide;
        spark(show, track, kart, pose.nose, outer * 0.85, 0.08, 1.05, -kart.slide * (2 + 5 * chance()), 1 + chance() * (1.8 + stage), 7 + 9 * chance(), 0.2 + 0.16 * stage * chance(), 0.035 + 0.012 * stage, STAGES[stage], 1 + stage * 0.6);
      }
      if (chance() < 0.35) spark(show, track, kart, pose.nose, kart.slide * 0.8, 0.15, 1, (chance() - 0.5) * 2, 0.8, 9, 0.45, 0.5, dust ?? DUST, 0);
    }
  }
  fall(show, dt);
}

const SPRAY = hex(0xe8fbff);
export function fall(show: Show, dt: number): void {
  for (const one of show.sparks) {
    if (one.life <= 0) continue;
    one.life -= dt;
    one.vy -= (one.long > 0 ? 12 : one.long < 0 ? 1.4 : -1) * dt;
    one.x += one.vx * dt;
    one.y += one.vy * dt;
    one.z += one.vz * dt;
  }
}

export function tellShow(show: Show, race: Race, track: Track, events: readonly RaceEvent[]): void {
  const chance = () => roll(show.dice);
  for (const { type, kart: seat, amount = 0, what } of events) {
    if (seat < 0) continue;
    const [kart, pose] = [race.karts[seat], show.poses[seat]];
    const burst = (count: number, color: Color, force: number, size: number) => {
      for (let i = 0; i < count; i++) spark(show, track, kart, pose.nose, (chance() - 0.5) * 1.6, 0.2, 0.8, (chance() - 0.5) * force * 2, 1 + chance() * force, 4 + chance() * force, 0.25 + 0.25 * chance(), size, color, 1.6);
    };
    if (type === 'boost') {
      burst(12, FLAMES[what as Kart['boosted']], 5, 0.08);
      pose.diving += 1.1;
    } else if (type === 'slide') {
      pose.leaning -= kart.slide * 2.4;
      for (let i = 0; i < ARCHITECTURES[kart.kart].wheels.length; i++) pose.bouncing[i] += 1.4;
    } else if (type === 'land') {
      for (let i = 0; i < ARCHITECTURES[kart.kart].wheels.length; i++) pose.bouncing[i] += 0.28 * Math.min(12, amount || 9);
      pose.diving -= 0.9;
      burst(8, show.part.trail?.(track, kart.s, kart.d) ?? DUST, 4, 0.1);
    } else if (type === 'splash') burst(track.fork?.deep ? 6 : 40, SPRAY, 9, 0.16);
    else if (type === 'wall' || type === 'bump') burst(8, hex(0xffd9a0), 4, 0.06);
    else if (type === 'power') burst(30, hex(LOOKS[kart.pilot].tail), 8, 0.12);
    else if (type === 'struck') burst(14, hex(LOOKS[what as Kart['pilot']].tail), 5, 0.1);
    else if (type === 'hit') burst(14, WHITE, 5, 0.09);
    else if (type === 'nut') burst(3, hex(0xffe9b0), 3, 0.06);
  }
}

export function drawSparks(r3: Renderer3D, { sparks }: Show): void {
  for (const { x, y, z, vx, vy, vz, life, full, size, color, long } of sparks) {
    if (life <= 0) continue;
    const share = life / full;
    if (long === 0) {
      r3.halo(x, y, z, size * (3 - 2 * share), [color[0], color[1], color[2], 0.22 * share]);
      continue;
    }
    r3.push();
    r3.translate(x, y, z);
    if (long < 0) {
      r3.rotateY(life * 7 + x);
      r3.rotateX(life * 9 + z);
      r3.glow(0.5);
      r3.box(0, 0, 0, size, 0.01, size * 1.6, color, 0);
      r3.pop();
      continue;
    }
    r3.rotateY(Math.atan2(-vx, -vz));
    r3.rotateX(Math.atan2(vy, Math.hypot(vx, vz)));
    r3.material('matte');
    r3.glow(1.8);
    r3.box(0, 0, 0, size * share, size * share, (0.16 + 0.12 * long) * (0.4 + 0.6 * share), color, 0);
    r3.pop();
  }
}

function drawFlames(r3: Renderer3D, kart: Kart, pose: Pose, clock: number, calm: boolean, flames: readonly Flame[]): void {
  if (pose.flame < 0.05) return;
  const color = FLAMES[kart.boosted];
  const beat = calm ? 1 : 0.92 + 0.12 * Math.sin(clock * 15); // under three beats a second, for eyes that flashes hurt
  const long = (0.45 + (kart.power - 1) * 1.6) * pose.flame * beat;
  for (const { x, y, z, tilt } of flames) {
    r3.push();
    r3.translate(x, y, z);
    r3.rotateX(tilt);
    r3.glow(2);
    r3.cone(0, long / 2, 0, 0.13 * pose.flame, long, color);
    r3.cone(0, long * 0.36, 0, 0.09 * pose.flame, long * 0.7, WHITE);
    r3.pop();
    r3.halo(x, y, z + 0.35, 2.6 * pose.flame, [color[0], color[1], color[2], 0.55]);
  }
}

/** Rises, turns and leans as the road does. The space that follows is that of the machine. */
export function stand(r3: Renderer3D, track: Track, s: number, d: number, y: number): void {
  placeAt(place, track, s, d, y);
  r3.translate(place.x, place.y, place.z);
  r3.rotateY(Math.atan2(-place.wayX, -place.wayZ));
}

/** Links that follow each other, each one a little later than the one before. `anchor` is where the machine holds them. */
function drawChain(r3: Renderer3D, kart: Kart, pose: Pose, clock: number, calm: boolean, anchor: { y?: number; z?: number }): void {
  const { count, wide, tall, long, colors, y, z, drop } = CHAINS[kart.pilot];
  const wind = clamp(kart.vs / 40, 0, 1.2);
  r3.push();
  r3.translate(0, anchor.y ?? y, anchor.z ?? z);
  r3.material('cloth');
  r3.rotateX(drop * (1.6 - wind) + (drop < 0 ? 0 : 0.25 * (1 - Math.min(1, wind))));
  for (let i = 0; i < count; i++) {
    const wave = calm ? 0 : Math.sin(clock * 15 - i * 1.1) * 0.1 * wind;
    r3.rotateY((pose.sway * 1.5) / count + wave * 0.7);
    r3.rotateX(wave + (drop / count) * (1.2 - wind));
    const share = 1 - (i / count) * 0.35;
    r3.box(0, 0, long / 2, wide * share, tall * share, long * 1.08, colors[i % colors.length], 0);
    r3.translate(0, 0, long);
  }
  r3.pop();
}

/** The machines whose own architecture the race already draws; the others still wear the old shared body. */
const RACE_MACHINES = new Set<KartId>(['frelon', 'bulldog', 'lame', 'comete']);

/** The motion of a machine's own part, from what the race is doing with it. */
function motionOf(kart: Kart, pose: Pose, clock: number, calm: boolean, top: number): Motion {
  const stage = kart.slide !== 0 ? stageOf(kart.charge) : 0;
  const speed = clamp(kart.vs / top, 0, 1.5);
  const t = Math.max(0, Math.min(1, pose.age / 0.17));
  const steer = kart.slide !== 0 ? kart.slide * (0.32 + stage * 0.2) * (t * t * (3 - 2 * t)) : 0;
  return { action: pose.action, age: calm ? 0.35 : pose.age, clock, stage, steer, speed, calm };
}

/** The old shared body, kept while the four machines come into the race one by one. */
function drawOldKart(r3: Renderer3D, kart: Kart, pose: Pose, clock: number, calm: boolean, alive: boolean, light: boolean): void {
  WHEELS.forEach(({ x, z, r, wide }, wheel) => {
    r3.push();
    r3.translate(x, r + (calm ? 0 : pose.bounce[wheel]), z);
    if (z < 0) r3.rotateY(-pose.steer);
    r3.rotateX(-pose.spin);
    r3.scale(wide, r, r);
    drawWheel(r3, light);
    r3.pop();
  });
  r3.push();
  if (!calm) {
    r3.translate(0, -0.5 * (pose.bounce[2] + pose.bounce[3]), 0);
    r3.rotateZ(pose.lean);
    r3.rotateX(pose.dive);
  }
  if (alive) {
    drawMachineAlive(r3, kart.kart, kart.pilot, pose.look, calm ? 0 : pose.look * 0.3);
    drawChain(r3, kart, pose, clock, calm, {});
  } else drawMachine(r3, kart.kart, kart.pilot);
  drawFlames(r3, kart, pose, clock, calm, PIPES.map((x) => ({ x, y: PIPE.y, z: PIPE.z, tilt: Math.PI / 2 })));
  r3.pop();
}

/** A machine with who drives it, in its own space: on its springs, its wheels turned. */
export function drawKart(r3: Renderer3D, kart: Kart, pose: Pose, clock: number, calm: boolean, alive: boolean, top: number, light = false): void {
  if (!RACE_MACHINES.has(kart.kart)) {
    drawOldKart(r3, kart, pose, clock, calm, alive, light);
    return;
  }
  const machine = ARCHITECTURES[kart.kart];
  const m = motionOf(kart, pose, clock, calm, top);
  let rearBounce = 0;
  let rearWheels = 0;
  machine.wheels.forEach(({ z }, i) => {
    if (z > 0) {
      rearBounce += pose.bounce[i];
      rearWheels++;
    }
  });
  drawRaceMachine(r3, kart.kart, kart.pilot, m, { spin: pose.spin, steer: -pose.steer, bounce: (wheel) => pose.bounce[wheel] }, light,
    { lean: pose.lean, dive: pose.dive, drop: -rearBounce / rearWheels }, (r) => {
      if (machine.chain) drawChain(r, kart, pose, clock, calm, machine.chain);
      drawFlames(r, kart, pose, clock, calm, machine.flames);
    });
}

const MODELS = {
  /** Open, black and coral, with its stick: held at arm's length, it takes the next blow. */
  parapluie(solid: Solid): void {
    const [cloths, stick] = [[paint(0x181a24, 'cloth'), paint(0xe23a30, 'cloth', 0.3)], paint(0xd8def0, 'steel')];
    const at = (i: number, r: number, y: number): [number, number, number] => [Math.cos((i / 8) * Math.PI * 2) * r, y, Math.sin((i / 8) * Math.PI * 2) * r];
    for (let i = 0; i < 8; i++) {
      solid.fa(cloths[i % 2], [0, -1, 0], at(i, 0.4, 0.2), at(i + 1, 0.4, 0.2), [0, 0.3, 0]);
      solid.fa(cloths[i % 2], [0, -1, 0], at(i, 0.4, 0.2), at(i + 1, 0.4, 0.2), at(i + 1, 0.78, -0.1), at(i, 0.78, -0.1));
      solid.fa(cloths[i % 2], [0, 2, 0], at(i, 0.4, 0.18), at(i + 1, 0.4, 0.18), at(i + 1, 0.78, -0.11), at(i, 0.78, -0.11));
    }
    solid.bx(stick, [-0.02, -0.75, -0.02], [0.02, 0.42, 0.02]);
    solid.bx(stick, [-0.02, -0.78, -0.02], [0.02, -0.73, 0.14]);
  },
  box(solid: Solid): void {
    const [shell, edge] = [paint(0x2a1030, 'glass'), paint(0xff4f45, 'matte', 1.6)];
    solid.lo(shell, [-0.62, 0.62].map((z) => [[-0.62, -0.62, z], [0.62, -0.62, z], [0.62, 0.62, z], [-0.62, 0.62, z]]));
    const R = 0.68;
    const r = 0.055;
    for (const a of [-R, R]) for (const b of [-R, R]) {
      solid.bx(edge, [a - r, b - r, -R - r], [a + r, b + r, R + r]);
      solid.bx(edge, [a - r, -R, b - r], [a + r, R, b + r]);
      solid.bx(edge, [-R, a - r, b - r], [R, a + r, b + r]);
    }
  },
  nut(solid: Solid): void {
    const metal = paint(0xffd36a, 'brass', 0.35);
    const six = (r: number, z: number): [number, number, number][] => Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * Math.PI * 2) * r, Math.sin((i / 6) * Math.PI * 2) * r, z]);
    const [a, b, c, d] = [six(0.42, -0.12), six(0.42, 0.12), six(0.21, -0.12), six(0.21, 0.12)];
    solid.lo(metal, [a, b], false);
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      solid.fa(metal, [0, 0, 1], a[i], a[j], c[j], c[i]);
      solid.fa(metal, [0, 0, -1], b[i], b[j], d[j], d[i]);
      solid.fa(metal, c[i].map((v) => v * 3) as unknown as [number, number, number], c[i], c[j], d[j], d[i]);
    }
  },
  matelas(solid: Solid): void {
    solid.lo(paint(0xe6e9f5, 'cloth'), [-0.95, 0.95].map((z) => [[-1.45, 0.02, z], [1.45, 0.02, z], [1.5, 0.3, z], [-1.5, 0.3, z]]));
    for (const x of [-0.9, -0.3, 0.3, 0.9]) solid.bx(paint(0xff4f45, 'cloth', 0.3), [x - 0.1, 0.29, -0.96], [x + 0.1, 0.32, 0.96]);
  },
  mousse(solid: Solid): void {
    const foam = paint(0xdff2ff, 'satin', 0.4);
    for (let i = 0; i < 30; i++) {
      const [x, z, r] = [(((i * 11) % 30) / 30 - 0.5) * 2 * FOAM.half, (i / 30 - 0.5) * 2 * FOAM.long, 0.28 + ((i * 13) % 7) / 14];
      const disc = (y: number, r: number): [number, number, number][] => Array.from({ length: 7 }, (_, j) => [x + Math.cos((j / 7) * Math.PI * 2) * r, y, z + Math.sin((j / 7) * Math.PI * 2) * r]);
      solid.lo(foam, [disc(0.01, r * 1.2), disc(0.2, r * 0.8)]);
    }
  },
  gant(solid: Solid): void {
    const [red, steel] = [paint(0xff4f45, 'enamel', 0.25), paint(0xb9c0d4, 'steel')];
    const at = (z: number, r: number): [number, number, number][] => Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2) * r, Math.sin((i / 8) * Math.PI * 2) * r, z]);
    solid.lo(red, [at(-0.75, 0.22), at(-0.6, 0.46), at(-0.15, 0.5), at(0.05, 0.3)]);
    solid.lo(steel, [at(0.05, 0.31), at(0.2, 0.31)]);
  },
  piano(solid: Solid): void {
    const [black, white] = [paint(0x0b0c12, 'enamel'), paint(0xf2f4ff, 'matte', 0.3)];
    const top: [number, number][] = [[-1.05, 1.1], [1.05, 1.1], [1.05, -0.5], [0.5, -1], [0.1, -1.6], [-0.6, -1.8], [-1.05, -1.4]];
    const at = (y: number): [number, number, number][] => top.map(([x, z]) => [x, y, z]);
    solid.lo(black, [at(0.42), at(0.78)]);
    solid.lo(black, [[[-1.05, 0.85, -1.4], [-1.05, 0.85, 1], [-1.05, 0.79, 1], [-1.05, 0.79, -1.4]], [[0.1, 1.9, -1.3], [0.35, 1.9, 0.8], [0.35, 1.84, 0.8], [0.1, 1.84, -1.3]]]);
    solid.bx(white, [-0.95, 0.6, 1.08], [0.95, 0.66, 1.4]);
    for (let i = 0; i < 9; i++) solid.bx(black, [-0.86 + i * 0.2, 0.66, 1.1], [-0.76 + i * 0.2, 0.69, 1.26]);
  },
} as const;
const model = (r3: Renderer3D, name: keyof typeof MODELS): void => r3.still(name, bake, (into) => {
  const solid = new Solid();
  MODELS[name](solid);
  solid.dr(into);
}, 0);

export const NIGHT = [0, 0, 0.02] as const;

/** Everything that moves, seen from the kart at `seat`. */
export function drawShow(r3: Renderer3D, show: Show, race: Race, track: Track, seat: number, eye: { readonly x: number; readonly z: number }): void {
  const calm = r3.reducedMotion;
  const full = r3.level === 'high';
  const { karts, bodies, foams, boxes, nuts, time } = race;
  const mine = karts[seat];
  const { clock } = show;
  for (let i = 0; i < karts.length; i++) {
    const [kart, pose] = [karts[i], show.poses[i]];
    const gap = wrap(track, kart.s - mine.s + 60);
    if (gap > 420) continue;
    // One that would fill the lens is not drawn: the road ahead matters more.
    placeAt(place, track, kart.s, kart.d);
    if (i !== seat && Math.hypot(place.x - eye.x, place.z - eye.z) < (kart.s < mine.s - 1.6 ? 6.4 : 3.4)) continue;
    r3.push();
    stand(r3, track, kart.s, kart.d, 0);
    const slope = Math.atan(slopeAt(track, kart.s, kart.d));
    r3.rotateX(slope);
    if (i === seat && !kart.air) {
      // Our own: a light under it, that goes past its sides, so that the eye finds it at once in the pack.
      const [red, green, blue] = hex(LOOKS[kart.pilot].tail);
      if (kart.wet <= 0) r3.halo(0, 0.06, 0.2, 5.4, [red, green, blue, 0.34], true);
    }
    if (kart.wet <= 0 && !isWater(track, kart.s, kart.d)) markRoad(r3, 2.6, 3.7, NIGHT, kart.air ? 0.35 : 0.65);
    r3.translate(0, kart.y, 0);
    r3.rotateY(-pose.nose - Math.atan2(kart.vd, Math.max(8, kart.vs)) - (calm ? 0 : pose.whirl));
    r3.scale(SIZE);
    if (kart.air && !calm) {
      const turn = kart.trick * kart.turned * Math.PI * 2;
      r3.translate(0, 0.6, 0);
      if (kart.trick !== 0 && kart.turned < 1) r3.rotateZ(-turn);
      r3.rotateX(clamp(kart.vy * 0.02, -0.22, 0.16));
      r3.translate(0, -0.6, 0);
    }
    if (kart.ride > 0) {
      r3.push();
      r3.scale(1.1);
      model(r3, 'piano');
      r3.pop();
      r3.translate(0, 0.8, 0);
    }
    drawKart(r3, kart, pose, clock, calm, i === seat, LEVELS[race.level].top, r3.level === 'low' || r3.level === 'plain' || (i !== seat && (!full || gap > 78 || gap < 42)));
    const tail = hex(LOOKS[kart.pilot].tail);
    if (kart.special > 0) r3.halo(0, 0.8, 0, 5 + (calm ? 0 : 0.5 * Math.sin(clock * 12)), [tail[0], tail[1], tail[2], 0.6]);
    r3.halo(0, 1, 1.45, 1.9, [tail[0], tail[1], tail[2], 0.2]);
    if (kart.arm > 0) {
      const out = armOf(kart);
      r3.push();
      r3.translate(0, 0.62, -1.4 - out / SIZE);
      model(r3, 'gant');
      r3.pop();
      for (let n = 0; n < 8; n++) {
        r3.push();
        r3.translate(0, 0.62, -1.4 - (out / SIZE) * ((n + 0.5) / 8));
        r3.rotateY(n % 2 ? 0.9 : -0.9);
        r3.material('steel');
        r3.box(0, 0, 0, 0.07, 0.1, out / 7, hex(0xb9c0d4), 0);
        r3.pop();
      }
    }
    if (kart.shield > 0) {
      r3.push();
      r3.translate(-0.62, 1.62, 0.3);
      r3.rotateZ(0.3);
      r3.rotateX(0.5);
      model(r3, 'parapluie');
      r3.pop();
    }
    r3.pop();
  }
  const near = (s: number) => wrap(track, s - mine.s + 12) < 190;
  track.boxes.forEach((s, row) => {
    if (!near(s)) return;
    LANES.forEach((lane, i) => {
      if (boxes[row * LANES.length + i] > time) return;
      r3.push();
      stand(r3, track, s, lane * read(track.half, s), 1.05 + (calm ? 0 : 0.12 * Math.sin(clock * 3 + i)));
      r3.halo(0, 0, 0, 3.2, [ACCENT[0], ACCENT[1], ACCENT[2], 0.34]);
      r3.rotateY(calm ? 0.6 : clock * 1.6 + i);
      r3.rotateX(0.62);
      r3.rotateZ(0.78);
      model(r3, 'box');
      r3.pop();
    });
  });
  for (let i = 0; i < nuts.length; i++) {
    const { s, d } = track.nuts[i];
    if (nuts[i] > time || !near(s)) continue;
    r3.push();
    stand(r3, track, s, d, 0.7);
    r3.rotateY(calm ? 0.5 : clock * 3 + i);
    r3.scale(1.15);
    model(r3, 'nut');
    r3.pop();
  }
  for (const body of bodies) {
    if (!near(body.s)) continue;
    r3.push();
    stand(r3, track, body.s, body.d, body.y);
    markRoad(r3, 2.2, 2.2, NIGHT, 0.55);
    if (body.kind === 'pneu') {
      r3.translate(0, 0.75, 0);
      r3.rotateX(-body.s / 0.75);
      r3.scale(0.5, 0.75, 0.75);
      drawWheel(r3);
    } else {
      const { rolls } = show.part;
      if (body.kind === 'danger' && rolls) {
        r3.translate(0, rolls, 0);
        r3.rotateX(-body.s / rolls);
        r3.translate(0, -rolls, 0);
      } else if (body.kind === 'danger' && !calm) r3.rotateZ(Math.sin(clock * 6) * 0.07);
      if (body.kind === 'danger') r3.still('danger', bake, (into) => {
        const solid = new Solid();
        show.part.danger(solid);
        solid.dr(into);
      }, 0);
      else model(r3, body.kind);
    }
    r3.pop();
  }
  for (const foam of foams) {
    if (!near(foam.s)) continue;
    r3.push();
    stand(r3, track, foam.s, foam.d, 0);
    r3.rotateX(Math.atan(read(track.slope, foam.s)));
    model(r3, 'mousse');
    r3.pop();
  }
  if (calm) return;
  drawSparks(r3, show);
  wind(r3, track, mine, clock);
}

/** Lines of air, only when one goes faster than usual: low and short, along both edges of the road, none on the sky. */
function wind(r3: Renderer3D, track: Track, kart: Kart, clock: number): void {
  const force = kart.boost > 0 ? clamp(kart.boost * 3, 0, 1) : 0;
  if (force === 0) return;
  r3.push();
  stand(r3, track, kart.s, kart.d * 0.8, kart.y);
  r3.rotateX(Math.atan(read(track.slope, kart.s)));
  r3.material('matte');
  r3.glow(1);
  for (let i = 0; i < 18; i++) {
    const [side, far, long] = [i % 2 ? 1 : -1, 3.4 + ((i * 7) % 5) * 0.8, 1.6 + (i % 3) * 0.7];
    const z = 4 - ((((i * 13.7 - clock * (70 + (i % 5) * 9)) % 40) + 40) % 40);
    r3.box(side * far, 0.35 + ((i * 5) % 4) * 0.35, z, 0.05, 0.05, long, [1, 1, 1, 0.7 * force], 0);
  }
  r3.pop();
}
