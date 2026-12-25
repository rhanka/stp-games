import { expect, it } from 'vitest';
import { assist } from './assist';
import { trackOf } from './circuits';
import { createRace, step } from './rules';
import { type Command, type Level, TURN } from './state';
import './testCircuit';
import { read, wrap } from './track';

const track = trackOf('ville');
const FIELD = [['comete', 'suie'], ['frelon', 'moka'], ['bulldog', 'bison'], ['comete', 'remi'], ['frelon', 'vesper'], ['lame', 'nox'], ['bulldog', 'croc']] as const;
/** A race of a hand, with the help or without. */
function run(seed: number, level: Level, helped: boolean, hand: (time: number) => Partial<Command>) {
  const race = createRace({ circuit: 'ville', level, seed, karts: FIELD.map(([kart, pilot]) => ({ kart, pilot })) });
  const [mine, seat] = [race.karts[5], 5];
  let walls = 0;
  while (mine.finish === null && race.time < 400) {
    const command = { pull: 0, slide: false, use: false, held: false, ...hand(race.time) };
    if (helped) assist(command, mine, track);
    step(race, race.karts.map((_, i) => (i === seat ? command : null)));
    walls += race.events.filter(({ type, kart }) => type === 'wall' && kart === seat).length;
  }
  return { mine, walls, top: mine.vs };
}

it('keeps a hand that does nothing off the barrier, and does not win for it', () => {
  for (const level of ['nuit', 'normal'] as const) for (const seed of [1, 2, 3]) {
    const [alone, helped] = [run(seed, level, false, () => ({})), run(seed, level, true, () => ({}))];
    expect(helped.walls, level).toBeLessThan(alone.walls / 2);
    expect(helped.mine.finish).not.toBeNull();
    expect(helped.mine.rank, level).toBeGreaterThan(1);
  }
});

it('takes the side of the bend for one thumb on the button alone, and does not win for it', () => {
  for (const seed of [1, 2, 3]) {
    const { mine } = run(seed, 'normal', true, (time) => ({ slide: time % 3 < 2.5 }));
    expect(mine.finish).not.toBeNull();
    expect(mine.rank).toBeGreaterThan(1);
  }
});

it('gives a slide the side of the bend, but not against a thumb that pulls lightly to the other side', () => {
  const race = createRace({ circuit: 'ville', level: 'normal', seed: 1, karts: [{ kart: 'lame', pilot: 'nox' }] });
  const [kart] = race.karts;
  let bends = 0;
  for (let s = 0; s < track.length; s += 5) {
    Object.assign(kart, { s, vs: 30, d: 0, vd: 0, curve: track.bend[s] });
    const side = Math.sign(track.bend[Math.round(s + 30 * 0.25) % track.bend.length]);
    if (Math.abs(track.bend[Math.round(s + 30 * 0.25) % track.bend.length]) < 1 / 60) continue;
    bends++;
    const asked = (pull: number) => {
      const command = { pull, slide: true, use: false, held: true };
      assist(command, kart, track);
      return command.pull * side;
    };
    expect(asked(0)).toBeGreaterThanOrEqual(0);
    for (const pull of [1, 5, 9]) expect(asked(-pull * side)).toBeLessThanOrEqual(0);
  }
  expect(bends).toBeGreaterThan(5);
});

it('leaves the thumb alone in the middle of a straight road, takes the wheel back before the barrier, and never asks for a slide', () => {
  const race = createRace({ circuit: 'ville', level: 'normal', seed: 1, karts: [{ kart: 'lame', pilot: 'nox' }] });
  const [kart] = race.karts;
  const helped = (d: number, vd: number, pull: number) => {
    Object.assign(kart, { d, vd });
    const command = { pull, slide: false, use: false, held: true };
    assist(command, kart, track);
    expect(command).toMatchObject({ slide: false, use: false, held: true });
    return command.pull;
  };
  // Where the road is straight for the next second.
  const flat = Array.from({ length: Math.floor(track.length) - 60 }, (_, s) => s).filter((s) => track.bend.slice(s, s + 45).every((bend) => Math.abs(bend) < 1e-3));
  expect(flat.length).toBeGreaterThan(20);
  for (const s of flat) {
    Object.assign(kart, { s, vs: 38, curve: 0 });
    for (const pull of [-100, -30, 0, 30, 100]) expect(helped(0, 0, pull)).toBe(pull);
    // It goes to the right barrier, then to the left one. What the thumb asks is softened, and never turned round; a wheel that nobody holds is brought back.
    for (const side of [1, -1]) {
      for (let d = 0; d <= 6; d++) for (const pull of [1, 5, 9, 10, 40, 100]) expect(helped(d * side, 8 * side, pull * side) * side).toBeGreaterThanOrEqual(0);
      expect(helped(5 * side, 8 * side, 100 * side) * side).toBeLessThan(30);
      expect(helped(5 * side, 8 * side, 0) * side).toBeLessThan(0);
      expect(helped(5 * side, 8 * side, -100 * side)).toBe(-100 * side);
    }
  }
});

