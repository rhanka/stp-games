/**
 * The flat view: rows from far to near, raised banks and pictures of the same cubes as in the 3D view. A world or a hero
 * that exists in 3D is therefore already drawn here. It also holds the texts and the buttons that lie over both views.
 */
import { mix, withAlpha } from '../../gl/color';
import { Framed } from '../../gl/framed';
import type { Color, Renderer, Theme } from '../../gl/types';
import { HERO_ART } from './art/heroes';
import { isHat, wearing } from './art/hats';
import { chapterAt, gateOf } from './chapters';
import { type Facing, readVoxels, type Sprite, spriteOf, type View } from './art/voxels';
import { drawModel } from './art/model';
import type { Rig, Twin } from './art/twin';
import { isTrail } from './effects';
import { HERO_IDS, type HeroId } from './heroes';
import { HAT_IDS, type HatId, type TrailId } from './path';
import { MIDDLE } from './sight';
import { drawTrail } from './trails';
import { ANCHOR, CELL, FIELD_HEIGHT, type Layout, PAD, padButton, ROW_DEPTH, UPRIGHT, VIEW } from './layout';
import { CART_SIZES, COLUMNS, cueOf, depthOf, type Direction, DIVE, FLIGHT, GIANT, headingOf, isMarked, isOver, isWall, type Item, itemX, type Kind, type Lane, LOG_SIZES, type Meadow, type Row, rowAt, untilDive, type World } from './rules';
import { BEAM, HEADING, HEIGHTS, LAMP, RAFT_TOP, RIM, SKY, type Stage } from './stage';
import type { Texts } from './texts';
import type { Flat, FlatItem } from './obstacles/obstacle';
import { BRIM, flowOf, isSliding, isThick, LEAVE, OFF, SHOVE, type TrapKind } from './traps';
import { CLOUD, createTones, HEAT, type Tones } from './tones';
import { LANTERN } from './worlds/shared';
import { crowned } from './art/hats';
import { KITE, RARE_PAINT, SEED } from './art/rare';
import { flyAway, type Toss, TOSS_TIME } from './motion';
import { drawPiece, LABEL, LABEL_LEFT, piecesOf } from './pieces';
import type { PlayWorld, WorldData } from './worlds/world';

/** Units for one metre of height. */
export const RISE = 34;
const elevation = (row: Row) => HEIGHTS[row.kind] * RISE;
export const CUBE = CELL / 8;
/** Smallest text over the scene: 13 CSS px on a canvas 336 px wide. */
export const LABEL_SIZE = 14;
/** Part of its size that a back loses when it goes down, seen from above. */
const SHRINK = 0.4;

/** Stable variety for the scenery, without touching the seeded generator. */
export const scatter = (row: number, column: number) => (((row * 73 + column * 151 + 7) % 97) + 97) % 97;

export interface Painted {
  sprite: Sprite;
  /** One colour for each run. */
  colors: Color[];
}

/** All the cubes of a rig in one drawing, for a picture where nothing moves. */
const viewsOf = ({ body, head, limb, top }: Rig): View[] => [body, head, limb, top].flatMap((part) => part?.cubes ?? []);

const paintSprite = (sprite: Sprite, colorOf: (letter: string) => Color, shade: Color): Painted => ({
  sprite,
  // The fronts are darker than the tops, as in the scene.
  colors: sprite.letters.map((letter, i) => (sprite.tops[i] ? colorOf(letter) : mix(colorOf(letter), shade, 0.2))),
});

/** The picture of one thing, or of a whole hero. */
export const pictureOf = (drawing: Twin | Rig, facing: Facing, colorOf: (letter: string) => Color, shade: Color): Painted =>
  paintSprite(spriteOf(readVoxels('body' in drawing ? viewsOf(drawing) : drawing.cubes), facing), colorOf, shade);

/** Draws a picture with its feet on `x`, `y`. The runs overlap a little, so that no gap shows between them. */
export function drawSprite(r: Renderer, { sprite, colors }: Painted, x: number, y: number, cube = CUBE, turn = 0): void {
  const { runs, height } = sprite;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const middle = -height / 2;
  for (let i = 0, n = 0; i < colors.length; i++, n += 4) {
    const width = runs[n + 2] * cube + 0.35;
    const tall = runs[n + 3] * cube + 0.35;
    if (turn === 0) {
      r.rect(x + runs[n] * cube, y + runs[n + 1] * cube, width, tall, colors[i]);
      continue;
    }
    // Turned around the middle of the picture.
    const dx = (runs[n] + runs[n + 2] / 2) * cube;
    const dy = (runs[n + 1] + runs[n + 3] / 2 - middle) * cube;
    r.rect(x + dx * cos - dy * sin - width / 2, y + middle * cube + dx * sin + dy * cos - tall / 2, width, tall, colors[i], { rotation: turn });
  }
}

const FACINGS: readonly Facing[] = ['down', 'right', 'up', 'left'];
/** `capless`: the hat alone is dark, since it is not open yet. */
const FORMS = ['plain', 'rolled', 'dark', 'capless'] as const;

