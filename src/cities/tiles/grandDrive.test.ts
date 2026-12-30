import { describe, expect, it, vi } from 'vitest';
import audit from '../../../debug/city-data/paris-grand-loop.json';
import { addCircuit } from '../../games/degringolade/circuits';
import { DT } from '../../games/degringolade/maths';
import { createRace, isOver, step } from '../../games/degringolade/rules';
import { buildTrack, placeAt, sideAt, type Track } from '../../games/degringolade/track';
import { stepBoxes } from '../../games/degringolade/things';
import { CHASE_BACK, CHASE_UP, GrandChase, raceVerticalFov } from './grandChase';
import { GrandContacts } from './grandContacts';
import { boxAcross, edgeAt, kerbRoughDepth, surveyedKerbs } from './grandKerbs';
import { advanceGrandRace, GRAND_PLAYER, GRAND_START, grandDrivers, installGrandRace, newGrandRace } from './grandRace';
import type { RoadMetre } from './grandRoad';

const metres = audit.driving.metres as unknown as readonly RoadMetre[];
const { track, line } = installGrandRace(metres);

describe('Grands Boulevards driving', () => {
  it('limits sideways motion with ten sustained or erratic steering styles', () => {
    const largestSteps: number[] = [];
    for (const side of [-1, 1]) for (let style = 0; style < 5; style++) {
      const seed = style + 1;
      const race = newGrandRace(seed), rivals = grandDrivers(track, line, seed);
      const kart = race.karts[GRAND_PLAYER];
      let largest = 0;
      for (let tick = 0; tick < 60 * 380 && kart.finish === null; tick++) {
        const before = race.karts.map(({ d }) => d);
        const pull = style < 2 ? 100 : style === 2 ? 62 : Math.floor(tick / (style === 3 ? 17 : 169)) % 2 ? 100 : -100;
        advanceGrandRace(race, rivals, { pull: side * pull, slide: style % 2 === 1, held: true, use: style === 4 });
        race.karts.forEach(({ d }, seat) => {
          if (race.events.some(({ type, kart }) => type === 'back' && kart === seat)) return;
          largest = Math.max(largest, Math.abs(d - before[seat]));
        });
      }
      expect(kart.finish, `side ${side}, style ${style}`).not.toBeNull();
      largestSteps.push(largest);
    }
    const distances = largestSteps.map((step) => step.toFixed(3)).join(', ');
    expect(Math.max(...largestSteps), `per style (m) ${distances}`).toBeLessThanOrEqual(0.5900001);
  });

  it('gives a gentle contact a single cue before the shared bump threshold', () => {
    const race = newGrandRace(1), driver = grandDrivers(track, line, 1), effects = new GrandContacts();
    const me = race.karts[GRAND_PLAYER], other = race.karts[GRAND_PLAYER + 1];
    race.time = 2;
    Object.assign(me, { s: 80, d: 0, vs: 10 });
    Object.assign(other, { s: 80, d: 1.85, vs: 10 });
    advanceGrandRace(race, driver, null, (a, b) => effects.touch(race, track, a, b, true));
    expect(race.events.some(({ type }) => type === 'bump')).toBe(false);
    expect(effects.buffer).toHaveLength(1);
    effects.touch(race, track, GRAND_PLAYER, GRAND_PLAYER + 1, true);
    expect(effects.buffer).toHaveLength(1);
  });

  it('collects the circuit pickups and leaves the ramp using shared race physics', () => {
    const enter = (s: number, d: number) => {
      const race = newGrandRace(7);
      race.time = 10;
      const kart = race.karts[GRAND_PLAYER];
      Object.assign(kart, { s: s - 0.4, d, vs: 36 });
      advanceGrandRace(race, grandDrivers(track, line, 7), { pull: 0, slide: false, held: false, use: false });
      return { kart, events: race.events };
    };
    expect(enter(track.boxes[0], 0).events).toContainEqual(expect.objectContaining({ type: 'box', kart: GRAND_PLAYER }));
    const nut = track.nuts[0], pad = track.pads[0];
    expect(enter(nut.s, nut.d).kart.nuts).toBe(1);
    expect(enter(pad.s, pad.d).kart.boosted).toBe('pad');
    expect(track.circuit.ramps).toHaveLength(1);
    const ramp = track.circuit.ramps[0];
    expect(enter(Math.round(ramp.at * track.length) + ramp.long, 0).kart.air).toBe(true);
  });

  it('completes three laps with the entire eight-kart pack', () => {
    const seed = 7, race = newGrandRace(seed), driver = grandDrivers(track, line, seed);
    const camera = new GrandChase();
    const position = { ...camera.player };
    camera.follow(track, race.karts, 10);
    let ticks = 0, blocked = 0, lifted = 0;
    do {
      advanceGrandRace(race, driver, null);
      camera.follow(track, race.karts, DT);
      if (race.time < 0 || race.karts[GRAND_PLAYER].finish !== null) continue;
      ticks++;
      if (camera.lift > 0.1) lifted++;
      const obstruction = race.karts.some((other, seat) => {
        if (seat === GRAND_PLAYER) return false;
        placeAt(position, track, other.s, other.d, other.y);
        const dx = position.x - camera.player.x, dz = position.z - camera.player.z;
        const along = ((camera.x - camera.player.x) * dx + (camera.z - camera.player.z) * dz) / CHASE_BACK;
        const across = Math.sqrt(Math.max(0, dx * dx + dz * dz - along * along));
        const eyeLine = camera.player.y + 0.88 + (CHASE_UP + camera.lift - 0.88) * along / CHASE_BACK;
        return along > 0.8 && along < CHASE_BACK && across < 1.55 && eyeLine - position.y < 1.69;
      });
      blocked += Number(obstruction);
    } while (race.time < 240 && !isOver(race));
    expect(isOver(race)).toBe(true);
    expect(Math.abs(race.time / 145.35 - 1)).toBeLessThanOrEqual(0.03);
    expect(race.karts.every(({ s }) => s >= 3 * track.length)).toBe(true);
    expect(lifted).toBeGreaterThan(0);
    expect(blocked / ticks).toBeLessThan(0.03);
  });

  it('raises and settles the camera smoothly when an opaque rival crosses its sightline', () => {
    const race = newGrandRace(1);
    const karts = race.karts;
    const camera = new GrandChase();
    const rival = GRAND_PLAYER + 1;
    karts.forEach((kart, seat) => Object.assign(kart, { s: 80, d: seat === GRAND_PLAYER ? 0 : 3 }));
    camera.follow(track, karts, 10);
    expect(camera.lift).toBe(0);
    Object.assign(karts[rival], { s: 77, d: 0 });
    camera.follow(track, karts, 0.1);
    const raised = camera.lift;
    expect(raised).toBeGreaterThan(0.3);
    expect(raised).toBeLessThan(1.65);
    camera.follow(track, karts, 0.1);
    expect(camera.lift).toBeGreaterThan(raised);
    karts[rival].d = 3;
    const peak = camera.lift;
    camera.follow(track, karts, 0.1);
    expect(camera.lift).toBeLessThan(peak);
    expect(camera.lift).toBeGreaterThan(0);
    camera.follow(track, karts, 2);
    expect(camera.lift).toBeLessThan(0.01);
  });
});

