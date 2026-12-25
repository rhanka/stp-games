/**
 * The grid standing on the wooden table. It reads the same `Scene` as the 2D view: a disc falls in the slit of its column, slides in the
 * thickness of the frame and bounces a little. In the base view, each column is where the 2D view has it.
 */
import type { InputEvent } from '../../core/contract';
import { mix } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { type BoardCamera, columnX, createSeatedCamera, drawRing, drawTable, MARK_GLOW } from '../../gl3d/board/board';
import { seenStep } from '../../gl3d/board/keys';
import { type SeatColors, createArc, createHelp, seatColors } from '../../gl3d/board/seat';
import type { Orbit } from '../../gl3d/orbit';
import { project } from '../../gl3d/picking';
import { SIGNAL, WOODS } from '../../gl3d/places/table';
import type { Material } from '../../gl3d/materials';
import type { Stuff } from '../../gl3d/stuffs';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { DEPTH, DISCS, type DiscColors, HEAD, RADIUS, SIDE, drawDisc3D, drawGrid } from './pieces3d';
import { COLUMNS, ROWS, type Player } from './rules';
import { texts } from './texts';
import { CELL, FOOT, type Scene, VIEW } from './view';

const SIZE = { columns: COLUMNS, rows: 1 };
/** Low, to see the grid from the front: as low as the player can go, and a little more. The grid leans back towards the eye. */
const PITCH = (30 * Math.PI) / 180;
const LEAN = (10 * Math.PI) / 180;
const CONVERGE = 0.955;
/** The room is far behind the grid: the lamp shows above it. */
const BEHIND = 11;
/** The arc and the help are under the grid. */
const FIT = { x: 0, y: 2, width: VIEW.width, height: FOOT - 2 };
const HELP_Y = VIEW.height - 11.5;
/** From the window in front, on the left: the faces of the grid are in the light, and its shadow is behind it. */
const LIGHT = [-0.5, 0.72, 0.62] as const;
const STAGE = { min: [-5, -0.5, -8], max: [6, 7.4, 3] } as const;
/** Middle of the waiting disc, as in 2D. */
const heightOf = (y: number) => (FOOT - y) / CELL;
const WAITING = heightOf(28);
/** How fast the waiting disc goes to another column, per second. */
const SLIDE = 26;
/** A finger means a column up to here from its middle, in logical units, over the waiting disc and on the foot. */
const REACH = 30;
const OVER = 14;
const UNDER = 16;

/** Of the frame in blue lacquer, and of its hollows. */
export const FRAME: Color = [0.12, 0.34, 0.58, 1];
/** Of an upright, in the last bit of the width. */
const POST = 0.19;
export const SLIT: Color = [0.03, 0.07, 0.13, 1];

/** Another table: a file of `parts/`. The rules, the marks and the shape of the discs are those of the game. */
export interface Skin {
  readonly discs: Readonly<Record<Player, DiscColors>>;
  /** Of the discs. */
  readonly material: Material;
  readonly grid: Stuff;
  /** What is seen in an empty hole: `null` when it is open, and the table is seen through it. */
  readonly hollow: Color | null;
  /** On the table, `back` behind the middle of the grid. `disc` draws one, standing, its middle on the origin. */
  things(r3: Renderer3D, back: number, disc: (player: Player) => void): void;
  lookOf(look: SceneLook): SceneLook;
}

interface Colors extends SeatColors {
  look: SceneLook;
  faded: Readonly<Record<Player, DiscColors>>;
}

const fade = ({ body, mark, line }: DiscColors): DiscColors => ({ body: mix(body, SLIT, 0.5), mark: mix(mark, SLIT, 0.5), line: line && mix(line, SLIT, 0.5) });

function createColors(theme: Theme, camera: BoardCamera, skin?: Skin): Colors {
  const seat = seatColors(theme, camera, SIZE, VIEW.width);
  const discs = skin?.discs ?? DISCS;
  return { ...seat, look: { ...skin?.lookOf(seat.look) ?? seat.look, light: LIGHT, stage: STAGE }, faded: { 1: fade(discs[1]), 2: fade(discs[2]) } };
}

