/** A second round in the same world: its models are there already, with the colours of the theme of now. */
import { beforeEach, expect, it, vi } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { darkTestTheme, testTheme } from '../../core/testing';
import type { Theme } from '../../gl/types';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { build, buildFar, buildPlain } from './art/twin';
import { createWorld, ensureRows } from './rules';
import { createStage } from './stage';
import { module } from './testing';
import { fr } from './texts';
import { createView3D } from './view3d';
import { WORLDS } from './worlds';

vi.mock('./art/twin', async (original) => {
  const twin = await original<typeof import('./art/twin')>();
  return { ...twin, build: vi.fn(twin.build), buildFar: vi.fn(twin.buildFar), buildPlain: vi.fn(twin.buildPlain) };
});

const [garden, village, harbour] = WORLDS;
const midi = WORLDS.find(({ id }) => id === 'midi')!;

function round(data: (typeof WORLDS)[number]) {
  const world = createWorld(createRandom(5), 'vif', data.course);
  ensureRows(world, 40);
  const view = createView3D(world, { data, look: 'pixels', hero: 'herisson', hat: null, trail: () => null, stage: createStage(world, () => 'herisson'), texts: fr, record: 0 });
  return (theme: Theme) => createRecordingRenderer3D({ ...module.meta.view, theme }).record({ render3d: view.draw } as unknown as GameInstance)
    .shapes().map(({ shape, position, color }) => [shape, ...position, ...color].map((part) => (typeof part === 'number' ? Math.round(part * 1e4) : part)).join());
}
/** Models made by `work`. Those of the round itself are made each time: the kite and the seed. */
const made = (work: () => void) => {
  const all = [build, buildFar, buildPlain].map((one) => vi.mocked(one));
  const before = all.reduce((sum, { mock }) => sum + mock.calls.length, 0);
  work();
  return all.reduce((sum, { mock }) => sum + mock.calls.length, 0) - before;
};

// Two other worlds: nothing is left of the test before.
beforeEach(() => [village, harbour].forEach(round));

it('makes no model of the world again, also after a round in another one', () => {
  expect(made(() => round(midi))).toBeGreaterThan(50);
  expect(made(() => round(midi))).toBe(2);
  expect(made(() => round(garden))).toBeGreaterThan(50);
  expect(made(() => round(midi))).toBe(2);
  // Only two worlds are kept: the memory of a phone is small.
  round(village);
  expect(made(() => round(garden))).toBeGreaterThan(50);
});

it('gives them the colours of the theme of now, to each view that draws them', () => {
  const alone = round(midi);
  const [day, evening] = [alone(testTheme), alone(darkTestTheme)];
  expect(evening).not.toEqual(day);
  expect(alone(testTheme)).toEqual(day);
  // Another round takes the same models in the evening, then the first one draws by day again.
  const other = round(midi);
  expect(other(darkTestTheme)).toEqual(evening);
  expect(alone(testTheme)).toEqual(day);
  expect(other(darkTestTheme)).toEqual(evening);
});