it('uses the narrow-side kerb for both pickup placement and collection', () => {
  const left = new Float64Array(track.length).fill(2), right = left.map(() => 9);
  const asymmetric = buildTrack({
    ...track.circuit, ramps: [], ...surveyedKerbs(left, right),
    path: { ...track, high: track.high.slice(), half: left.map(() => 5.5) },
  });
  expect(sideAt(asymmetric, 60, -1)).toBe(2);
  expect(sideAt(asymmetric, 60, 1)).toBe(9);
  expect(asymmetric.nuts[0].d).toBeCloseTo(-0.76);
  const s = asymmetric.boxes[0];
  expect(boxAcross(asymmetric, s, -0.8)).toBeCloseTo(-1.2);
  const race = newGrandRace(1);
  race.time = 5;
  race.boxes.fill(Infinity);
  race.boxes[0] = -9;
  Object.assign(race.karts[0], { s, d: -1.2 });
  stepBoxes(race, asymmetric, boxAcross);
  expect(race.events).toContainEqual(expect.objectContaining({ type: 'box', kart: 0 }));
});

it('lets rivals brake for corners until they reach the rough strip', () => {
  const edge = new Float64Array(track.length).fill(5);
  const corner: Track = { ...track, bend: edge.map(() => 0.06), circuit: { ...track.circuit, ...surveyedKerbs(edge, edge) } };
  const race = newGrandRace(7);
  race.time = 2;
  race.karts.splice(1);
  const kart = race.karts[0];
  Object.assign(kart, { s: 80, vs: 32 });
  const driver = grandDrivers(corner, edge.map(() => 0), 7, 'normal', 0);
  for (const side of [-1, 1]) {
    kart.d = side * 3.3;
    expect(driver(race, corner, 0).brake).toBeGreaterThan(0);
    kart.d = side * 3.65;
    expect(driver(race, corner, 0).brake).toBe(0);
  }
});

