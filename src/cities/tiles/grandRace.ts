import { assist } from '../../games/degringolade/assist';
import { addCircuit, trackOf } from '../../games/degringolade/circuits';
import { clamp, createDice, roll, sign } from '../../games/degringolade/maths';
import { createRace, step, type RivalDriver } from '../../games/degringolade/rules';
import { KARTS, LEVELS, note, PILOTS, TURN, type Command, type Kart, type KartId, type Level, type Race } from '../../games/degringolade/state';
import { read, type Track } from '../../games/degringolade/track';
import { boxAcross, edgeAt, insideKerbs, kerbRoughDepth, surveyedKerbs } from './grandKerbs';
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
export const GRAND_DEFAULT_KART = GRAND_SEATS[GRAND_PLAYER].kart;
export const grandKart = (value: string | null): KartId =>
  value && Object.hasOwn(KARTS, value) ? value as KartId : GRAND_DEFAULT_KART;
const zero = { pull: 0, slide: false, use: false, held: false };

export function installGrandRace(metres: readonly RoadMetre[]) {
  const length = metres?.length ?? 0;
  if (!Array.isArray(metres) || length < 3 || !metres.every((row: RoadMetre, i) =>
    Array.isArray(row) && row.length === 7 && row.every(Number.isFinite) &&
    row[2] > 0 && row[3] > 0 && Number.isInteger(row[6]) && row[6] >= 0 &&
    (i === 0 || row[5] > metres[i - 1][5]))) throw new RangeError('Invalid surveyed Paris lap');
  const row = (i: number) => metres[(i + GRAND_START + length) % length];
  const at = (station: number) => {
    const index = metres.findIndex((metre) => metre[5] >= station);
    if (index < 0) throw new RangeError('Race feature beyond the surveyed lap');
    return (index + length - GRAND_START) % length / length;
  };
  const table = (index: 0 | 1 | 2 | 3 | 4) => Float64Array.from(metres, (_, i) => row(i)[index]);
  const x = table(0), z = table(1), left = table(2), right = table(3), line = table(4);
  const tangents = metres.map((_, i) => {
    const a = row(i - 1), b = row(i + 1);
    const dx = b[0] - a[0], dz = b[1] - a[1], span = Math.hypot(dx, dz);
    if (!(span > 0)) throw new RangeError('Coincident surveyed lap neighbours at metre ' + i);
    return [dx / span, dz / span];
  });
  addCircuit({
    id: GRAND_ID, knots: [], line: 0, ...surveyedKerbs(left, right),
    path: { length, x, z, high: new Float64Array(length).fill(ASPHALT),
      half: left.map((l, i) => (l + right[i]) / 2),
      wayX: Float64Array.from(tangents, ([dx]) => dx), wayZ: Float64Array.from(tangents, ([, dz]) => dz) },
    ramps: [{ at: at(330), long: 14, up: 1.2 }],
    cuts: [],
    pads: [[at(290), 0.95], [at(480), -0.95]],
    boxes: [145, 440, 950, 1280].map(at),
    nuts: [[at(180), -0.76, -0.76], [at(690), 0.78, 0.78], [at(1210), -0.78, -0.78]],
  });
  const metre = (s: number) => row(Math.floor((s % length + length) % length));
  return { track: trackOf(GRAND_ID), line, racingStation: (s: number) => metre(s)[5], street: (s: number) => metre(s)[6] };
}

export function newGrandRace(seed: number, level: GrandLevel = 'normal', machine: KartId = GRAND_DEFAULT_KART, playerSeat = GRAND_PLAYER) {
  // Swap one grid slot so every choice leaves two examples of each machine on the grid.
  const original = GRAND_SEATS[playerSeat];
  if (!original) throw new RangeError('Invalid player seat');
  const swap = GRAND_SEATS.findIndex(({ kart }) => kart === machine);
  const karts = GRAND_SEATS.map((seat, i) => i === playerSeat ? { ...seat, kart: machine }
    : i === swap ? { ...seat, kart: original.kart } : seat);
  const race = createRace({ circuit: GRAND_ID, level: level === 'easy' ? 'nuit' : level, seed, laps: 3, karts });
  const track = trackOf(GRAND_ID);
  for (const kart of race.karts) kart.d = insideKerbs(track, kart.s, kart.d);
  return race;
}

