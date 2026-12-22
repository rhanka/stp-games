import { useLayoutEffect } from 'preact/hooks';

let holds = 0;

/** Whether something on screen would be lost if the page were loaded again. */
export const isHeld = () => holds > 0;

/**
 * No automatic reload while the component is on screen and `active`: for a text being typed, the screens for adults, an undo.
 * It holds wherever the component is shown, whatever the address.
 */
export function useHold(active = true) {
  useLayoutEffect(() => {
    if (!active) return;
    holds++;
    return () => void holds--;
  }, [active]);
}