it('follows the bend in a slide with the middle of the thumb, and leaves the widest and the shortest slide to its two ends', () => {
  const race = createRace({ circuit: 'ville', level: 'normal', seed: 1, karts: [{ kart: 'lame', pilot: 'nox' }] });
  const [kart] = race.karts;
  let bends = 0;
  for (let s = 0; s < track.length; s += 5) {
    const bend = read(track.bend, wrap(track, s + 30 * 0.25));
    const side = Math.sign(bend);
    if (Math.abs(bend) < 1 / 60 || Math.abs(bend) > 1 / 20) continue;
    // On the line of the bend, in the middle of the road: nothing is near.
    Object.assign(kart, { s, vs: 30, d: 0, vd: 0, slide: side, curve: read(track.bend, wrap(track, s + 30 * 0.36)) });
    const curve = (pull: number) => {
      const command = { pull: pull * side, slide: true, use: false, held: true };
      assist(command, kart, track);
      return TURN.slideFrom + ((TURN.slideTo - TURN.slideFrom) * (command.pull * side + 100)) / 200;
    };
    bends++;
    expect(curve(0), `at ${s}`).toBeCloseTo(Math.abs(bend), 3);
    expect(curve(100), `at ${s}`).toBeCloseTo(TURN.slideTo, 6);
    expect(curve(-100), `at ${s}`).toBeCloseTo(TURN.slideFrom, 6);
    for (let pull = -100; pull < 100; pull += 10) expect(curve(pull + 10), `at ${s}`).toBeGreaterThanOrEqual(curve(pull));
  }
  expect(bends).toBeGreaterThan(5);
});

it('never takes the end of the thumb in a slide, however near the barrier, and gives a half thumb more of its way there', () => {
  const race = createRace({ circuit: 'ville', level: 'normal', seed: 1, karts: [{ kart: 'lame', pilot: 'nox' }] });
  const [kart] = race.karts;
  let [bends, pushed] = [0, 0];
  for (let s = 0; s < track.length; s += 5) {
    const bend = read(track.bend, wrap(track, s + 30 * 0.25));
    const side = Math.sign(bend);
    if (Math.abs(bend) < 1 / 60 || Math.abs(bend) > 1 / 20) continue;
    bends++;
    const at = wrap(track, s + 30 * 0.36);
    const half = read(track.half, at) - 1;
    // Toward the outside barrier, then the inside one; the help takes from 0 to 0.85 of the middle.
    for (const wall of [-1, 1]) {
      let before = 0;
      for (let near = 0; near <= 1; near += 0.1) {
        const asked = (pull: number) => {
          Object.assign(kart, { s, vs: 30, d: side * wall * half * (0.55 + 0.6 * near), vd: 0, slide: side, curve: read(track.bend, at) });
          const command = { pull: pull * side, slide: true, use: false, held: true };
          assist(command, kart, track);
          return command.pull * side;
        };
        const where = `at ${s}, ${wall}, ${near.toFixed(1)}`;
        expect(asked(-100), where).toBe(-100);
        expect(asked(100), where).toBe(100);
        const rest = asked(0);
        // The barrier is on the side of the slide or on the other one: the middle goes away from it.
        if (near > 0.5) { expect(rest * wall, where).toBeLessThanOrEqual(before * wall); pushed++; }
        before = rest;
        // From an eighth of the way to the end, far from a barrier, to a quarter of it against one.
        const way = 0.5 ** (3 - near);
        expect(Math.abs(asked(-50) - (rest - way * (100 + rest))), where).toBeLessThan(1.6);
        expect(Math.abs(asked(50) - (rest + way * (100 - rest))), where).toBeLessThan(1.6);
        for (let pull = -100; pull < 100; pull += 10) expect(asked(pull + 10), where).toBeGreaterThanOrEqual(asked(pull));
      }
    }
  }
  expect(bends).toBeGreaterThan(5);
  expect(pushed).toBeGreaterThan(50);
});
