/** Two large buttons under one thumb, to the left and to the right, as the arrows of a keyboard: the longer one holds, the more it turns. */
import { createWheel, onButton, type Wheel } from './controls';

export function createButtons(): Wheel {
  const wheel = createWheel();
  const [left, right] = [{ x: 52, y: 434, r: 42 }, { x: 146, y: 434, r: 42 }];
  const buttons = Object.assign(wheel.buttons, { left, right });
  /** The side that each finger holds. */
  const sides = new Map<number, 'left' | 'right'>();
  const input: Wheel['input'] = (event) => {
    if (event.type !== 'pointer') return wheel.input(event);
    const { phase, finger = 0 } = event;
    const before = sides.get(finger);
    // A thumb that glides from one to the other changes side without leaving the glass.
    const side = phase === 'up' || phase === 'cancel' ? undefined
      : phase === 'move' && before === undefined ? undefined
      : onButton(event, buttons.left) || onButton(event, buttons.right) ? (event.x < (left.x + right.x) / 2 ? 'left' : 'right') : before;
    if (side !== before) {
      if (before) wheel.input({ type: 'action', action: before, phase: 'up' });
      if (side) wheel.input({ type: 'action', action: side, phase: 'down' });
      if (side) sides.set(finger, side);
      else sides.delete(finger);
    }
    if (side || before) return;
    // The other buttons as they are, while they are on the screen. Elsewhere nothing steers.
    if (phase !== 'down' || (wheel.shown.slide && onButton(event, buttons.slide)) || (wheel.shown.use && onButton(event, buttons.use))) wheel.input(event);
  };
  return Object.defineProperties({ ...wheel, input }, {
    ring: { get: () => null },
    touched: { get: () => true },
    travel: { get: () => wheel.travel },
  }) as Wheel;
}
