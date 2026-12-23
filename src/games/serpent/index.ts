/** Serpent: guide the snake to the fruit on a 15x20 grid. Draws only through the shared renderer. */
import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { worded, type Words } from '../../core/words';
import { mix, withAlpha } from '../../gl/color';
import { drawButton, inkOf } from '../../gl/ivory';
import type { Color, Renderer, Theme } from '../../gl/types';
import { drawFrame, drawInset, drawPlate, drawTable, woodsOf } from '../../gl/wood';
import {
  COLS,
  DELTAS,
  ROWS,
  createGame,
  queueDirection,
  speedIntervalSeconds,
  step,
} from './rules';
import type { Cell, Direction, GameState, SpeedId, WallsMode } from './rules';

const meta: GameMeta = {
  id: 'serpent',
  title: 'Serpent',
  summary: 'Guide le serpent pour manger les fruits, grandir et remplir la grille.',
  learning: 'Repérage dans un quadrillage, anticipation et douceur dans les gestes.',
  rules: [
    ['Glisse le doigt sur la grille ou touche les flèches de la croix directionnelle.', 'Au clavier : utilise les touches fléchées, ou Entrée pour partir.'],
    'Chaque fruit mangé allonge le serpent d’une case.',
    'En bords fermés, les murs arrêtent le serpent ; en bords traversants, ils le font réapparaître de l’autre côté.',
    'Toucher un mur en bords fermés, ou son propre corps, arrête le serpent.',
    'Le demi-tour est refusé. La grille entièrement remplie est une victoire.',
  ],
  players: 1,
  // One way at a time: a finger that rests would turn the snake once more after an arrow.
  hands: 'one',
  view: { width: 360, height: 640 },
  options: [
    {
      id: 'walls',
      label: 'Les bords de la grille',
      choices: [
        { value: 'stop', label: 'Bords fermés' },
        { value: 'wrap', label: 'Bords traversants' },
      ],
      default: 'stop',
    },
    {
      id: 'speed',
      label: 'Vitesse',
      choices: [
        { value: 'slow', label: 'Lente' },
        { value: 'medium', label: 'Moyenne' },
        { value: 'fast', label: 'Rapide' },
      ],
      default: 'medium',
    },
  ],
};

/**
 * Layout in logical units, for the 360x640 view. At 360x640 the shell height
 * limits the scale to about 0.83 CSS px per unit (less when its status wraps),
 * which is why status lines stay short and pad buttons are 56 units wide.
 */
export const CELL = 20;
export const BOARD_X = 30;
export const BOARD_Y = 50;
export const BOARD_W = COLS * CELL;
export const BOARD_H = ROWS * CELL;
/** Pad button centres. Buttons are 56 units wide (about 46 CSS px at 360x640). */
export const PAD_CENTERS: Readonly<Record<Direction, { readonly x: number; readonly y: number }>> = {
  up: { x: 180, y: 486 },
  down: { x: 180, y: 606 },
  left: { x: 120, y: 546 },
  right: { x: 240, y: 546 },
};
const PAD_SIZE = 56;
const PAD_CENTER = { x: 180, y: 546 };
const PAD_BOXES = (['up', 'down', 'left', 'right'] as const).map((direction) => {
  const { x, y } = PAD_CENTERS[direction];
  return { direction, x: x - PAD_SIZE / 2, y: y - PAD_SIZE / 2, width: PAD_SIZE, height: PAD_SIZE };
});

/** The lawn: two greens of the light, near the paper, so that the snake and the fruit stand out. */
const lawns = new WeakMap<Theme, readonly [Color, Color]>();
export function lawnOf(theme: Theme): readonly [Color, Color] {
  let lawn = lawns.get(theme);
  if (!lawn) {
    const base = mix(theme.surface, theme.vivid[4], theme.dark ? 0.26 : 0.36);
    lawns.set(theme, (lawn = [base, mix(base, theme.vivid[4], theme.dark ? 0.1 : 0.12)]));
  }
  return lawn;
}
/** On the ivory of the header, the same in both lights. */
const FRUIT: Color = [0.75, 0.2, 0.14, 1];
const LEAF: Color = [0.18, 0.48, 0.27, 1];
const SWIPE_MIN = 24;
const END_PAUSE_LOST = 0.9;
const END_PAUSE_WON = 1.2;

