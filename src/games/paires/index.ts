import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome, Renderer3D, SoundEffect } from '../../core/contract';
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { drawMarkBox, drawPlate, drawTable, drawTile, type Tone, woodsOf } from '../../gl/wood';
import { isSettled } from '../../gl3d/board/seat';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawFace } from './art';
import {
  FINISH_VISIBLE_SECONDS,
  MISMATCH_VISIBLE_SECONDS,
  createState,
  flipCard,
  getFace,
  layoutBoard,
  outcomeFor,
  parseCardCount,
  parsePlayerCount,
  resolveMismatch,
  totalAttempts,
  type CardRect,
  type FaceDef,
  type MemoryState,
} from './rules';
import { HIDES_AT, SHOWS_AT, createView3D } from './view3d';

/** As wide as a phone, and no higher than what leaves its line to the message, over the buttons of the view, at 360 x 640. */
const VIEW = { width: 360, height: 484 } as const;

const meta: GameMeta = {
  id: 'paires',
  title: 'Paires',
  summary: 'Retourne les cartes et trouve toutes les paires identiques en lisant les mots.',
  learning: 'Apprendre les mots des plantes, des animaux et des objets, et exercer sa mémoire visuelle.',
  rules: [
    'Retourne deux cartes à la fois pour trouver les paires identiques.',
    'Si les cartes sont identiques, tu gagnes la paire et tu rejoues.',
    "Sinon, les cartes se retournent ; à deux joueurs, c'est au tour de l'autre joueur.",
    ['', 'Au clavier, déplace le curseur avec les flèches et appuie sur Entrée pour retourner une carte.'],
    'En 3D, fais glisser la table ou une carte déjà retournée pour tourner autour du plateau. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ],
  players: '1-2',
  // A card turns as soon as it is touched. A finger that rests would then take the cursor from the arrows, or go on turning the table.
  hands: 'one',
  view: VIEW,
  options: [
    {
      id: 'grid',
      label: 'Grille',
      choices: [
        { value: '12', label: '12 cartes' },
        { value: '16', label: '16 cartes' },
        { value: '24', label: '24 cartes' },
      ],
      default: '12',
    },
    {
      id: 'players',
      label: 'Joueurs',
      choices: [
        { value: '1', label: '1 joueur' },
        { value: '2', label: '2 joueurs' },
      ],
      default: '1',
    },
    {
      id: 'vue',
      label: 'Vue',
      choices: [
        { value: '2d', label: '2D' },
        { value: '3d', label: '3D' },
      ],
      default: '3d',
    },
  ],
};

function capitalize(value: string): string {
  return value.length === 0 ? value : value.charAt(0).toUpperCase() + value.slice(1);
}

/** "de la pomme", "du chat", "de l'étoile" — partitive agreeing with the face name. */
function pairPhrase(face: FaceDef): string {
  if (/^[aeiouâéèêàh]/i.test(face.name)) return `de l'${face.name}`;
  return face.article === 'la' ? `de la ${face.name}` : `du ${face.name}`;
}

function pairWord(count: number): string {
  return count > 1 ? 'paires' : 'paire';
}

/** Largest size at or below `base` whose measured width fits `maxWidth`. */
function fitTextSize(
  r: Renderer,
  text: string,
  maxWidth: number,
  base: number,
  weight: 'normal' | 'bold' = 'normal',
): number {
  let size = base;
  while (size > 9 && r.measureText(text, size, { weight }) > maxWidth) size -= 0.5;
  return size;
}

/** On ivory, in both lights. */
const TOKENS: readonly [Color, Color] = [[0.12, 0.4, 0.64, 1], [0.7, 0.23, 0.13, 1]];
const ACTIVE: Color = [0.64, 0.4, 0.1, 1];
/** The back of a card: lacquer, with a line and a motif of brass. */
const LACQUER: Tone = { face: [0.13, 0.34, 0.31, 1], light: [0.38, 0.6, 0.55, 1], edge: [0.05, 0.15, 0.14, 1], mark: [0.95, 0.76, 0.38, 1] };

/** Player 1 is a filled circle, player 2 a triangle: shape backs up the colour. */
function drawPlayerToken(r: Renderer, player: 0 | 1, cx: number, cy: number, radius: number, alpha = 1): void {
  const color = withAlpha(TOKENS[player], alpha);
  if (player === 0) {
    r.circle(cx, cy, radius, color);
  } else {
    r.poly(
      [cx, cy - radius, cx + radius * 0.92, cy + radius * 0.72, cx - radius * 0.92, cy + radius * 0.72],
      color,
    );
  }
}

function drawHeader(r: Renderer, state: MemoryState): void {
  const { ivory } = woodsOf(r.theme);
  const pillY = 8;
  const pillHeight = 44;
  if (state.playerCount === 1) {
    const label = `Essais : ${state.attempts[0]} · Paires : ${state.matchedPairs}/${state.pairCount}`;
    drawPlate(r, 12, pillY, r.width - 24, pillHeight, 12);
    r.text(label, r.width / 2, pillY + pillHeight / 2 - 1, fitTextSize(r, label, r.width - 48, 16, 'bold'), ivory.mark, {
      baseline: 'middle',
      weight: 'bold',
    });
  } else {
    const gap = 8;
    const pillWidth = (r.width - 24 - gap) / 2;
    for (const player of [0, 1] as const) {
      const x = 12 + player * (pillWidth + gap);
      const active = state.currentPlayer === player && state.phase !== 'finished';
      drawPlate(r, x, pillY, pillWidth, pillHeight, 12);
      r.rect(x, pillY, pillWidth, pillHeight, active ? ACTIVE : ivory.edge, { radius: 12, stroke: active ? 4 : 2 });
      drawPlayerToken(r, player, x + 24, pillY + pillHeight / 2, 10, active ? 1 : 0.4);
      const name = `Joueur ${player + 1}`;
      r.text(name, x + 42, pillY + 16, fitTextSize(r, name, pillWidth - 52, 14, 'bold'), ivory.mark, {
        align: 'left',
        baseline: 'middle',
        weight: 'bold',
      });
      const count = `${state.pairs[player]} ${pairWord(state.pairs[player])}`;
      r.text(count, x + 42, pillY + 34, fitTextSize(r, count, pillWidth - 52, 12), ivory.mark, {
        align: 'left',
        baseline: 'middle',
      });
    }
  }
}

interface DrawCardOptions {
  isCursor: boolean;
  isPending: boolean;
  revealAge: number;
}

const DOT: Color = [0.95, 0.76, 0.38, 0.55];
/** Diamond-in-a-circle motif shared by every card back, plus a quiet dot pattern. */
function drawCardBack(r: Renderer, rect: CardRect): void {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2 - 1.5;
  const stepX = rect.width / 4;
  const stepY = rect.height / 4;
  for (const dx of [-stepX, 0, stepX]) {
    for (const dy of [-stepY, 0, stepY]) {
      if (dx === 0 && dy === 0) continue;
      r.circle(cx + dx, cy + dy, Math.min(rect.width, rect.height) * 0.03, DOT);
    }
  }
  const du = Math.min(rect.width, rect.height) * 0.3;
  r.poly([cx, cy - du, cx + du * 0.72, cy, cx, cy + du, cx - du * 0.72, cy], LACQUER.mark);
  r.circle(cx, cy, du * 0.34, LACQUER.face);
  r.circle(cx, cy, du * 0.15, LACQUER.mark);
  r.rect(rect.x + 5, rect.y + 5, rect.width - 10, rect.height - 13, DOT, { radius: 6, stroke: 1.5 });
}

function drawMatchedBadge(r: Renderer, rect: CardRect): void {
  const { theme } = r;
  const cx = rect.x + rect.width - 5;
  const cy = rect.y + 5;
  const radius = Math.max(9, Math.min(13, rect.width * 0.17));
  r.circle(cx, cy, radius, theme.success);
  const check: readonly (readonly [number, number])[] = [
    [-0.48, 0.02],
    [-0.14, 0.4],
    [0.52, -0.34],
  ];
  for (let i = 0; i + 1 < check.length; i++) {
    r.line(
      cx + check[i][0] * radius,
      cy + check[i][1] * radius,
      cx + check[i + 1][0] * radius,
      cy + check[i + 1][1] * radius,
      radius * 0.26,
      theme.background,
    );
  }
}

function drawCursor(r: Renderer, rect: CardRect): void {
  const { mark, markRim } = woodsOf(r.theme);
  const grow = 4;
  drawMarkBox(r, rect.x - grow + 1, rect.y - grow + 1, rect.width + grow * 2 - 2, rect.height + grow * 2 - 2, 13);
  // Small filled diamonds at the corners, so the cursor reads by shape too.
  const corners: readonly (readonly [number, number])[] = [
    [rect.x - grow, rect.y - grow],
    [rect.x + rect.width + grow, rect.y - grow],
    [rect.x - grow, rect.y + rect.height + grow],
    [rect.x + rect.width + grow, rect.y + rect.height + grow],
  ];
  for (const [cornerX, cornerY] of corners) {
    for (const d of [7, 5]) r.poly([cornerX, cornerY - d, cornerX + d, cornerY, cornerX, cornerY + d, cornerX - d, cornerY], d === 7 ? markRim : mark);
  }
}

/** The face of a card: the paper of the theme, dark in the evening, for the drawings have the colours of the theme. */
const papers = new WeakMap<Theme, Tone>();
function paperOf(theme: Theme): Tone {
  let paper = papers.get(theme);
  if (!paper) papers.set(theme, (paper = { face: theme.raised, light: mix(theme.raised, theme.text, theme.dark ? 0.35 : 0), edge: theme.borderStrong, mark: theme.text }));
  return paper;
}

function drawCard(
  r: Renderer,
  rect: CardRect,
  faceId: string,
  phase: 'hidden' | 'revealed' | 'matched',
  options: DrawCardOptions,
): void {
  const { theme } = r;
  const radius = 10;
  r.rect(rect.x - 1, rect.y + 4, rect.width + 2, rect.height + 1, woodsOf(theme).shades[1], { radius: radius + 1 });
  drawTile(r, rect.x, rect.y, rect.width, rect.height, phase === 'hidden' ? LACQUER : paperOf(theme), radius, 3);

  if (phase === 'hidden') {
    drawCardBack(r, rect);
  } else {
    const face = getFace(faceId);
    const nameHeight = Math.max(18, Math.min(30, rect.height * 0.24));
    const shapeHeight = rect.height - nameHeight - 12;
    const shapeWidth = rect.width - 14;
    // State borders go under the artwork and the word, so they never
    // cover the descenders of letters such as the "p" in "pomme".
    if (phase === 'matched') {
      r.rect(rect.x + 2, rect.y + 2, rect.width - 4, rect.height - 4, theme.success, { radius: 8, stroke: 4 });
    } else if (options.isPending) {
      r.rect(rect.x + 3, rect.y + 3, rect.width - 6, rect.height - 6, theme.info, { radius: 8, stroke: 3 });
    }
    // Matched cards always draw at full size: on the final pair the shell
    // stops calling update as soon as the outcome is set.
    const progress =
      r.reducedMotion || phase === 'matched' ? 1 : Math.max(0, Math.min(1, options.revealAge / 0.22));
    const ease = 1 - (1 - progress) * (1 - progress);
    const unit = Math.min(shapeWidth, shapeHeight) * 0.58 * (0.84 + 0.16 * ease);
    drawFace(r, faceId, rect.x + rect.width / 2, rect.y + 6 + shapeHeight / 2, unit);
    const nameSize = fitTextSize(r, face.name, rect.width - 10, Math.min(16, nameHeight * 0.64), 'bold');
    r.text(face.name, rect.x + rect.width / 2, rect.y + rect.height - nameHeight / 2 - 3, nameSize, theme.text, {
      baseline: 'middle',
      weight: 'bold',
    });
    if (phase === 'matched') drawMatchedBadge(r, rect);
  }

  if (options.isCursor) drawCursor(r, rect);
}

function turnStatus(state: MemoryState): string {
  return state.playerCount === 2
    ? `Joueur ${state.currentPlayer + 1}, retourne une carte.`
    : 'Retourne une carte pour continuer.';
}

/** With the middle of a card as it is seen now, for the tests. */
export interface PairesGame extends GameInstance {
  centre(index: number): { x: number; y: number };
}

export function createGame(ctx: GameContext): PairesGame {
  const cardCount = parseCardCount(ctx.options.grid);
  const playerCount = parsePlayerCount(ctx.options.players);
  const layout = layoutBoard(cardCount, VIEW.width, VIEW.height);
  let state = createState(ctx.random, { cardCount, playerCount });
  let cursor = 0;
  let resolvingTimer = 0;
  let finishTimer = 0;
  let pendingOutcome: Outcome | null = null;
  /** Seconds since all the cards are home: only the camera can still move. */
  let waited = 0;
  let clock = 0;
  let disposed = false;
  const revealAt: number[] = state.cards.map(() => -1000);
  /** Told by the last frame. */
  let reducedMotion = false;
  /** In 3D, a finger needs no cursor: it shows with the keyboard, or under a mouse. */
  let cursorShown = false;
  let pointerDown = false;
  /** For two, the finger that is down was there before the turn has changed: it moves no cursor until it is down again. */
  let late = false;

  const solid = createView3D({
    get state() { return state; },
    get cursor() { return cursor; },
    get cursorShown() { return cursorShown; },
    get showsHelp() { return clock < 60 && state.matchedPairs === 0 && totalAttempts(state) === 0 && state.phase === 'await-first'; },
  }, layout, VIEW);
  if (ctx.options.vue === '2d') solid.camera.show('2d', true);
  const inFlat = () => solid.camera.shown.peek() === '2d';
  /** One sound for one action. In 3D, a card that turns is heard when its other side is seen, `after` seconds: a pair is never told before its face. */
  const hear = (effect: SoundEffect, after: number) => ctx.sound?.(effect, inFlat() || reducedMotion ? 0 : after);

  const status = signal<string>(
    playerCount === 2 ? 'Joueur 1, retourne une carte.' : 'Retourne une carte pour commencer.',
  );
  const score = signal<number | null>(playerCount === 1 ? 0 : null);
  const outcome = signal<Outcome | null>(null);
  const turn = signal<0 | 1>(0);

  const syncScore = () => {
    score.value = state.playerCount === 1 ? state.attempts[0] : null;
    turn.value = state.currentPlayer === 1 ? 1 : 0;
  };

  const doFlip = (index: number) => {
    if (disposed || outcome.value) return;
    const previous = state;
    const next = flipCard(previous, index);
    if (next === previous) return;
    state = next;
    revealAt[index] = clock;
    const face = getFace(state.cards[index].faceId);
    hear(state.cards[index].phase === 'matched' ? 'pickup' : 'card', SHOWS_AT);

    if (state.phase === 'resolving' && state.firstIndex !== null) {
      resolvingTimer = MISMATCH_VISIBLE_SECONDS;
      const firstFace = getFace(state.cards[state.firstIndex].faceId);
      status.value = `Pas pareil : ${firstFace.name} et ${face.name}.`;
    } else if (state.cards[index].phase === 'matched') {
      if (state.phase === 'finished') {
        const result = outcomeFor(state);
        if (result) {
          status.value = result.message;
          // The shell stops the loop as soon as the outcome is set, so hold
          // it back until the last pair has been drawn at full size.
          pendingOutcome = result;
          finishTimer = FINISH_VISIBLE_SECONDS;
        }
      } else {
        status.value =
          playerCount === 2
            ? `Paire ${pairPhrase(face)} ! Joueur ${state.currentPlayer + 1} rejoue.`
            : `Bravo, paire ${pairPhrase(face)} trouvée !`;
      }
    } else {
      status.value =
        playerCount === 2
          ? `${capitalize(face.name)} ! Joueur ${state.currentPlayer + 1} : même carte.`
          : `${capitalize(face.name)} ! Trouve la même carte.`;
    }
    syncScore();
  };

  const moveCursor = (action: Exclude<Action, 'primary' | 'secondary'>) => {
    // An arrow goes where the player sees it go, however the tray is turned.
    const { columns, rows } = solid.step(action === 'left' ? -1 : action === 'right' ? 1 : 0, action === 'up' ? -1 : action === 'down' ? 1 : 0);
    const row = Math.min(layout.rows - 1, Math.max(0, Math.floor(cursor / layout.cols) + rows));
    const col = Math.min(layout.cols - 1, Math.max(0, (cursor % layout.cols) + columns));
    cursor = row * layout.cols + col;
  };

  const indexAt = (x: number, y: number): number | null => {
    if (!inFlat()) {
      const index = solid.cardAt(x, y);
      return index < 0 ? null : index;
    }
    for (const rect of layout.cards) {
      if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) return rect.index;
    }
    return null;
  };

  const instance: PairesGame = {
    centre(index) {
      const { x, y, width, height } = layout.cards[index];
      return inFlat() ? { x: x + width / 2, y: y + height / 2 } : solid.centre(index);
    },
    status,
    score,
    outcome,
    turn: playerCount === 2 ? turn : undefined,
    view: {
      shown: solid.camera.shown,
      moved: solid.camera.moved,
      turn: solid.camera.turn,
      show: (view) => solid.camera.show(view, true),
    },
    input(event: InputEvent) {
      if (disposed || outcome.value) return;
      if (event.type === 'pointer' && event.phase !== 'move') {
        pointerDown = event.phase === 'down';
        late = false;
      }
      if (solid.input(event) || pendingOutcome) return;
      if (event.type === 'action') {
        if (event.phase !== 'down') return;
        cursorShown = true;
        if (event.action === 'primary') {
          doFlip(cursor);
        } else if (event.action !== 'secondary') {
          moveCursor(event.action);
        }
        return;
      }
      if (event.type === 'pointer' && !late) {
        const hit = indexAt(event.x, event.y);
        if (event.phase === 'move') {
          if (hit !== null) cursor = hit;
          cursorShown = !pointerDown && hit !== null;
        } else if (event.phase === 'down' && hit !== null) {
          cursorShown = false;
          cursor = hit;
          doFlip(hit);
        }
      }
      // Swipes have no role in this game.
    },
    update(dt: number) {
      if (disposed || outcome.value || !Number.isFinite(dt) || dt <= 0) return;
      clock += dt;
      solid.update(dt, reducedMotion);
      if (pendingOutcome) {
        finishTimer -= dt;
        // In 3D, the last pair goes home first, and the camera comes to its end: nothing moves any more after the outcome.
        if (finishTimer <= 1e-9 && (reducedMotion || !solid.busy)) {
          // In 2D nobody sees the camera: it keeps nobody waiting.
          if (isSettled(solid.camera, inFlat() ? Infinity : waited)) {
            outcome.value = pendingOutcome;
            pendingOutcome = null;
          }
          waited += dt;
        }
        return;
      }
      if (state.phase !== 'resolving') return;
      resolvingTimer -= dt;
      if (resolvingTimer > 0) return;
      resolvingTimer = 0;
      state = resolveMismatch(state);
      late = pointerDown && playerCount === 2;
      hear('card', HIDES_AT); // both turn back, as one: the way is free again
      status.value = turnStatus(state);
      syncScore();
    },
    render(r: Renderer) {
      reducedMotion = r.reducedMotion;
      const { ink } = solid.camera;
      solid.drawOver(r);
      // While the view changes, the 2D cards appear over the scene.
      if (ink > 0) {
        if (ink < 1) r.opacity(ink);
        drawFlat(r);
        if (ink < 1) r.opacity(1);
      }
      drawHeader(r, state);
    },
    render3d(r3: Renderer3D) {
      reducedMotion = r3.reducedMotion;
      solid.draw(r3);
    },
    dispose() {
      disposed = true;
    },
  };
  return instance;

  function drawFlat(r: Renderer): void {
    drawTable(r);
    for (const rect of layout.cards) {
      const card = state.cards[rect.index];
      const isPending =
        card.phase === 'revealed' &&
        (rect.index === state.firstIndex || rect.index === state.secondIndex);
      drawCard(r, rect, card.faceId, card.phase, {
        isCursor: !outcome.value && rect.index === cursor,
        isPending,
        revealAge: clock - revealAt[rect.index],
      });
    }
  }
}

const gameModule: GameModule = { meta, create: createGame, scene: SceneRenderer };

export default gameModule;
