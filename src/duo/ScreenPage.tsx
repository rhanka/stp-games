import { useEffect, useRef, useState } from 'preact/hooks';
import { insist } from '../pwa/update';
import { Icon } from '../shell/theme/Icon';
import type { Screen, Screens } from './screens';
import { texts } from './texts';

/** One screen of the accounts, below our way back. */
export function ScreenPage({ screen, load, onBack }: { screen: Screen; load(): Promise<Screens>; onBack(): void }) {
  const root = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'here' | 'failed'>('loading');
  useEffect(() => {
    if (state !== 'loading') return;
    let here = true;
    insist(load).then(({ open }) => {
      if (!here) return;
      stop.current = open(root.current!, screen) ?? null;
      setState('here');
    }).catch(() => { if (here) setState('failed'); });
    return () => { here = false; };
  }, [state]);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  return (
    <main class="g-theme g-duo-page">
      <div class="g-bar"><button type="button" class="g-round" onClick={onBack}><Icon name="back" /><span class="visually-hidden">{texts.back}</span></button></div>
      {state !== 'here' && (
        <div class="g-panel">
          <p role={state === 'failed' ? 'alert' : 'status'}>{state === 'failed' ? texts.notLoaded : texts.loading}</p>
          {state === 'failed' && <button type="button" class="g-chip" onClick={() => setState('loading')}>{texts.retry}</button>}
        </div>
      )}
      <div ref={root} />
    </main>
  );
}
