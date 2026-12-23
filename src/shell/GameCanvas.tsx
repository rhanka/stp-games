import { effect, untracked } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { type GameMeta, showsScene } from '../core/contract';
import { followSession } from '../core/frames';
import { attachInput } from '../core/input';
import type { Session } from '../core/session';
import { GLRenderer } from '../gl/renderer';
import { readTheme } from '../gl/theme';
import { dark } from './colorMode';
import { MESSAGE_ID } from './components';
import { NO_VIEW, openView, type OpenedView } from './openView';

interface GameCanvasProps {
  meta: GameMeta;
  session: Session;
  /** Drawn over the canvas, in a box of the same size. */
  children?: ComponentChildren;
}

/** Connects the canvas, the input and the frame loop to a session. The text of the `Message` describes it. */
export function GameCanvas({ meta, session, children }: GameCanvasProps) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current!;
    const container = stage.current!;
    const { view } = meta;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const game = () => {
      const state = session.state.peek();
      return 'game' in state ? state.game : undefined;
    };
    /** A flat view costs no scene, even when the player can go to 3D at any time. */
    const inScene = () => {
      const current = game();
      return shown.scene && current !== undefined && showsScene(current);
    };
    const frame = () => shown.renderer.frame(session.render, inScene() ? session.render3d : undefined);
    // Untracked: drawing inside an effect must not subscribe it to the signals of the game.
    const draw = () => untracked(frame);

    let shown: OpenedView<GLRenderer>;
    try {
      shown = openView(session, (scene, events) => new GLRenderer(element, {
        view,
        theme: readTheme(dark.peek()),
        reducedMotion: motion.matches,
        scene,
        ...events,
      }), draw);
    } catch (error) {
      console.error(error);
      session.block(NO_VIEW);
      return () => session.block(null);
    }
    const { renderer } = shown;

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
      view3d: { isActive: () => shown.scene && game()?.view !== undefined, send: session.turn },
    });
    const stopInterrupt = session.onInterrupt(input.release);

    const stopTheme = effect(() => {
      renderer.theme = readTheme(dark.value);
      draw();
    });

    // Frames run only while playing; otherwise the last one stays on screen.
    const stopFrames = followSession(session, draw);
    const stopFocus = effect(() => {
      if (session.state.value.phase !== 'playing') return;
      // On the next frame, once the pause panel is gone and the canvas can take the focus.
      requestAnimationFrame(() => element.focus({ preventScroll: true }));
    });

    return () => {
      input.dispose();
      stopInterrupt();
      stopFocus();
      stopFrames();
      stopTheme();
      observer.disconnect();
      window.removeEventListener('resize', fit);
      motion.removeEventListener('change', updateMotion);
      renderer.dispose();
      session.block(null);
    };
  }, [meta, session]);

  return (
    <div class="stage" ref={stage}>
      <div class="board">
        <canvas ref={canvas} tabIndex={0} role="img" aria-label={`Plateau du jeu ${meta.title}`} aria-describedby={MESSAGE_ID} />
        {children}
      </div>
    </div>
  );
}
