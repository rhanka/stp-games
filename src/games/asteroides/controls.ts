/** From fingers and keys to the helm of the rules. Two ways to steer with one finger: point at a place, or hold and slide. */
import type { InputEvent } from '../../core/contract';
import { aimAt, clamp, createHelm, type Game, type Helm, launch, type Point, useLine } from './rules';

export type Way = 'doigt' | 'barre';

/** Logical units of slide for the fastest turn, and those that do not count. */
const FULL_SLIDE = 46;
const DEAD_SLIDE = 5;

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
  let touch: { from: Point; at: Point } | null = null;
  let pressed = false;
  /** This finger chooses the way of the launch: it steers only once lifted and put down again. */
  let aiming = false;

  const readKeys = () => {
    helm.goal = null;
    helm.held = false;
    helm.hammer = 'hand';
    helm.turn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    helm.thrust = keys.up;
    helm.fire = keys.primary;
  };

  const release = () => {
    helm.held = false;
    if (way === 'barre') {
      helm.turn = 0;
      helm.thrust = false;
    }
  };

  const point = (x: number, y: number) => {
    if (!touch) return;
    touch.at = { x, y };
    const place = locate(x, y);
    if (game.phase === 'ready') {
      if (aiming) aimAt(game, place.x, place.y);
      return;
    }
    if (aiming) return;
    helm.hammer = way === 'doigt' ? 'around' : 'ahead';
    helm.fire = false;
    helm.held = true;
    if (way === 'doigt') {
      helm.goal = place;
      helm.turn = 0;
      helm.thrust = false;
    } else {
      helm.goal = null;
      helm.turn = steerBar(x - touch.from.x);
      helm.thrust = true;
    }
  };

  return {
    helm,
    get touch() {
      return touch;
    },
    get pressed() {
      return pressed;
    },
    input(event) {
      if (event.type === 'swipe') return;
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
        return;
      }
      const { phase, x, y } = event;
      if (phase === 'down') {
        if (onButton(x, y)) {
          pressed = true;
          useLine(game);
          return;
        }
        touch = { from: { x, y }, at: { x, y } };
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

/** Rounded so that two views that show the same place give the same round. */
export const roundPlace = (x: number, y: number): Point => ({ x: Math.round(clamp(x, -3, 13) * 64) / 64, y: Math.round(clamp(y, -3, 19) * 64) / 64 });
