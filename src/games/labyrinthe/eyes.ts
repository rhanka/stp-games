/**
 * Reads a round in a picture of the 2D view, as a player does: the hedges, the lights, the firefly and the moths. The browser
 * script plays with nothing else. It has no copy of the game that could drift, and it fails when the drawing is wrong: a hedge
 * drawn in the wrong place is a wall that is not there.
 */
import type { Color, Theme } from '../../gl/types';
import type { Look } from './bot';
import { cellCentre, HEDGE, HUD_HEIGHT, mazeLayout, VIEW } from './layout';
import { BONUS_TIME, cellIndex, DELTA, isOpen, LEVELS, type Dir, type LevelId, type Maze } from './rules';
import { paletteFor } from './view';

export interface Picture {
  width: number;
  height: number;
  /** Bytes per pixel. */
  channels: number;
  data: Uint8Array;
}

type Thing = 'hedge' | 'path' | 'light' | 'body' | 'face' | 'keeper' | 'roamer';
/** Largest distance between two shades of one colour, over the three channels, from 0 to 1. */
const CLOSE = 0.09;
/** Fewer pixels than this is the edge of something else. */
const ENOUGH = 12;
/** How far behind its centre the middle of its orange pixels is, in cells: its face covers the front. */
const BEHIND = 0.08;
/** A light this near to it, in cells, is gathered: a little more than the rules ask, or the last one would seem to be left. */
const REACH = 0.48;

/** What a picture shows; `firefly` is null while something hides it. */
export type Sight = Omit<Look, 'firefly' | 'moths'> & {
  firefly: { x: number; y: number; heading: Dir } | null;
  moths: Look['moths'][number][];
};

/** A moth that has not moved for this long, in milliseconds, sleeps in its nest; it could still wake up in the next second. */
const ASLEEP = 500;

/**
 * `now` is the time of the picture, in milliseconds. What is hidden behind a moth or a message keeps the state it had in the
 * last picture.
 */
