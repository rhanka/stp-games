/** The world on the whole screen of a phone: the lively pace with the big pixels. Both angles of the camera are held here, whichever one `SLANT` chooses. */
import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { createRecordingRenderer } from '../../core/testing';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D, type RecordedShape, type RecordingRenderer3D } from '../../gl3d/testing';
import type { Area, MutableVec3 } from '../../gl3d/types';
import type { Level } from '../../gl3d/quality';
import { placeWide } from '../../shell/placeBoard';
import { chapterAt, isAbout } from './chapters';
import { FIELD_HEIGHT, type Layout, layoutFor, UPRIGHT, VIEW } from './layout';
import { COLUMNS, createWorld, type Direction, ensureRows, type Lane, type Meadow, requestHop, stepWorld } from './rules';
import { createStage, HEIGHTS, LAMP } from './stage';
import { module } from './testing';
import { fr } from './texts';
import { isThick, isWalled, OFF } from './traps';
import { createView3D, CROWDED } from './view3d';
import { WORLDS } from './worlds';

/** A phone of 412 x 915 and one of 360 x 640, in the units of the box: the canvas, and what the page leaves free. */
const PHONES = [
  { left: -11, right: 371, top: -208, bottom: 641, free: { x: 0, y: -76, width: 360, height: 706 } },
  { left: -12, right: 372, top: -133, bottom: 549, free: { x: 0, y: 0, width: 360, height: 540 } },
] as const;

const LEVELS: readonly Level[] = ['high', 'medium', 'low', 'plain'];

function open(slant: number, data: (typeof WORLDS)[number], seed: number, row: number, column?: number, layout: Layout = UPRIGHT) {
  const world = createWorld(createRandom(seed), 'vif', data.course);
  ensureRows(world, row + 30);
  const stage = createStage(world, () => 'herisson', () => 'bulles');
  const view = createView3D(world, { data, look: 'pixels', hero: 'herisson', hat: 'toque', trail: () => 'bulles', stage, texts: fr, record: 0, slant });
  world.hog.row = row;
  world.hog.x = column ?? (world.rows[row].kind === 'meadow' ? (world.rows[row] as Meadow).trail : 4);
  world.time = row * 1.7;
  if (layout.wide) view.fit(layout);
  for (let i = 0; i < 60; i++) view.follow(0.1);
  const draw = (free: Area, level: Level = 'high') => {
    const r3 = createRecordingRenderer3D({ width: layout.width, height: layout.height, level });
    Object.assign(r3, { free });
    return r3.record({ render3d: view.draw } as unknown as GameInstance);
  };
  return { world, view, stage, draw };
}

/** A box that goes without its lower face: see `drawModel`. */
const isOpen = ({ shape, triangles }: RecordedShape) => shape === 'mesh' && triangles === 10;

/** As if the screen were ten times larger: nothing is left out. */
const EVERYTHING: Area = { x: -1800, y: -3000, width: 3960, height: 7000 };
const WIDE = layoutFor(placeWide({ width: 616, height: 336 }, module.meta.wide!.height).shape);
const nameOf = ({ shape, position, size, scale, color }: RecordedShape) => [shape, ...[...position, ...size, ...scale, ...color].map((value) => value.toFixed(3))].join(' ');

/** The shapes of `all` that are on the screen of the phone, but not in `some`. */
function missing(some: RecordingRenderer3D, all: RecordingRenderer3D, phone: (typeof PHONES)[number]): string[] {
  const drawn = new Map<string, number>();
  for (const shape of some.shapes()) drawn.set(nameOf(shape), (drawn.get(nameOf(shape)) ?? 0) + 1);
  const at: MutableVec3 = [0, 0, 0];
  return all.shapes().filter((shape) => {
    const count = drawn.get(nameOf(shape)) ?? 0;
    drawn.set(nameOf(shape), count - 1);
    if (count > 0) return false;
    // What lies flat on the ground is a sheet without any height, stretched by its group.
    const flat = shape.shape === 'mesh' && !isOpen(shape);
    const { position: [x, y, z] } = shape;
    const [width, height, depth] = shape.size.map((side, axis) => (flat ? (axis === 1 ? 0 : side * shape.scale[axis]) : side));
    let [from, to, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let corner = 0; corner < 8; corner++) {
      project(all.camera!, x + (corner & 1 ? width : -width) / 2, y + (corner & 2 ? height : -height) / 2, z + (corner & 4 ? depth : -depth) / 2, at);
      [from, to, top, bottom] = [Math.min(from, at[0]), Math.max(to, at[0]), Math.min(top, at[1]), Math.max(bottom, at[1])];
    }
    return Math.min(to - phone.left, phone.right - from, bottom - phone.top, phone.bottom - top) > 0.5;
  }).map(nameOf);
}

