import { signal, type Signal } from '@preact/signals';
import { insist } from '../pwa/update';

/** What a script holds, once it is there: it then stays, as long as the page. Two callers share one request. A failure can be tried again. */
function script<T>(ask: () => Promise<T>): [Signal<T | null>, () => Promise<void>] {
  const here = signal<T | null>(null);
  let coming: Promise<void> | undefined;
  return [here, () => coming ??= insist(ask).then((module) => { here.value = module; }, (error: unknown) => {
    coming = undefined;
    throw error;
  })];
}

export const [rest, loadRest] = script(() => import('./rest'));
/** The French recordings and their controls are used by one game. */
export const [recordedVoice, loadRecordedVoice] = script(() => import('./voice/recorded'));
export const hasRecordedVoice = (id: string) => id === 'ecris-et-hop';
/** The page of the settings, once a parent opens it: the only one that needs its script. What guards a child is in the rest of the shell. */
export const [parents, loadParents] = script(() => import('./learning/ParentsPage'));

/** In the pack of a game with an exhibit only. Its page and flat fallback are ready before Play. */
export const [exhibit, loadExhibit] = script(() => import('./Showcase'));
/** Online account and opinions on a game page, loaded only after the service answers. */
export const [account, loadAccount] = script(() => import('./account/AccountOpinion'));

/** The win bar of a level ladder, kept with the app beside the rest of the shell. */
export const [winBar, loadWinBar] = script(() => import('./LevelWinBar'));

export const [imageControls, loadImageControls] = script(() => import('./imageControls'));
