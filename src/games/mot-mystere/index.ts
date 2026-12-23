/**
 * Le mot mystère: guess a word letter by letter, or put its letters back in order.
 *
 * One wrong letter makes a petal fall from the flower (never anything violent); eight fallen
 * petals end the round and the word, its clue and a sentence using it are shown. In the ordering
 * mode the letters lie shuffled in a tray and are tapped into place. Both modes are playable by
 * touch (on-screen keyboard or tray, every target at least 44 CSS px high) and by keyboard alone
 * (arrows move the framed cursor, Enter picks, Backspace removes the last placed letter).
 * The language of the words is an option; the interface stays in French.
 */
import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import {
  ALPHABET, type BandChoice, createRound, guessLetter, isPlacedRealWord, isWrongOrder, type Lang, type Mode,
  petalsLeft, plainForm, removeLast, scoreOf, toggleTile,
} from './rules';
import { fr, type Texts } from './texts';
import { drawScene, drawUI, insideUndo, keyAt, moveKeyCursor, moveTrayCursor, slotAt, trayAt, VIEW, type ViewInfo } from './view';
import { createView3D, type View3D } from './view3d';

export const FALL_TIME = 0.85;
export const POP_TIME = 0.35;
export const BLOOM_TIME = 0.6;
export const END_DELAY = 0.9;

