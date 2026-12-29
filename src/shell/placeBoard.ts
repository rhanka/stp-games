/** Where the box of a game, the buttons of its view and the message of the moment lie on the stage, in CSS pixels. */
import type { GameShape, WideBox } from '../core/contract';

export interface Size { readonly width: number; readonly height: number }

/** A row under the box, a column on its right, or the top right corner of the stage. Their corner, from the corner of the stage. */
export interface PlacedControls { readonly at: 'below' | 'beside' | 'corner'; readonly left: number; readonly top: number }

export interface Placed {
  /** CSS pixels per logical unit. */
  readonly scale: number;
  /** Of the box, from the corner of the stage. */
  readonly left: number;
  readonly top: number;
  /** Null when there are none. */
  readonly controls: PlacedControls | null;
  /** The band of the message: against the box, never far from it. Its text is at the foot of the band. `width`: when it is not that of the stage. */
  readonly message: { readonly top: number; readonly height: number; readonly width?: number; readonly left?: number };
}

/** Between the box and what is beside it, when there is room. */
const GAP = 8;
/** A message of two lines, the edge of its piece included: `.g-toast` in theme/round.css. No message is longer: message.ts. */
export const TOAST = 50;
/** The same, with the gap that keeps it off the box. */
export const MESSAGE = TOAST + GAP;
/** What the box leaves to the message at the least, on a stage higher than wide. src/ergo/check.ts counts with it. */
export const ROOM = TOAST + 2;
/** The narrowest paper of a voice beside a box: on a phone of 640 x 360 held sideways, whose box leaves 206 px. */
const PAPER = 200;
/** The room of that paper at the left of the box, down to the foot of the stage, or null: it is then at the top of the stage, over the sky of the scene. */
export const paperBeside = ({ left }: Pick<Placed, 'left'>): number | null => (left - GAP >= PAPER ? left - GAP : null);
/** Narrower than this, a message is not beside a box: it is over it. */
const ASIDE = 240;
/** The same for the messages in their usual writing: two lines hold the longest one on a phone of 320 px, whose stage has this width. */
const ASIDE_WHOLE = 296;

/**
 * The box is as large as the stage allows. What it leaves is shared above and below it, and the message comes just above it. The buttons
 * of a view take the room under the box: on a tall stage it is then low, with the message between them and all the rest of the room over it.
 * Only when no side has enough room for the buttons does the box get smaller, by what is missing. A game without them leaves its room to the
 * message too, on a phone held upright: `says` is false where nothing is said over the scene. On a wide stage, a message without room above
 * the box is at its left when the buttons are at its right, at the top; it only goes over the box when that side is too narrow for it.
 */
export function placeBoard(stage: Size, view: Size, row: Size | null = null, column: Size | null = null, says = true): Placed {
  const largest = Math.min(stage.width / view.width, stage.height / view.height);
  if (!row || !column) return alone(says && stage.height > stage.width ? Math.min(largest, (stage.height - ROOM) / view.height) : largest);
  const under = stage.height - view.height * largest - row.height;
  const aside = stage.width - view.width * largest - column.width - GAP;
  const fits = column.height <= stage.height;
  if (under >= 0) return below(largest, row);
  if (aside >= 0 && fits) return beside(largest, column);
  const [narrow, low] = [(stage.width - column.width - GAP) / view.width, (stage.height - row.height) / view.height];
  return fits && narrow > low ? beside(Math.min(narrow, largest), column) : below(Math.min(low, largest), row);

  /** The gap gives way before the message does. */
  function bandIn(room: number) {
    return Math.max(0, room - GAP, Math.min(room, TOAST));
  }

  /** In the middle, or lower by what the message needs. */
  function middle(scale: number) {
    const room = stage.height - view.height * scale;
    const top = Math.max(room / 2, Math.min(room, MESSAGE));
    return { top, message: { top: 0, height: bandIn(top) } };
  }

  function alone(scale: number): Placed {
    return { scale, left: (stage.width - view.width * scale) / 2, controls: null, ...middle(scale) };
  }

  function below(scale: number, row: Size): Placed {
    const controlsTop = stage.height - row.height;
    const height = view.height * scale;
    const room = controlsTop - height;
    const kept = Math.min(room, MESSAGE);
    return {
      scale,
      left: (stage.width - view.width * scale) / 2,
      top: room - kept,
      controls: { at: 'below', left: (stage.width - row.width) / 2, top: controlsTop },
      message: { top: room - kept + height, height: bandIn(kept) },
    };
  }

  /** In the middle of the stage, or moved to the left by what the buttons need. */
  function beside(scale: number, column: Size): Placed {
    const width = view.width * scale;
    const left = Math.min((stage.width - width) / 2, stage.width - column.width - GAP - width);
    const placed: Placed = { scale, left, controls: { at: 'beside', left: left + width + GAP, top: (stage.height - column.height) / 2 }, ...middle(scale) };
    if (placed.message.height >= TOAST || left - GAP < ASIDE_WHOLE) return placed;
    return { ...placed, message: { top: 0, height: TOAST, width: left - GAP } };
  }
}