export interface View3D {
  /** What the player turns. The shell and the game read which view is shown from it. */
  readonly camera: Orbit;
  /** Column meant by a touch, as the grid is shown now, or null. */
  columnAt(x: number, y: number): number | null;
  /** The step between columns for an arrow, 1 to the right of the screen, as the grid is shown now. */
  step(across: 1 | -1): number;
  /** Where the middle of a cell is seen now; row -1 is the waiting disc. */
  centre(column: number, row: number): { x: number; y: number };
  /** True when the event turned the view: the game ignores it. */
  input(event: InputEvent): boolean;
  update(dt: number, reducedMotion: boolean): void;
  draw(r3: Renderer3D): void;
  /** The help, over the scene. */
  drawOver(r: Renderer): void;
}

export function createView3D(sceneNow: () => Scene, skin?: Skin): View3D {
  const discs = skin?.discs ?? DISCS;
  const things = skin && ((r3: Renderer3D, back: number) => skin.things(r3, back, (player) => drawDisc3D(r3, player, discs[player], skin.material)));
  const camera = createSeatedCamera(VIEW, SIZE, {
    fit: FIT,
    pitch: PITCH,
    converge: CONVERGE,
    tallest: WAITING + RADIUS,
    behind: BEHIND,
    flat: { scale: CELL, x: VIEW.width / 2, y: FOOT, pitch: 0 },
    arrives: true,
  });
  const arc = createArc(camera, SIZE);
  const help = createHelp(texts.help, HELP_Y);
  const foot: MutableVec3 = [0, 0, 0];
  const head: MutableVec3 = [0, 0, 0];
  let theme: Theme | null = null;
  let colors: Colors;
  /** Where the disc in hand is seen, in columns. */
  let slide = sceneNow().aimed ?? (COLUMNS - 1) / 2;
  let held = false;

  const useTheme = (next: Theme) => {
    if (next === theme) return;
    theme = next;
    colors = createColors(next, camera, skin);
  };
  /** Where a place of the grid is seen: it stands up again as the scene becomes flat. */
  const see = (column: number, height: number, out: MutableVec3) => {
    const lean = LEAN * camera.depth;
    project(camera, columnX(SIZE, column), height * Math.cos(lean), -height * Math.sin(lean), out);
  };
  const columnAt = (x: number, y: number): number | null => {
    let found: number | null = null;
    let least = REACH;
    for (let column = 0; column < COLUMNS; column++) {
      see(column, 0, foot);
      see(column, WAITING + RADIUS, head);
      if (y < head[1] - OVER || y > foot[1] + UNDER) continue;
      const share = (y - foot[1]) / (head[1] - foot[1]);
      const away = Math.abs(foot[0] + (head[0] - foot[0]) * share - x);
      if (away >= least) continue;
      least = away;
      found = column;
    }
    return found;
  };
  const isTable = (x: number, y: number) => columnAt(x, y) === null;
  const isFlat = () => camera.shown.peek() === '2d';

  /** `column` can be between two of them. */
  const drawAt = (r3: Renderer3D, column: number, height: number, player: Player, tones: DiscColors) => {
    r3.push();
    r3.translate(column - (COLUMNS - 1) / 2, height, 0);
    drawDisc3D(r3, player, tones, skin?.material);
    r3.pop();
  };

  const drawFrame = (r3: Renderer3D, aimed: number | null) => {
    r3.push();
    r3.material(skin?.grid.material ?? 'enamel');
    drawGrid(r3, COLUMNS, skin?.grid.color ?? FRAME, skin ? skin.hollow : SLIT, Math.cos(camera.camera.pose.yaw) < 0 ? 1 : -1);
    for (let column = 0; column < COLUMNS; column++) {
      r3.push();
      if (column === aimed) r3.glow(MARK_GLOW);
      r3.box(columnX(SIZE, column), HEAD, 0, 0.92, 0.012, 0.34, column === aimed ? WOODS.boxwood : SLIT, 0);
      r3.pop();
    }
    // An upright on each side, with a knob of brass.
    for (let end = -1; end <= 1; end += 2) {
      const x = end * (COLUMNS / 2 + SIDE + POST / 2);
      r3.material('varnish', 3 + end);
      r3.box(x, HEAD / 2 + 0.03, 0, POST, HEAD + 0.1, DEPTH + 0.1, WOODS.walnut, 0.05);
      r3.material('brass');
      r3.sphere(x, HEAD + 0.13, 0, 0.1, WOODS.brass);
    }
    r3.pop();
  };
  const drawFoot = (r3: Renderer3D) => {
    r3.push();
    r3.material('varnish', 5);
    r3.box(0, -0.16, 0, COLUMNS + 0.5, 0.34, 0.92, WOODS.walnut, 0.06);
    for (let end = -1; end <= 1; end += 2) {
      r3.material('varnish', 7 + end);
      r3.box(end * 3.05, -0.27, 0, 0.9, 0.3, 1.5, WOODS.frame, 0.07);
      r3.material('brass');
      r3.sphere(end * 3.05, -0.14, 0.46, 0.07, WOODS.brass);
      r3.sphere(end * 3.05, -0.14, -0.46, 0.07, WOODS.brass);
    }
    r3.pop();
  };

  return {
    camera,
    columnAt,
    step: (across) => seenStep(SIZE, camera.camera.pose.yaw, across, 0).columns,
    centre(column, row) {
      see(column, row < 0 ? WAITING : ROWS - row - 0.5, foot);
      return { x: foot[0], y: foot[1] };
    },
    input: (event) => camera.input(event, isTable),
    update(dt, reducedMotion) {
      const { aimed, falling } = sceneNow();
      const goal = falling ? falling.cell % COLUMNS : aimed;
      // A disc that nobody held comes straight over its column.
      if (goal !== null) slide = reducedMotion || !held ? goal : slide + (goal - slide) * (1 - Math.exp(-SLIDE * dt));
      held = goal !== null;
      camera.update(dt, reducedMotion);
      arc.update(dt, reducedMotion);
      if (!isFlat()) help.update(dt);
    },
    draw(r3) {
      const { board, falling, landed, aimed, player, winners } = sceneNow();
      useTheme(r3.theme);
      // Told by the renderer only: not even the first frame shows a view on its way.
      if (r3.reducedMotion) camera.update(0, true);
      r3.begin(camera, colors.look);
      drawTable(r3, camera, SIZE, things);
      arc.draw(r3, colors);
      drawFoot(r3);
      r3.push();
      r3.rotateX(-LEAN * camera.depth);
      drawFrame(r3, aimed);
      const calm = r3.reducedMotion;
      if (aimed !== null) drawAt(r3, calm ? aimed : slide, WAITING, player, discs[player]);
      for (let cell = 0; cell < board.length; cell++) {
        const side = board[cell];
        if (side === 0) continue;
        const column = cell % COLUMNS;
        const height = ROWS - Math.floor(cell / COLUMNS) - 0.5;
        if (falling?.cell === cell && !calm) {
          const y = heightOf(falling.y);
          // In the slit, it is exactly over its column.
          drawAt(r3, y - RADIUS < HEAD - 0.1 ? column : slide, y, side, discs[side]);
          continue;
        }
        const wins = winners.includes(cell);
        const bounce = landed?.cell === cell && !calm ? landed.height : 0;
        r3.push();
        if (wins) r3.glow(0.3);
        drawAt(r3, column, height + bounce, side, winners.length > 0 && !wins ? colors.faded[side] : discs[side]);
        if (wins) drawWinner(r3, columnX(SIZE, column), height);
        r3.pop();
      }
      r3.pop();
    },
    drawOver(r) {
      const opacity = 1 - camera.ink;
      if (opacity <= 0 || !sceneNow().fresh || camera.turned) return;
      if (opacity < 1) r.opacity(opacity);
      help.draw(r, opacity);
      if (opacity < 1) r.opacity(1);
    },
  };
}

/** A ring around the hole, on both faces. */
function drawWinner(r3: Renderer3D, x: number, y: number): void {
  r3.push();
  r3.translate(x, y, 0);
  r3.rotateX(Math.PI / 2);
  for (let side = -1; side <= 1; side += 2) {
    r3.push();
    r3.translate(0, side * (DEPTH / 2) - 0.02, 0);
    drawRing(r3, 0, 0, 0.445, 0.08, 0.05, SIGNAL);
    r3.pop();
  }
  r3.pop();
}