const meta: GameMeta = {
  id: 'mot-mystere',
  title: 'Le mot mystère',
  summary: 'Devine un mot lettre par lettre, ou remets ses lettres dans l’ordre, pendant que les pétales tombent doucement.',
  learning: 'Lire et écrire des mots, reconnaître les lettres et leurs accents, et enrichir son vocabulaire en français et en anglais.',
  rules: [
    'Devine le mot caché en proposant des lettres, une à une.',
    'Bonne lettre : elle apparaît. Mauvaise lettre : un pétale tombe.',
    'Chaque lettre trouve aussi toutes ses formes accentuées, comme ç avec C ou ê avec E.',
    'Huit pétales tombés et la fleur est dénudée : la partie se termine.',
    ['Touche une lettre pour la proposer.', 'Au clavier : flèches pour viser, Entrée pour proposer.'],
    ['En mode Remettre en ordre, touche les lettres du plateau dans le bon ordre.', 'En mode Remettre en ordre, Retour arrière retire la dernière lettre.'],
    'À la fin, le mot, son indice et une phrase avec le mot s’affichent.',
  ],
  players: 1,
  hands: 'one',
  categories: ['reflexion'],
  // Nothing moves by itself: there is all the time needed.
  energy: 'calm',
  view: VIEW,
  options: [
    {
      id: 'mode',
      label: 'Mode',
      choices: [
        { value: 'deviner', label: 'Deviner le mot' },
        { value: 'ordonner', label: 'Remettre en ordre' },
      ],
      default: 'deviner',
    },
    {
      id: 'langue',
      label: 'Langue des mots',
      choices: [
        { value: 'fr', label: 'Français' },
        { value: 'en', label: 'Anglais' },
      ],
      default: 'fr',
    },
    {
      id: 'age',
      label: 'Âge',
      choices: [
        { value: 'b57', label: '5-7 ans' },
        { value: 'b810', label: '8-10 ans' },
        { value: 'b11', label: '11 ans et plus' },
        { value: 'adulte', label: 'Adultes' },
        { value: 'tous', label: 'Tous' },
      ],
      default: 'b57',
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

const parseLang = (value: string | undefined): Lang => (value === 'en' ? 'en' : 'fr');
const parseMode = (value: string | undefined): Mode => (value === 'ordonner' ? 'ordonner' : 'deviner');
const parseBand = (value: string | undefined): BandChoice =>
  value === 'b810' || value === 'b11' || value === 'adulte' || value === 'tous' ? value : 'b57';

type DownTarget =
  | { kind: 'key' | 'tile' | 'slot'; index: number }
  | { kind: 'undo'; index: -1 }
  | null;

function create(ctx: GameContext): GameInstance {
  const texts: Texts = fr;
  const lang = parseLang(ctx.options.langue);
  const mode = parseMode(ctx.options.mode);
  const band = parseBand(ctx.options.age);
  const state = createRound(ctx.random, lang, band, mode);

  const status = signal(mode === 'deviner' ? texts.startGuess : texts.startOrder);
  const score = signal(scoreOf(state));
  const outcome = signal<Outcome | null>(null);

  let cursor = 0;
  let pressed = -1;
  let downTarget: DownTarget = null;
  let fallT = 1;
  let popT = 1;
  let popPlain = '';
  let bloomT = 1;
  let endDelay = -1;

  const buildInfo = (): ViewInfo => ({
    state,
    texts,
    cursor,
    pressed,
    fallT,
    popT,
    popPlain,
    bloomT,
  });

  const solid: View3D | null = ctx.options.vue === '3d' ? createView3D(buildInfo) : null;

  const refreshScore = () => {
    score.value = scoreOf(state);
  };

  const beginEnd = () => {
    if (state.won) bloomT = 0;
    endDelay = END_DELAY;
    refreshScore();
  };

  const conclude = (): Outcome => {
    const { word, clue, sentence } = state.entry;
    const detail = ` ${texts.clueLabel} : ${clue} ${texts.sentenceLabel} : ${sentence}`;
    if (state.mode === 'ordonner') {
      return { result: 'won', score: scoreOf(state), message: `${texts.wonOrderMessage(word)}${detail}` };
    }
    return state.won
      ? { result: 'won', score: scoreOf(state), message: `${texts.wonGuessMessage(word)}${detail}` }
      : { result: 'finished', score: scoreOf(state), message: `${texts.lostGuessMessage(word)}${detail}` };
  };

  const doGuess = (letter: string) => {
    const shown = plainForm(letter).toUpperCase();
    const result = guessLetter(state, letter);
    // A petal that falls only rustles. A letter already tried changes nothing.
    ctx.sound?.(result === 'found' ? 'pickup' : result === 'missed' ? 'card' : 'tap');
    if (result === 'found') {
      popT = 0;
      popPlain = plainForm(letter);
      status.value = state.over ? texts.wonGuess : texts.found(shown);
      if (state.over) beginEnd();
      else refreshScore();
    } else if (result === 'missed') {
      fallT = 0;
      status.value = state.over ? texts.lostGuess : texts.missed(shown, petalsLeft(state));
      if (state.over) beginEnd();
      else refreshScore();
    } else if (result === 'already') {
      status.value = texts.already(shown);
    } else if (result === 'invalid') {
      status.value = texts.invalid;
    }
  };

  const doToggle = (tileIndex: number) => {
    const result = toggleTile(state, tileIndex);
    if (result === 'placed') {
      popT = 0;
      popPlain = '';
      ctx.sound?.(state.over ? 'pickup' : isWrongOrder(state) ? 'tap' : 'move');
      if (state.over) {
        status.value = texts.wonOrder;
        beginEnd();
      } else {
        status.value = isWrongOrder(state)
          ? isPlacedRealWord(state)
            ? texts.wrongWord
            : texts.wrongOrder
          : texts.placed;
        refreshScore();
      }
    } else if (result === 'removed') {
      ctx.sound?.('card');
      popT = 1;
      status.value = texts.removed;
      refreshScore();
    }
  };

  const doRemoveLast = () => {
    const removed = removeLast(state);
    ctx.sound?.(removed ? 'card' : 'tap');
    if (removed) {
      popT = 1;
      status.value = texts.removed;
      refreshScore();
    } else {
      status.value = texts.startOrder;
    }
  };

  const targetAt = (x: number, y: number): DownTarget => {
    if (state.mode === 'deviner') {
      const index = keyAt(x, y);
      return index >= 0 ? { kind: 'key', index } : null;
    }
    const tile = trayAt(x, y, state.tray.length);
    if (tile >= 0) return { kind: 'tile', index: tile };
    const slot = slotAt(x, y, state.letters.length);
    if (slot >= 0) return { kind: 'slot', index: slot };
    if (insideUndo(x, y)) return { kind: 'undo', index: -1 };
    return null;
  };

  const sameTarget = (a: DownTarget, b: DownTarget): boolean =>
    a !== null && b !== null && a.kind === b.kind && a.index === b.index;

  const input = (event: InputEvent) => {
    if (outcome.value) return;
    if (event.type === 'action') {
      if (event.phase !== 'down') return;
      if (state.mode === 'deviner') {
        if (event.action === 'up' || event.action === 'down' || event.action === 'left' || event.action === 'right') {
          cursor = moveKeyCursor(cursor, event.action);
        } else if (event.action === 'primary' && !state.over) {
          doGuess(ALPHABET[cursor]);
        }
      } else {
        if (event.action === 'up' || event.action === 'down' || event.action === 'left' || event.action === 'right') {
          cursor = moveTrayCursor(cursor, event.action, state.tray.length);
        } else if (event.action === 'primary' && !state.over) {
          doToggle(cursor);
        } else if (event.action === 'secondary' && !state.over) {
          doRemoveLast();
        }
      }
      return;
    }
    if (event.type === 'swipe') return;
    if (event.phase === 'down') {
      if (state.over) return;
      downTarget = targetAt(event.x, event.y);
      if (downTarget && downTarget.kind === 'slot') pressed = state.placed[downTarget.index] ?? -1;
      else if (downTarget && downTarget.kind !== 'undo') pressed = downTarget.index;
      else pressed = -1;
      // The cursor follows the touch, so a key press right after lands where the finger pointed.
      if (downTarget && (downTarget.kind === 'key' || downTarget.kind === 'tile')) cursor = downTarget.index;
      return;
    }
    if (event.phase === 'cancel') {
      downTarget = null;
      pressed = -1;
      return;
    }
    if (event.phase === 'move') return;
    // Pointer up: the press counts only when it ends on the same target it started on.
    const target = downTarget;
    downTarget = null;
    pressed = -1;
    if (!target || state.over) return;
    if (!sameTarget(target, targetAt(event.x, event.y))) return;
    if (target.kind === 'key') {
      cursor = target.index;
      doGuess(ALPHABET[target.index]);
    } else if (target.kind === 'tile') {
      cursor = target.index;
      doToggle(target.index);
    } else if (target.kind === 'slot') {
      const tile = state.placed[target.index];
      if (tile !== undefined) {
        cursor = tile;
        doToggle(tile);
      } else {
        status.value = texts.startOrder;
      }
    } else {
      doRemoveLast();
    }
  };

  const update = (dt: number) => {
    if (outcome.value) return;
    if (fallT < 1) fallT = Math.min(1, fallT + dt / FALL_TIME);
    if (popT < 1) popT = Math.min(1, popT + dt / POP_TIME);
    if (bloomT < 1) bloomT = Math.min(1, bloomT + dt / BLOOM_TIME);
    if (endDelay > 0) {
      endDelay -= dt;
      if (endDelay <= 0) outcome.value = conclude();
    }
  };

  return {
    status,
    score,
    outcome,
    input,
    update,
    render(r) {
      const info = buildInfo();
      if (solid) solid.drawOver(r, info);
      else {
        drawScene(r, info);
        drawUI(r, info);
      }
    },
    render3d: solid ? (r3) => solid.draw(r3) : undefined,
    dispose() {
      downTarget = null;
      pressed = -1;
    },
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  // Seed 20 in ordering mode is « nez » with tray « nze»: place n, then e, leaving z in the tray.
  // The crop holds the answer slots and the tray row, so the letters stay readable at card size.
  cover: {
    seed: 20,
    options: { mode: 'ordonner' },
    area: { x: 86, y: 252, size: 188 },
    play({ tap, wait }) {
      tap(110, 358);
      tap(250, 358);
      wait(0.4);
    },
  },
};
export default module;
