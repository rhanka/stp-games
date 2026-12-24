// What keeps the round fluid on a slow device: docs/3D_GAMES.md, « The still picture ».
import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { testTheme } from '../../core/testing';
import { FluidScene, slide } from '../../gl3d/fluid';
import { FluidMeter, keyOf } from '../../gl3d/fluidMeter';
import { QUALITY_KEY, QualityMeter } from '../../gl3d/quality';
import { placeWide } from '../../shell/placeBoard';
import { layoutFor, UPRIGHT, VIEW } from './layout';
import { createWorld, stepWorld } from './rules';
import { createView3D } from './view3d';

const FLAT = layoutFor(placeWide({ width: 1256, height: 776 }, VIEW.height).shape);

it.each([['a phone upright', UPRIGHT], ['a tablet held flat', FLAT]])('draws the garden and its meadow once on %s, then only what moves', (_, layout) => {
  const world = createWorld(createRandom(4), 'difficile');
  const view = createView3D(world);
  view.fit(layout);
  const scene = new FluidScene({ view: layout, theme: testTheme, reducedMotion: false, level: 'low' });
  scene.allowed = true;
  view.draw(scene);
  expect(scene.keeps).toBe(true);
  const still = () => scene.batches.filter(({ fixed, count }) => fixed && count > 0);
  const first = still();
  expect(first).toHaveLength(2);
  // Where the picture is laid: a camera that it does not follow gives no number at all, and an empty screen.
  const { projection } = scene.camera!.views[0];
  const place = new Float32Array(4);
  expect(slide(place, projection, projection)).toBe(true);
  expect([...place].map((value) => value + 0)).toEqual([1, 1, 0, 0]);
  for (let i = 0; i < 30; i++) stepWorld(world, 1 / 60);
  view.draw(scene);
  expect(still().every((batch, i) => batch === first[i])).toBe(true);
  expect(scene.batches.filter(({ shape, fixed, count }) => shape === 'still' && !fixed && count > 0)).toEqual([]);
});

it('keeps the step of this game beside the level of the version before, which neither reads it nor erases it', () => {
  const map = new Map<string, string>();
  const store = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) };
  const play = (meter: QualityMeter | FluidMeter, interval: number) => {
    meter.begin();
    for (let i = 0; i < 400; i++) meter.add(interval, interval);
    meter.end();
  };
  play(new FluidMeter('labyrinthe', undefined, store), 50);
  const key = keyOf('labyrinthe');
  const own = map.get(key);
  expect(key).toBe('stp-games.3d-quality.labyrinthe');
  expect(own).toBeDefined();
  expect(map.has(QUALITY_KEY)).toBe(false);
  // The version before had the meter that all the other games share.
  const before = new QualityMeter(store);
  expect(before.level).toBe('high');
  play(before, 50);
  expect(map.has(QUALITY_KEY)).toBe(true);
  expect(map.get(key)).toBe(own);
});
