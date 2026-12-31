/** The end of a race: the three first ones and their paper, the place and the time. It comes a minute after the start at least, so it is in later.ts. */
import { markRoad } from '../../cities/mark';
import type { Renderer } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import type { Area, Renderer3D } from '../../gl3d/types';
import { say, WHITE } from './hud';
import { roll } from './maths';
import { drawSparks } from './machineEffects';
import { drawKart, fall, MOST, NIGHT, place, type Show, SIZE, stand } from './show';
import { hex, paint, Solid } from './solid';
import { LEVELS, type Race } from './state';
import { KART_MODELS } from './ways';
import { placeAt, type Track } from './track';

/** Of the podium: place across and height. */
const STEPS = [[0, 1.5], [-3.5, 0.95], [3.5, 0.55]] as const;
const PAPER = [0x37e0ff, 0xff4f45, 0xffe14a, 0xb8ff2e, 0xf4f4ff].map((code) => hex(code));

function buildSteps(solid: Solid): void {
  const [block, light] = [paint(0x232a45, 'enamel'), paint(0xff4f45, 'matte', 1.5)];
  STEPS.forEach(([x, high]) => {
    solid.bx(block, [x - 1.7, 0, -1.9], [x + 1.7, high, 1.9]);
    solid.bx(light, [x - 1.7, high - 0.14, -1.94], [x + 1.7, high - 0.04, -1.9]);
  });
}

/** The three first ones, where the race began, facing who looks. `order` is the seat of each, from the first. */
export function drawPodium(r3: Renderer3D, show: Show, race: Race, track: Track, s: number, order: readonly number[], seat: number): void {
  r3.push();
  stand(r3, track, s, 0, 0);
  markRoad(r3, 11, 5, NIGHT, 0.6);
  r3.still('podium', bake, (into) => {
    const solid = new Solid();
    buildSteps(solid);
    solid.dr(into);
  }, 0);
  const meshes = show.meshes ??= KART_MODELS.peek()?.race(race.karts, seat);
  const beside = order.includes(seat) ? order : [...order, seat];
  beside.forEach((seat, i) => {
    // Who is not among the three is there too, on the road before them, on the side that is far from the eye.
    const [x, y] = STEPS[i] ?? [-1.7, 0];
    r3.push();
    r3.translate(x, y, i < 3 ? 0 : -4);
    if (i === 3) r3.rotateY(-0.3);
    r3.scale(SIZE);
    if (i < 3 && !r3.reducedMotion) r3.translate(0, Math.max(0, Math.sin(show.clock * (5.5 - i) + i)) * (i === 0 ? 0.22 : 0.1), 0);
    drawKart(r3, race.karts[seat], show.poses[seat], show.clock, r3.reducedMotion, LEVELS[race.level].top, false, meshes?.(r3, seat));
    r3.pop();
  });
  r3.pop();
  if (!r3.reducedMotion) drawSparks(r3, show);
}

/** For the podium: everybody at rest, their celebration poses and paper that falls. */
export function stepPodium(show: Show, race: Race, track: Track, s: number, dt: number): void {
  show.clock += dt;
  show.shadows++;
  for (let i = 0; i < show.poses.length; i++) {
    const [pose, kart] = [show.poses[i], race.karts[i]];
    pose.steer = 0.35 * Math.sin(show.clock * 1.7 + i);
    pose.sway = 0.4 * Math.sin(show.clock * 1.1 + i);
    pose.lean = pose.dive = pose.flame = 0;
    pose.bounce.fill(0);
    pose.age = pose.action === 'podium' ? pose.age + dt : 0;
    pose.action = 'podium';
    pose.landed = 0;
    pose.life.throttle = pose.life.brake = pose.life.refill = 0;
    pose.life.impact = Infinity;
    pose.life.drumRate = pose.life.weightTravel = 0;
    pose.life.armRecovery = 1;
    kart.vs = kart.slide = kart.charge = 0;
  }
  if (roll(show.dice) < 0.7) {
    placeAt(place, track, s, 0, 0);
    const one = show.sparks[show.next];
    show.next = (show.next + 1) % MOST;
    const [right, back] = [(roll(show.dice) - 0.5) * 12, (roll(show.dice) - 0.5) * 5];
    [one.x, one.y, one.z] = [place.x - place.wayZ * right - place.wayX * back, place.y + 7, place.z + place.wayX * right - place.wayZ * back];
    [one.vx, one.vy, one.vz] = [roll(show.dice) - 0.5, -1, roll(show.dice) - 0.5];
    one.life = one.full = 2.2;
    one.size = 0.13;
    one.long = -1;
    one.color = PAPER[Math.floor(roll(show.dice) * PAPER.length)];
  }
  fall(show, dt);
}

/** Over the podium: the place, large, and the time. */
export function drawEnd(r: Renderer, free: Area, rank: string, time: string, best: string, first: boolean): void {
  const [x, y] = [free.x + free.width / 2, free.y + free.height * 0.17];
  say(r, rank, x, y, 74, first ? hex(0xffe14a) : WHITE);
  say(r, time, x, y + 52, 22, WHITE);
  if (best) say(r, best, x, y + 78, 15, hex(0xb8ff2e));
}