export function assistGrand(command: Command, kart: Kart, track: Track, level: GrandLevel = 'normal'): void {
  if (level === 'fou') return;
  const pull = command.pull;
  assist(command, kart, track, (s, side) => Math.max(0.1, edgeAt(track, s, side) - 1));
  // Keep the nudge gentle enough that turning in early still matters on surveyed streets.
  if (!command.slide && level === 'normal') command.pull = Math.round(pull + (command.pull - pull) * 0.18);
}

/** The computer plans a lane and speed, then steers and slides with ordinary race commands. */
export function grandDrivers(track: Track, line: Float64Array, seed: number, difficulty: GrandLevel = 'normal', playerSeat = GRAND_PLAYER): RivalDriver {
  const dice = createDice(seed * 131 + 3);
  // Keep the normal Paris race close to its prior finish time with braking restored outside the rough strip.
  const baseCruise = { easy: 0.91, normal: 0.96, nuit: 0.96, fou: 0.95 }[difficulty];
  const cruising: number[] = [];
  // Back-propagate the corner speeds with room for the game’s gradual off-throttle deceleration.
  const sweepingTurn = difficulty === 'normal' ? 1.64 : 1.53;
  const limit = track.bend.map((bend) => {
    const turn = Math.abs(bend);
    return Math.min(52, (turn > 0.054 ? 1.27 : sweepingTurn) / Math.max(0.001, turn));
  });
  for (let i = 2 * track.length - 1; i >= 0; i--) {
    const here = i % track.length, next = (i + 1) % track.length;
    limit[here] = Math.min(limit[here], Math.sqrt(limit[next] ** 2 + 2 * 5.8));
  }
  return (race, _, seat) => {
    const kart = race.karts[seat];
    const { s, d, vd } = kart;
    if (race.time < 0) {
      const phase = ((seed * 17 + seat * 13) % 43 + 43) % 43;
      return { ...zero, held: -race.time < 0.16 + phase / 100 };
    }
    while (cruising.length <= seat) cruising.push(baseCruise + roll(dice) * 0.02);
    const level = LEVELS[race.level];
    const top = level.top * KARTS[kart.kart].top;
    const speed = Math.max(8, kart.vs), look = speed * 0.17;
    const upcoming = read(track.bend, s + look);
    const lane = seat % 2 ? 1 : -1;
    const edge = (side: number) => Math.min(edgeAt(track, s, side), edgeAt(track, s + look, side),
      edgeAt(track, s + speed * 0.36, side), edgeAt(track, s + speed * 0.55, side), edgeAt(track, s + speed * 0.72, side) + 0.65);
    // Start moving towards the open side before the pinch. An extra margin
    // keeps a lane change clear of the rough kerb even while the kart slides.
    const laneLow = -edge(-1) + 2 + clamp(-vd * 0.18, 0, 0.75);
    const laneHigh = edge(1) - 2 - clamp(vd * 0.18, 0, 0.75);
    const pinch = laneHigh - laneLow < 0.3;
    const centre = (laneLow + laneHigh) / 2;
    const low = pinch ? centre : laneLow, high = pinch ? centre : laneHigh;
    const margin = pinch ? 0 : 0.15;
    // Fan out on boulevards and tuck in when the narrower road requires it.
    const tight = Math.abs(upcoming) > 0.042;
    const spacing = Math.min(tight ? 1.65 : 2.12, Math.max(0, (high - low) / 2 - 0.2));
    // An inside line saves distance through gentle bends. Leave room to turn
    // through the tightest arcs, where the inside radius is too small for the kart.
    const tightness = clamp((Math.abs(upcoming) - 0.043) / 0.02, 0, 1);
    const bendOffset = clamp(upcoming * 22, -1.2, 1.2) * (1 - 1.65 * tightness);
    const middle = clamp(read(line, s + look) * 0.24 + bendOffset, low + spacing, high - spacing);
    const keepIn = (d: number) => clamp(d, low + margin, high - margin);
    const me = race.karts[playerSeat] ?? kart;
    const cameraLane = me.d - clamp(me.vd * 0.16, -1, 1);
    const inChase = !tight && seat !== playerSeat && me.s - s > 1.5 && me.s - s < 15;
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
      // A clear passing lane with a long approach does not need the same braking as a close pass.
      const across = !tight && gap > 11 ? Math.abs(predicted - wanted) : Math.min(Math.abs(predicted - wanted), Math.abs(predicted - myNext));
      if (gap > 0 && across < 2.65) {
        const buffer = inChase && other === me && Math.abs(wanted - cameraLane) < 2.4 ? 10 : tight ? 6.5 : 5.3;
        follow = Math.min(follow, other.vs + Math.max(-4, (gap - buffer) * 0.95));
      }
    }
    // The rear of the normal pack eases off if it leaves an isolated player.
    // The leading group still races at its usual pace.
    const lead = s - me.s;
    const tail = difficulty === 'normal' && seat !== playerSeat && lead > 24 && me.rank >= 4 && me.finish === null &&
      !race.karts.some((other, i) => i !== playerSeat && other.s > me.s - 45 && other.s < s);
    const cruise = top * cruising[seat] - (tail ? clamp((lead - 24) * 0.26, 0, 11) : 0);
    const target = Math.min(cruise, read(limit, s + speed * 0.51), follow);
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
    const nearKerb = kerbRoughDepth(track, s, d) > 0;
    const brake = clamp(1 - Math.max(nearKerb ? top : 16, target) / top, 0, 1);
    const use = kart.gadget === 'canette' && !kart.boost && !drift && !nearKerb && follow > top &&
      read(limit, s + speed) > top * 1.15;
    const trick = kart.air && !kart.spent && kart.vy > 3;
    return { ...zero, pull: Math.round(100 * clamp(kart.slide || !drift ? pull : Math.sign(curve), -1, 1)),
      slide: drift || trick, brake, use };
  };
}

