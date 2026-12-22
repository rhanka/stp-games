import { useEffect, useRef } from 'preact/hooks';
import { dark } from '../colorMode';
import { contextRestored, paint, schedule } from './painter';
import { pictures } from './pictures';

/**
 * The picture of a game, drawn when it comes near the screen, and again when the theme changes. It does not need the game.
 * Its box has a fixed size from the start. It is decorative: the title next to it says the same.
 */
export function Cover({ id, large = false }: { id: string; large?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current!;
    let current = false; // drawn with the present theme
    let cancel: () => void = () => {};
    const draw = () => {
      const picture = pictures.peek()[id];
      current = picture !== undefined && paint(picture, element);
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
    const stops = [dark.subscribe(refresh), contextRestored.subscribe(refresh), pictures.subscribe(refresh)];
    return () => {
      for (const stop of stops) stop();
      observer.disconnect();
      cancel();
    };
  }, [id]);

  return (
    <span class={large ? 'cover cover-large' : 'cover'} aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  );
}
