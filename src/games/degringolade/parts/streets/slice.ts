/** Work that may be interrupted at the next group of parcels or pen strokes.
 * Optional work may continue only while its own countdown is running. */
export async function sliced<T>(work: Generator<void, T>, active?: () => boolean): Promise<T | undefined> {
  do {
    if (active && typeof requestAnimationFrame !== 'undefined') {
      await new Promise<number>(resolve => requestAnimationFrame(resolve));
    }
    if (active && !active()) return;
    const until = performance.now() + 3;
    do {
      const step = work.next();
      if (step.done) return step.value;
    } while (performance.now() < until);
    if (!active || typeof requestAnimationFrame === 'undefined') {
      // Painting the original sheet is part of the normal choice. Let
      // input and paint through without adding a full frame per slice.
      const queue = (globalThis as { scheduler?: { yield(): Promise<void> } }).scheduler;
      await (queue?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0)));
    }
  } while (true);
}
