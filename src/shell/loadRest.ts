import { signal, type Signal } from '@preact/signals';
import { stopPage } from '../duo/stop';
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
/** The page of the settings, once a parent opens it: the only one that needs its script. What guards a child is in the rest of the shell. */
export const [parents, loadParents] = script(() => import('./learning/ParentsPage'));
/** The page that closes the play between two devices. Null without a service. */
export const stop = stopPage && script(stopPage);
