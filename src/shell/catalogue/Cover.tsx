import { useEffect, useRef } from 'preact/hooks';
import type { GameModule } from '../../core/contract';
import { dark } from '../colorMode';
import { contextRestored, paint, schedule } from './painter';

/**
 * The picture of a game, drawn by the game itself when it comes near the screen, and again when the theme changes.
 * Its box has a fixed size from the start. It is decorative: the title next to it says the same.
 */
export function Cover({ module, large = false }: { module: GameModule; large?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current!;
    let current = false; // drawn with the present theme
    let cancel: () => void = () => {};
    const draw = () => {
      current = paint(module, element);
      if (current) element.classList.add('cover-drawn');
    };
    const observer = new IntersectionObserver((entries) => {
      cancel();
      if (!current && entries[entries.length - 1].isIntersecting) cancel = schedule(draw);
    }, { rootMargin: '50% 0px' });
    const refresh = () => {
      current = false;
      // Observing again reports the position at once.
      observer.unobserve(element);
      observer.observe(element);
    };
    const stops = [dark.subscribe(refresh), contextRestored.subscribe(refresh)];
    return () => {
      for (const stop of stops) stop();
      observer.disconnect();
      cancel();
    };
  }, [module]);

  return (
    <span class={large ? 'cover cover-large' : 'cover'} aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  );
}