/** Of the height of the view, what a wide screen may leave out above and below: the bar and the texts are there. */
const SEEN = 0.8;

/**
 * For a game with a panel: the picture fills the stage, and its middle always shows. On a very wide screen, the drawing goes on at its sides.
 * The game writes nothing over it: the band of the message is under the box.
 */
export function placeForPanel(stage: Size, view: Size): Placed {
  const scale = Math.min(Math.max(stage.width / view.width, stage.height / view.height), stage.height / (view.height * SEEN));
  const top = (stage.height - view.height * scale) / 2;
  return { scale, left: (stage.width - view.width * scale) / 2, top, controls: null, message: { top: top + view.height * scale, height: TOAST } };
}

/**
 * Two screens where nothing of the page lies over a game of two thumbs, the same questions as in theme/round.css. Wide: the game has all the height, with
 * the bar on both sides of it. Tall, a tablet held upright: the message is in the bar, at the right of the capsule.
 */
export const LARGE = { wide: '(min-aspect-ratio: 6/5)', tall: '(min-width: 44rem) and (max-aspect-ratio: 1/1)' } as const;
export type Large = keyof typeof LARGE;
/** A round button of the bar, the capsule at its largest, and how much higher than the stage the bar is. */
const [BUTTON, CAPSULE, BAR] = [48, { width: 272, height: 52 }, 60];

/**
 * For a game that both thumbs play: the box goes down to the foot of the stage, as large as it can be on the whole width of the screen, which has
 * `edge` more on each side. Nothing of the page lies under a thumb nor over the near half of the game: the button of the view is in the corner
 * at the top right, and the message at the top left, over the box or beside it. Its room is kept all the same: what is behind it, seen on the whole screen, belongs to the scene.
 * On a `large` screen the box has all the height of the stage.
 */
export function placeForHands(stage: Size, view: Size, column: Size | null = null, edge = 0, large: Large | null = null): Placed {
  if (large) {
    const scale = Math.min((stage.width + 2 * edge) / view.width, stage.height / view.height);
    const left = (stage.width - view.width * scale) / 2;
    return {
      scale,
      left,
      top: stage.height - view.height * scale,
      controls: column && { at: 'corner', left: stage.width - column.width, top: large === 'wide' ? BUTTON + GAP : 0 },
      message: large === 'wide' ? { top: BUTTON + CAPSULE.height + 2 * GAP, height: TOAST, width: left - GAP }
        : { top: -BAR, height: TOAST, left: BUTTON + CAPSULE.width + 2 * GAP, width: stage.width - 2 * BUTTON - CAPSULE.width - 3 * GAP },
    };
  }
  const scale = Math.min((stage.width + 2 * edge) / view.width, Math.max(0, stage.height - ROOM) / view.height);
  const left = (stage.width - view.width * scale) / 2;
  const aside = left * 0.8; // a scene is a little wider than the box
  const kept = column ? column.width + GAP : 0;
  return {
    scale,
    left,
    top: stage.height - view.height * scale,
    controls: column && { at: 'corner', left: stage.width - column.width, top: 0 },
    message: { top: 0, height: TOAST, width: aside >= ASIDE ? aside : stage.width - kept },
  };
}

/** A screen held flat. A game with `meta.wide` then has the whole stage, and the bar of a round lies over its two upper corners. */
export const WIDE = LARGE.wide;

/** The least height of a page row of buttons, in CSS pixels: one round button with its edge (round.css). */
export const VIEW_ROW = 52;

/** CSS pixels of a unit: a lesson is not drawn larger. */
const LARGE_ENOUGH = 1.25;
/** Logical height of a wide box in a lesson, on a stage of `room` CSS pixels. */
export const lessonHeight = ({ height, lesson = height }: WideBox, room: number): number => Math.min(height, Math.max(lesson, room / LARGE_ENOUGH));

/** Of a stage, what the paper of a game that asks for a narrow one takes on a tablet. */
const SLIM = 0.165;

/**
 * The box is the stage itself, `height` logical units high. `bar`: that of a round lies over it; that of a lesson stays above, with its sentence.
 * `paper`: the width that the message has at the least, when the game asks for less than the usual one: its table then lies beside it.
 */
