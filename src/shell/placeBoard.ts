/** Where the box of a game and the buttons of its view lie on the stage, in CSS pixels. */

export interface Size { readonly width: number; readonly height: number }

export interface Placed {
  /** CSS pixels per logical unit. */
  readonly scale: number;
  /** Of the box, from the corner of the stage. */
  readonly left: number;
  readonly top: number;
  /** The buttons: a row under the box, or a column on its right. Their corner, from the corner of the stage. */
  readonly controls: 'below' | 'beside';
  readonly controlsLeft: number;
  readonly controlsTop: number;
}

/** Between the box and the buttons, when there is room for it. */
const GAP = 8;

/**
 * The buttons take the room that the box leaves: the box keeps the size that it has without them. On a tall stage it is just above
 * them, with all the room that is left over it. Only when no side has enough room does the box get smaller, by what is missing.
 */
export function placeBoard(stage: Size, view: Size, row: Size, column: Size): Placed {
  const largest = Math.min(stage.width / view.width, stage.height / view.height);
  const under = stage.height - view.height * largest - row.height;
  const aside = stage.width - view.width * largest - column.width - GAP;
  const fits = column.height <= stage.height;
  if (under >= 0) return below(largest);
  if (aside >= 0 && fits) return beside(largest);
  const [narrow, low] = [(stage.width - column.width - GAP) / view.width, (stage.height - row.height) / view.height];
  return fits && narrow > low ? beside(Math.min(narrow, largest)) : below(Math.min(low, largest));

  function below(scale: number): Placed {
    const controlsTop = stage.height - row.height;
    const height = view.height * scale;
    return {
      scale,
      left: (stage.width - view.width * scale) / 2,
      top: controlsTop - height - Math.min(GAP, (controlsTop - height) / 2),
      controls: 'below',
      controlsLeft: (stage.width - row.width) / 2,
      controlsTop,
    };
  }

  /** In the middle of the stage, or moved to the left by what the buttons need. */
  function beside(scale: number): Placed {
    const width = view.width * scale;
    const left = Math.min((stage.width - width) / 2, stage.width - column.width - GAP - width);
    return {
      scale,
      left,
      top: (stage.height - view.height * scale) / 2,
      controls: 'beside',
      controlsLeft: left + width + GAP,
      controlsTop: (stage.height - column.height) / 2,
    };
  }
}
