import { expect, it } from 'vitest';
import { assist } from './assist';
import { trackOf } from './circuits';
import { createRace, step } from './rules';
import type { Command, Level } from './state';
import './testCircuit';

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
      for (let d = 0; d <= 6; d++) for (const pull of [10, 40, 100]) expect(helped(d * side, 8 * side, pull * side) * side).toBeGreaterThanOrEqual(0);
      expect(helped(5 * side, 8 * side, 100 * side) * side).toBeLessThan(30);
      expect(helped(5 * side, 8 * side, 0) * side).toBeLessThan(0);
      expect(helped(5 * side, 8 * side, -100 * side)).toBe(-100 * side);
    }
  }
});
