import { useEffect, useRef, useState } from 'preact/hooks';
import { ageLook } from '../ageLook';
import { dark } from '../colorMode';
import { painted, useCutPicture } from '../theme/painted';
import { isSolid, loadPainter, loadShelf, loadSolidPainter, loadSparePictures, pictures } from './pictures';
import { contextRestored, schedule } from './queue';

const show = (element: Element) => element.classList.add('cover-drawn');

/**
 * The picture of a game: its painted box, the box that the game has made itself, or its 2D view when a painted box cannot be loaded. It does not need the game.
 * Its place has a fixed size from the start. It is decorative: the title next to it says the same.
 * `print`: a drawing on a box, which keeps the deep colours of the evening by day too, as a printed box does.
 */
export function Cover({ id, print = false }: { id: string; print?: boolean }) {
  const [failed, setFailed] = useState<string>();
  const box = painted.value?.[`box-${id}`];
  const address = box === failed ? undefined : box;
  const [asked, wasCut] = useCutPicture();
  // A box made by the game has the light of the painted ones: neither has the tint of a flat drawing.
  const isLit = address !== undefined || !box;
  const fail = () => {
    if (wasCut()) return;
    setFailed(address);
    void loadSparePictures();
  };
  return (
    <span class={isLit ? 'cover cover-painted' : 'cover'} aria-hidden="true">
      {address
        ? <img key={`${address} ${asked}`} width={132} height={165} alt="" loading="lazy" decoding="async" onLoad={(event) => show(event.currentTarget)} onError={fail} src={address} />
        : painted.value && <Drawing id={id} print={print || isLit} />}
    </span>
  );
}

/** The thing on the box of a game, large and alone, before its place. The name of the game says the same. */
export const Figure = ({ id }: { id: string }) => <span class="g-figure" aria-hidden="true"><Drawing id={id} print alone /></span>;

/** Drawn when it comes near the screen, and again when the theme changes. */
function Drawing({ id, print, alone = false }: { id: string; print: boolean; alone?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current!;
    let current = false; // drawn with the present theme
    let cancel: () => void = () => {};
    let gone = false;
    const draw = () => {
      const picture = pictures.peek()[id];
      if (!picture) return void loadShelf(id);
      if (isSolid(picture)) {
        const width = Math.round(element.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
        if (width === 0) return;
        void loadSolidPainter().then(({ paintSolid }) => {
          if (gone || current) return;
          cancel(); // the box can have been asked for again during the load
          cancel = schedule(() => {
            current = paintSolid(picture, element, width, alone);
            if (current) show(element);
          });
        }, console.error);
        return;
      }
      void loadPainter().then(({ paint }) => {
        if (gone || current) return;
        cancel();
        cancel = schedule(() => {
          current = paint(picture, element, print || dark.peek());
          if (current) show(element);
        });
      }, console.error);
    };
    const observer = new IntersectionObserver((entries) => {
      cancel();
      if (!current && entries[entries.length - 1].isIntersecting) cancel = schedule(draw);
    }, { rootMargin: '50% 0px', scrollMargin: '0px 50%' } as IntersectionObserverInit); // also along a shelf, where the browser knows how
    const refresh = () => {
      current = false;
      // Its old colours never stay among the new ones while it waits for its turn.
      element.classList.remove('cover-drawn');
      element.width = 0;
      // Observing again reports the position at once.
      observer.unobserve(element);
      observer.observe(element);
    };
    // The other shelves that arrive change nothing here.
    let known = pictures.peek()[id];
    const arrived = () => {
      if (pictures.value[id] === known) return;
      known = pictures.value[id];
      refresh();
    };
    const stops = [dark.subscribe(refresh), ageLook.subscribe(refresh), contextRestored.subscribe(refresh), pictures.subscribe(arrived)];
    return () => {
      gone = true;
      for (const stop of stops) stop();
      observer.disconnect();
      cancel();
    };
  }, [id, print, alone]);

  return <canvas ref={canvas} />;
}
