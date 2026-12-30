import { assist } from '../../games/degringolade/assist';
import { addCircuit, trackOf } from '../../games/degringolade/circuits';
import { clamp } from '../../games/degringolade/maths';
import { createRace, step, type RivalDriver } from '../../games/degringolade/rules';
import { KARTS, LEVELS, PILOTS, TURN, type Command, type Kart, type Level, type Race } from '../../games/degringolade/state';
import { edgeAt, read, type Track } from '../../games/degringolade/track';
import type { RoadMetre } from './grandRoad';
import { ASPHALT } from './streets';

export const GRAND_ID = 'paris-grand-loop';
export type GrandLevel = 'easy' | Level;

export function grandLevel(value: string | null): GrandLevel {
  if (value === 'easy') return 'easy';
  if (value === 'nuit' || value === 'night') return 'nuit';
  if (value === 'fou' || value === 'mad') return 'fou';
  return 'normal';
}
export const GRAND_START = 42; // All eight grid slots sit on the surveyed start straight.
export const GRAND_PLAYER = 4;
export const GRAND_SEATS = [...PILOTS, 'nox' as const].map((pilot, i) =>
  ({ pilot, kart: (['lame', 'frelon', 'bulldog', 'comete'] as const)[i % 4] }));
const zero = { pull: 0, slide: false, use: false, held: false };
const MANUAL_STEP_LIMIT = 0.59;

export function installGrandRace(metres: readonly RoadMetre[]) {
  const length = metres.length;
  const row = (i: number) => metres[(i + GRAND_START + length) % length];
  const table = (index: 0 | 1 | 2 | 3 | 4) => Float64Array.from(metres, (_, i) => row(i)[index]);
  const x = table(0), z = table(1), left = table(2), right = table(3), line = table(4);
  const tangents = metres.map((_, i) => {
    const a = row(i - 1), b = row(i + 1);
    const dx = b[0] - a[0], dz = b[1] - a[1], span = Math.hypot(dx, dz);
    return [dx / span, dz / span];
  });
  addCircuit({
    id: GRAND_ID, knots: [], line: 0, edges: { left, right },
    path: { length, x, z, high: new Float64Array(length).fill(ASPHALT),
      half: left.map((l, i) => (l + right[i]) / 2),
      wayX: Float64Array.from(tangents, ([dx]) => dx), wayZ: Float64Array.from(tangents, ([, dz]) => dz) },
    ramps: [], cuts: [], pads: [], boxes: [], nuts: [],
  });
  const metre = (s: number) => row(Math.floor((s % length + length) % length));
  return { track: trackOf(GRAND_ID), line, racingStation: (s: number) => metre(s)[5], street: (s: number) => metre(s)[6] };
}

export const newGrandRace = (seed: number, level: GrandLevel = 'normal') =>
  createRace({ circuit: GRAND_ID, level: level === 'easy' ? 'nuit' : level, seed, laps: 3, karts: GRAND_SEATS });

export function assistGrand(command: Command, kart: Kart, track: Track, level: GrandLevel = 'normal'): void {
  if (level === 'fou') return;
  const pull = command.pull;
  assist(command, kart, track);
  if (!command.slide && level === 'normal') command.pull = Math.round(pull + (command.pull - pull) * 0.64);
}

