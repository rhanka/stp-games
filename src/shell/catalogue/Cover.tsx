import { useEffect, useRef, useState } from 'preact/hooks';
import { dark } from '../colorMode';
import { painted, useCutPicture } from '../theme/painted';
import { contextRestored, paint, schedule } from './painter';
import { loadSparePictures, pictures } from './pictures';

const show = (element: Element) => element.classList.add('cover-drawn');

/**
 * The picture of a game: its painted box, or what the game draws itself when nobody has painted it yet or when it cannot be loaded. It does not need the game.
 * Its place has a fixed size from the start. It is decorative: the title next to it says the same.
 * `print`: a drawing on a box, which keeps the deep colours of the evening by day too, as a printed box does.
 */
export function Cover({ id, print = false }: { id: string; print?: boolean }) {
  const [failed, setFailed] = useState<string>();
  const box = painted.value?.[`box-${id}`];
  const address = box === failed ? undefined : box;
  const [asked, wasCut] = useCutPicture();
  const fail = () => {
    if (wasCut()) return;
    setFailed(address);
    void loadSparePictures();
  };
  return (
    <span class={address ? 'cover cover-painted' : 'cover'} aria-hidden="true">
      {address
        ? <img key={`${address} ${asked}`} width={132} height={165} alt="" loading="lazy" decoding="async" onLoad={(event) => show(event.currentTarget)} onError={fail} src={address} />
        : painted.value && <Drawing id={id} print={print} />}
    </span>
  );
}

/** Drawn when it comes near the screen, and again when the theme changes. */
function Drawing({ id, print }: { id: string; print: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current!;
    let current = false; // drawn with the present theme
    let cancel: () => void = () => {};
    const draw = () => {
      const picture = pictures.peek()[id];
      current = picture !== undefined && paint(picture, element, print || dark.peek());
      if (current) show(element);
    };
    const observer = new IntersectionObserver((entries) => {
      cancel();
      if (!current && entries[entries.length - 1].isIntersecting) cancel = schedule(draw);
    }, { rootMargin: '50% 0px', scrollMargin: '0px 50%' } as IntersectionObserverInit); // also along a shelf, where the browser knows how
    const refresh = () => {
      current = false;
      // Observing again reports the position at once.
      observer.unobserve(element);
      observer.observe(element);
    };
    const stops = [...(print ? [] : [dark.subscribe(refresh)]), contextRestored.subscribe(refresh), pictures.subscribe(refresh)];
    return () => {
      for (const stop of stops) stop();
      observer.disconnect();
      cancel();
    };
  }, [id, print]);

  return <canvas ref={canvas} />;
}
