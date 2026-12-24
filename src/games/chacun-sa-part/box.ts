/** The box of the shelf: a long strawberry tart on its board, cut in three, whose last part is on its way to somebody. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [CRUST, CREAM, BERRY] = ['#c98a42', '#fbd767', '#c91f31'];
export function box({ room, block, ball, group }: BoxKit): void {
  room({ ground: '#2f7f8e', far: '#1c5562', eye: [0.5, 3.9, 6.5], at: [0.08, 0.95, 0] });
  block([0, 0.1, 0], [2.9, 0.18, 1.9], '#8d5a2c', 0.09);
  const part = () => {
    block([0, 0.18, 0], [0.8, 0.36, 1.3], CRUST, 0.08);
    block([0, 0.33, 0], [0.7, 0.1, 1.1], CREAM, 0.04);
    for (const x of [-0.18, 0.18]) for (const z of [-0.34, 0, 0.34]) ball([x, 0.44, z], [0.16, 0.2, 0.16], { color: BERRY, gloss: 0.6 });
  };
  group({ at: [-0.9, 0.2, 0] }, part);
  group({ at: [-0.02, 0.2, 0] }, part);
  group({ at: [0.98, 0.62, 0.1], turn: [0, -14, 14] }, part);
}
