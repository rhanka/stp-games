import { signal } from '@preact/signals';
import type { GameView } from '../core/contract';
import type { Session } from '../core/session';

/** True once a 3D view has failed on this device, until the player chooses 3D again or the page is loaded again. */
export const failed3D = signal(false);

/** Why the game has just left 3D or lost its lights, in simple words, or null. The next round on screen shows it once. */
export const viewNews = signal<string | null>(null);
/** Time to read it, in milliseconds. */
export const NEWS_TIME = 10_000;

const NO_START = 'Pas de 3D : cet appareil ou ce navigateur n’arrive pas à l’afficher. Le jeu passe en 2D.';
const NO_RETURN = 'La 3D s’est interrompue et n’a pas pu reprendre sur cet appareil. Le jeu passe en 2D.';

const SIMPLE = 'Lumières simplifiées : cet appareil n’arrive pas à afficher les ombres et les reflets de la 3D. Le jeu reste le même.';

/** Removes the news once it has been read. The pause panel hides it: the time starts again after the pause. */
export function expireNews(paused: boolean): (() => void) | undefined {
  if (viewNews.peek() === null || paused) return undefined;
  const timer = setTimeout(() => (viewNews.value = null), NEWS_TIME);
  return () => clearTimeout(timer);
}

export const NO_VIEW = 'Ce navigateur ne peut pas afficher le jeu : WebGL2 n’est pas disponible.';

export interface ViewEvents {
  onLost(): void;
  onRestore(sceneError?: unknown): void;
  onSimple(reason: unknown): void;
}

export interface OpenedView<R> {
  readonly renderer: R;
  /** Whether the renderer draws the scene. It becomes false when the scene cannot come back after a lost context. */
  scene: boolean;
}

type ViewSession = Pick<Session, 'state' | 'change' | 'keep' | 'block'>;

/** The view of the current game, when it changes inside the round. */
function viewOf(session: ViewSession): GameView | undefined {
  const state = session.state.peek();
  return 'game' in state ? state.game.view : undefined;
}

/**
 * Goes on in 2D, also for the next rounds: in the same position when the game changes its view inside the round, or else from the
 * start of the round. Throws the error when the game has no 2D view.
 */
function goOnIn2D(session: ViewSession, error: unknown, reason: string) {
  failed3D.value = true;
  const view = viewOf(session);
  if (view) {
    const wasSeen = view.shown.peek() !== '2d';
    session.keep({ vue: '2d' });
    view.show('2d');
    if (wasSeen) viewNews.value = reason;
  } else {
    if (session.change({ vue: '2d' }).vue !== '2d') throw error;
    viewNews.value = reason;
  }
  console.warn('The 3D view cannot be shown, the game goes on in 2D.', error);
}

/**
 * Creates the renderer of the current round, with a scene for a 3D game, or for one that can go to 3D later. When 3D cannot start on this device, or cannot come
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
          goOnIn2D(session, sceneError, NO_RETURN);
        } catch (error) {
          console.error(error);
          session.block(NO_VIEW);
          return;
        }
      }
      session.block(null);
      draw();
    },
    onSimple(reason) {
      viewNews.value = SIMPLE;
      console.warn('The lights of the 3D view cannot be shown, the game keeps its simple rendering.', reason);
    },
  };
  const open = (scene: boolean): OpenedView<R> => ({ renderer: create(scene, events), scene });

  let view: OpenedView<R>;
  const state = session.state.peek();
  if (!('game' in state) || state.game.render3d === undefined) return (view = open(false));
  if (failed3D.peek() && viewOf(session)?.shown.peek() === '2d') return (view = open(false));
  try {
    view = open(true);
  } catch (error) {
    goOnIn2D(session, error, NO_START);
    view = open(false);
  }
  return view;
}