/** Pictures of the heroes, made when they are first shown. A dark one shows the shape of a hero that is not open yet. */
export function createPortraits() {
  /** By number: a text key would be one more object for each picture. */
  const known = new Map<number, Painted>();
  let theme: Theme | null = null;
  return (tones: Tones, next: Theme, hero: HeroId, facing: Facing, form: (typeof FORMS)[number] = 'plain', hat: HatId | null = null): Painted => {
    if (next !== theme) {
      theme = next;
      known.clear();
    }
    const key = (HERO_IDS.indexOf(hero) * FACINGS.length + FACINGS.indexOf(facing)) * FORMS.length + FORMS.indexOf(form)
      + (hat ? HAT_IDS.indexOf(hat) + 1 : 0) * HERO_IDS.length * FACINGS.length * FORMS.length;
    let found = known.get(key);
    if (!found) {
      const { rig, paint } = wearing(hero, hat);
      const colorOf = tones.heroColor(paint);
      const read = form === 'dark' ? () => tones.shade : form === 'capless' ? (letter: string) => (isHat(letter) ? tones.shade : colorOf(letter)) : colorOf;
      found = pictureOf(form === 'rolled' && rig.ball ? rig.ball : rig, facing, read, tones.shade);
      known.set(key, found);
    }
    return found;
  };
}

interface Pictures {
  blocks: Record<Kind, Painted>;
  carts: Map<number, Painted>;
  floats: Map<number, Painted>;
  decor: Painted[];
  behind: Painted[];
  traps: Partial<Record<TrapKind, Painted>>;
  wall: Painted | null;
  spring: Painted;
  lantern: Painted;
  kite: Painted;
  seed: Painted;
}

const itemKey = (item: Item, { belt, velocity }: Lane) =>
  item.size * 1000 + item.cargo * 100 + (belt ? 10 : 0) + (item.dive ? 20 : 0) + (velocity < 0 ? 1 : 0);

function createPictures(data: WorldData, tones: Tones): Pictures {
  const make = ({ cubes }: Twin, facing: Facing = 'right') => paintSprite(spriteOf(readVoxels(cubes), facing), tones.colorOf, tones.shade);
  const carts = new Map<number, Painted>();
  const floats = new Map<number, Painted>();
  const lane: Lane = { kind: 'path', velocity: 1, loop: 14, items: [], ice: false, belt: false, haste: 1 };
  for (const velocity of [1, -1]) {
    const facing = velocity > 0 ? 'right' : 'left';
    for (const belt of data.course.belts ? [false, true] : [false]) {
      for (const size of CART_SIZES) {
        for (const cargo of [1, 2, 3] as const) {
          carts.set(itemKey({ at: 0, size, cargo, dive: null }, { ...lane, belt, velocity }), make(data.cart(size, cargo, belt), facing));
        }
      }
    }
    for (const dives of data.course.dives ? [false, true] : [false]) {
      for (const size of LOG_SIZES) {
        const item: Item = { at: 0, size, cargo: 0, dive: dives ? { period: 6, at: 0 } : null };
        floats.set(itemKey(item, { ...lane, velocity }), make(data.float(size, dives), facing));
      }
    }
  }
  return {
    blocks: { 1: make(data.blocks[1]), 2: make(data.blocks[2]), 3: make(data.blocks[3]) },
    carts,
    floats,
    decor: data.decor.map((prop) => make(prop)),
    behind: data.behind.map((prop) => make(prop)),
    traps: Object.fromEntries(Object.entries(data.traps).map(([kind, prop]) => [kind, make(prop)])),
    wall: data.wall ? make(data.wall) : null,
    spring: make(data.spring),
    lantern: make(LANTERN),
    kite: pictureOf(KITE, 'right', tones.heroColor(RARE_PAINT), tones.shade),
    seed: pictureOf(SEED, 'right', tones.heroColor(RARE_PAINT), tones.shade),
  };
}

export const screenX = (x: number) => (x + 0.5) * CELL;

// Written once: an object made in the frame loop is one more for each picture.
const TAG = { radius: 6.5 };
const TAG_EDGE = { radius: 6.5, stroke: 1.5 };
const CAP = { radius: 1.5 };
const PILL = { x: 0, y: 8, width: 0, height: 38 };
const PAPER = { radius: 6 };
const SOFT = { radius: 3 };
const THIN = { stroke: 1.5 };
const MIDDLING = { stroke: 2 };
const WIDE = { stroke: 2.5 };
const TIMER = { y: 14, width: 160, height: 20 } as const;
const TIMER_BOX = { radius: 10 };
const TIMER_EDGE = { radius: 10, stroke: 2 };
const TIMER_IN = { radius: 6 };
const TILTED = { rotation: Math.PI / 4 };
/** Static star offsets around the hero (dx, dy, radius) for a goal win when motion is reduced. */
const STILL_STARS_2D: readonly (readonly [number, number, number])[] = [
  [-26, -12, 7], [-18, -34, 8], [0, -46, 10], [18, -34, 8], [26, -12, 7],
];

const labelWidth = (r: Renderer, text: string) => r.measureText(text, LABEL_SIZE, LABEL) + 14;

export function drawLabel(r: Renderer, text: string, x: number, y: number): void {
  const size = LABEL_SIZE;
  const width = labelWidth(r, text);
  const pieces = piecesOf(r.theme);
  r.rect(x - width / 2, y - size * 0.8, width, size * 1.6, pieces.plain, TAG);
  r.rect(x - width / 2, y - size * 0.8, width, size * 1.6, pieces.ring, TAG_EDGE);
  r.text(text, x, y, size, pieces.text, LABEL);
}

