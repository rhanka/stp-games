import { describe, expect, it } from 'vitest';
import { createPace } from './pace';

const TURN = 1000 / 60;

/** A page of 60 turns per second. */
function page() {
  const pace = createPace();
  let now = 5000;
  /** One turn with a picture, `after` milliseconds after the last one. The page works 5 ms, 3 of them for the drawing. */
  const picture = (after = TURN, work = 5) => {
    pace.turn((now += after));
    pace.live();
    pace.drew(3);
    pace.worked(work);
  };
  const rest = (turns: number) => {
    for (let i = 0; i < turns; i++) pace.turn((now += TURN));
  };
  return { pace, picture, rest, now: () => now };
}

describe('the pace of a round', () => {
  it('has a middle, and the worst 5 pictures in 100', () => {
    const { pace, picture } = page();
    picture();
    for (let i = 0; i < 100; i++) picture(i % 10 === 9 ? 40 : 20);
    picture();
    const { perSecond, pictures, work, step } = pace.read();
    expect(pictures).toBe(100);
    expect(perSecond!.middle).toBeCloseTo(50);
    expect(perSecond!.worst).toBeCloseTo(25);
    expect(work.mean).toBeCloseTo(5, 0);
    // 2 ms beside the drawing, for the 1.3 steps of a picture of 22 ms.
    expect(step).toBeCloseTo(2 / (22 / TURN), 1);
  });

  it('counts the gaps, and says when the longest ones were, how much the page worked, and what was running', () => {
    const { pace, picture } = page();
    picture();
    pace.round();
    for (let i = 0; i < 60; i++) picture();
    pace.note('shaders');
    pace.worked(200);
    picture(300);
    picture();
    pace.note('models');
    picture(120);
    for (let i = 0; i < 3; i++) picture(60);
    picture();
    picture();
    const { over, gaps } = pace.read();
    expect(over).toEqual([5, 2, 1]);
    expect(gaps.map(({ ms }) => Math.round(ms))).toEqual([300, 120, 60]);
    expect(gaps[0]).toMatchObject({ page: 205, causes: ['shaders'] });
    expect(gaps[0].at).toBeCloseTo(1, 1);
    expect(gaps[1].causes).toEqual(['models']);
    expect(gaps[2].causes).toEqual([]);
  });

  it('takes a long task that is in no turn for the work of the page', () => {
    const { pace, picture, now } = page();
    picture();
    picture();
    const from = now();
    picture(300);
    picture();
    pace.task(from + 50, 180);
    pace.task(from + 280, 500); // after the gap, but for 20 ms
    expect(pace.read().gaps[0].page).toBeCloseTo(200);
  });

  it('does not take a pause, a hidden page or a rest for a gap', () => {
    const { pace, picture, rest } = page();
    for (let i = 0; i < 10; i++) picture();
    rest(400);
    for (let i = 0; i < 10; i++) picture();
    pace.away();
    picture(60_000);
    picture();
    picture();
    expect(pace.read().over).toEqual([0, 0, 0]);
  });

  it('counts the wait before the first picture as the opening, but not among the pictures', () => {
    const { pace, picture, rest } = page();
    rest(5);
    pace.note('models');
    picture(700);
    picture();
    picture();
    const { gaps, over, perSecond } = pace.read();
    expect(over).toEqual([1, 1, 1]);
    expect(gaps[0].causes).toEqual(['opening', 'models']);
    expect(perSecond!.worst).toBeCloseTo(60);
  });

  it('goes over the turns that the graphics card could not follow', () => {
    const { pace, picture } = page();
    picture();
    picture();
    const from = pace.read().pictures;
    for (let i = 0; i < 5; i++) {
      pace.turn(100_000 + i);
      pace.live();
    }
    expect(pace.read().pictures).toBe(from + 1);
    const late = page();
    late.picture();
    late.picture();
    for (let i = 0; i < 5; i++) {
      late.rest(1);
      late.pace.live();
    }
    late.picture();
    late.picture();
    expect(late.pace.read().gaps[0]).toMatchObject({ causes: ['card'] });
    expect(late.pace.read().gaps[0].ms).toBeCloseTo(6 * TURN);
  });

  it('keeps the first level and each change, and forgets all at a new round', () => {
    const { pace, picture } = page();
    picture();
    pace.round();
    pace.level('0');
    for (let i = 0; i < 60; i++) picture();
    pace.level('0');
    pace.level('3');
    picture(80);
    picture();
    const { levels, gaps } = pace.read();
    expect(levels.map(({ level }) => level)).toEqual(['0', '3']);
    expect(levels[1].at).toBeCloseTo(1, 1);
    expect(gaps[0].causes).toEqual(['level']);
    pace.round();
    expect(pace.read()).toMatchObject({ pictures: 0, over: [0, 0, 0], gaps: [], levels: [], perSecond: null });
  });

  it('says the last second and the longest gap of ten seconds', () => {
    const { pace, picture } = page();
    picture();
    picture(400);
    for (let i = 0; i < 120; i++) picture();
    expect(pace.now().longest).toBe(400);
    expect(pace.now().perSecond).toBeGreaterThanOrEqual(59);
    expect(pace.now().perSecond).toBeLessThanOrEqual(60);
    for (let i = 0; i < 700; i++) picture();
    expect(pace.now().longest).toBeCloseTo(TURN, 0);
  });
});
