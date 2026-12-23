/** Where the box of a game, the buttons of its view and the message of the moment lie on the stage, in CSS pixels. */

export interface Size { readonly width: number; readonly height: number }

/** A row under the box, or a column on its right. Their corner, from the corner of the stage. */
export interface PlacedControls { readonly at: 'below' | 'beside'; readonly left: number; readonly top: number }

export interface Placed {
  /** CSS pixels per logical unit. */
  readonly scale: number;
  /** Of the box, from the corner of the stage. */
  readonly left: number;
  readonly top: number;
  /** Null when there are none. */
  readonly controls: PlacedControls | null;
  /** The band of the message: against the box, never far from it. Its text is at the foot of the band. */
  readonly message: { readonly top: number; readonly height: number };
}

/** Between the box and what is beside it, when there is room. */
const GAP = 8;
/** A message of two lines, the edge of its piece included: `.g-toast` in theme/round.css. No message is longer: message.ts. */
export const TOAST = 50;
/** The same, with the gap that keeps it off the box. */
export const MESSAGE = TOAST + GAP;
/** What the box leaves to the message at the least, on a stage higher than wide. src/ergo/check.ts counts with it. */
export const ROOM = TOAST + 2;

/**
 * The box is as large as the stage allows. What it leaves is shared above and below it, and the message comes just above it. The buttons
 * of a view take the room under the box: on a tall stage it is then low, with the message between them and all the rest of the room over it.
 * Only when no side has enough room for the buttons does the box get smaller, by what is missing. A game without them leaves its room to the
 * message too, on a phone held upright: `says` is false where nothing is said over the scene. On a wide stage, a message without room goes
 * over the box.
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
    return { scale, left, controls: { at: 'beside', left: left + width + GAP, top: (stage.height - column.height) / 2 }, ...middle(scale) };
  }
}
