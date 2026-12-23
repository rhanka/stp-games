import { signal } from '@preact/signals';
import { insist } from '../pwa/update';

/** What rest.ts holds, once it is there. It then stays, as long as the page. */
export const rest = signal<typeof import('./rest') | null>(null);

let coming: Promise<void> | undefined;

/** Two callers share one request. A failure can be tried again. */
export function loadRest(): Promise<void> {
  return coming ??= insist(() => import('./rest')).then((module) => { rest.value = module; }, (error: unknown) => {
    coming = undefined;
    throw error;
  });
}
