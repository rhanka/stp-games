/** Where a point of the layout is seen in 3D, once the cards are there. For the tests only: no player downloads it. */
import type { GameContext } from '../../../core/contract';
import { project } from '../../../gl3d/picking';
import { UNITS } from '../cards3d';
import { createGame as createPlainGame } from '../index';
import { CARD } from '../layout';
import { createView3D as createPlainView, type Skin, type Table, type View3D, worldX } from '../view3d';

type Seen = (x: number, y: number) => { x: number; y: number };

const seenIn = ({ camera, inside }: Pick<View3D, 'camera' | 'inside'>): Seen => (x, y) => {
  const { cards, order, placed, project3d, room: { slots, worldZ } } = inside;
  const all = order();
  for (let i = all.length - 1; i >= 0; i--) {
    const { x: left, y: top } = cards[all[i]];
    const [across, down] = [x - left - CARD.width / 2, y - top - CARD.height / 2];
    if (Math.abs(across) <= CARD.width / 2 && Math.abs(down) <= CARD.height / 2) return project3d(placed(all[i]), across / UNITS, down / UNITS);
  }
  const slot = slots.find(({ x: left, y: top }) => x >= left && x <= left + CARD.width && y >= top && y <= top + CARD.height);
  if (slot) return project3d(slot.pose, (x - slot.x - CARD.width / 2) / UNITS, (y - slot.y - CARD.height / 2) / UNITS);
  const point: [number, number, number] = [0, 0, 0];
  project(camera, worldX(x), 0, worldZ(y), point);
  return { x: point[0], y: point[1] };
};

export function createView3D(table: Table, skin?: Skin): View3D & { seen: Seen } {
  const view = createPlainView(table, skin);
  return Object.assign(view, { seen: seenIn(view) });
}

export type SolitaireGame = ReturnType<typeof createPlainGame> & { seen: Seen };
export function createGame(ctx: GameContext): SolitaireGame {
  const game = createPlainGame(ctx);
  const seen = seenIn(game.solid);
  return Object.assign(game, { seen: ((x, y) => (game.view!.shown.peek() === '2d' ? { x, y } : seen(x, y))) as Seen });
}
