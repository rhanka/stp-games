/** Where the box of a game, the buttons of its view and the message of the moment lie on the stage, in CSS pixels. */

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
  readonly message: { readonly top: number; readonly height: number; readonly width?: number };
}

/** Between the box and what is beside it, when there is room. */
const GAP = 8;
/** A message of one line, with the gap that keeps it off the box. */
export const MESSAGE = 58;
/** Narrower than this, a message is not beside a box: it is over it. */
const ASIDE = 240;

/**
 * The box is as large as the stage allows. What it leaves is shared above and below it, and the message comes just above it. The buttons
 * of a view take the room under the box: on a tall stage it is then low, with the message between them and all the rest of the room over it.
 * Only when no side has enough room for the buttons does the box get smaller, by what is missing. A message without room goes over the box.
 */
export function placeBoard(stage: Size, view: Size, row: Size | null = null, column: Size | null = null): Placed {
  const largest = Math.min(stage.width / view.width, stage.height / view.height);
  if (!row || !column) return alone(largest);
  const under = stage.height - view.height * largest - row.height;
  const aside = stage.width - view.width * largest - column.width - GAP;
  const fits = column.height <= stage.height;
  if (under >= 0) return below(largest, row);
  if (aside >= 0 && fits) return beside(largest, column);
  const [narrow, low] = [(stage.width - column.width - GAP) / view.width, (stage.height - row.height) / view.height];
  return fits && narrow > low ? beside(Math.min(narrow, largest), column) : below(Math.min(low, largest), row);

  /** In the middle, or lower by what the message needs. */
  function middle(scale: number) {
    const room = stage.height - view.height * scale;
    const top = Math.max(room / 2, Math.min(room, MESSAGE));
    return { top, message: { top: 0, height: Math.max(0, top - GAP) } };
  }

  function alone(scale: number): Placed {
    return { scale, left: (stage.width - view.width * scale) / 2, controls: null, ...middle(scale) };
  }

  function below(scale: number, row: Size): Placed {
    const controlsTop = stage.height - row.height;
    const height = view.height * scale;
    const room = controlsTop - height;
    const kept = room >= MESSAGE ? MESSAGE : Math.min(GAP, room / 2);
    return {
      scale,
      left: (stage.width - view.width * scale) / 2,
      top: room - kept,
      controls: { at: 'below', left: (stage.width - row.width) / 2, top: controlsTop },
      message: { top: room - kept + height, height: Math.max(0, kept - GAP) },
    };
  }

  /** In the middle of the stage, or moved to the left by what the buttons need. */
  function beside(scale: number, column: Size): Placed {
    const width = view.width * scale;
    const left = Math.min((stage.width - width) / 2, stage.width - column.width - GAP - width);
    return { scale, left, controls: { at: 'beside', left: left + width + GAP, top: (stage.height - column.height) / 2 }, ...middle(scale) };
  }
}

/**
 * For a game that both thumbs play: the box goes down to the foot of the stage, as large as it can be on the whole width of the screen, which has
 * `edge` more on each side. Nothing of the page lies under a thumb nor over the near half of the game: the button of the view is in the corner
 * at the top right, and the message at the top left, beside the box when there is room.
 */
export function placeForHands(stage: Size, view: Size, column: Size | null = null, edge = 0): Placed {
  const scale = Math.min((stage.width + 2 * edge) / view.width, stage.height / view.height);
  const left = (stage.width - view.width * scale) / 2;
  const aside = left * 0.8; // a scene is a little wider than the box
  const kept = column ? column.width + GAP : 0;
  return {
    scale,
    left,
    top: stage.height - view.height * scale,
    controls: column && { at: 'corner', left: stage.width - column.width, top: 0 },
    message: { top: 0, height: MESSAGE - GAP, width: aside >= ASIDE ? aside : stage.width - kept },
  };
}
