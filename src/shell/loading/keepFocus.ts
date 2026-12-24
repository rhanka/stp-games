import { useLayoutEffect, useRef } from 'preact/hooks';

/**
 * For the box of a notice, with `tabIndex={-1}`. When the button that has the focus goes away, pressed or not, the focus goes to the box: what it now says is
 * read, and the keyboard goes on from there. `had`: the focus was in the box just before this drawing.
 */
export function useKeptFocus() {
  const box = useRef<HTMLDivElement>(null);
  const had = !!box.current?.contains(document.activeElement);
  useLayoutEffect(() => {
    if (had && !box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true });
  });
  return { box, had };
}
