import { useRef, useState } from 'preact/hooks';

type Phase = 'waiting' | 'loading' | 'open' | 'broken';

/**
 * The page can try again by itself, each time that the connection is back. What was said of the failure, and its buttons, then stay until the answer:
 * otherwise they come and go under the eyes and the finger. `begin` takes such a try; `shown` is the phase to show; `trying`: a try is under way behind it.
 * `asked`: the player has pressed, and sees the loading. `name`: of what is asked for; another one starts without a failure.
 */
export function useTrying(name: string, phase: Phase): { shown: Phase; trying: boolean; begin(work: Promise<unknown>): void; asked(): void } {
  const [work, setWork] = useState<Promise<unknown> | null>(null);
  const failure = useRef<Phase | null>(null);
  const last = useRef(name);
  if (last.current !== name) failure.current = null;
  last.current = name;
  if (phase !== 'loading') failure.current = phase === 'open' ? null : phase;
  else if (!work) failure.current = null;
  const trying = phase === 'loading' && failure.current !== null;
  return {
    shown: trying ? failure.current! : phase,
    trying,
    begin(next) {
      setWork(next);
      void next.finally(() => setWork((now) => (now === next ? null : now)));
    },
    asked: () => setWork(null),
  };
}
