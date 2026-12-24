import { describe, expect, it } from 'vitest';
import { between, foundFrom, match, moved, type Point, type Scene, seenFrom, type Stage } from './shadow';
import { box } from './solids';

const block = [box(0, 0, 0, 20, 10, 10)];
const plank = [box(0, 0, 0, 50, 30, 6)];
const word = { fr: '', en: '' };
const stageOf = (scene: (pose: readonly number[]) => Scene, more: Partial<Stage> = {}): Stage => ({
  controls: [{ kind: 'slide', name: word, says: [word, word, word], loose: true }, { kind: 'turn', name: word, says: Array(8).fill(word) }],
  scene, wall: { left: -80, bottom: -10, width: 160, height: 100 }, start: [2, 2], goal: [0, 0], shape: word, outline: word, shade: () => word, ...more,
});

describe('a shadow', () => {
  const widthOf = (far: number, turn = 0) => {
    const xs = seenFrom([0, 0, far], { solids: block, at: [0, 0, 100], turn })[0].outline.map(([x]) => x);
    return Math.max(...xs) - Math.min(...xs);
  };

  it('is as large as the lamp makes it: twice the thing half way, less from farther', () => {
    // Its nearest face, 5 in front of its middle, is the one that counts.
    expect(widthOf(200)).toBeCloseTo((20 * 200) / 95);
    expect(widthOf(400)).toBeLessThan(widthOf(200));
  });

  it('is as wide as the side that the thing shows to the lamp', () => {
    expect(widthOf(100_000, 2)).toBeCloseTo(10, 1);
    expect(widthOf(100_000, 1)).toBeGreaterThan(20);
  });
});

describe('the shape to find', () => {
  const one = stageOf(([lamp, turn]) => ({ lamps: [[between([0, 30, 60], lamp), 0, 200]], things: [{ solids: plank, at: [0, 20, 100], turn }] }));

  it('is found one step away from a loose control, and never from another one', () => {
    expect(match(one, one.goal)).toMatchObject({ exact: true, share: 1 });
    expect(foundFrom(one, [1, 0])).toEqual([0, 0]);
    expect(foundFrom(one, [2, 0])).toBeNull();
    expect(foundFrom(one, [0, 1])).toBeNull();
  });

  it('says on which side some shadow is missing, and where there is too much', () => {
    // The lamp goes to the right, the shadow to the left.
    expect(match(one, [2, 0])).toMatchObject({ exact: false, empty: 'right', beyond: 'left' });
    const away = stageOf(([there]) => ({ lamps: [[0, 0, 1e6]], things: [{ solids: block, at: [there * 30, 20, 1] }] }));
    expect(match(away, [1, 0])).toMatchObject({ exact: false, share: 0, empty: 'all', beyond: 'right' });
  });

  it('has a turn without an end, and a slide with two', () => {
    expect(moved(one, [0, 0], 1, -1)).toEqual([0, 7]);
    expect(moved(one, [0, 7], 1, 3)).toEqual([0, 2]);
    expect(moved(one, [0, 0], 0, -1)).toBeNull();
    expect(moved(one, [2, 0], 0, 1)).toBeNull();
  });

  it('with two lamps, is only what both shadows cover', () => {
    const lamps: Point[] = [[-60, 20, 200], [60, 20, 200]];
    const two = stageOf(([away]) => ({ lamps, things: [{ solids: [box(0, -20, 0, 40, 40, 2)], at: [0, 40, between([10, 50, 120], away)] }] }), { goal: [0, 0] });
    expect(match(two, [1, 0]).share).toBeLessThan(0.7);
    // The two shadows are apart: nothing is dark, however large they are.
    expect(match(two, [2, 0])).toMatchObject({ exact: false, share: 0, beyond: null });
  });

  it('counts what is painted on the wall', () => {
    const half = [[-40, 0], [0, 0], [0, 40], [-40, 40]] as const;
    const wall = stageOf(([away]) => ({ lamps: [[0, 0, 1e6]], things: [{ solids: [box(20, 0, 0, 40, 40, 1)], at: [away * 60, 0, 1] }], painted: [half] }));
    expect(match(wall, [1, 0])).toMatchObject({ exact: false, empty: 'right' });
    expect(match(wall, [1, 0]).share).toBeGreaterThan(0.3);
  });
});