describe.each([0, 17])('the full screen, seen from %i degrees', (slant) => {
  it('has ground up to its four corners, whatever the column of the hero', () => {
    for (const column of [0, 4, 8]) {
      const { draw } = open(slant, WORLDS[0], 1, 40, column);
      for (const phone of PHONES) {
        const r3 = draw(phone.free);
        const ground = r3.shapes('box').filter(({ size: [width, , depth] }) => width >= COLUMNS && depth === 1).map(({ position }) => position[2]);
        const [far, near] = [Math.min(...ground) - 0.5, Math.max(...ground) + 0.5];
        // The land as the screen shows it, its corners in turn: each corner of the screen is on the same side of its four edges.
        const land = [[4 - COLUMNS / 2 - 9, far], [4 + COLUMNS / 2 + 9, far], [4 + COLUMNS / 2 + 9, near], [4 - COLUMNS / 2 - 9, near]].map(([x, z]) => {
          const at: MutableVec3 = [0, 0, 0];
          project(r3.camera!, x, 0, z, at);
          return at;
        });
        for (const x of [phone.left, phone.right]) {
          for (const y of [phone.top, phone.bottom]) {
            land.forEach(([ax, ay], i) => {
              const [bx, by] = land[(i + 1) % 4];
              expect((bx - ax) * (y - ay) - (by - ay) * (x - ax), `edge ${i} at ${x}, ${y}`).toBeGreaterThan(0);
            });
          }
        }
      }
    }
  });

  it('goes on under the buttons: the renderer stops a scene sharply where its area ends inside the box', () => {
    for (const world of WORLDS) {
      const { draw, view } = open(slant, world, 1, 40);
      for (const turned of [false, true]) {
        // The screen turned, then turned back: the camera is made again.
        if (turned) {
          view.fit(layoutFor({ width: 915, height: 412, wide: true, over: { left: 0, right: 0 } }));
          view.fit(layoutFor({ ...VIEW, wide: false, over: { left: 0, right: 0 } }));
        }
        const { area } = draw(PHONES[0].free).camera!.views[0];
        expect([area.x, area.y, area.width, area.height], world.id).toEqual([0, 0, VIEW.width, VIEW.height]);
      }
    }
  });

  it('shows the cells of the next hop, also the one behind, above the buttons', () => {
    for (const column of [0, 4, 8]) {
      const { draw } = open(slant, WORLDS[0], 1, 40, column);
      const { camera } = draw(PHONES[0].free);
      const at: MutableVec3 = [0, 0, 0];
      for (const [x, row] of [[column, 41], [column, 43], [column, 39], [column - 1, 40], [column + 1, 40]]) {
        project(camera!, x, 0, -row + 0.5, at);
        expect(at[0], `${x}, ${row}`).toBeGreaterThan(8);
        expect(at[0], `${x}, ${row}`).toBeLessThan(VIEW.width - 8);
        expect(at[1], `${x}, ${row}`).toBeLessThan(FIELD_HEIGHT);
      }
    }
  });

  it('lets nothing come unseen from under the buttons, on the row of the hero nor on the one behind', () => {
    for (const column of [0, 4, 8]) {
      const { draw } = open(slant, WORLDS[0], 1, 40, column);
      const { camera } = draw(PHONES[0].free);
      const at: MutableVec3 = [0, 0, 0];
      for (const row of [40, 39]) {
        for (let x = column - 8; x <= column + 8; x += 0.25) {
          project(camera!, x, 0, -row, at);
          if (at[0] > 0 && at[0] < VIEW.width) expect(at[1], `${x}, ${row}`).toBeLessThan(FIELD_HEIGHT);
        }
      }
    }
  });

  it('shows what comes from the sides in time to hop back, from every column and at the fastest pace', () => {
    const { world, view, draw } = open(slant, WORLDS[0], 1, 40);
    ensureRows(world, 160);
    const fastest = Math.max(...world.rows.map((row) => (row.kind === 'path' ? Math.abs(row.velocity) : 0)));
    const at: MutableVec3 = [0, 0, 0];
    const seconds: number[] = [];
    for (let column = 0; column < COLUMNS; column++) {
      world.hog.x = column;
      for (let i = 0; i < 60; i++) view.follow(0.1);
      const { camera } = draw(PHONES[1].free);
      for (const side of [-1, 1]) {
        // On the next row, from the hero to the side of the screen.
        let reach = 0;
        for (; reach < COLUMNS; reach += 0.05) {
          project(camera!, column + side * reach, 0.4, -41, at);
          if (at[0] < PHONES[1].left || at[0] > PHONES[1].right) break;
        }
        seconds.push((reach - 0.3) / fastest);
      }
    }
    expect(fastest).toBeGreaterThan(3);
    // Four hops of 0.15 s.
    expect(Math.min(...seconds)).toBeGreaterThan(0.6);
  });

  // Each world on its own: all of them together are long for one test.
  it.each(WORLDS.map((data) => [data.id, data] as const))('stays inside the budget of the big pixels: what is off the screen is not drawn: %s', (_, data) => {
    let [most, where] = [0, ''];
    for (let seed = 1; seed <= 4; seed++) {
      for (let row = 5; row < 150; row += 9) {
        const { triangles, drawCalls } = open(slant, data, seed, row).draw(PHONES[0].free).stats();
        expect(drawCalls).toBeLessThan(200);
        if (triangles > most) [most, where] = [triangles, `seed ${seed}, row ${row}`];
      }
    }
    expect(most, where).toBeLessThan(33_000);
  });

  /** A real hop, by the rules, up to its middle: the hero is in the air, between two rows, and all that moves has moved. */
  const hopHalfway = ({ world, stage, view }: ReturnType<typeof open>) => {
    const way = (['up', 'left', 'right', 'down'] as Direction[]).find((direction) => requestHop(world, direction) === 'started');
    expect(way).toBeDefined();
    while (world.hog.hop!.elapsed < world.hog.hop!.time / 2) {
      stepWorld(world, 1 / 60);
      stage.update(1 / 60);
      view.follow(1 / 60);
    }
  };

  // A row keeps the scenery that it had when it was first drawn: each level has a view of its own.
  describe.each(PHONES.flatMap((phone) => LEVELS.map((level) => [phone.right - phone.left, level, phone] as const)))('on a phone %i wide, drawn at the level %s', (_, level, phone) => {
    it.each(WORLDS.map((data) => [data.id, data] as const))('leaves out only what is off the screen, also in the middle of a hop: %s', (_, data) => {
      for (const row of [23, 50, 68, 131]) {
        const round = open(slant, data, row === 68 ? 2 : 3, row);
        const nothingLost = (when: string, at = level) => expect(missing(round.draw(phone.free, at), round.draw(EVERYTHING, at), phone), `row ${row}, ${when}`).toEqual([]);
        nothingLost('standing');
        hopHalfway(round);
        nothingLost('in a hop');
        expect(round.stage.place.lift, `row ${row}`).toBeGreaterThan(0.2);
        // The device gets slower during the round.
        if (level === 'high') for (const slower of LEVELS.slice(1)) nothingLost(`then ${slower}`, slower);
      }
    });
  });

  it.each(WORLDS.map((data) => [data.id, data] as const))('flat: everything is drawn, on the screen or not: %s', (_, data) => {
    const { shape } = placeWide({ width: 616, height: 336 }, module.meta.wide!.height);
    for (const level of LEVELS) {
      const { draw } = open(slant, data, 3, 50, undefined, layoutFor(shape));
      const [some, all] = [{ x: 0, y: 0, width: shape.width, height: shape.height }, EVERYTHING].map((free) => draw(free, level).shapes().map(nameOf));
      expect(some, level).toEqual(all);
    }
  });

  it('draws little around the screen on a good device', () => {
    let [sum, pictures] = [0, 0];
    for (const data of WORLDS) for (const seed of [1, 2]) for (let row = 5; row < 150; row += 18) for (const phone of PHONES) [sum, pictures] = [sum + open(slant, data, seed, row).draw(phone.free).stats().triangles, pictures + 1];
    expect(sum / pictures).toBeLessThan(19_500);
  });

  it.each(WORLDS.map((data) => [data.id, data] as const))('is lighter for a slow device: %s', (_, data) => {
    let most = 0;
    for (const seed of [1, 3, 4]) for (let row = 5; row < 150; row += 9) most = Math.max(most, open(slant, data, seed, row).draw(PHONES[0].free, 'low').stats().triangles);
    expect(most).toBeLessThan(26_000);
  });

  // The heaviest state of a river of ice: a child who runs along it has stepped on every thin block before the first one goes.
  it('is lighter for a slow device while all the thin ice of a river cracks', () => {
    let rivers = 0;
    for (const seed of [2, 3, 5, 8]) {
      const { world, view, draw } = open(slant, WORLDS.find(({ id }) => id === 'village')!, seed, 30);
      world.rows.forEach((row, index) => {
        if (row.kind === 'meadow' || row.trap?.kind !== 'cracks' || index > 50) return;
        const { trap } = row;
        const thin = row.items.filter((item) => !isThick(trap, item));
        world.hog.row = index;
        world.hog.x = thin[0].at - OFF;
        for (let i = 0; i < 60; i++) view.follow(0.1);
        // The real rules: one step on each, one after the other.
        for (const { at } of thin) {
          world.hog.x = at - OFF;
          stepWorld(world, 1 / 60);
        }
        expect([world.end, world.tally.cracks]).toEqual([null, thin.length]);
        world.tally.cracks = 0;
        world.time += trap.hot * 0.9;
        const all = draw(PHONES[0].free, 'low').stats();
        // The same moment with whole ice.
        const { items } = row;
        row.items = items.map((item) => ({ ...item, dive: null }));
        const whole = draw(PHONES[0].free, 'low').stats();
        row.items = items;
        expect(all.triangles - whole.triangles, 'the cracks are drawn').toBeGreaterThan(500);
        expect(all.triangles, `draw ${seed}, row ${index}`).toBeLessThan(26_000);
        // Boxes go together: no call for each line.
        expect(all.drawCalls).toBeLessThanOrEqual(whole.drawCalls + 1);
        rivers++;
      });
    }
    expect(rivers).toBeGreaterThan(3);
  });

  it.each([['on a phone', UPRIGHT], ['in a wide box', WIDE]] as const)('counts a river that cracks for what it draws, and adds it to the rest of its row: %s', (_, layout) => {
    const { world, view, draw } = open(slant, WORLDS.find(({ id }) => id === 'village')!, 2, 30, undefined, layout);
    const ice = world.rows.find((row): row is Lane => row.kind !== 'meadow' && row.trap?.kind === 'cracks')!;
    // Nothing else around: the picture stays far below the budget, so no other row gets lighter.
    world.rows.forEach((_, index) => { world.rows[index] = { kind: 'meadow', trail: 4, blocks: Array<0>(COLUMNS).fill(0), ice: false, spring: -1, lantern: -1 }; });
    const trap = ice.trap!;
    const items = ice.items.map((item) => (isThick(trap, item) ? item : { ...item, dive: { period: 1e6, at: world.time - trap.hot * 0.95, under: 1e6 - trap.hot } }));
    const [bare, cracked] = [{ ...ice, items: [], trap: undefined }, { ...ice, items }].map((row) => {
      // A slow device has land beside one row out of two.
      world.rows[32] = row;
      // Drawn first: the picture chooses the colours, and the land at the sides.
      const { triangles } = draw(layout.wide ? { x: 0, y: 0, width: layout.width, height: layout.height } : PHONES[0].free, 'low').stats();
      return [view.weigh(32, 0), triangles];
    });
    if (layout.wide) expect(bare[0], 'the land beside it').toBeGreaterThan(0);
    expect(cracked[1] - bare[1]).toBeGreaterThan(1000);
    expect(cracked[0] - bare[0]).toBe(cracked[1] - bare[1]);
  });

  it('writes the number of a row whole', () => {
    let numbers = 0;
    for (const column of [0, 8]) {
      for (let row = 5; row < 30; row += 3) {
        const { view, draw } = open(slant, WORLDS[0], 1, row, column);
        draw(PHONES[0].free);
        const r = createRecordingRenderer(module.meta.view);
        view.drawOver(r, null);
        for (const { method, args } of r.calls) {
          if (method !== 'text' || !/^\d+0$/.test(String(args[0]))) continue;
          numbers++;
          expect(args[1]).toBeGreaterThanOrEqual(24);
          expect(args[1]).toBeLessThanOrEqual(VIEW.width - 24);
          expect(args[2]).toBeLessThan(FIELD_HEIGHT);
        }
      }
    }
    expect(numbers).toBeGreaterThan(10);
  });

  it('reads a drag along the way ahead as straight up, and a tap in its own column', () => {
    const { view, draw } = open(slant, WORLDS[0], 1, 40, 3);
    const { camera } = draw(PHONES[0].free);
    const at: MutableVec3 = [0, 0, 0];
    const place = (x: number, row: number) => {
      project(camera!, x, 0, -row, at);
      return [at[0], at[1]] as const;
    };
    const from = place(3, 40);
    for (const [x, row, way] of [[3, 42, 'up'], [3, 38, 'down'], [1, 40, 'left'], [5, 40, 'right']] as const) {
      const to = place(x, row);
      const [dx, dy] = view.unslant(to[0] - from[0], to[1] - from[1]);
      const along = way === 'up' || way === 'down';
      expect(Math.abs(along ? dy : dx), way).toBeGreaterThan(Math.abs(along ? dx : dy) * 3);
      expect(along ? dy < 0 : dx < 0, way).toBe(way === 'up' || way === 'left');
    }
    expect(view.columnAt(from[0])).toBeCloseTo(3, 0);
  });
});

