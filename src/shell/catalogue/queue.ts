// The turns of what is drawn on the catalogue. Apart from the painters, which come only when a box asks for them.
import { signal } from '@preact/signals';

/** Changes when the context of the painters is back after a loss: pictures that could not be drawn can be tried again. */
export const contextRestored = signal(0);

/** Milliseconds of drawing per frame, so that scrolling stays smooth with many games. */
const BUDGET = 8;

const queue = new Set<() => void>();
let frame = 0;

function drain() {
  const start = performance.now();
  frame = 0;
  for (const job of queue) {
    queue.delete(job);
    job();
    if (performance.now() - start > BUDGET) break;
  }
  if (queue.size > 0) frame = requestAnimationFrame(drain);
}

/** Runs the job in one of the next frames. Returns the cancellation. */
export function schedule(job: () => void): () => void {
  queue.add(job);
  frame ||= requestAnimationFrame(drain);
  return () => queue.delete(job);
}
