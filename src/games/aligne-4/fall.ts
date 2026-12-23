/** How a disc falls and lands, the same in both views. Heights are in cells. */

/** Cells per second squared. */
export const GRAVITY = 54;
/** Speed left after the first landing, then after the next one: a soft bounce, then a small one. */
const KEPT = [0.22, 0.4];
/** Speed of a landing after a fall of this height. */
export const landingSpeed = (height: number): number => Math.sqrt(2 * GRAVITY * Math.max(0, height));

/** Height of a disc above its cell, `time` seconds after it has landed at this speed. 0 once it lies still. */
export function bounceAt(time: number, speed: number): number {
  for (let i = 0; i < KEPT.length; i++) {
    speed *= KEPT[i];
    const lasts = (2 * speed) / GRAVITY;
    if (time < lasts) return speed * time - (GRAVITY / 2) * time * time;
    time -= lasts;
  }
  return 0;
}
