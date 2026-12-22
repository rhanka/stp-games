import { effect, untracked } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameMeta } from '../core/contract';
import { attachInput } from '../core/input';
import { startLoop } from '../core/loop';
import type { Session } from '../core/session';
import { GLRenderer } from '../gl/renderer';
import { readTheme } from '../gl/theme';
import { dark } from './colorMode';

/** Connects the canvas, the input and the frame loop to a session. */
export function GameCanvas({ meta, session }: { meta: GameMeta; session: Session }) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const element = canvas.current!;
    const container = stage.current!;
    const { view } = meta;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    // Untracked: drawing inside an effect must not subscribe it to the signals of the game.
    const draw = () => untracked(() => renderer.frame(session.render));

    let renderer: GLRenderer;
    try {
      renderer = new GLRenderer(element, { view, theme: readTheme(dark.peek()), reducedMotion: motion.matches, onRestore: () => draw() });
    } catch (error) {
      console.error(error);
      setUnavailable(true);
      return;
    }

    const fit = () => {
      const scale = Math.min(container.clientWidth / view.width, container.clientHeight / view.height);
      if (scale <= 0) return;
      element.style.width = `${view.width * scale}px`;
      element.style.height = `${view.height * scale}px`;
      renderer.resize(view.width * scale, view.height * scale, window.devicePixelRatio || 1);
      draw();
    };
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    // A pixel ratio change (zoom, other screen) does not always resize the container.
    window.addEventListener('resize', fit);

    const updateMotion = () => {
      renderer.reducedMotion = motion.matches;
      draw();
    };
    motion.addEventListener('change', updateMotion);

    const input = attachInput({
      canvas: element,
      view,
      isActive: () => session.state.peek().phase === 'playing',
      send: session.input,
    });

    const stopTheme = effect(() => {
      renderer.theme = readTheme(dark.value);
      draw();
    });

    // Frames run only while playing; otherwise the last one stays on screen.
    let stopLoop = () => {};
    let phase: string | null = null;
    const stopPhase = effect(() => {
      const next = session.state.value.phase;
      if (next === phase) return;
      phase = next;
      stopLoop();
      stopLoop = () => {};
      if (next === 'playing') {
        // On the next frame, once the pause panel is gone and the canvas can take the focus.
        requestAnimationFrame(() => element.focus({ preventScroll: true }));
        stopLoop = startLoop((elapsed) => {
          session.tick(elapsed);
          draw();
          return session.state.peek().phase === 'playing';
        });
      }
    });

    return () => {
      stopPhase();
      stopTheme();
      stopLoop();
      input.dispose();
      observer.disconnect();
      window.removeEventListener('resize', fit);
      motion.removeEventListener('change', updateMotion);
      renderer.dispose();
    };
  }, [meta, session]);

  return (
    <div class="stage" ref={stage}>
      {unavailable
        ? <p class="notice" role="alert">Ce navigateur ne peut pas afficher le jeu : WebGL2 n’est pas disponible.</p>
        : <canvas ref={canvas} tabIndex={0} role="img" aria-label={`Plateau du jeu ${meta.title}`} />}
    </div>
  );
}