export function createEyes(theme: Theme, level: LevelId): (picture: Picture, now: number) => Sight {
  const p = paletteFor(theme);
  const known: [Thing, Color][] = [
    ...[...p.hedge, p.hedgeDark, p.leafLight].map((color): [Thing, Color] => ['hedge', color]),
    ['path', p.path], ['path', p.pathAlt],
    ['light', p.glow], ['light', p.glowLight],
    ['body', p.fireflyBody], ['face', p.fireflyFace],
    ['keeper', p.mothBody.keeper], ['roamer', p.mothBody.roamer],
  ];
  const { cols, rows, playerSpeed, mothFactor } = LEVELS[level];
  const layout = mazeLayout(cols, rows);
  const open = new Array<number>(cols * rows).fill(0);
  const maze: Maze = { cols, rows, open };
  const lights = new Array<boolean>(cols * rows).fill(true);
  const moths = new Map<Thing, { x: number; y: number; since: number }>();
  let before: { x: number; y: number } | null = null;
  const names = new Map<number, Thing | null>();

  return ({ width, height, channels, data }, now) => {
    const scale = width / VIEW.width;
    const nameAt = (px: number, py: number): Thing | null => {
      const at = (Math.min(height - 1, py) * width + Math.min(width - 1, px)) * channels;
      const [r, g, b] = [data[at], data[at + 1], data[at + 2]];
      const key = (r << 16) | (g << 8) | b;
      let name = names.get(key);
      if (name !== undefined) return name;
      name = null;
      let closest = CLOSE;
      for (const [thing, color] of known) {
        const distance = Math.hypot(r / 255 - color[0], g / 255 - color[1], b / 255 - color[2]);
        if (distance < closest) {
          closest = distance;
          name = thing;
        }
      }
      names.set(key, name);
      return name;
    };
    const look = (x: number, y: number): Thing | null => nameAt(Math.floor(x * scale), Math.floor(y * scale));

    /** Pixels of each moving thing, in cells: x, y, x, y... */
    const pixels = new Map<Thing, number[]>();
    const [left, top] = [Math.floor(layout.x * scale), Math.floor(Math.max(layout.y, HUD_HEIGHT) * scale)];
    for (let py = top; py < Math.min(height, (layout.y + layout.height) * scale); py++) {
      for (let px = left; px < Math.min(width, (layout.x + layout.width) * scale); px++) {
        const name = nameAt(px, py);
        if (name === null || name === 'hedge' || name === 'path' || name === 'light') continue;
        let list = pixels.get(name);
        if (!list) pixels.set(name, (list = []));
        list.push(((px + 0.5) / scale - layout.x) / layout.cell - 0.5, ((py + 0.5) / scale - layout.y) / layout.cell - 0.5);
      }
    }
    /** Middle of a thing: a petal or a leaf far from it can have its colour, so only what is around `near` counts. */
    const middle = (thing: Thing, near: { x: number; y: number } | null, radius: number) => {
      const list = pixels.get(thing) ?? [];
      let [x, y, count] = [0, 0, 0];
      for (let i = 0; near && i < list.length; i += 2) {
        if (Math.hypot(list[i] - near.x, list[i + 1] - near.y) > radius) continue;
        x += list[i];
        y += list[i + 1];
        count++;
      }
      return count < ENOUGH ? null : { x: x / count, y: y / count };
    };
    /** The cell with the most pixels of a thing, then the middle of those around. */
    const find = (thing: Thing) => {
      const list = pixels.get(thing) ?? [];
      const counts = new Map<number, number>();
      let best = -1;
      for (let i = 0; i < list.length; i += 2) {
        const cell = cellIndex(cols, Math.min(cols - 1, Math.max(0, Math.round(list[i]))), Math.min(rows - 1, Math.max(0, Math.round(list[i + 1]))));
        counts.set(cell, (counts.get(cell) ?? 0) + 1);
        if (best === -1 || counts.get(cell)! > counts.get(best)!) best = cell;
      }
      const around = best === -1 ? null : { x: best % cols, y: Math.floor(best / cols) };
      return middle(thing, middle(thing, around, 0.9), 0.6);
    };

    const body = find('body');
    const face = middle('face', body, 0.5);
    let firefly: Sight['firefly'] = null;
    if (body) {
      const dx = (face?.x ?? body.x) - body.x;
      const dy = (face?.y ?? body.y) - body.y;
      const heading: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      // It walks along the lines between the centres: across them, the middle of its pixels is noise.
      const onRow = heading === 'left' || heading === 'right';
      const inside = (value: number, count: number) => Math.min(count - 1, Math.max(0, value));
      firefly = {
        x: inside(onRow ? body.x + DELTA[heading].x * BEHIND : Math.round(body.x), cols),
        y: inside(onRow ? Math.round(body.y) : body.y + DELTA[heading].y * BEHIND, rows),
        heading,
      };
    }
    for (const kind of ['keeper', 'roamer'] as const) {
      const seen = find(kind);
      const last = moths.get(kind);
      if (seen) moths.set(kind, { ...seen, since: last && Math.hypot(seen.x - last.x, seen.y - last.y) < 0.03 ? last.since : now });
    }

    const from = before && firefly && Math.abs(before.x - firefly.x) + Math.abs(before.y - firefly.y) < 3 ? before : firefly;
    before = firefly;
    const passed = (to: { x: number; y: number }, col: number, row: number) =>
      (from!.x === to.x || from!.y === to.y || Math.hypot(to.x - col, to.y - row) < REACH)
      && col > Math.min(from!.x, to.x) - REACH && col < Math.max(from!.x, to.x) + REACH
      && row > Math.min(from!.y, to.y) - REACH && row < Math.max(from!.y, to.y) + REACH;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cell = cellIndex(cols, col, row);
        const c = cellCentre(layout, col, row);
        for (const [dir, bit, backBit] of [['right', 2, 8], ['down', 4, 1]] as const) {
          const { x, y } = DELTA[dir];
          if (col + x >= cols || row + y >= rows) continue;
          // Across the line where a hedge can stand, from one of its sides to the other.
          let hedge = 0;
          let path = 0;
          for (const across of [-0.35, 0, 0.35]) {
            for (const along of [-0.2, 0, 0.2]) {
              const reach = 0.5 + across * HEDGE;
              const thing = look(
                c.x + (x * reach + y * along) * layout.cell,
                c.y + (y * reach + x * along) * layout.cell,
              );
              if (thing === 'hedge') hedge++;
              else if (thing === 'path') path++;
            }
          }
          const next = cellIndex(cols, col + x, row + y);
          if (path > hedge && path >= 4) {
            open[cell] |= bit;
            open[next] |= backBit;
          } else if (hedge > path && hedge >= 4) {
            open[cell] &= ~bit;
            open[next] &= ~backBit;
          }
        }
        const thing = look(c.x, c.y);
        if (thing === 'light') lights[cell] = true;
        else if (thing === 'path') lights[cell] = false;
        // A light goes as soon as the firefly is on it, and what it passed since the last picture is gone.
        if (firefly && passed(firefly, col, row)) lights[cell] = false;
      }
    }

    if (firefly) {
      // In front of a hedge it stands on the centre: a pixel further, it would seem to be on its way through.
      const col = Math.round(firefly.x);
      const row = Math.round(firefly.y);
      const { x, y } = DELTA[firefly.heading];
      const past = (firefly.x - col) * x + (firefly.y - row) * y;
      if (Math.abs(past) < 0.04 || (past > 0 && !isOpen(maze, col, row, firefly.heading))) Object.assign(firefly, { x: col, y: row });
    }

    // The bar above the garden shortens until the moths wake up.
    let asleep = 0;
    while (asleep < 152 && look(104.5 + asleep, 27.5) === 'light') asleep++;
    return {
      maze,
      speed: playerSpeed,
      lights,
      firefly,
      moths: [...moths.values()].map(({ x, y, since }) => ({
        x, y, speed: playerSpeed * mothFactor, wait: Math.max((asleep / 152) * BONUS_TIME, now - since > ASLEEP ? 1 : 0),
      })),
    };
  };
}

/** The same walls, for a test that compares what is seen with the rules. */
export const sameMaze = (a: Maze, b: Maze): boolean => a.open.every((_, cell) =>
  (['up', 'right', 'down', 'left'] as const).every((dir) =>
    isOpen(a, cell % a.cols, Math.floor(cell / a.cols), dir) === isOpen(b, cell % b.cols, Math.floor(cell / b.cols), dir)));
