import { effect, untracked } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { type GameMeta, type GamepadChannel, type GameShape, showsScene } from '../core/contract';
import { followSession } from '../core/frames';
import { attachInput } from '../core/input';
import type { Session } from '../core/session';
import { GLRenderer, type GLRendererInit } from '../gl/renderer';
import { readTheme } from '../gl/theme';
import { dressed, lightOf } from './ageLook';
import { dark } from './colorMode';
import { imageOf } from './image';
import { exhibit } from './loadRest';
import type { FlatCanvas } from './FlatCanvas';
import { MESSAGE_ID } from './components';
import { HeldView } from './loading/HeldView';
import { NO_VIEW, openView, type OpenedView } from './openView';
import {
  flatRatio, type Placed, type Size, LARGE, type Large, paperBeside, placeGame, TOAST, WIDE,
} from './placeBoard';

interface GameCanvasProps {
  meta: GameMeta;
  session: Session;
  /** Drawn over the box of the game. */
  children?: ComponentChildren;
  /** Buttons beside the box, in the room that it leaves on the stage. Null or nothing: the box is in the middle of the stage. */
  controls?: ComponentChildren;
  /** The game has a panel of its own: the picture fills the stage. */
  filled?: boolean;
  /** What is said over the scene, against the box. */
  message?: ComponentChildren;
  /** Opt-in local controller channel, only for a game declaring `GameModule.gamepads`. */
  gamepads?: GamepadChannel;
  /** The player has touched the board. */
  onTouch?(): void;
}

/** The round that each session has shown last, with the quality it had when its view was closed: the help opens in the middle of a round. */
const lastRounds = new WeakMap<Session, { round: number; level?: GLRendererInit['level'] }>();

/**
 * Connects the canvas, the input and the frame loop to a session. The text of the `Message` describes it. The box of the game is as
 * large as the stage allows, and the buttons take the room that it leaves. A scene is drawn on the whole screen, behind the bar and the
 * message. A flat board is a card on the painted table of the page: the canvas has the size of the box, or shows only that part.
 * A game of two fingers has the whole screen in 2D too: a thumb plays from the very edge of it. So has a game with a panel, which finds the place
 * of the box in `--box-left`, `--box-top` and `--box-width`. So has a game with `meta.around`, which draws its place beyond its box. So has a game with `meta.wide` on a screen held flat: its box is then the stage, whose shape it is told. So has a game with `meta.upright` on a screen held upright: its box is then the usable stage under the message, whose shape it is told, with the buttons of a view
 * in one row at the foot: their height is taken off the box, and `over.right` is 0.
 */