/** The label of the best row, on the right of its ribbon, up to `right`. */
export function drawRecord(r: Renderer, texts: Texts, record: number, y: number, right = VIEW.width - 4): void {
  if (y <= 70 || y >= FIELD_HEIGHT - 10) return;
  const text = texts.record(record);
  drawLabel(r, text, right - labelWidth(r, text) / 2, y);
}

/** What the game lends to the drawings of the obstacles, in both views: ./obstacles/obstacle.ts. */
export const TOOLS = { drawModel, drawSprite, drawArrow, screenX, isWall, itemX, depthOf, untilDive, DIVE, isThick, COLUMNS, CELL, ROW_DEPTH, CUBE, RISE, MIDDLE, WIDTH: VIEW.width, HEAT, CLOUD, OFF, flowOf, BRIM, isSliding, SHOVE, LEAVE, HEIGHTS, RAFT_TOP };

/** The last tip of each arrow: a button stays where it is. */
const tips: Partial<Record<Direction, { x: number; y: number; points: number[] }>> = {};

export function drawArrow(r: Renderer, x: number, y: number, direction: Direction, color: Color): void {
  const [hx, hy] = HEADING[direction];
  r.line(x - hx * 11, y - hy * 11, x + hx * 4, y + hy * 4, 5, color);
  let tip = tips[direction];
  if (!tip || tip.x !== x || tip.y !== y) {
    tip = tips[direction] = {
      x, y, points: [x + hx * 14, y + hy * 14, x + hx * 2 - hy * 10, y + hy * 2 + hx * 10, x + hx * 2 + hy * 10, y + hy * 2 - hx * 10],
    };
  }
  r.poly(tip.points, color);
}

/** Upright, `ground` goes on under the buttons, down to the foot of the screen. The way ahead is of brass, unless the scene has another main button. */
export function drawPad(r: Renderer, pressed: Direction | null, ground: Color | null, ahead = true, layout = UPRIGHT): void {
  const { text } = piecesOf(r.theme);
  // None over a world that fills the screen.
  if (!layout.wide && ground) r.rect(0, FIELD_HEIGHT, VIEW.width, VIEW.height - FIELD_HEIGHT, ground);
  for (const direction of PAD) {
    const box = padButton(direction, layout);
    const y = drawPiece(r, box, ahead && direction === 'up' ? 'brass' : 'ivory', direction === pressed, 5, 16);
    drawArrow(r, box.x + box.width / 2, y, direction, text);
  }
}

/**
 * The arrow over the cell where a kite lands, its point on `x`, `y`: drawn over the scene, because the kite itself flies between the eye and
 * that cell. In steps for a view of cubes. `unit` is a sixteenth of a cell.
 */
export function drawMark(r: Renderer, x: number, y: number, unit: number, steps: boolean): void {
  const { mark, rim } = piecesOf(r.theme);
  if (steps) {
    for (const [color, more] of [[rim, 1], [mark, 0]] as const) {
      const wide = more * unit;
      r.rect(x - 2 * unit - wide, y - 14 * unit - wide, 4 * unit + 2 * wide, 7 * unit + 2 * wide, color);
      for (let step = 0; step < 3; step++) r.rect(x - (6 - step * 2) * unit - wide, y - (7 - step * 2) * unit - wide, (12 - step * 4) * unit + 2 * wide, 2 * unit + 2 * wide, color);
    }
    return;
  }
  const far = y - 7 * unit;
  r.rect(x - 3.2 * unit, y - 15 * unit, 6.4 * unit, 9 * unit, rim, SOFT);
  r.poly([x - 8.6 * unit, far - unit, x + 8.6 * unit, far - unit, x, y + 1.6 * unit], rim);
  r.rect(x - 2 * unit, y - 13.8 * unit, 4 * unit, 8 * unit, mark, SOFT);
  r.poly([x - 6.2 * unit, far, x + 6.2 * unit, far, x, y], mark);
}

/** Time left of something that does not last: a bar at the top, whose last part is the warning. */
function drawTimer(r: Renderer, middle: number, left: number, all: number, warn: number): void {
  const pieces = piecesOf(r.theme);
  const { y, width, height } = TIMER;
  const x = middle - width / 2;
  const inner = width - 8;
  r.rect(x, y + 3, width, height, pieces.edge, TIMER_BOX);
  r.rect(x, y, width, height, pieces.plain, TIMER_BOX);
  r.rect(x, y, width, height, pieces.ring, TIMER_EDGE);
  r.rect(x + 4, y + 4, inner, height - 8, pieces.groove, TIMER_IN);
  r.rect(x + 4, y + 4, Math.max(3, (inner * left) / all), height - 8, pieces.gold, TIMER_IN);
  r.rect(x + 3 + (inner * warn) / all, y + 1, 3, height - 2, pieces.text);
}

