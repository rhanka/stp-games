import { signal } from '@preact/signals';
import type { Session } from '../core/session';

/** True once a 3D view has failed on this device, until the player chooses 3D again or the page is loaded again. */
export const failed3D = signal(false);

export const NO_VIEW = 'Ce navigateur ne peut pas afficher le jeu : WebGL2 n’est pas disponible.';

export interface ViewEvents {
  onLost(): void;
  onRestore(sceneError?: unknown): void;
}

export interface OpenedView<R> {
  readonly renderer: R;
  /** Whether the renderer draws the scene. It becomes false when the scene cannot come back after a lost context. */
  scene: boolean;
}

type ViewSession = Pick<Session, 'state' | 'change' | 'block'>;

/** Starts the round again in 2D, also for the next rounds. Throws the error when the game has no 2D view. */
function goOnIn2D(session: ViewSession, error: unknown) {
  failed3D.value = true;
  if (session.change({ vue: '2d' }).vue !== '2d') throw error;
  console.warn('The 3D view cannot be shown, the game goes on in 2D.', error);
}

/**
 * Creates the renderer of the current round, with a scene for a 3D game. When 3D cannot start on this device, or cannot come
 * back after a lost context, a game that also has a 2D view goes on in 2D. Throws when no view can start.
 * `draw` draws a frame again after a restored context.
 */
export function openView<R>(session: ViewSession, create: (scene: boolean, events: ViewEvents) => R, draw: () => void): OpenedView<R> {
  const events: ViewEvents = {
    onLost: () => session.block('L’affichage du jeu a été interrompu. La partie est en pause jusqu’à son retour.'),
    onRestore(sceneError) {
      if (sceneError !== undefined) {
        view.scene = false;
        try {
          goOnIn2D(session, sceneError);
        } catch (error) {
          console.error(error);
          session.block(NO_VIEW);
          return;
        }
      }
      session.block(null);
      draw();
    },
  };
  const open = (scene: boolean): OpenedView<R> => ({ renderer: create(scene, events), scene });

  let view: OpenedView<R>;
  const state = session.state.peek();
  if (!('game' in state) || state.game.render3d === undefined) return (view = open(false));
  try {
    view = open(true);
  } catch (error) {
    goOnIn2D(session, error);
    view = open(false);
  }
  return view;
}
