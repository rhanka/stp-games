/** What several stories of the part draw: the bubble of a sleeper, balloons and the sea. In a list, as the kit. */
import type { Paint } from '../../../gl3d/toys/paints';
import type { Kit } from './kit';

export const makeProps = ([add,, ball, bar,,,, cone, createToy,, DOT,,,,, HALF,,,,, range,, rod, scene, smile]: Kit) => {
  /** Grows and shrinks at the nose of whoever sleeps. */
  function snore(x: number, z: number, lift: number): void {
    add(DOT.water, x, z, lift, 0.2 + 0.15 * (scene.still ? 1 : (scene.time * 0.5) % 1));
  }
  /** Their strings hang under them. */
  const BALLOONS = (['red', 'yellow', 'blue'] as const).map((paint) => createToy(bar('ink', 0, -0.7, 0, 0.6, 0, 0.03), ball(paint, 0, 1, 0, 0.85, 1, 0.85)));
  /** Where the whale and the boat are. */
  const SEA = createToy(rod('water', 0, 0.06, 0, 3, 0.1), range(6, (i) => ball('white', -1.2 + i * 0.5, 0.1, 0.75 - Math.abs(i - 2.5) * 0.1, 0.35, 0.09, 0.1)));
  /** Over the snowman, or for the robot. */
  const SUN = createToy(ball('yellow', 0, 0.8, 0, 1, 1, 0.5), range(8, (i) => cone('orange', Math.cos(i * 0.785) * 0.7, 0.8 + Math.sin(i * 0.785) * 0.7, -0.04, 0.3, 0.3, i * 0.785 - HALF)), ball('ink', -0.2, 0.9, 0.25, 0.1, 0.15, 0.06), ball('ink', 0.2, 0.9, 0.25, 0.1, 0.15, 0.06), smile(0, 0.7, 0.25, 0.4, 0.4, 0.06), ball('orange', -0.35, 0.8, 0.2, 0.15, 0.1, 0.06), ball('orange', 0.35, 0.8, 0.2, 0.15, 0.1, 0.06));
  /** For a foot: a leg and what goes forward. */
  const shoe = (leg: Paint, foot: Paint, edge: Paint, tall: number) => createToy(rod(leg, 0.2, 0.3 + tall / 2, 0, 0.55, tall), ball(foot, -0.1, 0.25, 0, 1.2, 0.5, 0.6), rod(edge, 0.2, 0.3 + tall, 0, 0.6, 0.2));
  const BOOT = shoe('red', 'red', 'yellow', 0.9);
  return [BALLOONS, BOOT, SEA, shoe, snore, SUN] as const;
};
export type Props = ReturnType<typeof makeProps>;
