import { addCircuit, trackOf } from '../../games/degringolade/circuits';
import { clamp } from '../../games/degringolade/maths';
import { createRace, step, type RivalDriver } from '../../games/degringolade/rules';
import { KARTS, LEVELS, PILOTS, TURN, type Command, type Kart, type Race } from '../../games/degringolade/state';
import { edgeAt, read, type Track } from '../../games/degringolade/track';
import type { RoadMetre } from './grandRoad';
import { ASPHALT } from './streets';

export const GRAND_ID = 'paris-grand-loop';
export const GRAND_START = 42; // All eight grid slots sit on the surveyed start straight.
export const GRAND_PLAYER = 4;
export const GRAND_SEATS = [...PILOTS, 'nox' as const].map((pilot, i) =>
  ({ pilot, kart: (['lame', 'frelon', 'bulldog', 'comete'] as const)[i % 4] }));
const zero = { pull: 0, slide: false, use: false, held: false };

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

export const newGrandRace = (seed: number) => createRace({ circuit: GRAND_ID, level: 'normal', seed, laps: 3, karts: GRAND_SEATS });

/** The computer plans a lane and speed, then steers and slides with ordinary race commands. */
export function grandDrivers(track: Track, line: Float64Array, seed: number): RivalDriver {
  const top = (kart: Kart) => LEVELS.normal.top * KARTS[kart.kart].top;
  // Back-propagate the corner speeds with room for the game’s gradual off-throttle deceleration.
  const limit = track.bend.map((bend) => Math.min(41, 1.52 / Math.max(0.001, Math.abs(bend))));
  for (let i = 2 * track.length - 1; i >= 0; i--) {
    const here = i % track.length, next = (i + 1) % track.length;
    limit[here] = Math.min(limit[here], Math.sqrt(limit[next] ** 2 + 2 * 6.3));
  }
  return (race, _, seat) => {
    const kart = race.karts[seat];
    const { s, d, vd } = kart;
    if (race.time < 0) return { command: { ...zero, held: -race.time < 0.16 + ((seed * 17 + seat * 13) % 43) / 100 }, pace: 1 };
    const speed = Math.max(8, kart.vs), look = speed * 0.17;
    const lane = seat % 2 ? 1 : -1;
    const edge = (side: number) =>
      Math.min(edgeAt(track, s, side), edgeAt(track, s + look, side), edgeAt(track, s + look + speed * 0.23, side));
    const low = -edge(-1) + 1.42, high = edge(1) - 1.42;
    // Fan out on boulevards and tuck in when the narrower road requires it.
    const spacing = Math.min(1.95, (high - low) / 2 - 0.2);
    const middle = clamp(read(line, s + look) * 0.24, low + spacing, high - spacing);
    const keepIn = (d: number) => clamp(d, low + 0.15, high - 0.15);
    const me = race.karts[GRAND_PLAYER];
    const cameraLane = me.d - clamp(me.vd * 0.16, -1, 1);
    const inChase = seat !== GRAND_PLAYER && me.s - s > 1.5 && me.s - s < 15;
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
      if (gap < 16 && Math.abs(predicted - wanted) < 2.65) {
        const alternate = keepIn(middle - Math.sign(wanted - middle) * spacing);
        if (Math.abs(alternate - predicted) > 2.75 && (!inChase || Math.abs(alternate - cameraLane) >= 2.4) &&
            race.karts.every((k) => k === kart || Math.abs(k.s - s - 3) >= 9 || Math.abs(k.d - alternate) >= 2.65)) wanted = alternate;
      }
      const across = Math.min(Math.abs(predicted - wanted), Math.abs(other.d - d));
      if (gap > 0 && across < 2.65) {
        const buffer = inChase && other === me && Math.abs(wanted - cameraLane) < 2.4 ? 11 : 6.8;
        follow = Math.min(follow, other.vs + Math.max(-12, (gap - buffer) * 1.34));
      }
    }
    const pace = Math.min((0.87 + ((seed * 29 + seat * 17) % 31) / 200), read(limit, s + speed * 0.33) / top(kart), follow / top(kart));
    const bend = read(track.bend, s);
    const upcoming = read(track.bend, s + look);
    const sideways = clamp((wanted - d) * 1.85, -8, 8);
    const curve = upcoming / Math.max(0.50, 1 - upcoming * d) + (sideways - vd) * 4.0 / speed ** 2;
    const { turn } = KARTS[kart.kart];
    const asked = (curve - LEVELS.normal.hold * bend) / (TURN.wheels * turn);
    const drift = kart.slide !== 0 ? Math.sign(kart.slide) * curve > 0.018 : Math.abs(asked) > 0.89 && speed > 14;
    const pull = drift ?
      (kart.slide || Math.sign(curve)) * (2 * (Math.abs(curve) / turn - TURN.slideFrom) / (TURN.slideTo - TURN.slideFrom) - 1) :
      Math.sign(asked) * (Math.sqrt(0.1225 + 2.6 * Math.abs(asked)) - 0.35) / 1.3;
    return { command: { ...zero, pull: Math.round(100 * clamp(kart.slide || !drift ? pull : Math.sign(curve), -1, 1)), slide: drift },
      pace: Math.max(0.23, pace) };
  };
}

export function advanceGrandRace(race: Race, driver: RivalDriver, human: Command | null, contact?: (a: number, b: number) => void) {
  const commands: (Command | null)[] = [];
  if (human) commands[GRAND_PLAYER] = human;
  step(race, commands, driver, contact);
}
