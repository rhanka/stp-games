import { describe, expect, it } from 'vitest';
import { foundFrom, match, moved, type Pose, shadowsOf, type Stage } from '../../shadows/shadow';
import { elephant } from './stages';
import { walls } from './walls';

const stages = { elephant, ...walls };

const all = Object.entries(stages) as [string, Stage][];
const posesOf = ({ controls }: Stage) => controls.reduce<Pose[]>((list, { says }) => list.flatMap((pose) => says.map((_, place) => [...pose, place])), [[]]);
const percent = (stage: Stage, pose: Pose) => Math.round(match(stage, pose).share * 100);

describe.each(all)('%s', (name, stage) => {
  const poses = posesOf(stage);

  it('is drawn by one pose only', () => {
    expect(match(stage, stage.goal)).toEqual({ exact: true, share: 1, empty: null, beyond: null });
    expect(poses.filter((pose) => match(stage, pose).exact)).toEqual([stage.goal]);
  });

  it('is not there at the start, nor after one gesture, except for the boat: there the gesture is to choose', () => {
    expect(foundFrom(stage, stage.start)).toBeNull();
    const first = stage.controls.flatMap((_, i) => [moved(stage, stage.start, i, 1), moved(stage, stage.start, i, -1)]);
    if (name !== 'boat') for (const pose of first) if (pose) expect(foundFrom(stage, pose)).toBeNull();
  });

  it('goes up at each step of the lamp or of a thing towards its place', () => {
    stage.controls.forEach(({ kind, says }, i) => {
      if (kind !== 'slide') return;
      const filled = (place: number) => percent(stage, stage.goal.map((old, at) => (at === i ? place : old)));
      for (let place = 0; place < says.length; place++) if (place !== stage.goal[i]) expect(filled(place + Math.sign(stage.goal[i] - place)), `${i} from ${place}`).toBeGreaterThan(filled(place));
    });
  });

  it('is found without seeing it: each control in turn, where the most is said to be filled', () => {
    const lost = poses.filter((start) => {
      let pose = start;
      for (let round = 0; round < 3 && !match(stage, pose).exact; round++) {
        stage.controls.forEach(({ says }, i) => {
          pose = says.map((_, place) => pose.map((old, at) => (at === i ? place : old))).reduce((a, b) => (percent(stage, b) > percent(stage, a) ? b : a));
        });
      }
      return !match(stage, pose).exact;
    });
    // Closed, the umbrella says more once turned over; whatever comes first, the last button fills the shape.
    expect(lost).toEqual([]);
  });

  it('is on the wall, all of it', () => {
    const { left, bottom, width, height } = stage.wall;
    // With two lamps, what one of them draws alone may go past it.
    const points = shadowsOf(stage.scene(stage.goal)).flat(2);
    for (const [x, y] of points) {
      expect(x).toBeGreaterThan(left);
      expect(x).toBeLessThan(left + width);
      expect(y).toBeGreaterThan(bottom);
      expect(y).toBeLessThan(bottom + height);
    }
  });

  it('says each of its shadows in both languages, and never the name of the shape before it is found', () => {
    const words = [stage.outline, ...poses.flatMap((pose) => stage.controls.map((_, i) => stage.shade(pose, i)))];
    for (const language of ['fr', 'en'] as const) {
      const shape = stage.shape[language].split(' ').at(-1)!;
      for (const text of words) {
        expect(text?.[language]).toMatch(/^\p{Lu}.*\.$/u);
        expect(text[language].toLowerCase()).not.toContain(shape);
      }
    }
  });
});

it('says where some shadow is missing', () => {
  expect(match(stages.elephant, [2, 0, 1])).toMatchObject({ exact: false, empty: 'left' }); // no trunk
  expect(match(stages.elephant, [0, 4, 1])).toMatchObject({ exact: false, empty: 'right' }); // the string on the other side
  expect(match(stages.elephant, [0, 0, 0])).toMatchObject({ exact: false, beyond: 'left' }); // the lamp too near
  expect(match(stages.sun, [1, 0])).toMatchObject({ exact: false, empty: 'right' });
  expect(match(stages.fish, [4, 0])).toMatchObject({ exact: false, empty: 'left' });
});
