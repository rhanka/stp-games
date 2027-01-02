/** Center the current card using geometry from the same layout as the scroll. */
export function followPartChoice(row: HTMLFieldSetElement, selected: () => number) {
  const cards = row.querySelectorAll('label');
  let frame: number | undefined;
  let resizing = true;

  const schedule = () => {
    frame ??= requestAnimationFrame(() => {
      frame = undefined;
      const behavior = resizing ? 'instant' : 'auto';
      resizing = false;
      const card = cards[selected()];
      if (!card) return;
      const all = row.getBoundingClientRect();
      const one = card.getBoundingClientRect();
      const left = row.scrollLeft + (one.left - all.left) + (one.width - all.width) / 2;
      if (typeof row.scrollTo === 'function') row.scrollTo({ left, behavior });
      else row.scrollLeft = left;
    });
  };

  // A resize supersedes any slide, including a choice made before the next frame.
  const resize = () => {
    resizing = true;
    schedule();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(row);
  cards.forEach(card => observer.observe(card));
  window.addEventListener('resize', resize);
  schedule();

  return {
    choose: schedule,
    dispose() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', resize);
    },
  };
}
