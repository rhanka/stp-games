/** Only for the tests. */
import type { GameInstance, GameModule } from '../../core/contract';
import { withParts } from '../../core/parts';
import { createRandom } from '../../core/random';
import { testTheme } from '../../core/testing';
import type { Level } from '../../gl3d/quality';
import { Scene } from '../../gl3d/scene';
import { createRecordingRenderer3D, meshOf, type RecordedShape, sceneStats } from '../../gl3d/testing';
import type { Area } from '../../gl3d/types';
import { placeWide } from '../../shell/placeBoard';
import { openBox } from './art/model';
import game from './index';
import later from './later';
import { type Layout, layoutFor, UPRIGHT } from './layout';
import { PATH } from './path';
import { progress } from './progress';
import { createWorld, ensureRows, type Meadow, requestHop, stepWorld } from './rules';
import { createStage } from './stage';
import { fr } from './texts';
import { createView3D } from './view3d';
import { WORLDS } from './worlds';
import { addWorlds } from './worlds/known';

addWorlds(later);

/** The game with the worlds that the shell gives it. */
export const module: GameModule = withParts(game, (value) => WORLDS.find(({ id }) => id === value));

/** The device of someone who has walked the whole path: every world is open. */
export function openWorlds(): void {
  progress.erase();
  progress.add({ world: 'jardin', row: 0, lanterns: 0, prints: PATH[PATH.length - 1].at });
}

/** A phone of 412 x 915 and one of 360 x 640, in the units of the box: the canvas, and what the page leaves free. */
export const PHONES = [
  { left: -11, right: 371, top: -208, bottom: 641, free: { x: 0, y: -76, width: 360, height: 706 } },
  { left: -12, right: 372, top: -133, bottom: 549, free: { x: 0, y: 0, width: 360, height: 540 } },
] as const;

/** A round at the lively pace in big pixels, as it stands on this row. */
export function open(slant: number, data: (typeof WORLDS)[number], seed: number, row: number, column?: number, layout: Layout = UPRIGHT) {
  const world = createWorld(createRandom(seed), 'vif', data.course);
  ensureRows(world, row + 30);
  const stage = createStage(world, () => 'herisson', () => 'bulles');
  const view = createView3D(world, { data, look: 'pixels', hero: 'herisson', hat: 'toque', trail: () => 'bulles', stage, texts: fr, record: 0, slant });
  world.hog.row = row;
  world.hog.x = column ?? (world.rows[row].kind === 'meadow' ? (world.rows[row] as Meadow).trail : 4);
  world.time = row * 1.7;
  if (layout.wide) view.fit(layout);
  for (let i = 0; i < 60; i++) view.follow(0.1);
  const scenes = new Map<Level, Scene>();
  const draw = (free: Area, level: Level = 'high') => {
    const r3 = createRecordingRenderer3D({ width: layout.width, height: layout.height, level });
    Object.assign(r3, { free });
    return r3.record({ render3d: view.draw } as unknown as GameInstance);
  };
  /** The triangles of a picture, without the checks of the recording renderer: for the tests that look at thousands of them. */
  const count = (free: Area, level: Level) => {
    let scene = scenes.get(level);
    if (!scene) scenes.set(level, (scene = new Scene({ view: { width: layout.width, height: layout.height }, theme: testTheme, reducedMotion: false, level })));
    scene.free = free;
    scene.reset();
    view.draw(scene);
    return sceneStats(scene).triangles;
  };
  return { world, view, stage, draw, count };
}

/** A box that goes without its lower face: see `drawModel`. */
export const isOpen = (shape: RecordedShape) => meshOf(shape) === openBox;

/** As if the screen were ten times larger: nothing is left out. */
export const EVERYTHING: Area = { x: -1800, y: -3000, width: 3960, height: 7000 };
export const WIDE = layoutFor(placeWide({ width: 616, height: 336 }, module.meta.wide!.height).shape);
export const nameOf = ({ shape, position, size, scale, color }: RecordedShape) => [shape, ...[...position, ...size, ...scale, ...color].map((value) => value.toFixed(3))].join(' ');

/** One hop after the other, with a giant that stays: what it meets flies away and falls down again. */
export const stamp = ({ world, view, stage }: ReturnType<typeof open>, steps: number, each: () => void) => {
  world.giant = { left: 10, time: 10, leaving: false };
  for (let i = 0; i < steps; i++) {
    if (!world.hog.hop) requestHop(world, i % 17 === 16 ? 'left' : 'up');
    world.giant!.left = Math.max(5, world.giant!.left);
    stepWorld(world, 1 / 30);
    stage.update(1 / 30);
    view.follow(1 / 30);
    if (i % 5 === 0) each();
  }
};