const MAX_LATERAL_STEP = 0.59;

function kerbImpact(race: Race, track: Track, seat: number): void {
  const kart = race.karts[seat];
  const inside = insideKerbs(track, kart.s, kart.d);
  if (inside === kart.d) return;
  const side = sign(kart.d - inside);
  kart.d = inside;
  const into = kart.vd * side;
  if (into <= 0) return;
  const speed = Math.sqrt(kart.vs * kart.vs + kart.vd * kart.vd) || 1;
  kart.vd = -side * Math.min(5, 1 + into * 0.35);
  kart.vs *= 1 - Math.min(0.28, 0.38 * (into / speed));
  // Along a surveyed kerb, keep the steering that is already turning the kart
  // back onto the street. Resetting it during the slide causes a second impact.
  if (kart.curve * side > 0) kart.curve = 0;
  if (into < 3) return;
  if (kart.wall === 0) note(race, 'wall', seat, undefined, into);
  kart.wall = 0.35;
  if (into > 9) kart.slide = kart.charge = 0;
}

function settleKerbs(kart: Kart, track: Track, prior: Pick<Kart, 's' | 'd'>): void {
  const low = prior.d - MAX_LATERAL_STEP, high = prior.d + MAX_LATERAL_STEP;
  const across = clamp(kart.d, low, high);
  kart.d = insideKerbs(track, kart.s, across);
  if (kart.d >= low && kart.d <= high) return;

  // A narrowing kerb can make the full forward step require too much lateral movement.
  // Shorten the forward step until there is room for both the kart and its lateral limit.
  const ahead = kart.s - prior.s;
  let fits = 0, overshoots = 1;
  for (let i = 0; i < 16; i++) {
    const share = (fits + overshoots) / 2;
    const d = insideKerbs(track, prior.s + ahead * share, across);
    if (d >= low && d <= high) fits = share;
    else overshoots = share;
  }
  kart.s = prior.s + ahead * fits;
  kart.d = insideKerbs(track, kart.s, across);
  kart.vs *= fits;
}

export function advanceGrandRace(race: Race, driver: RivalDriver, human: Command | null, contact?: (a: number, b: number) => void, playerSeat = GRAND_PLAYER) {
  const commands: (Command | null)[] = [];
  if (human) commands[playerSeat] = human;
  const before = race.karts.map(({ s, d }) => ({ s, d }));
  step(race, commands, {
    rival: driver, contact, roughDepth: kerbRoughDepth, wall: kerbImpact, boxAcross,
    speedGoal: (goal, command) => command.brake ? goal * (1 - clamp(command.brake, 0, 1)) : goal,
    settle: (race, track) => {
      for (const [seat, kart] of race.karts.entries()) {
        const prior = before[seat];
        if (race.events.some(({ type, kart }) => type === 'back' && kart === seat)) {
          kart.d = insideKerbs(track, kart.s, kart.d);
          continue;
        }
        settleKerbs(kart, track, prior);
      }
    },
  });
}
