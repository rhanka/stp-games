/** From fingers and keys to the helm of the rules. Two ways to steer with one finger: point at a place, or hold and slide. */
import type { InputEvent } from '../../core/contract';
import { aimAt, createHelm, type Game, type Helm, launch, type Point, useLine } from './rules';

export type Way = 'doigt' | 'barre';

/** Logical units of slide for the fastest turn, and those that do not count. */
const FULL_SLIDE = 46;
const DEAD_SLIDE = 5;
/** Logical units that a finger at rest can shake. */
const SHAKE = 14;

/** Turn asked by a slide of the finger, from -1 to 1. */
export function steerBar(slide: number): number {
  const far = Math.abs(slide) - DEAD_SLIDE;
  return far <= 0 ? 0 : Math.sign(slide) * Math.min(1, far / (FULL_SLIDE - DEAD_SLIDE));
}

export interface ControlsInit {
  game: Game;
  way: Way;
  /** Place of the field under a point of the view, also a little outside the edges. */
  locate(x: number, y: number): Point;
  /** True on the button of the line. */
  onButton(x: number, y: number): boolean;
}

export interface Controls {
  readonly helm: Helm;
  /** Where the finger steers from, in logical units, for the bar. */
  readonly touch: { from: Point; at: Point } | null;
  /** The button of the line is held. */
  readonly pressed: boolean;
  input(event: InputEvent): void;
}

export function createControls({ game, way, locate, onButton }: ControlsInit): Controls {
  const helm = createHelm();
  helm.hammer = way === 'doigt' ? 'around' : 'ahead';
  const keys = { left: false, right: false, up: false, primary: false };
  let touch: { from: Point; at: Point; sector: number } | null = null;
  let pressed = false;
  /** This finger chooses the way of the launch: it steers only once lifted and put down again. */
  let aiming = false;
  /** The last goal given by the finger, and where the finger was: the rules move a goal through an edge, with the tug. */
  const given = { goalX: 0, goalY: 0, x: 0, y: 0 };

  const readKeys = () => {
    helm.goal = null;
    helm.held = false;
    helm.hammer = 'hand';
    helm.turn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    helm.thrust = keys.up;
    helm.fire = keys.primary;
  };
  const anyKey = () => keys.left || keys.right || keys.up || keys.primary;

  /** The tug has gone through an edge with its goal, and the finger has stayed where it was: it does not ask for one more turn. */
  const followed = (x: number, y: number) => helm.held && helm.goal !== null
    && Math.abs(helm.goal.x - given.goalX) + Math.abs(helm.goal.y - given.goalY) > 1 && Math.hypot(x - given.x, y - given.y) < SHAKE;

  const release = () => {
    helm.held = false;
    // A key that is still down has the helm again.
    if (anyKey()) readKeys();
    else if (way === 'barre') {
      helm.turn = 0;
      helm.thrust = false;
      // Left alone, the tug only strikes what comes in front.
      helm.hammer = 'ahead';
    }
  };

  /** Another sector has opened: a finger that was down before it does nothing more until it is down again. */
  const follow = () => {
    if (!touch || touch.sector === game.index) return;
    touch = null;
    aiming = false;
    helm.goal = null;
    release();
  };

  const point = (x: number, y: number) => {
    if (!touch) return;
    touch.at = { x, y };
    const place = locate(x, y);
    if (game.phase === 'ready') {
      if (aiming) aimAt(game, place.x, place.y);
      return;
    }
    if (aiming || followed(x, y)) return;
    helm.hammer = 'around';
    helm.fire = false;
    helm.held = true;
    if (way === 'doigt') {
      helm.goal = place;
      given.goalX = place.x;
      given.goalY = place.y;
      given.x = x;
      given.y = y;
      helm.turn = 0;
      helm.thrust = false;
    } else {
      helm.goal = null;
      helm.turn = steerBar(x - touch.from.x);
      helm.thrust = true;
    }
  };

  return {
    get helm() {
      follow();
      return helm;
    },
    get touch() {
      follow();
      return touch;
    },
    get pressed() {
      return pressed;
    },
    input(event) {
      if (event.type === 'swipe') return;
      follow();
      if (event.type === 'action') {
        const down = event.phase === 'down';
        const { action } = event;
        if (action === 'secondary' || action === 'down') {
          if (down) useLine(game);
          return;
        }
        if (action in keys) keys[action] = down;
        if (down && game.phase === 'ready' && (action === 'primary' || action === 'up')) {
          launch(game);
          // The same press does not strike or push yet.
          keys[action] = false;
        }
        if (down || helm.hammer === 'hand') readKeys();
        // The last key has left, and the finger is still there.
        if (!down && touch && !anyKey()) point(touch.at.x, touch.at.y);
        return;
      }
      const { phase, x, y } = event;
      if (phase === 'down') {
        if (onButton(x, y)) {
          pressed = true;
          useLine(game);
          return;
        }
        touch = { from: { x, y }, at: { x, y }, sector: game.index };
        aiming = game.phase === 'ready';
        point(x, y);
      } else if (phase === 'move') {
        point(x, y);
      } else {
        pressed = false;
        if (!touch) return;
        if (phase === 'up') point(x, y);
        const launched = aiming && phase === 'up' && game.phase === 'ready';
        touch = null;
        if (launched) {
          helm.goal = null;
          helm.hammer = way === 'doigt' ? 'around' : 'ahead';
          launch(game);
        }
        aiming = false;
        release();
      }
    },
  };
}
