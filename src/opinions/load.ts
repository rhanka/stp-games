import { h, type ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Rating } from '../shell/ratings/store';
import { OPINIONS_ON } from './on';

export interface OpinionSlotProps {
  readonly gameId: string;
  readonly gameTitle: string;
  readonly localRating?: Rating | undefined;
  readonly version?: string | undefined;
}

type LoadedPanel = ComponentType<OpinionSlotProps>;

let cached: LoadedPanel | null = null;
let loading: Promise<LoadedPanel> | null = null;

/** Loads the panel chunk only when called. */
export function loadOpinionPanel(): Promise<LoadedPanel> {
  if (cached) return Promise.resolve(cached);
  loading ??= import('./OpinionPanel').then((mod) => {
    cached = mod.OpinionPanel;
    return cached;
  });
  return loading;
}

/**
 * Tiny gate mounted on game pages under "Ma note".
 * When `OPINIONS_ON` is `false`, nothing is imported, fetched or rendered.
 */
export function OpinionSlot(props: OpinionSlotProps) {
  const [Panel, setPanel] = useState<LoadedPanel | null>(() => (OPINIONS_ON ? cached : null));

  useEffect(() => {
    if (!OPINIONS_ON || Panel) return;
    let alive = true;
    void loadOpinionPanel().then((loaded) => {
      if (alive) setPanel(() => loaded);
    });
    return () => {
      alive = false;
    };
  }, [Panel]);

  if (!OPINIONS_ON || !Panel) return null;
  return h(Panel, props);
}