/** Score wording agreed with its number, for display and announcement. */
function fruitsEaten(score: number): string {
  if (score === 0) return 'aucun fruit mangé';
  if (score === 1) return '1 fruit mangé';
  return `${score} fruits mangés`;
}

function isDirection(value: string): value is Direction {
  return value === 'up' || value === 'down' || value === 'left' || value === 'right';
}

function padButtonAt(x: number, y: number): Direction | null {
  for (const direction of ['up', 'down', 'left', 'right'] as Direction[]) {
    const c = PAD_CENTERS[direction];
    if (x >= c.x - PAD_SIZE / 2 && x <= c.x + PAD_SIZE / 2 && y >= c.y - PAD_SIZE / 2 && y <= c.y + PAD_SIZE / 2) {
      return direction;
    }
  }
  return null;
}

function insideBoard(x: number, y: number): boolean {
  return x >= BOARD_X && x <= BOARD_X + BOARD_W && y >= BOARD_Y && y <= BOARD_Y + BOARD_H;
}

function swipeDirection(from: { x: number; y: number }, to: { x: number; y: number }): Direction | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return null;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
}

/** Short enough to stay on one line in the shell at 360 px wide. */
const INVITES: Readonly<Record<WallsMode, Words>> = {
  stop: ['Bords fermés : glisse pour partir.', 'Bords fermés : flèche ou Entrée pour partir.'],
  wrap: ['Bords traversants : glisse pour partir.', 'Bords traversants : flèche ou Entrée.'],
};
/** On the grid, under the name of the game. */
const HELP: Words = ['Glisse ou touche les flèches.', 'Flèches du clavier, ou Entrée.'];

class SerpentGame implements GameInstance {
  readonly status = signal('');
  readonly score = signal<number | null>(0);
  readonly outcome = signal<Outcome | null>(null);

  private state: GameState;
  private readonly random: () => number;
  private readonly play: GameContext['sound'];
  private readonly interval: number;
  /** The status until the player does something. */
  private invite: Words | null;
  private started = false;
  private ended = false;
  private endKind: 'lost' | 'won' | null = null;
  private endTimer = 0;
  private accumulator = 0;
  private clock = 0;
  private pressed: Direction | null = null;
  private pointerDown: { x: number; y: number } | null = null;
  /**
   * Whether the current pointer gesture already produced a direction (from a
   * drag segment or a pad press). The shell sends its `swipe` after `up`,
   * computed from the whole gesture, so it must not add a stale turn on top
   * of the segment turns — nor turn the end of a refused drag into a tap.
   */
  private gestureTurnAttempted = false;
  /** A finger that goes on the wrong way is told once. */
  private refused = false;
  /** Fruit eaten by the last step, drawn until the head reaches its cell. */
  private eatenFruit: Cell | null = null;
  private deathCause: 'wall' | 'self' | null = null;

  constructor(ctx: GameContext) {
    this.random = ctx.random;
    this.play = ctx.sound;
    const walls: WallsMode = ctx.options.walls === 'wrap' ? 'wrap' : 'stop';
    const speed: SpeedId =
      ctx.options.speed === 'slow' || ctx.options.speed === 'fast' ? ctx.options.speed : 'medium';
    this.interval = speedIntervalSeconds(speed);
    this.state = createGame(ctx.random, walls);
    this.invite = INVITES[walls];
    this.status.value = worded(this.invite);
  }

  private start(): void {
    if (this.started || this.ended) return;
    this.started = true;
    this.invite = null;
    this.status.value = 'C’est parti ! Mange les fruits.';
  }

  private tryTurn(direction: Direction): void {
    if (this.ended || this.outcome.value) return;
    const result = queueDirection(this.state, direction);
    if (result.accepted) {
      this.state = result.state;
      this.refused = false;
      this.start();
      return;
    }
    if (result.rejection === 'duplicate' && !this.started) {
      // Pressing the way the snake already faces is how a player starts.
      this.start();
      return;
    }
    if (result.rejection === 'reversal') {
      if (!this.refused) this.play?.('tap');
      this.refused = this.pointerDown !== null;
      this.invite = null;
      this.status.value = this.started
        ? 'Demi-tour refusé : le serpent continue.'
        : 'Cap à droite : choisis une autre flèche.';
    }
  }

