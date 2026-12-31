import { signal } from '@preact/signals';
import { useLayoutEffect } from 'preact/hooks';

const holds = signal(0);

/** Whether something on screen would be lost if the page were loaded again. */
export const isHeld = () => holds.value > 0;

/**
 * No automatic reload while the component is on screen and `active`: for a text being typed, the screens for adults, an undo.
 * It holds wherever the component is shown, whatever the address.
 */
export function useHold(active = true) {
  useLayoutEffect(() => {
    if (!active) return;
    holds.value = holds.peek() + 1;
    return () => { holds.value = holds.peek() - 1; };
  }, [active]);
}