/** Texts and buttons, the same over both views. */
export function drawControls(r: Renderer, world: World, pressed: Direction | null, ground: Color | null, layout = UPRIGHT): void {
  PILL.y = layout.counter;
  const { lanterns, tossed } = world.tally;
  if (world.giant) {
    // A crate instead of the lantern: how many things have flown. In a round of giants that is the score, which the page already shows.
    if (tossed > 0 && world.mode === 'balade') {
      const { text: ink } = piecesOf(r.theme);
      const text = String(tossed);
      PILL.width = 48 + r.measureText(text, 18, LABEL);
      PILL.x = layout.width - 8 - PILL.width;
      const { x } = PILL;
      const y = drawPiece(r, PILL, 'ivory');
      r.rect(x + 11, y - 8, 17, 17, r.theme.warning, SOFT);
      r.line(x + 12.5, y - 6.5, x + 26.5, y + 7.5, 2.5, ink);
      r.line(x + 26.5, y - 6.5, x + 12.5, y + 7.5, 2.5, ink);
      r.text(text, x + 34, y, 18, ink, LABEL_LEFT);
    }
  } else if (lanterns > 0) {
    // On the right: the milestones are on the left.
    const { text: ink } = piecesOf(r.theme);
    const text = String(lanterns);
    PILL.width = 48 + r.measureText(text, 18, LABEL);
    PILL.x = layout.width - 8 - PILL.width;
    const { x } = PILL;
    const y = drawPiece(r, PILL, 'ivory');
    r.rect(x + 14, y - 10, 10, 3, ink, CAP);
    r.rect(x + 11, y - 7, 16, 14, r.theme.warning, PAPER);
    r.rect(x + 14, y + 7, 10, 3, ink, CAP);
    r.text(text, x + 34, y, 18, ink, LABEL_LEFT);
  }
  const { flight } = world;
  if (world.giant && world.tally.hops > 0) drawTimer(r, layout.width / 2, world.giant.left, world.giant.time, GIANT.warn);
  if (flight) drawTimer(r, layout.width / 2, flight.time - flight.elapsed, flight.time, FLIGHT.warn);
  // Upright, the page of the end covers the buttons.
  if (!layout.wide || !isOver(world)) drawPad(r, pressed, ground, true, layout);
}

export interface FlatView {
  /** `camera` is the row, possibly fractional, held near the bottom of the view. */
  draw(r: Renderer, camera: number, pressed: Direction | null): void;
}

export interface FlatInit {
  data: PlayWorld;
  hero: () => HeroId;
  hat: () => HatId | null;
  trail: () => TrailId | null;
  stage: Stage;
  texts: Texts;
  record: number;
  portraits: ReturnType<typeof createPortraits>;
  /** Default: the upright box. */
  layout?: () => Layout;
}

/** Height of the land on both sides of the path in a wide box, in units. */
const BANK_RISE = 26;