  input(event: InputEvent): void {
    if (this.outcome.value) return;
    if (event.type === 'action') {
      if (event.phase === 'up') {
        if (isDirection(event.action) && this.pressed === event.action) this.pressed = null;
        return;
      }
      if (isDirection(event.action)) {
        this.pressed = event.action;
        this.tryTurn(event.action);
      } else if (event.action === 'primary') {
        this.start();
      }
      return;
    }
    if (event.type === 'swipe') {
      // The shell sends this after `pointer up`, from the whole gesture. When
      // the drag segments already produced a direction, it is stale: ignore
      // it instead of queueing a turn the player never asked for.
      if (!this.gestureTurnAttempted) this.tryTurn(event.direction);
      this.gestureTurnAttempted = false;
      return;
    }
    // Pointer events: pad buttons answer on press, drags become segment turns.
    if (event.phase === 'down') {
      this.pointerDown = { x: event.x, y: event.y };
      this.gestureTurnAttempted = false;
      this.refused = false;
      const pad = padButtonAt(event.x, event.y);
      if (pad) {
        this.pressed = pad;
        this.gestureTurnAttempted = true;
        this.tryTurn(pad);
      }
      return;
    }
    if (event.phase === 'move') {
      if (!this.pointerDown) return;
      const direction = swipeDirection(this.pointerDown, event);
      if (direction) {
        this.pressed = direction;
        this.gestureTurnAttempted = true;
        this.tryTurn(direction);
        // Re-anchor so an L-shaped drag can queue a second turn.
        this.pointerDown = { x: event.x, y: event.y };
      }
      return;
    }
    if (event.phase === 'up') {
      this.pressed = null;
      if (this.pointerDown) {
        const direction = swipeDirection(this.pointerDown, event);
        if (direction) {
          this.gestureTurnAttempted = true;
          this.tryTurn(direction);
        } else if (!this.started && !this.gestureTurnAttempted && !padButtonAt(event.x, event.y)) {
          // A genuine tap (no direction at any point of the gesture) starts.
          // The end of a refused drag is not a tap and must not start either.
          const onCentre = Math.hypot(event.x - PAD_CENTER.x, event.y - PAD_CENTER.y) <= PAD_SIZE / 2;
          if (insideBoard(event.x, event.y) || onCentre) this.start();
        }
      }
      this.pointerDown = null;
      return;
    }
    this.pointerDown = null;
    this.gestureTurnAttempted = false;
    this.pressed = null;
  }

  update(dt: number): void {
    if (this.outcome.value) return;
    this.clock += dt;
    if (this.invite) this.status.value = worded(this.invite);
    if (this.ended) {
      // Show the final position briefly, then let the shell close the round.
      this.endTimer -= dt;
      if (this.endTimer <= 0) {
        const cause =
          this.deathCause === 'self' ? 'sur son propre corps' : this.deathCause === 'wall' ? 'contre un mur' : 'doucement';
        this.outcome.value =
          this.endKind === 'won'
            ? { result: 'won', score: this.state.score, message: `Grille remplie : ${fruitsEaten(this.state.score)}. Quelle belle partie !` }
            : {
                result: 'lost',
                score: this.state.score,
                message: `Le serpent s’est arrêté ${cause}. Bien joué : ${fruitsEaten(this.state.score)}.`,
              };
      }
      return;
    }
    if (!this.started) return;
    this.accumulator += dt;
    let guard = 0;
    while (this.accumulator >= this.interval && guard < 5) {
      this.accumulator -= this.interval;
      guard += 1;
      const before = this.state;
      const { state, event } = step(this.state, this.random);
      this.state = state;
      // The eaten fruit stays drawn until the interpolated head reaches it.
      this.eatenFruit = event.ate && !event.won ? before.fruit : null;
      if (event.ate) {
        this.score.value = state.score;
        // The picture is one square late: the fruit goes when the head is there.
        this.play?.('pickup', this.interval);
        this.status.value = event.won ? 'Grille remplie : quelle belle partie !' : `Bravo ! ${fruitsEaten(state.score)}.`;
      }
      if (event.died || event.won) {
        this.ended = true;
        this.endKind = event.won ? 'won' : 'lost';
        this.deathCause = event.deathCause;
        this.endTimer = event.won ? END_PAUSE_WON : END_PAUSE_LOST;
        this.accumulator = 0;
        if (event.died) {
          this.play?.('error');
          this.status.value =
            event.deathCause === 'self'
              ? 'Le serpent s’est arrêté sur son corps.'
              : 'Le serpent s’est arrêté contre un mur.';
        }
        break;
      }
    }
    if (this.accumulator > this.interval) this.accumulator = this.interval;
  }