describe('the lively pace on the whole screen of a slow phone', () => {
  const LIMIT = 26_000;
  /** A place that is as full as this in one picture is looked at for twelve seconds, however many there are. */
  const NEARLY = 22_000;
  const EACH = WORLDS.map((data) => [data.id, data] as const);
  /** What moves comes in and goes out: after one picture of every place, where the hero stands still, the heaviest ones are looked at for twelve seconds, all their instants. */
  const sweep = (slant: number, data: (typeof WORLDS)[number], { seeds, watched, veiled = false, level = 'low' }: { seeds: number; watched: number; veiled?: boolean; level?: Level }) => {
    const places: { triangles: number; name: string; watch: () => number[] }[] = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const { world, view, stage, draw } = open(slant, data, seed, 5);
      ensureRows(world, 240);
      const look = (row: number) => {
        world.hog.row = row;
        world.hog.x = world.rows[row].kind === 'meadow' ? (world.rows[row] as Meadow).trail : 4;
        world.time = row * 1.7;
        for (let i = 0; i < 40; i++) {
          if (veiled) stage.update(0.1);
          view.follow(0.1);
        }
        if (veiled) expect(stage.veil).toBeGreaterThan(LAMP.veil);
        return draw(PHONES[0].free, level).stats().triangles;
      };
      for (let row = 5; row < 200; row += 3) {
        if (veiled && !isAbout(world.outline.chapters[chapterAt(world.outline, row)], 'veil')) continue;
        places.push({
          triangles: look(row),
          name: `draw ${seed}, row ${row}`,
          watch: () => {
            look(row);
            return Array.from({ length: 24 }, (_, step) => {
              world.time = row * 1.7 + step / 2;
              return draw(PHONES[0].free, level).stats().triangles;
            });
          },
        });
      }
    }
    expect(places.length).toBeGreaterThan(watched);
    places.sort((a, b) => b.triangles - a.triangles);
    const heavy = places.filter(({ triangles }) => triangles >= LIMIT).map(({ name, triangles }) => `${name}: ${triangles}`);
    for (const { name, watch } of places.filter(({ triangles }, i) => i < watched || triangles > NEARLY)) watch().forEach((triangles, step) => { if (triangles >= LIMIT) heavy.push(`${name}, ${step / 2} s: ${triangles}`); });
    expect(heavy).toEqual([]);
  };

  it.each(EACH)('is light at every place of forty draws: %s', { timeout: 90_000 }, (_, data) => sweep(0, data, { seeds: 40, watched: 60 }));
  it.each(EACH)('is light too from the other angle of the camera: %s', { timeout: 60_000 }, (_, data) => sweep(17, data, { seeds: 10, watched: 20 }));
  it.each(EACH)('is light in the veil, where everything that comes has its lamp: %s', { timeout: 60_000 }, (_, data) => sweep(0, data, { seeds: 20, watched: 20, veiled: true }));

  it.each(EACH)('is light on a device of the middle too: %s', { timeout: 60_000 }, (_, data) => sweep(0, data, { seeds: 12, watched: 40, level: 'medium' }));

  /** One hop after the other, with a giant that stays: what it meets flies away and falls down again. */
  const stamp = ({ world, view, stage }: ReturnType<typeof open>, steps: number, each: () => void) => {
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
  it.each(EACH)('is light under a giant: %s', { timeout: 60_000 }, (_, data) => {
    const heavy: string[] = [];
    for (let seed = 20; seed <= 31; seed++) {
      for (const from of [20, 60, 100, 140, 180]) {
        const opened = open(0, data, seed, from + (seed % 7), 4);
        ensureRows(opened.world, 240);
        stamp(opened, 270, () => {
          const { triangles } = opened.draw(PHONES[0].free, 'low').stats();
          if (triangles >= LIMIT) heavy.push(`draw ${seed}, from ${from}, row ${opened.world.hog.row}: ${triangles}`);
        });
      }
    }
    expect(heavy).toEqual([]);
  });

  /** Metres of the eye below the plane of the lower face of a box, whatever its lean: above 0, that face is seen. */
  const under = ([eyeX, eyeY, eyeZ]: readonly number[], { position: [x, y, z], size: [, height], up: [a, b, c] }: Pick<RecordedShape, 'position' | 'size' | 'up'>) =>
    -((eyeX - x) * a + (eyeY - y) * b + (eyeZ - z) * c) / Math.hypot(a, b, c) - (height * Math.hypot(a, b, c)) / 2;

  // Walking, in the veil, falling, under a kite and under a giant, whose landings shake the ground: only what never leans may lose its lower face.
  it.each(EACH)('never shows that a box goes without its lower face: %s', { timeout: 60_000 }, (_, data) => {
    const seen = { open: 0, tossed: 0, shaken: 0, over: 0, kite: 0 };
    for (const slant of [0, 17]) {
      for (const layout of [UPRIGHT, WIDE]) {
        const look = ({ draw }: ReturnType<typeof open>, place: string) => {
          for (const level of ['high', 'low'] as const) {
            for (const { free } of layout.wide ? [{ free: { x: 0, y: 0, width: layout.width, height: layout.height } }] : PHONES) {
              const r3 = draw(free, level);
              const { view } = r3.camera!.views[0];
              const eye = [0, 1, 2].map((axis) => -(view[axis * 4] * view[12] + view[axis * 4 + 1] * view[13] + view[axis * 4 + 2] * view[14]));
              expect(eye[1], place).toBeGreaterThan(8);
              const shapes = r3.shapes();
              const boxes = shapes.filter(isOpen);
              expect(boxes.filter((box) => under(eye, box) > -1 || Math.abs(box.up[0]) + Math.abs(box.up[2]) > 1e-6).map(nameOf), place).toEqual([]);
              if (layout.wide) expect(boxes.length, 'on a wide screen, every box is whole').toBe(0);
              seen.open += boxes.length;
              if (place === 'giant') seen.tossed += shapes.filter(({ shape, up }) => shape === 'box' && up[1] < 0).length;
            }
          }
        };
        for (const row of [11, 47, 98, 161]) {
          const walk = open(slant, data, row, row, undefined, layout);
          for (let i = 0; i < 4; i++) {
            walk.world.time += 0.7;
            look(walk, 'walk');
          }
        }
        const veiled = open(slant, data, 5, 5, undefined, layout);
        ensureRows(veiled.world, 120);
        veiled.world.hog.row = veiled.world.outline.chapters.find((chapter) => isAbout(chapter, 'veil'))!.from + 2;
        for (let i = 0; i < 40; i++) {
          veiled.stage.update(0.1);
          veiled.view.follow(0.1);
        }
        look(veiled, 'veil');
        const fall = open(slant, data, 9, 30, undefined, layout);
        for (let i = 0; i < 1200 && fall.world.end === null; i++) {
          if (!fall.world.hog.hop) requestHop(fall.world, i % 17 === 16 ? 'left' : 'up');
          stepWorld(fall.world, 1 / 30);
          fall.stage.update(1 / 30);
          fall.view.follow(1 / 30);
        }
        for (let i = 0; i < 8; i++) {
          fall.stage.update(0.1);
          fall.view.follow(0.1);
          look(fall, 'fall');
        }
        if (fall.world.end) seen.over++;
        const kite = open(slant, data, 3, 12, undefined, layout);
        const { world } = kite;
        ensureRows(world, 60);
        const at = world.rows.findIndex((row) => row.kind === 'meadow' && row.gift?.kind === 'kite');
        const { column } = (world.rows[at] as Meadow).gift!;
        world.rows[at] = { ...(world.rows[at] as Meadow), ice: false, blocks: Array(COLUMNS).fill(0), spring: -1, lantern: -1 };
        Object.assign(world.hog, { row: at, x: column === 0 ? 1 : column - 1, hop: null });
        requestHop(world, column === 0 ? 'left' : 'right');
        for (let i = 0; i < 180; i++) {
          stepWorld(world, 1 / 30);
          kite.stage.update(1 / 30);
          kite.view.follow(1 / 30);
          if (world.flight && i % 15 === 0) {
            seen.kite++;
            look(kite, 'kite');
          }
        }
        const stamped = open(slant, data, 31, 63, 4, layout);
        ensureRows(stamped.world, 110);
        let turn = 0;
        stamp(stamped, 270, () => {
          if (stamped.stage.shake > 0) seen.shaken++;
          if (turn++ % 4 === 0) look(stamped, 'giant');
        });
      }
    }
    // The toys that a giant sends flying turn over in the air: these are whole.
    for (const [what, count] of Object.entries(seen)) expect(count, what).toBeGreaterThan(what === 'open' ? 5000 : 0);
    expect(under([0, 20, 10], { position: [0, 1, 0], size: [1, 1, 1], up: [0, 1, 0] })).toBeLessThan(0);
    expect(under([0, 20, 10], { position: [0, 1, 0], size: [1, 1, 1], up: [0, -1, 0] })).toBeGreaterThan(0);
  });

  // In the river of the fish, the logs are those of every river, and get simpler like them: the fish leaps above.
  it.each(EACH)('draws the obstacles of a crowded row as on a good device: %s', { timeout: 60_000 }, (_, data) => {
    let seen = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const [low, high] = ['low', 'high'].map((level) => ({ ...open(0, data, seed, 5), level: level as Level }));
      for (const { world } of [low, high]) ensureRows(world, 240);
      low.world.rows.forEach((row, index) => {
        if (index < 5 || index > 200 || row.kind === 'meadow' || !row.trap) return;
        const { trap } = row;
        // Between the hedges, which get simpler: only what stands in the way through.
        const isHedge = (x: number) => (trap.kind === 'gates' || isWalled(trap)) && !trap.cells.some(({ column }) => Math.abs(x - column) < 0.5);
        const [plain, whole] = [low, high].map(({ world, view, draw, level }) => {
          world.hog.row = index - 1;
          world.hog.x = 4;
          for (let i = 0; i < 40; i++) view.follow(0.1);
          return draw(EVERYTHING, level).shapes().filter((shape) => shape.shape === 'box' || isOpen(shape))
            .filter(({ position: [x, y, z] }) => Math.abs(z + index) < 0.45 && x > -0.5 && x < COLUMNS - 0.5 && !isHedge(x) && y > (trap.kind === 'leaps' ? 0.45 : HEIGHTS[row.kind] + 0.06)).map(nameOf).sort();
        });
        // The carts are simpler there, but not what one has to read.
        if (low.view.weigh(index, 0) <= CROWDED || row.items.some(({ cargo }) => cargo)) return;
        seen++;
        expect(plain, `draw ${seed}, row ${index}, ${trap.kind}`).toEqual(whole);
      });
    }
    if (data.wall) expect(seen).toBeGreaterThan(0);
  });
});
