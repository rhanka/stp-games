import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { mix, withAlpha } from '../../gl/color';
import type { Renderer } from '../../gl/types';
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
  type CardRect,
  type FaceDef,
  type MemoryState,
} from './rules';

const VIEW = { width: 360, height: 640 } as const;

const meta: GameMeta = {
  id: 'paires',
  title: 'Paires',
  summary: 'Retourne les cartes et trouve toutes les paires identiques en lisant les mots.',
  learning: 'Apprendre les mots des plantes, des animaux et des objets, et exercer sa mémoire visuelle.',
  rules: [
    'Retourne deux cartes à la fois pour trouver les paires identiques.',
    'Si les cartes sont identiques, tu gagnes la paire et tu rejoues.',
    "Sinon, les cartes se retournent ; à deux joueurs, c'est au tour de l'autre joueur.",
    'Au clavier, déplace le curseur avec les flèches et appuie sur Entrée pour retourner une carte.',
  ],
  players: '1-2',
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

/** Player 1 is a filled circle, player 2 a triangle: shape backs up the colour. */
function drawPlayerToken(r: Renderer, player: 0 | 1, cx: number, cy: number, radius: number, alpha = 1): void {
  const color = withAlpha(r.theme.pieces[player], alpha);
  if (player === 0) {
    r.circle(cx, cy, radius, color);
  } else {
    r.poly(
      [cx, cy - radius, cx + radius * 0.92, cy + radius * 0.72, cx - radius * 0.92, cy + radius * 0.72],
      color,
    );
  }
}

function drawHeader(r: Renderer, state: MemoryState, statusText: string): void {
  const { theme } = r;
  const pillY = 8;
  const pillHeight = 44;
  if (state.playerCount === 1) {
    const label = `Essais : ${state.attempts[0]} · Paires : ${state.matchedPairs}/${state.pairCount}`;
    r.rect(12, pillY, r.width - 24, pillHeight, theme.surface, { radius: 12 });
    r.rect(12, pillY, r.width - 24, pillHeight, theme.border, { radius: 12, stroke: 2 });
    r.text(label, r.width / 2, pillY + pillHeight / 2, fitTextSize(r, label, r.width - 48, 16, 'bold'), theme.text, {
      baseline: 'middle',
      weight: 'bold',
    });
  } else {
    const gap = 8;
    const pillWidth = (r.width - 24 - gap) / 2;
    for (const player of [0, 1] as const) {
      const x = 12 + player * (pillWidth + gap);
      const active = state.currentPlayer === player && state.phase !== 'finished';
      r.rect(x, pillY, pillWidth, pillHeight, active ? mix(theme.accent, theme.surface, 0.84) : theme.surface, {
        radius: 12,
      });
      r.rect(x, pillY, pillWidth, pillHeight, active ? theme.accent : theme.border, {
        radius: 12,
        stroke: active ? 4 : 2,
      });
      drawPlayerToken(r, player, x + 24, pillY + pillHeight / 2, 10, active ? 1 : 0.4);
      const name = `Joueur ${player + 1}`;
      r.text(name, x + 42, pillY + 16, fitTextSize(r, name, pillWidth - 52, 14, 'bold'), theme.text, {
        align: 'left',
        baseline: 'middle',
        weight: 'bold',
      });
      const count = `${state.pairs[player]} ${pairWord(state.pairs[player])}`;
      r.text(count, x + 42, pillY + 34, fitTextSize(r, count, pillWidth - 52, 12), theme.textSecondary, {
        align: 'left',
        baseline: 'middle',
      });
    }
  }
  r.text(
    statusText,
    r.width / 2,
    65,
    fitTextSize(r, statusText, r.width - 24, 13, 'normal'),
    theme.textSecondary,
    { baseline: 'middle' },
  );
}

interface DrawCardOptions {
  isCursor: boolean;
  isPending: boolean;
  revealAge: number;
}

/** Diamond-in-a-circle motif shared by every card back, plus a quiet dot pattern. */
function drawCardBack(r: Renderer, rect: CardRect): void {
  const { theme } = r;
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const stepX = rect.width / 4;
  const stepY = rect.height / 4;
  for (const dx of [-stepX, 0, stepX]) {
    for (const dy of [-stepY, 0, stepY]) {
      if (dx === 0 && dy === 0) continue;
      r.circle(cx + dx, cy + dy, Math.min(rect.width, rect.height) * 0.035, withAlpha(theme.textMuted, 0.4));
    }
  }
  const du = Math.min(rect.width, rect.height) * 0.3;
  r.poly([cx, cy - du, cx + du * 0.72, cy, cx, cy + du, cx - du * 0.72, cy], withAlpha(theme.accent, 0.9));
  r.circle(cx, cy, du * 0.34, theme.raised);
  r.circle(cx, cy, du * 0.15, theme.accent);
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
  const { theme } = r;
  const grow = 4;
  r.rect(rect.x - grow, rect.y - grow, rect.width + grow * 2, rect.height + grow * 2, theme.accent, {
    radius: 14,
    stroke: 4,
  });
  // Small filled diamonds at the corners, so the cursor reads by shape too.
  const corners: readonly (readonly [number, number])[] = [
    [rect.x - grow, rect.y - grow],
    [rect.x + rect.width + grow, rect.y - grow],
    [rect.x - grow, rect.y + rect.height + grow],
    [rect.x + rect.width + grow, rect.y + rect.height + grow],
  ];
  for (const [cornerX, cornerY] of corners) {
    const d = 5;
    r.poly([cornerX, cornerY - d, cornerX + d, cornerY, cornerX, cornerY + d, cornerX - d, cornerY], theme.accent);
  }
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
  r.rect(rect.x, rect.y, rect.width, rect.height, theme.raised, { radius });
  r.rect(rect.x, rect.y, rect.width, rect.height, theme.borderStrong, { radius, stroke: 2 });

  if (phase === 'hidden') {
    drawCardBack(r, rect);
  } else {
    const face = getFace(faceId);
    const nameHeight = Math.max(18, Math.min(30, rect.height * 0.24));
    const shapeHeight = rect.height - nameHeight - 10;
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
    r.text(face.name, rect.x + rect.width / 2, rect.y + rect.height - nameHeight / 2 - 1, nameSize, theme.text, {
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

function createGame(ctx: GameContext): GameInstance {
  const cardCount = parseCardCount(ctx.options.grid);
  const playerCount = parsePlayerCount(ctx.options.players);
  const layout = layoutBoard(cardCount, VIEW.width, VIEW.height);
  let state = createState(ctx.random, { cardCount, playerCount });
  let cursor = 0;
  let resolvingTimer = 0;
  let finishTimer = 0;
  let pendingOutcome: Outcome | null = null;
  let clock = 0;
  let disposed = false;
  const revealAt: number[] = state.cards.map(() => -1000);

  const status = signal<string>(
    playerCount === 2 ? 'Joueur 1, retourne une carte.' : 'Retourne une carte pour commencer.',
  );
  const score = signal<number | null>(playerCount === 1 ? 0 : null);
  const outcome = signal<Outcome | null>(null);

  const syncScore = () => {
    score.value = state.playerCount === 1 ? state.attempts[0] : null;
  };

  const doFlip = (index: number) => {
    if (disposed || outcome.value) return;
    const previous = state;
    const next = flipCard(previous, index);
    if (next === previous) return;
    state = next;
    revealAt[index] = clock;
    const face = getFace(state.cards[index].faceId);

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

  const moveCursor = (action: 'up' | 'down' | 'left' | 'right') => {
    const row = Math.floor(cursor / layout.cols);
    const col = cursor % layout.cols;
    const nextRow = action === 'up' ? Math.max(0, row - 1) : action === 'down' ? Math.min(layout.rows - 1, row + 1) : row;
    const nextCol =
      action === 'left' ? Math.max(0, col - 1) : action === 'right' ? Math.min(layout.cols - 1, col + 1) : col;
    cursor = Math.min(layout.cards.length - 1, nextRow * layout.cols + nextCol);
  };

  const indexAt = (x: number, y: number): number | null => {
    for (const rect of layout.cards) {
      if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) return rect.index;
    }
    return null;
  };

  const instance: GameInstance = {
    status,
    score,
    outcome,
    input(event: InputEvent) {
      if (disposed || outcome.value || pendingOutcome) return;
      if (event.type === 'action') {
        if (event.phase !== 'down') return;
        if (event.action === 'primary') {
          doFlip(cursor);
        } else if (event.action !== 'secondary') {
          moveCursor(event.action);
        }
        return;
      }
      if (event.type === 'pointer') {
        const hit = indexAt(event.x, event.y);
        if (event.phase === 'move') {
          if (hit !== null) cursor = hit;
        } else if (event.phase === 'down' && hit !== null) {
          cursor = hit;
          doFlip(hit);
        }
      }
      // Swipes have no role in this game.
    },
    update(dt: number) {
      if (disposed || outcome.value || !Number.isFinite(dt) || dt <= 0) return;
      clock += dt;
      if (pendingOutcome) {
        finishTimer -= dt;
        if (finishTimer <= 1e-9) {
          outcome.value = pendingOutcome;
          pendingOutcome = null;
        }
        return;
      }
      if (state.phase !== 'resolving') return;
      resolvingTimer -= dt;
      if (resolvingTimer > 0) return;
      resolvingTimer = 0;
      state = resolveMismatch(state);
      status.value = turnStatus(state);
      syncScore();
    },
    render(r: Renderer) {
      const { theme } = r;
      r.clear(theme.background);
      drawHeader(r, state, status.value);
      r.rect(8, layout.panelY, r.width - 16, layout.panelHeight, theme.surface, { radius: 16 });
      r.rect(8, layout.panelY, r.width - 16, layout.panelHeight, theme.border, { radius: 16, stroke: 2 });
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
    },
    dispose() {
      disposed = true;
    },
  };
  return instance;
}

const gameModule: GameModule = { meta, create: createGame };

export default gameModule;