  private segmentCenters(alpha: number): { x: number; y: number }[] {
    return this.state.snake.map((cell, i) => {
      const prev = this.state.previous[i] ?? cell;
      const snapped = Math.abs(cell.x - prev.x) > 1 || Math.abs(cell.y - prev.y) > 1;
      const gx = snapped ? cell.x : prev.x + (cell.x - prev.x) * alpha;
      const gy = snapped ? cell.y : prev.y + (cell.y - prev.y) * alpha;
      return { x: BOARD_X + (gx + 0.5) * CELL, y: BOARD_Y + (gy + 0.5) * CELL };
    });
  }

  private drawFruit(r: Renderer, at: Cell): void {
    const theme = r.theme;
    const cx = BOARD_X + (at.x + 0.5) * CELL;
    const cy = BOARD_Y + (at.y + 0.5) * CELL;
    const pulse = r.reducedMotion ? 0 : Math.sin(this.clock * 2.6) * 1.1;
    const radius = CELL * 0.34 + pulse;
    r.circle(cx + 1, cy + 3, radius, woodsOf(theme).shades[1]);
    // Leaf above the round fruit: the shape, not only the colour, marks it.
    r.poly([cx + 1, cy - radius + 1, cx + 7, cy - radius - 3, cx + 7, cy - radius + 5], theme.pieces[4]);
    r.line(cx, cy - radius + 1, cx + 3, cy - radius - 2, 2, theme.pieces[4]);
    r.circle(cx, cy, radius, theme.pieces[2]);
    r.circle(cx - radius * 0.3, cy - radius * 0.3, 1.8, withAlpha(theme.textInverse, 0.85));
  }

  private drawSnake(r: Renderer, alpha: number): void {
    const theme = r.theme;
    const centres = this.segmentCenters(alpha);
    const lost = this.ended && this.endKind === 'lost';
    const body: Color = lost ? mix(theme.pieces[4], theme.textMuted, 0.5) : theme.pieces[4];
    const headColour: Color = lost ? mix(body, theme.textMuted, 0.35) : mix(body, theme.inverse, 0.12);
    const n = centres.length;
    for (let i = n - 1; i >= 0; i--) {
      const at = centres[i] as { x: number; y: number };
      const t = n > 1 ? i / (n - 1) : 0;
      const radius = CELL * 0.36 * (1 - 0.35 * t);
      if (i > 0) {
        const ahead = centres[i - 1] as { x: number; y: number };
        // In wrap mode a segment pair can sit on opposite edges: those cells
        // are neighbours on the torus but far apart on screen, so joining
        // them would draw a parasite bar across the whole board.
        if (Math.hypot(ahead.x - at.x, ahead.y - at.y) <= CELL * 1.5) {
          r.line(at.x, at.y, ahead.x, ahead.y, radius * 1.85, body);
        }
      }
      r.circle(at.x, at.y, radius, i === 0 ? headColour : body);
    }
    // The light on its back: small scales, one to a square.
    const light = mix(body, theme.raised, 0.32);
    for (let i = n - 1; i > 0; i--) {
      const at = centres[i];
      r.circle(at.x - 1.5, at.y - 1.8, CELL * 0.36 * (1 - 0.35 * (i / (n - 1))) * 0.42, light);
    }
    const head = centres[0];
    if (!head) return;
    const fwd = DELTAS[this.state.direction];
    const perp = { x: -fwd.y, y: fwd.x };
    for (const side of [-1, 1]) {
      const ex = head.x + (fwd.x * 0.13 + perp.x * 0.17 * side) * CELL;
      const ey = head.y + (fwd.y * 0.13 + perp.y * 0.17 * side) * CELL;
      if (lost) {
        // Closed eyes at the gentle end: short bars across each eye place.
        r.line(ex - perp.x * 2.4, ey - perp.y * 2.4, ex + perp.x * 2.4, ey + perp.y * 2.4, 1.8, theme.inverse);
      } else {
        r.circle(ex, ey, 2.7, theme.textInverse);
        r.circle(ex + fwd.x * 0.9, ey + fwd.y * 0.9, 1.35, theme.inverse);
      }
    }
  }

