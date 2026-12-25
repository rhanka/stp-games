/** One pending frame for the stage. Resizing clears the canvas, so do it only just before painting. */
export function showcaseFrames(
  request: typeof requestAnimationFrame,
  cancel: typeof cancelAnimationFrame,
  fit: () => boolean,
  draw: (now: number) => boolean,
  fallback: () => void,
) {
  let shown = false, lost = false, sizing = true;
  let pending: number | undefined;
  const ask = () => {
    if (shown && !lost) pending ??= request(frame);
    else if (pending !== undefined) {
      cancel(pending);
      pending = undefined;
    }
  };
  const frame = (now: number) => {
    pending = undefined;
    if (!shown || lost || (sizing && !fit())) return;
    sizing = false;
    if (draw(now)) ask();
  };
  const resize = () => {
    sizing = true;
    ask();
  };
  return {
    ask, resize,
    visible(value: boolean) {
      shown = value;
      ask();
    },
    onLost() {
      lost = true;
      ask();
    },
    onRestore(error?: unknown) {
      if (error !== undefined) return fallback();
      lost = false;
      resize();
    },
  };
}
