/** What surrounds the board of a seated player, the same for every board game: the wood of the table, the arc, the line of help. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import type { Renderer3D, SceneLook } from '../types';
import { BOARD_LIGHT, type BoardCamera, type BoardSize, type TableColors, drawArc } from './board';

export interface SeatColors {
  look: SceneLook;
  table: TableColors;
  /** Raised by a piece that lands. */
  dust: Color;
  arc: Color;
  knob: Color;
}

/** `light` and `dark` are the two tones of the pieces. */
export function seatColors(theme: Theme, light: Color, dark: Color): SeatColors {
  const wood = mix(theme.raised, theme.pieces[1], theme.dark ? 0.3 : 0.4);
  return {
    look: { background: theme.background, light: BOARD_LIGHT, ambient: 0.42, shadow: [dark[0], dark[1], dark[2], 0.42] },
    table: { top: wood, plank: mix(wood, theme.raised, theme.dark ? 0.12 : 0.16), side: mix(wood, dark, 0.35) },
    dust: mix(light, wood, 0.35),
    arc: mix(theme.warning, dark, 0.2),
    knob: mix(theme.warning, light, 0.45),
  };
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
    draw: (r3, colors) => drawArc(r3, camera, size, fade(line, colors.arc, colors.table.top), fade(knob, colors.knob, colors.table.top)),
  };
}

/** One line on the table, for the first moments of a round. */
export function drawHelp(r: Renderer, text: string, y: number): void {
  const width = Math.min(r.width, r.measureText(text, 12) + 16);
  r.rect((r.width - width) / 2, y - 10, width, 20, withAlpha(r.theme.raised, 0.85), { radius: 10 });
  r.text(text, r.width / 2, y, 12, r.theme.text);
}
