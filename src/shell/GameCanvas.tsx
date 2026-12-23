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
import { showMeasure, wantsMeasure } from './measure';
import { NO_VIEW, openView, type OpenedView } from './openView';
import { type Placed, type Size, placeBoard } from './placeBoard';

interface GameCanvasProps {
  meta: GameMeta;
  session: Session;
  /** Drawn over the box of the game. */
  children?: ComponentChildren;
  /** Buttons beside the box, in the room that it leaves on the stage. Null or nothing: the box is in the middle of the stage. */
  controls?: ComponentChildren;
}

/**
 * Connects the canvas, the input and the frame loop to a session. The text of the `Message` describes it. The box of the game is as
 * large as the stage allows, and the buttons take the room that it leaves. In 2D the canvas has its size; a scene is drawn on the
 * whole screen, behind the header and the message.
 */
export function GameCanvas({ meta, session, children, controls }: GameCanvasProps) {
  const stage = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const beside = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = canvas.current!;
    const container = stage.current!;
    const box = board.current!;
    const buttons = beside.current!;
    const { view } = meta;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let whole: boolean | null = null; // the canvas covers the screen
    const game = () => {
      const state = session.state.peek();
      return 'game' in state ? state.game : undefined;
    };
    /** A flat view costs no scene, even when the player can go to 3D at any time. */
    const inScene = () => {
      const current = game();
      return shown.scene && current !== undefined && showsScene(current);
    };
    const frame = () => {
      // The scene is gone after a lost context: the canvas goes back to its box, and `fit` draws.
      if (whole === true && !shown.scene) fit();
      else shown.renderer.frame(session.render, inScene() ? session.render3d : undefined);
      measure?.drawn();
    };
    // Untracked: drawing inside an effect must not subscribe it to the signals of the game.
    const draw = () => untracked(frame);

    const measure = wantsMeasure(window.location?.search) ? showMeasure(element, container) : null;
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
      measure?.dispose();
      return () => session.block(null);
    }
    const { renderer } = shown;

    /** Puts the buttons where the box leaves room, if there are any. */
    const place = (stage: Size): Placed | null => {
      const measure = (inColumn: boolean): Size => {
        buttons.classList.toggle('stage-column', inColumn);
        return { width: buttons.offsetWidth, height: buttons.offsetHeight };
      };
      const row = measure(false);
      const shown = row.width > 0 && row.height > 0;
      container.classList.toggle('stage-placed', shown);
      if (!shown) return null;
      const placed = placeBoard(stage, view, row, measure(true));
      buttons.classList.toggle('stage-column', placed.controls === 'beside');
      buttons.style.left = `${placed.controlsLeft}px`;
      buttons.style.top = `${placed.controlsTop}px`;
      return placed;
    };

    const fit = () => {
      const stage = { width: container.clientWidth, height: container.clientHeight };
      if (stage.width <= 0 || stage.height <= 0) return;
      const placed = place(stage);
      const scale = placed?.scale ?? Math.min(stage.width / view.width, stage.height / view.height);
      const size = { width: view.width * scale, height: view.height * scale };
      const ratio = window.devicePixelRatio || 1;
      for (const { style } of shown.scene ? [box] : [box, element]) {
        style.width = `${size.width}px`;
        style.height = `${size.height}px`;
      }
      for (const { style } of [box, element]) {
        style.left = placed ? `${placed.left}px` : '';
        style.top = placed ? `${placed.top}px` : '';
      }
      if (whole !== shown.scene) {
        whole = shown.scene;
        container.classList.toggle('stage-solid', whole); // shell.css spreads the canvas
        if (whole) element.style.width = element.style.height = '';
      }
      if (whole) {
        element.style.left = element.style.top = '';
        const screen = element.getBoundingClientRect();
        const game = box.getBoundingClientRect();
        const free = container.getBoundingClientRect();
        renderer.resize(screen.width, screen.height, ratio, { x: game.left - screen.left, y: game.top - screen.top, width: size.width });
        const height = placed?.controls === 'below' ? placed.controlsTop : free.height;
        renderer.setFree({
          x: (free.left - game.left) / scale, y: (free.top - game.top) / scale, width: free.width / scale, height: height / scale,
        });
      } else {
        renderer.resize(size.width, size.height, ratio);
      }
      draw();
    };
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    observer.observe(buttons); // they come and go with the round
    // A pixel ratio change (zoom, other screen) does not always resize the container.
    window.addEventListener('resize', fit);

    const updateMotion = () => {
      renderer.reducedMotion = motion.matches;
      draw();
    };
    motion.addEventListener('change', updateMotion);

    const input = attachInput({
      canvas: element,
      box,
      view,
      fingers: meta.fingers,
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
      measure?.dispose();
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
      <canvas ref={canvas} tabIndex={0} role="img" aria-label={`Plateau du jeu ${meta.title}`} aria-describedby={MESSAGE_ID} />
      <div class="board" ref={board}>{children}</div>
      <div class="stage-controls" ref={beside}>{controls}</div>
    </div>
  );
}