  private drawPad(r: Renderer): void {
    const theme = r.theme;
    for (const box of PAD_BOXES) {
      const { direction, x } = box;
      const cy = drawButton(r, box, 'ready', this.pressed === direction, false, 16);
      const cx = x + PAD_SIZE / 2;
      const fwd = DELTAS[direction];
      const perp = { x: -fwd.y, y: fwd.x };
      const tip = { x: cx + fwd.x * 13, y: cy + fwd.y * 13 };
      const base = { x: cx - fwd.x * 7, y: cy - fwd.y * 7 };
      r.poly(
        [tip.x, tip.y, base.x + perp.x * 11, base.y + perp.y * 11, base.x - perp.x * 11, base.y - perp.y * 11],
        inkOf(theme, 'ready'),
      );
    }
    // Centre disc shows the current heading; it is not a button.
    const { frame, hole, ink } = woodsOf(theme);
    r.circle(PAD_CENTER.x, PAD_CENTER.y + 1, 18, frame.light);
    r.circle(PAD_CENTER.x, PAD_CENTER.y, 17.5, hole);
    const fwd = DELTAS[this.state.direction];
    const perp = { x: -fwd.y, y: fwd.x };
    const tip = { x: PAD_CENTER.x + fwd.x * 8, y: PAD_CENTER.y + fwd.y * 8 };
    const base = { x: PAD_CENTER.x - fwd.x * 4, y: PAD_CENTER.y - fwd.y * 4 };
    r.poly(
      [tip.x, tip.y, base.x + perp.x * 6.5, base.y + perp.y * 6.5, base.x - perp.x * 6.5, base.y - perp.y * 6.5],
      ink,
    );
  }

