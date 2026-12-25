import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { type Arms, type ArmState, createArms, LEAST, loosen, mayMove, PACES, type Pace, stepArms, waysFrom } from './arms';
import { COLUMNS, ROWS, SCREENS, spots } from './screens';

const NAMES = Object.keys(PACES) as Pace[];
/** Ladders of a ledge that no arm closes, with the other ways. */
const open = (screen: (typeof SCREENS)[number], arms: Arms, row: number) =>
  waysFrom(screen, row) - arms.states.filter(({ arm, phase }) => arm.kind === 'wind' && arm.row === row && ['sign', 'act', 'back'].includes(phase)).length;

describe.each(SCREENS)('screen $id', (screen) => {
  it('is a whole table, with one start and one lamp that burns', () => {
    expect(screen.rows).toHaveLength(ROWS);
    for (const row of screen.rows) expect(row).toHaveLength(COLUMNS);
    expect(spots(screen, 'S')).toHaveLength(1);
    expect(spots(screen, 'F')).toHaveLength(1);
  });

  it('has eight arms, each on something that is there, and at least one for each lamp', () => {
    expect(screen.arms).toHaveLength(8);
    const lamps = spots(screen, '*M').length;
    for (const { kind, row, columns: [first, last], lamp } of screen.arms) {
      expect(lamp).toBeLessThan(lamps);
      for (let column = first; column <= last; column++) {
        if (kind === 'wind') expect(screen.rows[row - 1][column]).toBe('H');
        else if (kind === 'tilt') expect(screen.rows[row][column]).toBe('t');
      }
    }
    for (let lamp = 0; lamp < lamps; lamp++) expect(screen.arms.some((arm) => arm.lamp === lamp)).toBe(true);
  });

  it('keeps one way up open, whatever the order in which the arms are asked to move', () => {
    const rows = [...new Set(screen.arms.map(({ row }) => row))];
    // Every order of the arms that wind: the only ones that shut a way.
    const orders = (left: number[]): number[][] => (left.length === 0 ? [[]] : left.flatMap((one, i) => orders(left.filter((_, j) => j !== i)).map((rest) => [one, ...rest])));
    const winding = screen.arms.flatMap(({ kind }, i) => (kind === 'wind' ? [i] : []));
    for (const order of orders(winding)) {
      const arms = createArms(screen, 'tempete');
      for (const i of order) {
        const state = arms.states[i];
        if (mayMove(screen, arms, state)) state.phase = 'act';
        for (const row of rows) if (waysFrom(screen, row) > 0) expect(open(screen, arms, row)).toBeGreaterThan(0);
      }
    }
  });

  it.each(NAMES)('keeps it open in the storm itself, at the pace %s, on every storey', (pace) => {
    const lamps = spots(screen, '*M').length;
    for (let seed = 1; seed <= 12; seed++) for (let done = 0; done < lamps; done++) {
      const arms = createArms(screen, pace, 1.3);
      const lit = Array.from({ length: lamps }, (_, i) => i < done);
      const random = createRandom(seed);
      const row = spots(screen, '*M')[done].row + 1;
      for (let i = 0; i < 40 * 60; i++) {
        stepArms(screen, arms, { row, lit, random }, 1 / 60);
        expect(arms.states.filter(({ phase }) => phase === 'sign' || phase === 'act' || phase === 'back').length).toBeLessThanOrEqual(PACES[pace].most);
        for (const { arm } of arms.states) if (arm.kind === 'wind') expect(open(screen, arms, arm.row)).toBeGreaterThan(0);
      }
    }
  });
});

describe('an arm', () => {
  const [screen] = SCREENS;
  const run = (taught: boolean) => {
    const arms = createArms(screen, 'brise', 1, taught);
    const heard: { state: ArmState; phase: string; at: number }[] = [];
    const random = createRandom(3);
    for (let i = 0; i < 30 * 60; i++) stepArms(screen, arms, { row: 11, lit: [false, false, false], random }, 1 / 60, (state) => heard.push({ state, phase: state.phase, at: i / 60 }));
    return { arms, heard };
  };

  it('always gives its sign before it moves, and longer the first time of a round', () => {
    const { heard } = run(true);
    expect(heard.length).toBeGreaterThan(4);
    for (let i = 0; i + 1 < heard.length; i += 2) {
      expect([heard[i].phase, heard[i + 1].phase, heard[i].state === heard[i + 1].state]).toEqual(['sign', 'act', true]);
    }
    const signOf = ({ heard: [from, to] }: ReturnType<typeof run>) => to.at - from.at;
    expect(signOf(run(false))).toBeGreaterThan(signOf(run(true)) * 1.5);
  });

  it('says it for 1.2 s at the least before it can strike, on each night at each pace', () => {
    expect(LEAST).toBeGreaterThanOrEqual(1.2);
    for (const pace of NAMES) for (const night of [0, 1, 2]) for (const table of SCREENS) {
      const arms = createArms(table, pace, 1 + night * 0.15);
      const lit = spots(table, '*M').map(() => false);
      const [random, since] = [createRandom(night), new Map<ArmState, number>()];
      let acts = 0;
      for (let i = 0; i < 60 * 60; i++) stepArms(table, arms, { row: table.arms[0].row, lit, random }, 1 / 60, (state) => {
        if (state.phase === 'sign') since.set(state, i);
        else { acts++; expect((i - since.get(state)!) / 60, `${table.id}, ${pace}, night ${night + 1}`).toBeGreaterThanOrEqual(1.2 - 1 / 60); }
      });
      expect(acts).toBeGreaterThan(4);
    }
  });

  it('does not come back once the light has touched it', () => {
    const arms = createArms(screen, 'tempete');
    for (const state of arms.states) loosen(state);
    const random = createRandom(1);
    for (let i = 0; i < 20 * 60; i++) stepArms(screen, arms, { row: 11, lit: [false, false, false], random }, 1 / 60);
    expect(arms.states.every(({ phase }) => phase === 'gone')).toBe(true);
  });

  it('leaves the lit storeys alone', () => {
    const arms = createArms(screen, 'tempete');
    const random = createRandom(1);
    for (let i = 0; i < 40 * 60; i++) stepArms(screen, arms, { row: 8, lit: [true, true, false], random }, 1 / 60, ({ arm }) => expect(arm.lamp).toBe(2));
  });
});