export function createFlatView(world: World, { data, hero, hat, trail, stage, texts, record, portraits, layout = () => UPRIGHT }: FlatInit): FlatView {
  const framed = new Framed();
  let theme: Theme | null = null;
  let tones: Tones;
  let pictures: Pictures;
  let r: Renderer;
  let camera = 0;
  const veil: [number, number, number, number] = [0, 0, 0, 0];
  const frontY = (row: number) => ANCHOR + (camera - row) * ROW_DEPTH;

  const shadow = (x: number, y: number, width: number, depth: number) =>
    r.rect(x - width / 2 + 5, y - depth / 2, width, depth, tones.shadow, SOFT);

  const drawMeadow = (meadow: Meadow, index: number, y: number) => {
    for (let column = 0; column < COLUMNS; column++) {
      const x = screenX(column);
      const block = meadow.blocks[column];
      const feet = y - ROW_DEPTH / 2;
      if (block) {
        shadow(x, feet + 5, 34, 24);
        const { behind } = pictures;
        drawSprite(r, index < 0 ? behind[(column + 1 - index) % behind.length] : pictures.blocks[block], x, feet);
      } else if (column === meadow.spring) {
        shadow(x, feet + 4, 30, 20);
        drawSprite(r, pictures.spring, x, feet);
      } else if (column === meadow.gift?.column) {
        r.circle(x, feet, 19, tones.glow);
        r.circle(x, feet, 13, tones.specks.star);
        if (meadow.gift?.kind === 'seed') drawSprite(r, pictures.seed, x, feet - 2);
        else drawSprite(r, pictures.kite, x, feet - 10, CUBE * 0.8);
      } else if (column === meadow.lantern) {
        if (world.gathered.has(index)) continue;
        r.circle(x, feet, 17, tones.glow);
        shadow(x, feet + 6, 16, 8);
        drawSprite(r, pictures.lantern, x, feet - 4);
      } else if (index !== world.goal && scatter(index, column) % 3 === 0) {
        const seed = scatter(index, column);
        drawSprite(r, pictures.decor[seed % pictures.decor.length], x - 8 + (seed % 5) * 4, feet - 8);
      }
    }
  };

  /** The row of an obstacle that is being drawn, for ./obstacles: the same object each time, filled again. */
  const line = { world, stage, tools: TOOLS, shadow, items: (draw, over) => drawItems(line.lane, line.index, line.y, draw, over) } as Flat;

  const drawLane = (lane: Lane, index: number, y: number) => {
    const special = isMarked(lane);
    const tone = tones.ground[special ? 'special' : lane.kind];
    const drift = (((lane.velocity * world.time * CELL) % 60) + 60) % 60;
    if (lane.kind === 'stream') {
      for (let x = drift - 60; x < VIEW.width + 20; x += 60) {
        r.rect(x, y - 39, 20, 4, tone.mark);
        r.rect(x + 32, y - 7, 15, 4, tone.mark);
      }
    } else if (tone.pattern === 'planks') {
      for (let x = (lane.belt ? drift % 20 : 0) - 20; x < VIEW.width; x += 20) r.rect(x, y - ROW_DEPTH, 2, ROW_DEPTH, tone.mark);
    } else if (tone.pattern !== 'glass') {
      r.rect(0, y - 37, VIEW.width, 4, tone.mark);
      r.rect(0, y - 11, VIEW.width, 4, tone.mark);
    }
    if (lane.belt) {
      const forward = lane.velocity > 0 ? 1 : -1;
      for (let x = drift - 60; x < VIEW.width + 20; x += 60) {
        r.poly([x + forward * 8, y - 22, x - forward * 5, y - 32, x - forward * 5, y - 12], tone.other);
      }
    }
    if (tone.pattern === 'returns') {
      for (let x = 50; x < VIEW.width; x += 120) {
        for (let side = -1; side <= 1; side += 2) r.poly([x + side * 26, y - 22, x + side * 11, y - 32, x + side * 11, y - 12], tone.other);
      }
    }
    const { trap } = lane;
    const obstacle = trap && data.obstacles[trap.kind];
    if (!obstacle) {
      drawItems(lane, index, y);
      return;
    }
    line.r = r;
    line.tones = tones;
    line.lane = lane;
    line.trap = trap;
    line.index = index;
    line.still = r.reducedMotion;
    line.y = y;
    line.feet = y - ROW_DEPTH / 2;
    line.picture = pictures.traps[trap.kind]!;
    line.wall = pictures.wall!;
    obstacle.flat(line);
  };

  const drawItems = (lane: Lane, index: number, y: number, draw?: FlatItem, over?: FlatItem) => {
    const cue = cueOf(lane, world.time);
    for (const item of lane.items) {
      // What goes out on one side comes back on the other: its lamp is there before it.
      for (let turn = -1; turn <= 1; turn++) {
        const x = screenX(itemX(lane, item, world.time) + turn * lane.loop);
        const reach = (item.size / 2 + LAMP.ahead + LAMP.radius) * CELL;
        if (x < -reach || x > VIEW.width + reach) continue;
        const feet = y - ROW_DEPTH / 2;
        if (item.cargo) {
          drawLamp(item, lane, x, feet, 1);
          shadow(x, feet + 5, item.size * CELL, 30);
          drawCue(item, x, feet, cue);
          drawSprite(r, pictures.carts.get(itemKey(item, lane))!, x, feet);
        } else {
          drawFloat(item, lane, x, feet, index, draw);
          drawCue(item, x, feet, cue);
          over?.(line, item, x, depthOf(item, world.time));
        }
      }
    }
  };

  const drawCue = (item: Item, x: number, feet: number, cue: number) => {
    if (cue !== 0) r.circle(x + Math.sign(cue) * ((item.size * CELL) / 2 + 14), feet + 2, 5 + 10 * Math.abs(cue), tones.specks.star);
  };

  const drawLamp = (item: Item, lane: Lane, x: number, feet: number, size: number) => {
    if (stage.veil <= LAMP.veil) return;
    const way = headingOf(lane, world.time);
    const { beam } = tones;
    if (!beam) {
      r.circle(x + way * (item.size / 2 + LAMP.ahead) * CELL, feet, LAMP.radius * CELL * size, tones.glow);
      return;
    }
    // The whole rim, then the light in it.
    for (const more of [RIM, 0]) {
      for (const { at, long, wide } of BEAM) {
        const across = (long + more) * CELL * size;
        const high = (wide + more) * CELL * size;
        r.rect(x + way * (item.size / 2 + at * size) * CELL - across, feet - high, 2 * across, 2 * high, more ? beam.rim : beam.body);
      }
    }
  };

  const drawFloat = (item: Item, lane: Lane, x: number, feet: number, index: number, draw?: FlatItem) => {
    const left = untilDive(item, world.time);
    const own = lane.trap && lane.trap.kind !== 'leaps' ? pictures.traps[lane.trap.kind] : undefined;
    const depth = depthOf(item, world.time);
    if (depth < 1) {
      const scale = 1 - SHRINK * depth;
      // It goes out with a back that dives.
      drawLamp(item, lane, x, feet, 1 - depth);
      shadow(x, feet + 5, item.size * CELL * scale, 26 * scale);
      if (draw) draw(line, item, x, depth);
      else drawSprite(r, own ?? pictures.floats.get(itemKey(item, lane))!, x, feet, CUBE * scale);
    }
    if (left > DIVE.warn) return;
    for (let bubble = 0; bubble < 6; bubble++) {
      const phase = (world.time * 2.4 + bubble * 0.37 + index) % 1;
      r.circle(x + ((bubble - 2.5) * item.size * CELL) / 6, feet + (bubble % 2 ? 14 : -20) - phase * 6, 2 + 3 * phase, tones.specks.drop, THIN);
    }
  };

  /**
   * The land beside a row in a wide box, from the edge of the columns to that of the screen. What moves comes out from under it: nothing is seen
   * sooner than on an upright phone. `spill`: how far it goes on each side.
   */
  const drawBanks = (index: number, y: number, spill: number) => {
    const { side, otherSide } = tones.ground.meadow;
    for (let way = 0; way < 2; way++) {
      const edge = way === 0 ? 0 : VIEW.width;
      const from = way === 0 ? -spill : edge;
      r.rect(from, y - ROW_DEPTH - BANK_RISE, spill, ROW_DEPTH + 0.5, index % 2 === 0 ? side : otherSide);
      r.rect(way === 0 ? -5 : edge, y - ROW_DEPTH - BANK_RISE, 5, ROW_DEPTH + 0.5, tones.bank);
      for (let slot = 0, x = CELL * 0.75; x < spill; slot++, x += CELL * 1.3) {
        const seed = scatter(index * 2 + way, slot + 40);
        if (seed % 5 > 2) continue;
        const { behind, decor } = pictures;
        const list = seed % 2 === 0 ? behind : decor;
        const at = way === 0 ? -x : edge + x;
        const feet = y - BANK_RISE - ROW_DEPTH / 2 + (seed % 7) - 3;
        shadow(at, feet + 4, 28, 16);
        drawSprite(r, list[seed % list.length], at, feet);
      }
    }
  };

  /** A string of pennants where an effort begins. */
  const drawGate = (y: number) => {
    r.rect(1, y - 34, 4, 44, tones.bank);
    r.rect(VIEW.width - 5, y - 34, 4, 44, tones.bank);
    const from = layout().wide ? 1 : 0; // on a wide box, a band over the whole width would go on past the posts
    r.rect(from, y - 32, VIEW.width - 2 * from, 1.5, tones.bank);
    for (let i = 0; i < COLUMNS * 2; i++) {
      const color = i % 3 === 0 ? r.theme.vivid[2] : i % 3 === 1 ? tones.specks.star : r.theme.vivid[3];
      r.rect((i + 0.25) * (CELL / 2), y - 31, CELL / 4, 6, color);
      r.rect((i + 0.375) * (CELL / 2), y - 25, CELL / 8, 4, color);
    }
  };

  /** A tall gold and checkered arch at the finish of a level, unmistakable from a chapter gate. */
  const drawFinish = (y: number) => {
    const { gold, brassEdge, line, text } = piecesOf(r.theme);
    for (const left of [1, VIEW.width - 11]) {
      r.rect(left - 1, y + 4, 12, 7, brassEdge);
      r.rect(left, y - 54, 10, 58, gold);
      r.rect(left, y - 54, 2, 58, brassEdge);
      r.rect(left + 8, y - 54, 2, 58, brassEdge);
      r.rect(left + 1, y - 62, 8, 8, brassEdge);
      r.rect(left + 2.5, y - 60.5, 5, 5, tones.specks.star);
    }
    r.rect(1, y - 54, VIEW.width - 2, 4, gold);
    r.rect(1, y - 34, VIEW.width - 2, 4, gold);
    r.rect(1, y - 55, VIEW.width - 2, 1.5, brassEdge);
    r.rect(1, y - 30, VIEW.width - 2, 1.5, brassEdge);
    const across = COLUMNS * 2 - 1;
    const step = (VIEW.width - 20) / across;
    for (let band = 0; band < 2; band++) {
      for (let i = 0; i < across; i++) {
        r.rect(10 + i * step, y - 50 + band * 8, step + 0.3, 8, (i + band) % 2 === 0 ? line : text);
      }
    }
    const mid = VIEW.width / 2;
    r.rect(mid - 11, y - 66, 22, 14, brassEdge);
    r.rect(mid - 9, y - 64, 18, 10, gold);
    r.rect(mid - 6, y - 60.5, 12, 3, tones.specks.star);
    r.rect(mid - 1.5, y - 63.5, 3, 9, tones.specks.star);
  };

  /** Fixed golden ring and arc of stars around the hero on a goal win when motion is reduced. */
  const drawStillWin = () => {
    const { gold, brassEdge } = piecesOf(r.theme);
    const x = screenX(world.hog.x);
    const feet = frontY(world.hog.row) - ROW_DEPTH / 2 - HEIGHTS.meadow * RISE;
    r.circle(x, feet + 2, 24, gold, WIDE);
    for (const [dx, dy, size] of STILL_STARS_2D) {
      const sx = x + dx;
      const sy = feet + dy;
      r.rect(sx - size, sy - size * 0.35, size * 2, size * 0.7, brassEdge);
      r.rect(sx - size * 0.35, sy - size, size * 0.7, size * 2, brassEdge);
      r.rect(sx - size * 0.78, sy - size * 0.2, size * 1.56, size * 0.4, tones.specks.star);
      r.rect(sx - size * 0.2, sy - size * 0.78, size * 0.4, size * 1.56, tones.specks.star);
    }
  };

  const drawHero = () => {
    const still = r.reducedMotion;
    stage.look(still);
    if (still ? world.giant : stage.grown > 0.5) {
      drawGiant();
      return;
    }
    const { place, moment } = stage;
    const { facing } = world.hog;
    const x = screenX(place.x);
    const base = frontY(place.row) - ROW_DEPTH / 2;
    const feet = base - (place.ground + place.lift) * RISE;
    if (moment.end >= 0 && !moment.won) {
      const t = moment.end;
      if (moment.water) {
        const ring = withAlpha(tones.specks.drop, 1);
        r.circle(x, base, 20 + 12 * t, ring, WIDE);
        r.circle(x, base, 18 + 4 * t, ring, MIDDLING);
      } else {
        shadow(x, feet, 30, 14);
      }
      // The hedgehog rolls once, the others lie down on their back.
      const rolled = HERO_ART[hero()].rig.ball !== undefined;
      const picture = portraits(tones, r.theme, hero(), rolled ? 'down' : moment.push > 0 ? 'right' : 'left', rolled ? 'rolled' : 'plain', hat());
      drawSprite(r, picture, x, feet, CUBE, moment.push * (rolled ? Math.PI * 2 * t : Math.PI * Math.min(1, t * 1.5)));
      return;
    }
    shadow(x, base - place.under * RISE, Math.max(16, 28 - place.lift * 10), 13);
    drawSprite(r, portraits(tones, r.theme, hero(), moment.won ? 'down' : facing, 'plain', hat()), x, feet);
  };

  const toss: Toss = { way: 0, lift: 0, turn: 0, size: 1 };
  const drawThrown = () => {
    for (let i = 0; i < world.thrown.length; i++) {
      const { what, row, x, reach, at, cargo, size, belt, backwards } = world.thrown[i];
      const age = world.time - at;
      if (age > TOSS_TIME) continue;
      flyAway(toss, age, reach > 0 ? 1 : -1, r.reducedMotion);
      const picture = what === 'block' ? pictures.blocks[cargo] : pictures.carts.get(size * 1000 + cargo * 100 + (belt ? 10 : 0) + (backwards ? 1 : 0));
      if (!picture || toss.size < 0.03) continue;
      const px = screenX(x + reach * toss.way);
      const feet = frontY(row) - elevation(rowAt(world, row)) - ROW_DEPTH / 2;
      shadow(px, feet + 5, size * CELL * 0.8 * toss.size, 18 * toss.size);
      drawSprite(r, picture, px, feet - toss.lift * RISE, CUBE * toss.size, toss.turn % (Math.PI * 2));
    }
  };

  const giants = new Map<Facing, Painted>();
  let giantTones: Tones | null = null;
  const drawGiant = () => {
    const { place, moment } = stage;
    const { creature } = data;
    const { facing } = world.hog;
    if (giantTones !== tones) {
      giantTones = tones;
      giants.clear();
    }
    let picture = giants.get(facing);
    if (!picture) {
      const { rig, paint } = crowned(creature, creature.crown, hat());
      picture = pictureOf(rig, facing, tones.heroColor(paint), tones.shade);
      giants.set(facing, picture);
    }
    const x = screenX(place.x);
    const base = frontY(place.row) - ROW_DEPTH / 2 + 12;
    const grown = r.reducedMotion ? 1 : 0.5 + 0.5 * stage.grown;
    const cube = CUBE * creature.size * 0.8 * grown * (moment.air < 0 && moment.landed < 0.16 ? 0.96 : 1);
    shadow(x, base - 6, picture.sprite.height * cube * 0.8, 30);
    drawSprite(r, picture, x, base - (place.ground + place.lift) * RISE, cube);
  };

  const drawFlight = () => {
    const { flight } = world;
    if (!flight) return;
    if (flight.landing) {
      const x = screenX(flight.aim);
      const y = frontY(flight.toRow) - elevation(rowAt(world, flight.toRow)) - ROW_DEPTH / 2;
      r.circle(x, y, 18, tones.specks.star);
      r.circle(x, y, 18, piecesOf(r.theme).rim, MIDDLING);
    }
    drawHero();
    for (let i = 0; i < flight.lanterns.length; i++) {
      const lantern = flight.lanterns[i];
      const y = frontY(lantern.row) - ROW_DEPTH / 2 - (HEIGHTS.meadow + SKY) * RISE;
      if (lantern.taken || lantern.row < flight.row - 1 || y < -20) continue;
      drawSprite(r, pictures.lantern, screenX(lantern.x), y, CUBE);
    }
    const { place } = stage;
    const feet = frontY(place.row) - ROW_DEPTH / 2 - (place.ground + place.lift) * RISE;
    const x = screenX(place.x);
    r.line(x - 7, feet - 26, x, feet - 84, 1.5, tones.specks.star);
    r.line(x + 7, feet - 26, x, feet - 84, 1.5, tones.specks.star);
    drawSprite(r, pictures.kite, x, feet - 56, CUBE * 1.05);
  };

  return {
    draw(renderer, at, pressed) {
      const { wide, flat } = layout();
      r = wide ? framed.on(renderer, flat) : renderer;
      const foot = wide ? flat.height : FIELD_HEIGHT;
      camera = at;
      if (r.theme !== theme) {
        theme = r.theme;
        tones = createTones(data, theme);
        pictures = createPictures(data, tones);
      }
      const { hog } = world;
      // Drawn with the nearest row it touches: the hero beside a cart rests on the edge of the next row.
      const heroRow = hog.hop ? Math.min(hog.hop.fromRow, hog.hop.toRow) : world.end?.cause === 'cart' ? hog.row - 1 : hog.row;
      const far = Math.min(world.rows.length - 1, Math.ceil(camera + ANCHOR / ROW_DEPTH) + 1);
      const near = Math.floor(camera - (foot - ANCHOR) / ROW_DEPTH) - 1;
      r.clear(tones.sky);
      const { chapters } = world.outline;
      let at2 = chapterAt(world.outline, far);
      if (chapters[at2].idea === 'calm' && at2 > 0) at2--;
      const first = rowAt(world, chapters[at2].from);
      const gate = chapters[at2].idea === 'calm' ? -9 : gateOf(chapters[at2], first.kind === 'meadow' ? undefined : first.trap?.kind);
      for (let index = far; index >= near; index--) {
        const row = rowAt(world, index);
        const rise = elevation(row);
        const y = frontY(index) - rise;
        const special = isMarked(row);
        const tone = tones.ground[special ? 'special' : row.kind];
        const finish = index === world.goal;
        if (finish) {
          const { gold, brassEdge, line, text } = piecesOf(r.theme);
          r.rect(0, y - ROW_DEPTH, VIEW.width, ROW_DEPTH + 0.5, gold);
          for (let band = 0; band < 2; band++) {
            for (let i = 0; i < COLUMNS * 2; i++) {
              r.rect((i * CELL) / 2, y - ROW_DEPTH + 8 + band * 14, CELL / 2, 14, (i + band) % 2 === 0 ? line : text);
            }
          }
          if (rise > 0) r.rect(0, y, VIEW.width, rise, brassEdge);
          r.rect(0, y, VIEW.width, 3, gold);
        } else {
          r.rect(0, y - ROW_DEPTH, VIEW.width, ROW_DEPTH + 0.5, tone.base);
          if (tone.pattern === 'patches') {
            for (let column = index % 2 === 0 ? 0 : 1; column < COLUMNS; column += 2) r.rect(column * CELL, y - ROW_DEPTH, CELL, ROW_DEPTH, tone.other);
          }
          if (tone.pattern === 'glass') {
            for (let column = 0; column < COLUMNS; column++) {
              const x = column * CELL + 6 + (scatter(index, column) % 4) * 3;
              for (let step = 0; step < 4; step++) r.rect(x + step * 5, y - 14 - step * 5, 5, 5, tone.mark);
              for (let step = 0; step < 2; step++) r.rect(x + 11 + step * 5, y - 12 - step * 5, 5, 5, tone.other);
            }
          }
          // Front face of the bank; a nearer row that is as high hides it.
          if (rise > 0) r.rect(0, y, VIEW.width, rise, row.kind === 'meadow' ? tones.bank : tone.front);
          if (row.kind === 'meadow') {
            r.rect(0, y, VIEW.width, 3, tone.front);
            drawMeadow(row, index, y);
          } else {
            drawLane(row, index, y);
          }
        }
        if (wide) drawBanks(index, y + rise, flat.left / flat.zoom + CELL);
        if (record > 0 && index === record) {
          for (let i = 0; i < COLUMNS * 2; i++) r.rect((i * CELL) / 2, y - ROW_DEPTH - 2, CELL / 2, 5, i % 2 === 0 ? tones.specks.star : tones.bank);
          drawRecord(r, texts, record, y - ROW_DEPTH);
        }
        if (finish) drawFinish(y - ROW_DEPTH);
        else if (index === gate) drawGate(y - ROW_DEPTH);
        if (index === heroRow && !world.flight && !world.giant) drawHero();
      }
      if (world.giant) {
        drawThrown();
        drawHero();
      }
      if (world.flight) {
        // Over all the rows.
        drawFlight();
      }
      const top = world.goal !== null ? Math.min(far, world.goal) : far;
      for (let index = top - (top % 10); index >= Math.max(10, near); index -= 10) {
        drawLabel(r, String(index), 4 + labelWidth(r, String(index)) / 2, frontY(index) - elevation(rowAt(world, index)) - 31);
      }
      if (stage.veil > 0) {
        // As the fog of the scene: three rows ahead are clear, the ninth one is gone.
        for (let index = far; index > hog.row + 2; index--) {
          veil[3] = Math.min(1, (index - hog.row - 2) / 7) * stage.veil * 0.94;
          for (let i = 0; i < 3; i++) veil[i] = tones.veil[i];
          r.rect(0, frontY(index) - ROW_DEPTH - 14, VIEW.width, ROW_DEPTH, veil);
        }
      }
      if (!r.reducedMotion) {
        stage.effects.each((kind, x, y, z, size, left) => {
          const px = screenX(x);
          const py = frontY(-z) - ROW_DEPTH / 2 - y * RISE;
          const wide = size * CELL;
          if (isTrail(kind)) drawTrail(r, trail() ?? 'etoiles', kind === 'wake', px, py, wide * (0.4 + 0.6 * left), left * 5);
          else if (kind === 'ring') r.circle(px, py, wide * (1.6 - left * 0.8), withAlpha(tones.specks.ring, left), WIDE);
          else r.rect(px - wide / 2, py - wide / 2, wide, wide, tones.specks[kind], kind === 'star' ? TILTED : undefined);
        });
      } else if (world.end?.cause === 'goal') {
        drawStillWin();
      }
      const { flight } = world;
      if (flight?.landing) {
        const sway = r.reducedMotion ? 0 : 2 * Math.sin(stage.clock * 6);
        drawMark(r, screenX(flight.aim), frontY(flight.toRow) - elevation(rowAt(world, flight.toRow)) - ROW_DEPTH / 2 - 30 + sway, CELL / 16, true);
      }
      drawControls(renderer, world, pressed, tones.ground.meadow.base, layout());
    },
  };
}

