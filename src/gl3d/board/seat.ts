/** What surrounds the board of a seated player, the same for every board game: the room, the arc, the line of help, the ground of a text. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import type { Orbit } from '../orbit';
import { project } from '../picking';
import { WOODS, shadeAt, tableLook } from '../places/table';
import type { MutableVec3, Renderer3D, SceneLook } from '../types';
import { type BoardCamera, type BoardSize, TABLE_TOP, drawArc } from './board';

export interface SeatColors {
  look: SceneLook;
  /** Raised by a piece that lands. */
  dust: Color;
  arc: Color;
  knob: Color;
}

/** The room is placed once, for the base view: it stays there when the player turns the board. */
export function seatColors(theme: Theme, camera: BoardCamera, size: BoardSize, width: number): SeatColors {
  const shade: MutableVec3 = [0, 0, 0];
  project(camera.base, ...shadeAt(camera.behind, TABLE_TOP), shade);
  return {
    look: tableLook(theme, Math.max(size.columns, size.rows) / 2, { shade: [shade[0], shade[1]], horizon: camera.horizon, width }),
    dust: mix(WOODS.boxwood, WOODS.table, 0.35),
    arc: mix(WOODS.brass, WOODS.table, 0.25),
    knob: mix(WOODS.brass, WOODS.boxwood, 0.45),
  };
}

/** Seconds, longer than any movement that the camera ends by itself: a finger or a key held down does not keep a round open. */
const LONGEST_MOVE = 2;

/**
 * True once a round can give its outcome. Nothing is updated any more after it: the camera, a change of view included, has to be at its
 * end before. `waited`: seconds since the round could have ended.
 */
export function isSettled(camera: Orbit, waited: number): boolean {
  if (!camera.still && waited < LONGEST_MOVE) return false;
  camera.endChange();
  return true;
}

/** Opacity of a ground under a text: what is behind does not change how it reads. */
const GROUND = 0.92;

/** A quiet ground of the page under a text or a button that is written over the room. `shown` is 0 over the 2D board. */
export function drawGround(r: Renderer, x: number, y: number, width: number, height: number, shown: number): void {
  if (shown <= 0) return;
  r.rect(x, y, width, height, withAlpha(r.theme.raised, GROUND * shown), { radius: 10 });
}

/** What is left of the arc after the first turn, and how fast it fades, per second. */
const ARC_LEFT = 0.35;
const ARC_FADE = 2;

export interface Arc {
  update(dt: number, reducedMotion: boolean): void;
  draw(r3: Renderer3D, colors: SeatColors): void;
}

/** The arc on the table. It fades once the player knows that the board turns. */
export function createArc(camera: BoardCamera, size: BoardSize): Arc {
  let left = 1;
  // Reused: a frame allocates nothing.
  const line: [number, number, number, number] = [0, 0, 0, 1];
  const knob: [number, number, number, number] = [0, 0, 0, 1];
  const fade = (out: [number, number, number, number], color: Color, table: Color) => {
    for (let i = 0; i < 3; i++) out[i] = table[i] + (color[i] - table[i]) * left;
    return out;
  };
  return {
    update(dt, reducedMotion) {
      if (camera.turned) left = reducedMotion ? ARC_LEFT : Math.max(ARC_LEFT, left - ARC_FADE * dt);
    },
    draw: (r3, colors) => drawArc(r3, camera, size, fade(line, colors.arc, WOODS.table), fade(knob, colors.knob, WOODS.table)),
  };
}

/** Seconds that the line of help stays when the player does not turn the board, the last ones to fade. */
export const HELP_TIME = 6;
const HELP_FADE = 0.4;

export interface Help {
  /** Counts the seconds during which the line was shown. */
  update(dt: number): void;
  /** `opacity` is that of what is drawn over the scene now. */
  draw(r: Renderer, opacity: number): void;
}

/** The line that says how to turn around the board. It leaves by itself. */
export function createHelp(text: string, y: number, size = 12): Help {
  let shown = 0;
  return {
    update(dt) {
      shown += dt;
    },
    draw(r, opacity) {
      if (shown >= HELP_TIME) return;
      const left = r.reducedMotion ? 1 : Math.min(1, (HELP_TIME - shown) / HELP_FADE);
      if (left < 1) r.opacity(opacity * left);
      drawHelp(r, text, y, size);
      if (left < 1) r.opacity(opacity);
    },
  };
}

/** One line on the table, for the first moments of a round. */
function drawHelp(r: Renderer, text: string, y: number, size: number): void {
  const width = Math.min(r.width, r.measureText(text, size) + 16);
  const half = size - 0.5;
  r.rect((r.width - width) / 2, y - half, width, 2 * half, withAlpha(r.theme.raised, GROUND), { radius: half });
  r.text(text, r.width / 2, y, size, r.theme.text);
}
