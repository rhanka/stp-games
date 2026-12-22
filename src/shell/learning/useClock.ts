import { useEffect, useState } from 'preact/hooks';

/** Draws the component again at this interval in milliseconds, and when the page comes back; never with null. */
export function useClock(interval: number | null) {
  const [, setCount] = useState(0);
  useEffect(() => {
    if (interval === null) return;
    const again = () => setCount((count) => count + 1);
    const timer = setInterval(again, interval);
    document.addEventListener('visibilitychange', again);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, [interval]);
}
