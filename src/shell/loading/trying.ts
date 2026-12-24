import type { ReadonlySignal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';

type Phase = 'waiting' | 'loading' | 'open' | 'broken';
type State = Phase | { phase: Phase };

const phaseOf = (state: State) => (typeof state === 'string' ? state : state.phase);

/**
 * The page can try again by itself, each time that the connection is back. What was said of the failure, and its buttons, then stay until the answer:
 * otherwise they come and go under the eyes and the finger. `begin` makes such a try; `shown` is the phase to show; `trying`: a try is under way behind it;
 * `tried`: there has been one since the player asked. `asked`: the player has pressed, and sees the loading. `name`: of what is asked for; another one starts
 * without a failure.
 */
export function useTrying(name: string, state: ReadonlySignal<State>): { shown: Phase; trying: boolean; tried: boolean; begin(ask: () => Promise<unknown>): void; asked(): void } {
  const phase = phaseOf(state.value);
  const [work, setWork] = useState<Promise<unknown> | null>(null);
  const [tried, setTried] = useState(false);
  const begun = useRef(false);
  const failure = useRef<Phase | null>(null);
  const last = useRef(name);
  if (last.current !== name) failure.current = null;
  last.current = name;
  // Not from what is drawn: a try that is refused at once is over before that. Nor from `begin`: a large game still waits for the player.
  useEffect(() => {
    const stop = state.subscribe((now) => {
      if (phaseOf(now) === 'loading' && begun.current) setTried(true);
    });
    return () => {
      stop();
      begun.current = false;
      setTried(false);
    };
  }, [state]);
  if (phase !== 'loading') failure.current = phase === 'open' ? null : phase;
  else if (!work) failure.current = null;
  const trying = phase === 'loading' && failure.current !== null;
  return {
    shown: trying ? failure.current! : phase,
    trying,
    tried,
    begin(ask) {
      begun.current = true;
      const next = ask();
      setWork(next);
      void next.finally(() => setWork((now) => (now === next ? null : now)));
    },
    asked() {
      begun.current = false;
      setTried(false);
      setWork(null);
    },
  };
}