  render(r: Renderer): void {
    const theme = r.theme;
    drawTable(r);

    // Header: fruit icon (round, with leaf) and a snake square back up the words.
    drawPlate(r, BOARD_X - 8, 6, BOARD_W + 16, 33, 12);
    const ink = woodsOf(theme).ivory.mark;
    r.circle(38, 23, 7, FRUIT);
    r.poly([39, 17, 46, 13, 46, 20], LEAF);
    r.text(`Fruits : ${this.state.score}`, 52, 22, 15, ink, { align: 'left', weight: 'bold' });
    const lengthLabel = `Longueur : ${this.state.snake.length}`;
    const lengthW = r.measureText(lengthLabel, 15, { weight: 'bold' });
    r.rect(326 - lengthW - 20, 16, 12, 12, LEAF, { radius: 4 });
    r.text(lengthLabel, 326, 22, 15, ink, { align: 'right', weight: 'bold' });

    // Board ground: a lawn in a frame of wood, quiet checker and faint grid lines.
    const [lawn, other] = lawnOf(theme);
    drawFrame(r, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, woodsOf(theme).frame);
    r.rect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H, lawn);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if ((x + y) % 2 === 0) {
          r.rect(BOARD_X + x * CELL, BOARD_Y + y * CELL, CELL, CELL, other);
        }
      }
    }
    const gridColour = withAlpha(theme.text, 0.06);
    for (let i = 1; i < COLS; i++) {
      const gx = BOARD_X + i * CELL;
      r.line(gx, BOARD_Y + 2, gx, BOARD_Y + BOARD_H - 2, 1, gridColour);
    }
    for (let i = 1; i < ROWS; i++) {
      const gy = BOARD_Y + i * CELL;
      r.line(BOARD_X + 2, gy, BOARD_X + BOARD_W - 2, gy, 1, gridColour);
    }
    drawInset(r, BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
    if (this.state.walls === 'wrap') {
      // Faint rounded frame, accent dashes on the straight sides, arrows at mid-sides.
      r.rect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H, withAlpha(theme.borderStrong, 0.45), { radius: 12, stroke: 2 });
      const dash = (x1: number, y1: number, x2: number, y2: number) => r.line(x1, y1, x2, y2, 3, theme.accent);
      for (let x = BOARD_X + 18; x < BOARD_X + BOARD_W - 18; x += 18) {
        dash(x, BOARD_Y + 1.5, x + 9, BOARD_Y + 1.5);
        dash(x, BOARD_Y + BOARD_H - 1.5, x + 9, BOARD_Y + BOARD_H - 1.5);
      }
      for (let y = BOARD_Y + 18; y < BOARD_Y + BOARD_H - 18; y += 18) {
        dash(BOARD_X + 1.5, y, BOARD_X + 1.5, y + 9);
        dash(BOARD_X + BOARD_W - 1.5, y, BOARD_X + BOARD_W - 1.5, y + 9);
      }
      const mid = (
        cx: number,
        cy: number,
        fwd: { x: number; y: number },
      ) => {
        const perp = { x: -fwd.y, y: fwd.x };
        const tip = { x: cx + fwd.x * 8, y: cy + fwd.y * 8 };
        const base = { x: cx - fwd.x * 5, y: cy - fwd.y * 5 };
        r.poly(
          [tip.x, tip.y, base.x + perp.x * 6, base.y + perp.y * 6, base.x - perp.x * 6, base.y - perp.y * 6],
          theme.accent,
        );
      };
      mid(BOARD_X + BOARD_W / 2, BOARD_Y + 12, DELTAS.down);
      mid(BOARD_X + BOARD_W / 2, BOARD_Y + BOARD_H - 12, DELTAS.up);
      mid(BOARD_X + 12, BOARD_Y + BOARD_H / 2, DELTAS.right);
      mid(BOARD_X + BOARD_W - 12, BOARD_Y + BOARD_H / 2, DELTAS.left);
    } else {
      // Closed walls: one solid line.
      r.rect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H, theme.borderStrong, { radius: 2, stroke: 3 });
    }

    const alpha = !this.started || this.ended || r.reducedMotion ? 1 : Math.min(1, Math.max(0, this.accumulator / this.interval));
    // Until the head reaches the eaten cell (alpha 1), keep that fruit drawn
    // instead of showing its replacement early.
    const fruit = alpha < 1 && this.eatenFruit ? this.eatenFruit : this.state.fruit;
    if (fruit && !this.state.won) this.drawFruit(r, fruit);

    this.drawSnake(r, alpha);
    this.drawPad(r);

    if (!this.started) {
      const panelY = BOARD_Y + BOARD_H - 62;
      r.rect(BOARD_X + 10, panelY, BOARD_W - 20, 52, withAlpha(theme.raised, 0.94), { radius: 10 });
      r.rect(BOARD_X + 10, panelY, BOARD_W - 20, 52, theme.borderStrong, { radius: 10, stroke: 1 });
      r.text('À toi de guider le serpent !', 180, panelY + 17, 15, theme.text, { weight: 'bold' });
      r.text(worded(HELP), 180, panelY + 38, 13, theme.textSecondary);
    }

    if (this.ended) {
      const panelW = 268;
      const panelH = 92;
      const panelX = 180 - panelW / 2;
      const panelY = BOARD_Y + BOARD_H / 2 - panelH / 2;
      r.rect(panelX, panelY, panelW, panelH, withAlpha(theme.raised, 0.96), { radius: 16 });
      r.rect(panelX, panelY, panelW, panelH, theme.borderStrong, { radius: 16, stroke: 2 });
      if (this.endKind === 'won') {
        r.text('Grille remplie !', 180, panelY + 34, 19, theme.text, { weight: 'bold' });
        r.text(`Formidable : ${fruitsEaten(this.state.score)}.`, 180, panelY + 60, 13, theme.textSecondary);
      } else {
        r.text('Le serpent s’est arrêté', 180, panelY + 34, 19, theme.text, { weight: 'bold' });
        const causeLabel = this.deathCause === 'self' ? 'Son corps touché' : 'Mur touché';
        r.text(`${causeLabel} — ${fruitsEaten(this.state.score)}.`, 180, panelY + 60, 13, theme.textSecondary);
      }
      r.text('Recommence quand tu veux.', 180, panelY + 79, 13, theme.textMuted);
    }
  }

  dispose(): void {
    // No external resources are held.
  }
}

const serpent: GameModule = {
  meta,
  create(ctx: GameContext): GameInstance {
    return new SerpentGame(ctx);
  },
};

export default serpent;




