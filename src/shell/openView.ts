import type { Session } from '../core/session';

/**
 * Creates the renderer of the current round, with a scene for a 3D game. When 3D cannot start on this device, a game that
 * also has a 2D view goes on in 2D, and stays in 2D when the round is restarted. Throws when no view can start.
 */
export function openView<R>(session: Pick<Session, 'state' | 'change'>, create: (scene: boolean) => R): { renderer: R; scene: boolean } {
  const in3D = () => {
    const state = session.state.peek();
    return 'game' in state && state.game.render3d !== undefined;
  };
  if (!in3D()) return { renderer: create(false), scene: false };
  try {
    return { renderer: create(true), scene: true };
  } catch (error) {
    session.change({ vue: '2d' });
    if (in3D()) throw error;
    console.warn('The 3D view cannot start, the game opens in 2D.', error);
    return { renderer: create(false), scene: false };
  }
}