it('slows on either rough strip when that kerb crosses the kart’s centreline limit', () => {
  const left = track.half.map((_, i) => i < 90 ? 1.2 : 5);
  const right = left.map((edge) => edge === 1.2 ? 5 : 1.2);
  addCircuit({ ...track.circuit, id: 'ville', ...surveyedKerbs(left, right), ramps: [],
    path: { ...track, high: track.high.slice(), half: left.map(() => 3.1) } });
  const speed = (s: number, d: number) => {
    const race = createRace({ circuit: 'ville', seed: 1, level: 'normal', karts: [{ kart: 'lame', pilot: 'nox' }] });
    race.time = 2;
    const kart = race.karts[0];
    Object.assign(kart, { s, d, vs: 35 });
    step(race, [{ pull: 0, held: false, slide: false, use: false }], { roughDepth: kerbRoughDepth });
    return kart.vs;
  };
  expect(speed(80, 0.1)).toBeLessThan(speed(80, 0.5) - 0.5);
  expect(speed(100, -0.1)).toBeLessThan(speed(100, -0.5) - 0.5);
});

it('keeps the body inside the surveyed kerb after a lateral contact', () => {
  const race = newGrandRace(1);
  race.time = 5;
  const [a, b] = race.karts;
  const s = 1564 - GRAND_START;
  Object.assign(a, { s, d: edgeAt(track, s, 1) - 1.25, vs: 14 });
  Object.assign(b, { s, d: a.d - 0.2, vs: 14 });
  const contacts = vi.fn();
  advanceGrandRace(race, grandDrivers(track, line, 1), null, contacts);
  expect(contacts).toHaveBeenCalledWith(0, 1);
  expect(a.d + 1.25).toBeLessThanOrEqual(edgeAt(track, a.s, 1) + 1e-9);
});

it('uses an explicitly supplied player seat for control, camera and contact cues', () => {
  const seat = 1;
  const race = newGrandRace(1, 'normal', 'comete', seat);
  expect(race.karts[seat].kart).toBe('comete');
  const control = { pull: 0, held: true, slide: false, use: false };
  advanceGrandRace(race, () => ({ ...control, held: false }), control, undefined, seat);
  expect(race.karts[seat].held).toBe(DT);
  expect(race.karts[GRAND_PLAYER].held).toBe(0);
  const camera = new GrandChase();
  camera.follow(track, race.karts, 1, seat);
  const expected = placeAt({ ...camera.player }, track, race.karts[seat].s, race.karts[seat].d);
  expect(camera.player).toEqual(expected);
  const contacts = new GrandContacts();
  contacts.touch(race, track, 0, seat, true, seat);
  expect(contacts.buffer[0].player).toBe(true);
});

it('steers through the middle of a pinch and supports a solo supplied seat', () => {
  const edge = new Float64Array(track.length).fill(2.05);
  const pinch: Track = { ...track, bend: edge.map(() => 0), circuit: { ...track.circuit, ...surveyedKerbs(edge, edge) } };
  const race = newGrandRace(1);
  race.time = 2;
  race.karts.splice(1);
  Object.assign(race.karts[0], { s: 10, d: 0, vd: 0, vs: 8 });
  const driver = grandDrivers(pinch, edge.map(() => 0), 1, 'normal', 0);
  expect(driver(race, pinch, 0).pull).toBe(0);
});

it('wraps start-boost timing into the same range for negative seeds', () => {
  const race = newGrandRace(-1);
  race.time = -0.25;
  expect(grandDrivers(track, line, -1)(race, track, 0).held).toBe(true);
});

it('uses the normal vertical FOV for an invalid canvas aspect', () => {
  for (const aspect of [0, Infinity, NaN]) expect(raceVerticalFov(1, aspect)).toBe(1);
});

it('survives audio creation failure and closes its context exactly once', () => {
  const close = vi.fn(async () => {});
  try {
    vi.stubGlobal('AudioContext', class { constructor() { throw new Error('no audio'); } });
    const contacts = new GrandContacts();
    expect(() => contacts.listen()).not.toThrow();
    vi.stubGlobal('AudioContext', class {
      state = 'running';
      resume = async () => {};
      close = close;
    });
    contacts.listen();
    contacts.dispose();
    contacts.dispose();
    expect(close).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});