export function placeWide(stage: Size, height: number, column: Size | null = null, bar = true, paper?: number): Placed & { shape: GameShape } {
  const scale = stage.height / height;
  const top = bar ? BUTTON + GAP : 0;
  const said = bar ? top + CAPSULE.height + GAP : 0;
  return {
    scale,
    left: 0,
    top: 0,
    controls: column && { at: 'corner', left: stage.width - column.width, top },
    message: { top: said, height: TOAST, width: paper ? Math.max(paper, stage.width * SLIM) : Math.min(ASIDE_WHOLE, Math.max(ASIDE, stage.width * 0.24)) },
    shape: {
      width: stage.width / scale,
      height,
      wide: true,
      over: { left: bar ? (said + MESSAGE) / scale : 0, right: (top + (column ? column.height + GAP : 0)) / scale },
    },
  };
}

/** What a game asks for upright, or only its width in logical units (the low-level form of `placeUpright`). */
export type UprightAsk = { readonly width: number; readonly height?: number } | number;

/**
 * The box is the usable stage of a screen held upright: the whole width, and the height that the stage leaves under the message
 * band. The stage itself is already below the bar of the page and inside its safe areas. `width` logical units fill it, so the
 * height in units follows from the stage, and `shape.pixels` says how many CSS pixels one unit is on this screen: a game sizes
 * its buttons in CSS pixels with it, at every size. The buttons of a view are one row at the foot of the stage, never a column
 * in a corner of an upright stage: their height is taken off the box, so `over.right` is 0 and nothing of the page lies over
 * the field. `says`: false in a lesson, where no message lies under the bar: the box then has the whole stage over the row.
 */
export function placeUpright(stage: Size, ask: UprightAsk, row: Size | null = null, says = true): Placed & { shape: GameShape } {
  const width = typeof ask === 'number' ? ask : ask.width;
  const scale = stage.width / width;
  const band = says ? MESSAGE : 0;
  const rowH = row ? row.height : 0;
  const height = Math.max(0, stage.height - band - rowH) / scale;
  return {
    scale,
    left: 0,
    top: band,
    controls: row && { at: 'below', left: (stage.width - row.width) / 2, top: stage.height - row.height },
    message: { top: 0, height: TOAST },
    shape: {
      width,
      height,
      wide: false,
      upright: true,
      pixels: scale,
      over: { left: 0, right: 0 },
    },
  };
}

/**
 * The upright placement of a game, or null when it asks for none, or when the stage leaves it less than the least logical
 * height it declares (`meta.upright.height`): under that height the game keeps `meta.view` as before.
 */
export function uprightFor(
  stage: Size,
  meta: { readonly upright?: UprightAsk },
  row: Size | null = null,
  says = true,
): (Placed & { shape: GameShape }) | null {
  if (meta.upright === undefined) return null;
  const placed = placeUpright(stage, meta.upright, row, says);
  const least = typeof meta.upright === 'number' ? undefined : meta.upright.height;
  return least !== undefined && placed.shape.height < least ? null : placed;
}

/** What the page asks of the placement of a game: its declaration, and the screen of the moment. */
export interface PlaceGame {
  readonly view: Size;
  readonly wide?: WideBox;
  readonly upright?: UprightAsk;
  readonly hands: boolean;
  readonly filled: boolean;
  /** A screen held flat (`WIDE`). */
  readonly flat: boolean;
  readonly lesson: boolean;
  readonly large: Large | null;
  /** CSS pixels of the page on each side of the stage. */
  readonly edge: number;
}

/**
 * The placement GameCanvas lays out, decided once here: a wide box held flat, else the upright stage, else the panel,
 * the two hands, or the board with its row or column of buttons. `row` and `column` are the buttons of the view as
 * the page measured them, or null when there are none. The shape told to the game, when it asks for a wide or an
 * upright box, is in `shape`; the upright decision here — with the real row — is the only one: GameCanvas reuses it.
 */
export function placeGame(stage: Size, ask: PlaceGame, row: Size | null, column: Size | null, says: boolean): Placed & { shape?: GameShape } {
  const wide = ask.wide !== undefined && ask.flat
    ? placeWide(stage, ask.lesson ? lessonHeight(ask.wide, stage.height) : ask.wide.height, column, !ask.lesson, ask.wide.paper)
    : null;
  const up = !wide && !ask.flat && ask.upright !== undefined && !ask.hands && !ask.filled
    ? uprightFor(stage, { upright: ask.upright }, row, says)
    : null;
  return wide ?? up ?? (ask.filled ? placeForPanel(stage, ask.view)
    : ask.hands ? placeForHands(stage, ask.view, column, ask.edge, ask.large)
    : row ? placeBoard(stage, ask.view, row, column, says) : placeBoard(stage, ask.view, null, null, says));
}

/** Pixels of a flat picture that covers the screen, at most: as many as for a scene. A slow tablet draws each of them, at each frame. */
const MOST_FLAT = 1_100_000;
/** Device pixels per CSS pixel of such a picture, never under those of a plain screen. */
export const flatRatio = ({ width, height }: Size, device: number): number =>
  Math.min(device, Math.max(1, Math.sqrt(MOST_FLAT / (width * height))));
