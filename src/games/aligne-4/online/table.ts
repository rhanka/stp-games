/** The grid under the hand of a player: the column aimed at, the disc that falls, both views. Whoever holds it keeps the board, the turn and the end. */
import type { GameContext, GameInstance, GameView, InputEvent, Renderer } from '../../../core/contract';
import { isSettled } from '../../../gl3d/board/seat';
import { soundsOf } from '../../../gl3d/board/sounds';
import type { Renderer3D } from '../../../gl3d/types';
import { bounceAt, GRAVITY, landingSpeed } from '../fall';
import { COLUMNS, type Player } from '../rules';
import { CELL, centreY, columnAt, drawFlat, type Scene, TOP } from '../view';
import { createView3D } from '../view3d';

/** Seconds between the last move and the end of the round. */
export const CELEBRATION = 0.9;
/** Middle of the disc that waits, in logical units. */
const WAITING = TOP / 2;
const NONE: readonly number[] = [];

interface TableInit {
  ctx: Pick<GameContext, 'options' | 'sound'>;
  /** Writes the board, whose turn it is and the line that won, shown once its disc has landed. A disc that falls is already on the board. */
  show(scene: Pick<Scene, 'board' | 'player' | 'winners'>): void;
  /** Nothing falls: may the player drop a disc? */
  canPlay(): boolean;
  play(column: number): void;
  /** The player who can play aims at another column. */
  moved(): void;
}

export interface Table extends Required<Pick<GameInstance, 'input' | 'render' | 'render3d' | 'view'>> {
  readonly falling: boolean;
  canPlay(): boolean;
  /** This disc is on the board, and falls to its cell. */
  drop(cell: number, player: Player): void;
  /** Moves the disc that falls. True when it has just landed. */
  fall(dt: number): boolean;
  /** Another board takes the place of this one. */
  clear(): void;
  /** The turn has changed. `other`: another player holds the same screen, and a finger that was down before can do nothing for them. */
  turned(other: boolean): void;
  /** The view: once at each step, after all the rest. */
  update(dt: number): void;
  isSettled(late: number): boolean;
}

export function createTable({ ctx, show, canPlay: mayPlay, play, moved }: TableInit): Table {
  let column = 3;
  let falling: { cell: number; player: Player; y: number; speed: number; heard: boolean } | null = null;
  /**
   * What the finger that is down can still do. For two, one that was there before the turn has changed is `late`: nothing until it is down again.
   * Against another one elsewhere it is the same player: when it slides it aims, and it plays nothing until it is down again.
   */
  let finger: 'none' | 'plays' | 'aims' | 'late' = 'none';
  /** The last disc that landed: it bounces for a moment, and nothing waits for it. */
  let landed: { cell: number; time: number; speed: number } | null = null;
  let reducedMotion = false;

  const canPlay = () => !falling && mayPlay();
  const select = (target: number) => {
    if (target === column) return;
    column = target;
    if (canPlay()) moved();
  };
  /** An arrow goes to the next column on that side of the screen. */
  const move = (across: 1 | -1) => select(Math.min(COLUMNS - 1, Math.max(0, column + solid.step(across))));

  const hear = ctx.sound && soundsOf(ctx.sound, COLUMNS, () => 0);
  /** Heard once, when the disc is in its cell. Without movements, it is seen there at once. */
  const hearDisc = (disc: NonNullable<typeof falling>) => {
    if (!disc.heard) hear?.([{ type: 'placed', piece: disc.player, at: disc.cell }]);
    disc.heard = true;
  };

  /** What the views read. The same object each time: a frame makes none. */
  const shown: Scene = { board: [], falling, landed: null, aimed: null, player: 1, winners: [], fresh: true };
  const bouncing = { cell: 0, height: 0 };
  const scene = (): Scene => {
    if (landed) {
      bouncing.cell = landed.cell;
      bouncing.height = bounceAt(landed.time, landed.speed);
    }
    show(shown);
    if (falling) shown.winners = NONE;
    shown.falling = falling;
    shown.landed = landed && bouncing;
    shown.aimed = canPlay() ? column : null;
    shown.fresh = !shown.board.some((cell) => cell !== 0);
    return shown;
  };
  const solid = createView3D(scene);
  if (ctx.options.vue === '2d') solid.camera.show('2d', true);
  const { camera } = solid;
  const in3D = () => camera.shown.peek() !== '2d';

  const input = (event: InputEvent) => {
    if (solid.input(event)) {
      finger = 'none';
      return;
    }
    if (event.type === 'action' && event.phase === 'down') {
      if (event.action === 'left') move(-1);
      else if (event.action === 'right') move(1);
      else if ((event.action === 'primary' || event.action === 'down') && canPlay()) play(column);
    } else if (event.type === 'pointer') {
      const { phase } = event;
      if (phase === 'down') finger = canPlay() ? 'plays' : 'aims';
      const held = finger;
      if (phase === 'up' || phase === 'cancel') finger = 'none';
      if (phase === 'cancel' || held === 'late' || (phase === 'up' && held === 'aims')) return;
      const target = in3D() ? solid.columnAt(event.x, event.y) : columnAt(event.x, event.y);
      if (target !== null) select(target);
      // The finger can slide to another column; leaving the board cancels the move.
      if (phase === 'up' && held === 'plays' && target !== null && canPlay()) play(target);
    }
  };

  const view: GameView = {
    shown: camera.shown,
    moved: camera.moved,
    // A change of view or two fingers never play a move.
    turn(event) {
      if (event.phase === 'down') finger = 'none';
      camera.turn(event);
    },
    show(next) {
      finger = 'none';
      camera.show(next, true);
    },
  };

  return {
    get falling() { return falling !== null; },
    canPlay,
    drop(cell, player) {
      falling = { cell, player, y: WAITING, speed: 0, heard: false };
      if (reducedMotion) hearDisc(falling);
    },
    fall(dt) {
      if (landed) landed.time += dt;
      if (!falling) return false;
      falling.speed += GRAVITY * CELL * dt;
      falling.y += falling.speed * dt;
      const { cell } = falling;
      const floor = centreY(Math.floor(cell / COLUMNS));
      if (falling.y < floor) return false;
      hearDisc(falling);
      falling = null;
      landed = { cell, time: 0, speed: landingSpeed((floor - WAITING) / CELL) };
      return true;
    },
    clear() {
      falling = null;
      landed = null;
    },
    turned(other) {
      if (finger !== 'none') finger = other ? 'late' : 'aims';
    },
    update: (dt) => solid.update(dt, reducedMotion),
    isSettled: (late) => isSettled(camera, late),
    input,
    /** While the view changes, the 2D grid appears over the scene. */
    render(r: Renderer) {
      ({ reducedMotion } = r);
      const { ink } = camera;
      solid.drawOver(r);
      if (ink === 0) return;
      if (ink < 1) r.opacity(ink);
      drawFlat(r, scene());
      if (ink < 1) r.opacity(1);
    },
    render3d(r3: Renderer3D) {
      ({ reducedMotion } = r3);
      solid.draw(r3);
    },
    view,
  };
}