export function GameCanvas({ meta, session, children, controls, filled = false, message, gamepads, onTouch }: GameCanvasProps) {
  const stage = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const beside = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const says = message !== undefined;

  useEffect(() => {
    const element = canvas.current!;
    const container = stage.current!;
    const box = board.current!;
    const buttons = beside.current!;
    const said = band.current!;
    const storeScene = document.documentElement.dataset.storeScene !== undefined;
    /** The logical size of the box: that of the game, or the shape of a wide stage. */
    const view = { ...meta.view };
    const image = imageOf(meta.id);
    const hands = meta.fingers === 2;
    const spread = hands || filled || meta.around === true;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const flatScreen = window.matchMedia(WIDE);
    const isWide = () => meta.wide !== undefined && flatScreen.matches;
    // The upright stage is decided once, in `place` below, with the real row of the view buttons: near the least
    // height that row alone can take the stage under it, and the game then keeps `meta.view`. `isUpright` reuses
    // that decision everywhere (the stage, the shape told, the canvas) instead of deciding again without the row.
    let uprightNow = false;
    const isUpright = () => uprightNow;
    let shape: GameShape | null = null; // as the game was last told
    let whole: boolean | null = null; // the canvas covers the screen
    let cut = ''; // what hides all of it but the box
    let flat = false; // a scene that waits behind a 2D view
    const game = () => {
      const state = session.state.peek();
      return 'game' in state ? state.game : undefined;
    };
    /** A flat view costs no scene, even when the player can go to 3D at any time. */
    const inScene = () => {
      const current = game();
      return shown.scene && current !== undefined && showsScene(current);
    };
    /** The size that the canvas takes with its next picture: a canvas that changes its size is empty until then. */
    let sized: (() => void) | null = null;
    let asked = 0; // the browser frame that will show the picture, if one is asked for
    const frame = () => {
      if (whole === null) return; // the place of the canvas is not known: `fit` asks for the first picture
      // The scene is gone after a lost context: the canvas goes back to its box.
      if (whole && !covers()) fit();
      cancelAnimationFrame(asked);
      asked = 0;
      sized?.();
      sized = null;
      if ('game' in session.state.peek() && lastRounds.get(session)?.round !== session.round()) {
        lastRounds.set(session, { round: session.round() });
        shown.renderer.newRound();
      }
      const scene = inScene() ? session.render3d : undefined;
      // Store banners use the 3D scene without the round's canvas controls and readouts.
      shown.renderer.frame(scene && storeScene ? () => {} : session.render, scene);
    };
    const playing = () => session.state.peek().phase === 'playing';
    /** One picture, in the next browser frame, of all that has changed until then. While the round is played, it is that of its loop. */
    const ask = () => {
      asked ||= requestAnimationFrame(() => {
        asked = 0;
        if (playing()) ask(); // still there if the round stops before the loop has drawn
        else untracked(frame);
      });
    };
    // Untracked: drawing inside an effect must not subscribe it to the signals of the game.
    const draw = () => (playing() ? untracked(frame) : ask());

    let shown: OpenedView<GLRenderer | FlatCanvas>;
    const covers = () => shown.scene || spread || isWide() || isUpright();
    try {
      shown = openView(session, (scene, events) => {
        const renderer = scene ? session.scene : undefined;
        if (scene && !renderer) throw new Error(`3D renderer: ${meta.id}`);
        const init: GLRendererInit = {
          view: meta.view,
          theme: dressed(readTheme(dark.peek())),
          reducedMotion: motion.matches,
          scene: renderer,
          level: lastRounds.get(session)?.level,
          image: image.choice.peek(),
          options: session.options(),
          name: meta.id,
          ...events,
        };
        try {
          return new GLRenderer(element, init);
        } catch (error) {
          const flat = meta.showcase && exhibit.peek();
          if (scene || !flat) throw error;
          return new flat.FlatCanvas(element, init);
        }
      }, ask);
    } catch (error) {
      console.error(error);
      // The texts and the controls of a panel are enough to play.
      if (filled) return followSession(session, () => {});
      session.block(NO_VIEW);
      return () => session.block(null);
    }
    const { renderer } = shown;

    /** The game and the renderer learn a new shape before the next picture. */
    const tell = (next: GameShape) => {
      if (shape && shape.wide === next.wide && shape.upright === next.upright && shape.pixels === next.pixels && shape.width === next.width && shape.height === next.height && shape.over.left === next.over.left && shape.over.right === next.over.right) return;
      shape = next;
      view.width = next.width;
      view.height = next.height;
      renderer.setView(view);
      session.fit(next);
    };

    /** The bar of a lesson stays over the stage, with its sentence. */
    const largeAs = (): Large | null => {
      if (!hands || container.closest('.play-lesson')) return null;
      return (['wide', 'tall'] as const).find((name) => window.matchMedia(LARGE[name]).matches) ?? null;
    };

    /** Where all is on the stage. The buttons go where the box leaves room, if there are any. */
    const place = (stage: Size): Placed => {
      const measure = (inColumn: boolean): Size => {
        buttons.classList.toggle('stage-column', inColumn);
        return { width: buttons.offsetWidth, height: buttons.offsetHeight };
      };
      const row = measure(false);
      const shown = row.width > 0 && row.height > 0;
      const lesson = container.closest('.play-lesson') !== null;
      // The one placement of the page (`placeGame`): a wide box held flat, else the usable upright stage with the
      // buttons of a view in one row at its foot, their height off the box, else panel, hands or board.
      const placed = placeGame(stage, {
        // `view` is told by `tell` below after the placement: a game that falls back to `meta.view` here is
        // placed with that box, as before, not with the shape of the last fit.
        view: meta.wide || meta.upright ? meta.view : view, wide: meta.wide, upright: meta.upright, hands, filled,
        flat: flatScreen.matches, lesson, large: largeAs(), edge: (window.innerWidth - stage.width) / 2,
      }, shown ? row : null, shown ? measure(true) : null, says);
      uprightNow = placed.shape?.upright === true;
      if (meta.wide || meta.upright) tell(placed.shape ?? { ...meta.view, wide: false, over: { left: 0, right: 0 } });
      const { controls, message } = placed;
      container.classList.toggle('stage-under', controls?.at === 'below');
      buttons.classList.toggle('stage-column', controls !== null && controls.at !== 'below');
      if (controls) {
        buttons.style.left = `${controls.left}px`;
        buttons.style.top = `${controls.top}px`;
      }
      said.style.top = `${message.top}px`;
      said.style.height = `${message.height}px`;
      said.style.left = message.left === undefined ? '' : `${message.left}px`;
      said.style.width = message.width === undefined ? '' : `${message.width}px`;
      const beside = paperBeside(placed);
      said.classList.toggle('stage-beside', beside !== null);
      said.style.setProperty('--g-beside', beside === null ? '' : `${beside}px`);
      said.classList.toggle('stage-low', message.height < TOAST);
      said.classList.toggle('stage-slim', placed.shape?.wide === true && meta.wide!.paper !== undefined);
      said.classList.toggle('stage-aside', !hands && placed.shape?.wide !== true && message.width !== undefined);
      return placed;
    };

    /** A board seen in 2D is a card on the table, also when its canvas covers the screen. */
    const lay = () => {
      const open = spread || isWide() || isUpright();
      container.classList.toggle('stage-flat', !open && (whole === false || flat));
      element.style.clipPath = whole && cut && !open ? (flat ? cut : 'inset(0)') : '';
    };

    const fit = () => {
      container.classList.toggle('stage-wide', isWide()); // round.css then puts the bar over the stage, which grows
      container.classList.toggle('stage-brief', isWide() && meta.wide!.lesson !== undefined); // the same for the sentence of a lesson
      const stage = { width: container.clientWidth, height: container.clientHeight };
      if (stage.width <= 0 || stage.height <= 0) return;
      const placed = place(stage);
      // The upright decision of `place`, with the real row: the stage, `data-shape` and the canvas all reuse it.
      container.classList.toggle('stage-upright', isUpright() && !isWide());
      container.setAttribute('data-shape', isWide() ? 'wide' : isUpright() ? 'upright' : '');
      const { scale } = placed;
      const size = { width: view.width * scale, height: view.height * scale };
      const ratio = window.devicePixelRatio || 1;
      for (const { style } of covers() ? [box] : [box, element]) {
        style.width = `${size.width}px`;
        style.height = `${size.height}px`;
      }
      for (const { style } of [box, element]) {
        style.left = `${placed.left}px`;
        style.top = `${placed.top}px`;
      }
      if (filled) {
        const { style } = container.parentElement!;
        style.setProperty('--box-left', `${placed.left}px`);
        style.setProperty('--box-top', `${placed.top}px`);
        style.setProperty('--box-width', `${size.width}px`);
      }
      if (whole !== covers()) {
        whole = covers();
        container.classList.toggle('stage-solid', whole); // shell.css spreads the canvas
        if (whole) element.style.width = element.style.height = '';
      }
      if (whole) {
        element.style.left = element.style.top = '';
        const screen = element.getBoundingClientRect();
        const game = box.getBoundingClientRect();
        const free = container.getBoundingClientRect();
        const dots = (isWide() || isUpright()) && !shown.scene ? flatRatio(screen, ratio) : ratio;
        const [x, y] = [game.left - screen.left, game.top - screen.top];
        cut = `inset(${y}px ${screen.width - x - size.width}px ${screen.height - y - size.height}px ${x}px round 0.5rem)`;
        const height = placed.controls?.at === 'below' ? placed.controls.top : free.height;
        const large = largeAs();
        const above = large === 'wide' ? free.top - screen.top : 0;
        const room = {
          x: ((hands ? screen.left : free.left) - game.left) / scale, y: (free.top - above - game.top) / scale,
          width: (hands ? screen.width : free.width) / scale, height: (height + above) / scale,
          ...(large && { clear: true }),
        };
        sized = () => {
          renderer.resize(screen.width, screen.height, dots, { x, y, width: size.width });
          renderer.setFree(room);
        };
      } else {
        sized = () => renderer.resize(size.width, size.height, ratio);
      }
      lay();
      ask();
    };
    container.classList.toggle('stage-hands', hands);
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    observer.observe(buttons); // they come and go with the round
    // A pixel ratio change (zoom, other screen) does not always resize the container.
    window.addEventListener('resize', fit);

    const updateMotion = () => {
      renderer.reducedMotion = motion.matches;
      ask();
    };
    motion.addEventListener('change', updateMotion);

    const input = attachInput({
      canvas: element,
      box,
      view,
      fingers: meta.fingers,
      isActive: playing,
      send: session.input,
      view3d: { isActive: () => shown.scene && game()?.view !== undefined, send: session.turn },
    });
    const stopInterrupt = session.onInterrupt(() => {
      input.release();
      gamepads?.release();
    });

    const stopTheme = effect(() => {
      lightOf();
      renderer.theme = dressed(readTheme(dark.value));
      ask();
    });

    let first = true;
    const stopImage = effect(() => {
      const chosen = image.choice.value;
      if (!first) {
        renderer.setImage(chosen);
        ask();
      }
      first = false;
    });

    const stopFlat = effect(() => {
      const state = session.state.value;
      flat = 'game' in state && state.game.view?.shown.value === '2d';
      untracked(lay);
    });

    // Frames run only while playing; otherwise the last one stays on screen.
    const stopFrames = followSession(session, draw, () => shown.renderer.ready(), gamepads?.poll);
    const stopFocus = effect(() => {
      if (session.state.value.phase !== 'playing') return;
      // On the next frame, once the pause panel is gone and the canvas can take the focus.
      requestAnimationFrame(() => element.focus({ preventScroll: true }));
    });

    return () => {
      cancelAnimationFrame(asked);
      input.dispose();
      gamepads?.release();
      stopInterrupt();
      stopFocus();
      stopFrames();
      stopTheme();
      stopImage();
      stopFlat();
      observer.disconnect();
      window.removeEventListener('resize', fit);
      motion.removeEventListener('change', updateMotion);
      const last = lastRounds.get(session);
      if (last) last.level = renderer.level;
      renderer.dispose();
      session.block(null);
    };
  }, [meta, session, says, filled, gamepads]);

  return (
    <div class="stage" ref={stage}>
      <canvas ref={canvas} tabIndex={0} role="img" aria-label={`Plateau du jeu ${meta.title}`} aria-describedby={MESSAGE_ID} onPointerDown={onTouch} />
      <div class="board" ref={board}>
        {children}
        <HeldView session={session} onFreed={() => canvas.current?.focus({ preventScroll: true })} />
      </div>
      <div class="stage-message" ref={band}>{message}</div>
      <div class="stage-controls" ref={beside}>{controls}</div>
    </div>
  );
}
