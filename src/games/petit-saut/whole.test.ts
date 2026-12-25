/** What a slow phone leaves out of the lively pace is never what one has to see. */
import { describe, expect, it } from 'vitest';
import type { Level } from '../../gl3d/quality';
import type { RecordedShape } from '../../gl3d/testing';
import { isAbout } from './chapters';
import { UPRIGHT } from './layout';
import { COLUMNS, ensureRows, type Meadow, requestHop, stepWorld } from './rules';
import { HEIGHTS } from './stage';
import { EVERYTHING, isOpen, nameOf, open, PHONES, stamp, WIDE } from './testing';
import { isWalled } from './traps';
import { CROWDED } from './view3d';
import { WORLDS } from './worlds';

const EACH = WORLDS.map((data) => [data.id, data] as const);

describe('the lively pace on the whole screen of a slow phone', () => {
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
        ensureRows(veiled.world, 240);
        veiled.world.hog.row = veiled.world.outline.chapters.find((chapter) => isAbout(chapter, 'veil'))!.from + 2;
        for (let i = 0; i < 40; i++) {
          veiled.stage.update(0.1);
          veiled.view.follow(0.1);
        }
        look(veiled, 'veil');
        for (const cause of ['cart', 'water'] as const) {
          const fall = open(slant, data, 9, 30, undefined, layout);
          fall.world.end = { cause, elapsed: 0 };
          for (let i = 0; i < 8; i++) {
            stepWorld(fall.world, 0.1);
            fall.stage.update(0.1);
            fall.view.follow(0.1);
            look(fall, 'fall');
          }
          if (fall.world.end) seen.over++;
        }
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
        const look = ({ world, view, draw, level }: typeof low) => {
          world.hog.row = index - 1;
          world.hog.x = 4;
          for (let i = 0; i < 40; i++) view.follow(0.1);
          return draw(EVERYTHING, level).shapes().filter((shape) => shape.shape === 'box' || isOpen(shape))
            .filter(({ position: [x, y, z] }) => Math.abs(z + index) < 0.45 && x > -0.5 && x < COLUMNS - 0.5 && !isHedge(x) && y > (trap.kind === 'leaps' ? 0.45 : HEIGHTS[row.kind] + 0.06)).map(nameOf).sort();
        };
        // The carts are simpler there, but not what one has to read.
        if (row.items.some(({ cargo }) => cargo)) return;
        const plain = look(low);
        if (low.view.weigh(index, 0) <= CROWDED) return;
        seen++;
        expect(plain, `draw ${seed}, row ${index}, ${trap.kind}`).toEqual(look(high));
      });
    }
    if (data.wall) expect(seen).toBeGreaterThan(0);
  });
});