/** The computer plans a lane and speed, then steers and slides with ordinary race commands. */
export function grandDrivers(track: Track, line: Float64Array, seed: number, difficulty: GrandLevel = 'normal'): RivalDriver {
  // Back-propagate the corner speeds with room for the game’s gradual off-throttle deceleration.
  const limit = track.bend.map((bend) => {
    const turn = Math.abs(bend);
    return Math.min(52, (turn > 0.054 ? 1.27 : 1.53) / Math.max(0.001, turn));
  });
  for (let i = 2 * track.length - 1; i >= 0; i--) {
    const here = i % track.length, next = (i + 1) % track.length;
    limit[here] = Math.min(limit[here], Math.sqrt(limit[next] ** 2 + 2 * 5.8));
  }
  return (race, _, seat) => {
    const kart = race.karts[seat];
    const { s, d, vd } = kart;
    if (race.time < 0) return { ...zero, held: -race.time < 0.16 + ((seed * 17 + seat * 13) % 43) / 100 };
    const level = LEVELS[race.level];
    const top = level.top * KARTS[kart.kart].top;
    const speed = Math.max(8, kart.vs), look = speed * 0.17;
    const upcoming = read(track.bend, s + look);
    const lane = seat % 2 ? 1 : -1;
    const edge = (side: number) => Math.min(edgeAt(track, s, side), edgeAt(track, s + look, side),
      edgeAt(track, s + speed * 0.36, side), edgeAt(track, s + speed * 0.55, side), edgeAt(track, s + speed * 0.72, side) + 0.65);
    // Start moving towards the open side before the pinch. An extra margin
    // keeps a lane change clear of the rough kerb even while the kart slides.
    const low = -edge(-1) + 2 + clamp(-vd * 0.18, 0, 0.75);
    const high = edge(1) - 2 - clamp(vd * 0.18, 0, 0.75);
    // Fan out on boulevards and tuck in when the narrower road requires it.
    const tight = Math.abs(upcoming) > 0.042;
    const spacing = Math.min(tight ? 1.65 : 1.95, Math.max(0, (high - low) / 2 - 0.2));
    // An inside line saves distance through gentle bends. Leave room to turn
    // through the tightest arcs, where the inside radius is too small for the kart.
    const tightness = clamp((Math.abs(upcoming) - 0.043) / 0.02, 0, 1);
    const bendOffset = clamp(upcoming * 22, -1.2, 1.2) * (1 - 1.65 * tightness);
    const middle = clamp(read(line, s + look) * 0.24 + bendOffset, low + spacing, high - spacing);
    const keepIn = (d: number) => clamp(d, low + 0.15, high - 0.15);
    const me = race.karts[GRAND_PLAYER];
    const cameraLane = me.d - clamp(me.vd * 0.16, -1, 1);
    const inChase = !tight && seat !== GRAND_PLAYER && me.s - s > 1.5 && me.s - s < 15;
    let wanted = keepIn(middle + lane * spacing);
    if (inChase && Math.abs(wanted - cameraLane) < 2.4) {
      const left = keepIn(Math.min(wanted, cameraLane - 2.4));
      const right = keepIn(Math.max(wanted, cameraLane + 2.4));
      wanted = Math.abs(left - cameraLane) >= Math.abs(right - cameraLane) ? left : right;
    }
    let follow = Infinity;
    for (const other of race.karts) {
      const gap = other.s - s;
      if (other === kart || other.finish !== null || gap < -4 || gap > 30) continue;
      const predicted = other.d + clamp(other.vd * 0.22, -1.2, 1.2);
      if (!tight && gap < 20 && Math.abs(predicted - wanted) < 2.65) {
        const alternate = keepIn(middle - Math.sign(wanted - middle) * spacing);
        if (Math.abs(alternate - predicted) > 2.75 && (!inChase || Math.abs(alternate - cameraLane) >= 2.4) &&
            race.karts.every((k) => k === kart || Math.abs(k.s - s - 3) >= 9 || Math.abs(k.d - alternate) >= 2.65)) wanted = alternate;
      }
      const myNext = d + clamp(vd * 0.22, -1.2, 1.2);
      const across = Math.min(Math.abs(predicted - wanted), Math.abs(predicted - myNext));
      if (gap > 0 && across < 2.65) {
        const buffer = inChase && other === me && Math.abs(wanted - cameraLane) < 2.4 ? 10 : tight ? 6.5 : 5.8;
        follow = Math.min(follow, other.vs + Math.max(-4, (gap - buffer) * 0.95));
      }
    }
    const cruising = (difficulty === 'easy' ? 0.91 : 0.968) + ((seed * 29 + seat * 17) % 31) / 1500;
    const target = Math.min(top * cruising, read(limit, s + speed * 0.51), follow);
    const bend = read(track.bend, s);
    const sideways = clamp((wanted - d) * 2.35, -8, 8);
    const curve = upcoming / Math.max(0.50, 1 - upcoming * d) + (sideways - vd) * 5.6 / speed ** 2;
    const { turn } = KARTS[kart.kart];
    const asked = (curve - level.hold * bend) / (TURN.wheels * turn);
    const drift = kart.slide !== 0 ? Math.sign(kart.slide) * curve > 0.018 :
      Math.abs(asked) > 0.57 && speed > 14 && (!tight || Math.sign(asked) === Math.sign(upcoming));
    const pull = drift ?
      (kart.slide || Math.sign(curve)) * (2 * (Math.abs(curve) / turn - TURN.slideFrom) / (TURN.slideTo - TURN.slideFrom) - 1) :
      Math.sign(asked) * (Math.sqrt(0.1225 + 2.6 * Math.abs(asked)) - 0.35) / 1.3;
    // A follower at the kerb still loses speed through the native rough-ground
    // rule. Keep throttle available there so a brief squeeze does not stall
    // both lanes and force the rest of the pack to brake again.
    const nearKerb = Math.abs(d) > edgeAt(track, s, d) - 1.25;
    const brake = clamp(1 - Math.max(nearKerb ? top : 16, target) / top, 0, 1);
    return { ...zero, pull: Math.round(100 * clamp(kart.slide || !drift ? pull : Math.sign(curve), -1, 1)), slide: drift, brake };
  };
}

export function advanceGrandRace(race: Race, driver: RivalDriver, human: Command | null, contact?: (a: number, b: number) => void) {
  const commands: (Command | null)[] = [];
  if (human) commands[GRAND_PLAYER] = human;
  const player = race.karts[GRAND_PLAYER];
  const prior = player.d;
  step(race, commands, driver, contact);
  if (human && Math.abs(player.d - prior) > MANUAL_STEP_LIMIT &&
      !race.events.some((event) => event.type === 'back' && event.kart === GRAND_PLAYER)) {
    // A fast manual steer can meet a taper and the wall correction in one tick.
    // Ease the centre back across the lane while keeping it inside the kerb.
    const track = trackOf(GRAND_ID);
    player.d = clamp(clamp(player.d, prior - MANUAL_STEP_LIMIT, prior + MANUAL_STEP_LIMIT),
      -edgeAt(track, player.s, -1) + 0.3, edgeAt(track, player.s, 1) - 0.3);
  }
}
