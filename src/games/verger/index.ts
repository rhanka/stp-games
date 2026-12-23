import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome, Renderer } from '../../core/contract';
import type { Theme } from '../../gl/types';
import { SceneRenderer } from '../../gl3d/renderer';
import { boardGeom, buttonRects, hitButton, pointAt, VIEW } from './layout';
import type { BoardGeom } from './layout';
import { FREE_LEVEL, levelById, LEVELS } from './levels';
import {
  adjacent,
  type Fruit,
  goalDone,
  hasPossibleMove,
  hintMove,
  isRipe,
  type Placement,
  type Plan,
  planSwap,
  shuffleBoard,
  type RunState,
  type Stage,
  colOf,
  createRun,
  rowOf,
} from './rules';
import { fr } from './texts';
import { createPalette, drawBoard, drawButtons, drawHud, type DisplayFruit, type Palette } from './view';
import { createView3d, type View3D } from './view3d';

const T = fr;
const SWAP_TIME = 0.16;
const POP_TIME = 0.2;
const FALL_TIME = 0.26;
const SHUFFLE_TIME = 0.3;
const END_TIME = 0.55;
const HINT_AFTER = 8;
const DRAG_MIN = 12;

type Mode = 'aventure' | 'libre';
type Phase = 'idle' | 'swap' | 'pop' | 'fall' | 'shuffle' | 'ending';
type ButtonId = 'prev' | 'next' | 'hint' | 'shuffle';
type Dir = 'up' | 'down' | 'left' | 'right';
type PendingInput =
  // A kept tap or swipe remembers the fruits it was made on, not their cells:
  // the chain may move or gather them before the board rests.
  | { readonly kind: 'tap'; readonly id: number }
  | { readonly kind: 'swap'; readonly aId: number; readonly bId: number }
  | { readonly kind: 'button'; readonly id: ButtonId }
  | { readonly kind: 'action'; readonly action: 'up' | 'down' | 'left' | 'right' | 'primary' | 'secondary' };

const meta: GameMeta = {
  id: 'verger',
  title: fr.title,
  summary: 'Échange les fruits du verger, aligne-les pour les récolter et avance de niveau en niveau.',
  learning: 'Repérer des alignements, anticiper les chutes et prévoir les effets des fruits spéciaux.',
  rules: [
    'Touche un fruit, puis un voisin pour les échanger, ou glisse depuis un fruit vers son voisin.',
    'Aligne trois fruits pareils ou plus : ils sont récoltés, les autres tombent.',
    'Quatre en ligne laissent un fruit fléché qui emporte sa ligne ou sa colonne.',
    'Cinq en ligne laissent une corbeille qui récolte tout un genre de fruit.',
    'Échanger deux fruits spéciaux les combine : à découvrir !',
    'Les caisses se brisent quand le fruit dedans est récolté : libère-les toutes pour finir le niveau.',
    ...fr.rulesOrder,
    ...fr.rulesRipe,
    'Chaque niveau a un but affiché en haut et un nombre limité de coups. Sans coup possible, le plateau se mélange tout doux.',
    ['', 'Au clavier : flèches pour viser, Entrée pour choisir ; X passe du plateau aux boutons.'],
  ],
  players: 1,
  hands: 'one',
  view: VIEW,
  categories: ['reflexion'],
  // Moves are counted, never the time: the orchard waits for the player.
  energy: 'calm',
  options: [
    {
      id: 'mode',
      label: 'Mode',
      choices: [
        { value: 'aventure', label: 'Aventure' },
        { value: 'libre', label: 'Mode libre' },
      ],
      default: 'aventure',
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
    {
      id: 'niveau',
      label: 'Niveau de départ',
      choices: LEVELS.map((level) => ({ value: String(level.id), label: T.levelLabel(level.id, level.name) })),
      default: '1',
      when: { option: 'mode', value: 'aventure' },
    },
  ],
};

const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);
const STEP_OF: Readonly<Record<Dir, readonly [number, number]>> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface DispPos {
  x: number;
  y: number;
  scale: number;
  alpha: number;
}

function placementsOf(state: RunState): Placement[] {
  return state.fruit.flatMap((f, cell) =>
    f ? [{ id: f.id, cell, type: f.type, special: f.special, ripe: isRipe(state, f) }] : [],
  );
}

function posOfCell(state: RunState, cell: number): { x: number; y: number } {
  return { x: colOf(state, cell) + 0.5, y: rowOf(state, cell) + 0.5 };
}

/** A finger on the board, with the fruits that were drawn under it and around it when it landed. */
interface Gesture {
  readonly startX: number;
  readonly startY: number;
  readonly startCell: number;
  /** Id of the fruit drawn under the finger at the press, or -1. */
  readonly fruitId: number;
  /** Ids of the fruits drawn one cell away from the finger at the press, or -1. */
  readonly around: Readonly<Record<Dir, number>>;
}

/** Counters as shown to the player: they move when a harvest lands, not when the swap starts. */
interface ShownCounters {
  score: number;
  gathered: number;
  cratesFreed: number;
  orderIndex: number;
  ripeGot: number;
  moves: number;
}

function goalText(state: RunState, shown: ShownCounters): string {
  switch (state.level.goal.kind) {
    case 'gather':
      return T.gatherGoal(state.level.goal.fruit, shown.gathered, state.level.goal.count);
    case 'free':
      return T.freeGoal(shown.cratesFreed, state.cratesTotal);
    case 'order':
      return T.orderGoal(shown.orderIndex, state.level.goal.order?.length ?? state.level.goal.count);
    case 'ripe':
      return T.ripeGoal(shown.ripeGot, state.level.goal.count);
  }
}

function create(ctx: GameContext): GameInstance {
  const mode: Mode = ctx.options.mode === 'libre' ? 'libre' : 'aventure';
  const is3d = ctx.options.vue === '3d';
  let levelId = mode === 'libre' ? 0 : Number.parseInt(ctx.options.niveau ?? '1', 10) || 1;
  let state: RunState;
  let geom: BoardGeom;
  let solid: View3D | null = null;
  let segTopByCell: number[] = [];

  let phase: Phase = 'idle';
  let phaseT = 0;
  let plan: Plan | null = null;
  let stageIndex = 0;
  /** A chain, or a fruit with a power, is heard once for each swap. */
  let rang = false;
  let swapFrom: Placement[] = [];
  let swapIds: { aId: number; bId: number; aCell: number; bCell: number } | null = null;
  let shuffleFrom: Placement[] = [];
  let pendingOutcome: Outcome | null = null;

  let shown: ShownCounters = { score: 0, gathered: 0, cratesFreed: 0, orderIndex: 0, ripeGot: 0, moves: 0 };
  // Crates as shown: like the counters, they change when a harvest
  // lands, not when the swap starts.
  let shownCrates: number[] = [];
  const syncShown = () => {
    shown.score = state.score;
    shown.gathered = state.gathered;
    shown.cratesFreed = state.cratesFreed;
    shown.orderIndex = state.orderIndex;
    shown.ripeGot = state.ripeGot;
    shown.moves = state.movesLeft;
    if (shownCrates.length !== state.crate.length) shownCrates = [...state.crate];
    else for (let i = 0; i < state.crate.length; i++) shownCrates[i] = state.crate[i];
  };

  let selected: Set<number> = new Set();
  let cursor = -1;
  let kbFocus: ButtonId | 'board' = 'board';
  let hintCells: Set<number> = new Set();
  let hintActive = false;
  let idleT = 0;
  let hintT = 0;

  let noticeText = '';
  let noticeT = 0;
  let bumpCells: number[] = [];
  let bumpT = 0;

  let gesture: Gesture | null = null;
  let pressedCell = -1;
  let pressedButton: ButtonId | null = null;
  // One input made while the board animates is kept and played once it rests.
  let pending: PendingInput | null = null;
  // Whether the last frame was drawn with reduced motion: it then showed the end of the animation.
  let drawnReduced = false;
  let madeMove = false;
  let pendingLeave: ButtonId | null = null;
  let pendingLeaveT = 0;

  const displayPos = new Map<number, DispPos>();
  const displayInfo = new Map<number, { type: number; special: Placement['special']; ripe: boolean }>();
  // Idle frames reuse the last display instead of rebuilding it sixty times a second.
  let displayDirty = true;
  let displayGen = 0;
  let cachedBuilt: DisplayFruit[] | null = null;
  let cachedFinal: { key: string; data: DisplayFruit[] } | null = null;
  let cachedTheme: Theme | null = null;
  let cachedPalette: Palette | null = null;

  const status = signal('');
  const score = signal(0);
  const outcome = signal<Outcome | null>(null);

  const paletteFor = (theme: Theme): Palette => {
    if (theme !== cachedTheme || !cachedPalette) {
      cachedTheme = theme;
      cachedPalette = createPalette(theme);
    }
    return cachedPalette;
  };

  const computeSegTops = () => {
    segTopByCell = Array<number>(state.cols * state.rows).fill(0);
    for (let c = 0; c < state.cols; c++) {
      let top = -1;
      for (let r = 0; r < state.rows; r++) {
        const cell = r * state.cols + c;
        if (state.playable[cell]) {
          if (top < 0) top = r;
          segTopByCell[cell] = top;
        } else top = -1;
      }
    }
  };

  const firstPlayable = () => state.playable.findIndex(Boolean);

  const setLevel = (id: number) => {
    levelId = mode === 'libre' ? 0 : Math.max(1, Math.min(LEVELS.length, id || 1));
    state = createRun(mode === 'libre' ? FREE_LEVEL : levelById(levelId), ctx.random);
    geom = boardGeom(state.cols, state.rows);
    solid = is3d ? createView3d(host) : null;
    computeSegTops();
    phase = 'idle';
    phaseT = 0;
    plan = null;
    stageIndex = 0;
    pending = null;
    madeMove = false;
    pendingLeave = null;
    pendingLeaveT = 0;
    gesture = null;
    pressedButton = null;
    pressedCell = -1;
    pendingOutcome = null;
    selected = new Set();
    hintCells = new Set();
    hintActive = false;
    kbFocus = 'board';
    idleT = 0;
    noticeText = mode === 'libre' ? T.msgFreeMode : '';
    noticeT = mode === 'libre' ? 2.5 : 0;
    displayDirty = true;
    displayGen++;
    cursor = firstPlayable();
    syncShown();
    outcome.value = null;
    score.value = state.score;
    refreshDisplay();
    status.value = mode === 'libre' ? T.msgFreeMode : idleStatus();
  };

  const idleStatus = () =>
    T.statusLine(
      Number.isFinite(shown.moves) ? T.movesLeft(shown.moves) : T.freeMoves,
      mode === 'libre' ? T.freeLabel : goalText(state, shown),
    );

  const computeStatus = (): string => {
    if (outcome.value) return status.value;
    if (noticeT > 0 && noticeText) return noticeText;
    if (hintActive && hintCells.size > 0) return T.msgHint;
    if (phase !== 'idle' && plan && plan.chain > 1 && stageIndex > 0) return T.msgChain(stageIndex + 1);
    return idleStatus();
  };

  const say = (text: string, seconds: number) => {
    noticeText = text;
    noticeT = seconds;
  };

  const clearHint = () => {
    hintCells = new Set();
    hintActive = false;
  };

  const showHint = () => {
    const move = hintMove(state);
    if (!move) return;
    hintCells = new Set([move.a, move.b]);
    hintActive = true;
    hintT = 0;
  };

  const stage = (): Stage | null => plan?.stages[stageIndex] ?? null;

  const setDisplay = (placements: readonly Placement[], place: (p: Placement) => DispPos) => {
    cachedBuilt = null;
    displayPos.clear();
    displayInfo.clear();
    for (const p of placements) {
      displayInfo.set(p.id, { type: p.type, special: p.special, ripe: p.ripe });
      displayPos.set(p.id, place(p));
    }
  };

  const refreshDisplay = () => {
    if (phase === 'idle' && bumpT <= 0 && !displayDirty) return;
    displayDirty = false;
    if (phase === 'swap' && plan && swapIds) {
      const e = easeOut(Math.min(1, phaseT / SWAP_TIME));
      const fromPos = new Map(swapFrom.map((p) => [p.id, posOfCell(state, p.cell)]));
      const aFrom = fromPos.get(swapIds.aId) as { x: number; y: number };
      const bFrom = fromPos.get(swapIds.bId) as { x: number; y: number };
      const aTo = posOfCell(state, swapIds.bCell);
      const bTo = posOfCell(state, swapIds.aCell);
      setDisplay(swapFrom, (p) => {
        if (p.id === swapIds?.aId) return { x: lerp(aFrom.x, aTo.x, e), y: lerp(aFrom.y, aTo.y, e), scale: 1, alpha: 1 };
        if (p.id === swapIds?.bId) return { x: lerp(bFrom.x, bTo.x, e), y: lerp(bFrom.y, bTo.y, e), scale: 1, alpha: 1 };
        const pos = fromPos.get(p.id) as { x: number; y: number };
        return { x: pos.x, y: pos.y, scale: 1, alpha: 1 };
      });
    } else if ((phase === 'pop' || phase === 'fall') && stage()) {
      const st = stage() as Stage;
      if (phase === 'pop') {
        const e = easeOut(Math.min(1, phaseT / POP_TIME));
        const clearedCells = new Set(st.cleared);
        const createdById = new Map(st.created.map((c) => [c.id, c.kind]));
        setDisplay(st.placementBefore, (p) => {
          const pos = posOfCell(state, p.cell);
          if (clearedCells.has(p.cell)) return { ...pos, scale: Math.max(0.05, 1 - e * 0.9), alpha: 1 - e };
          if (createdById.has(p.id)) {
            displayInfo.set(p.id, { type: p.type, special: createdById.get(p.id) as Placement['special'], ripe: p.ripe });
            return { ...pos, scale: 0.4 + 0.6 * e, alpha: 1 };
          }
          return { ...pos, scale: 1, alpha: 1 };
        });
      } else {
        const raw = Math.min(1, phaseT / FALL_TIME);
        const e = raw * raw;
        const beforeById = new Map(st.placementBefore.map((p) => [p.id, p]));
        const spawnedBySegment = new Map<number, Placement[]>();
        for (const p of st.placementAfter) {
          if (!beforeById.has(p.id)) {
            const seg = segTopByCell[p.cell] * 100 + colOf(state, p.cell);
            spawnedBySegment.set(seg, [...(spawnedBySegment.get(seg) ?? []), p]);
          }
        }
        const spawnStart = new Map<number, number>();
        for (const group of spawnedBySegment.values()) {
          const sorted = [...group].sort((x, y) => rowOf(state, x.cell) - rowOf(state, y.cell));
          sorted.forEach((p, i) => {
            const segTop = segTopByCell[p.cell];
            spawnStart.set(p.id, segTop - 1 - (sorted.length - 1 - i));
          });
        }
        setDisplay(st.placementAfter, (p) => {
          const to = posOfCell(state, p.cell);
          const before = beforeById.get(p.id);
          if (before) {
            const from = posOfCell(state, before.cell);
            return { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), scale: 1, alpha: 1 };
          }
          const startY = (spawnStart.get(p.id) ?? rowOf(state, p.cell) - 2) + 0.5;
          return { x: to.x, y: lerp(startY, to.y, e), scale: 1, alpha: 1 };
        });
      }
    } else if (phase === 'shuffle') {
      const e = easeOut(Math.min(1, phaseT / SHUFFLE_TIME));
      const beforeById = new Map(shuffleFrom.map((p) => [p.id, p]));
      setDisplay(placementsOf(state), (p) => {
        const to = posOfCell(state, p.cell);
        const before = beforeById.get(p.id);
        if (!before) return { ...to, scale: 1, alpha: 1 };
        const from = posOfCell(state, before.cell);
        return { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), scale: 1, alpha: 1 };
      });
    } else {
      setDisplay(placementsOf(state), (p) => ({ ...posOfCell(state, p.cell), scale: 1, alpha: 1 }));
    }
    if (bumpT > 0 && bumpCells.length) {
      const offset = Math.sin((bumpT / 0.22) * Math.PI) * 0.14 * (bumpCells.length ? 1 : 0);
      for (const cell of bumpCells) {
        const f = state.fruit[cell];
        const pos = f ? displayPos.get(f.id) : undefined;
        if (pos) pos.x += offset;
      }
    }
  };

  const buildDisplay = (finalState: boolean): DisplayFruit[] => {
    if (finalState) return finalDisplay();
    if (cachedBuilt) return cachedBuilt;
    cachedBuilt = [...displayPos.entries()].flatMap(([id, pos]) => {
      const info = displayInfo.get(id);
      if (!info || pos.alpha <= 0.02) return [];
      return [{ id, type: info.type, special: info.special, x: pos.x, y: pos.y, scale: pos.scale, alpha: pos.alpha, ripe: info.ripe }];
    });
    return cachedBuilt;
  };

  const finalDisplay = (): DisplayFruit[] => {
    const key = `${displayGen}|${phase}|${stageIndex}`;
    if (cachedFinal?.key === key) return cachedFinal.data;
    let placements: readonly Placement[];
    if (phase === 'swap' && stage()) placements = stage()?.placementBefore ?? placementsOf(state);
    else if (phase === 'pop' && stage()) {
      const st = stage() as Stage;
      const createdById = new Map(st.created.map((c) => [c.id, c.kind]));
      placements = st.placementBefore.flatMap((p) => {
        if (st.cleared.includes(p.cell)) return [];
        const kind = createdById.get(p.id);
        return [kind ? { ...p, special: kind } : p];
      });
    } else if (phase === 'fall' && stage()) placements = stage()?.placementAfter ?? placementsOf(state);
    else placements = placementsOf(state);
    const data = placements.map((p) => {
      const pos = posOfCell(state, p.cell);
      return { id: p.id, type: p.type, special: p.special, x: pos.x, y: pos.y, scale: 1, alpha: 1, ripe: p.ripe };
    });
    cachedFinal = { key, data };
    return data;
  };

  const host = {
    state: () => state,
    display: () => buildDisplay(false),
    finalDisplay: () => finalDisplay(),
    geom: () => geom,
    selected: () => selected,
    cursor: () => cursor,
    hint: () => hintCells,
    pressed: () => pressedCell,
    crates: () => shownCrates,
  };

  const finishPlan = () => {
    syncShown();
    displayGen++;
    displayDirty = true; // the last fall frame is still mid-air; rebuild once at rest
    plan = null;
    selected = new Set();
    if (mode === 'aventure' && goalDone(state)) {
      pending = null;
      pendingOutcome = { result: 'won', score: state.score, message: T.msgWin(state.level.id, state.level.name) };
      phase = 'ending';
      phaseT = 0;
      return;
    }
    if (mode === 'aventure' && Number.isFinite(state.movesLeft) && state.movesLeft <= 0) {
      pending = null;
      pendingOutcome = { result: 'lost', score: state.score, message: T.msgLose(state.level.id, state.level.name) };
      phase = 'ending';
      phaseT = 0;
      return;
    }
    if (!hasPossibleMove(state)) {
      shuffleFrom = placementsOf(state);
      if (shuffleBoard(state, ctx.random)) {
        displayGen++;
        phase = 'shuffle';
        phaseT = 0;
        say(T.msgShuffle, 2.2);
        ctx.sound?.('card');
        return;
      }
    }
    phase = 'idle';
    phaseT = 0;
    idleT = 0;
  };

  const planMessage = (p: Plan): string | null => {
    if (p.kind === 'combo' || p.kind === 'basketCombo') return T.msgCombo;
    if (p.kind === 'basket') return T.msgBasket;
    if (p.chain > 1) return T.msgChain(p.chain);
    // A created special has not fired yet: say it was born, not what it will do.
    if (p.created.length > 0) return T.msgSpecialBorn;
    return null;
  };

  /** Says what a stage does as its gathering starts, not before. */
  const announceStage = (st: Stage) => {
    if (st.fired.includes('basket')) say(T.msgBasket, 1.8);
    else if (st.fired.includes('row')) say(T.msgSpecialLine, 1.8);
    else if (st.fired.includes('col')) say(T.msgSpecialColumn, 1.8);
    if (rang) return;
    rang = st.fired.length > 0 || stageIndex > 0;
    ctx.sound?.(rang ? 'step' : 'pop');
  };

  const trySwap = (a: number, b: number): boolean => {
    if (phase !== 'idle') {
      say(T.msgBusy, 1);
      return false;
    }
    const fa = state.fruit[a] as Fruit;
    const fb = state.fruit[b] as Fruit;
    const from = placementsOf(state);
    const result = planSwap(state, { a, b }, ctx.random, true);
    if (!result) {
      bumpCells = [a, b];
      bumpT = 0.22;
      selected = new Set([a]);
      cursor = a;
      say(T.msgInvalid, 1.8);
      ctx.sound?.('error');
      idleT = 0;
      return false;
    }
    plan = result;
    rang = false;
    displayGen++;
    madeMove = true;
    pendingLeave = null;
    pendingLeaveT = 0;
    stageIndex = 0;
    swapFrom = from;
    swapIds = { aId: fa.id, bId: fb.id, aCell: a, bCell: b };
    selected = new Set();
    clearHint();
    cursor = b;
    phase = 'swap';
    phaseT = 0;
    idleT = 0;
    const message = planMessage(result);
    if (message) say(message, 1.8);
    return true;
  };

  const neighbourIn = (cell: number, dir: Dir): number => {
    const nc = colOf(state, cell) + STEP_OF[dir][0];
    const nr = rowOf(state, cell) + STEP_OF[dir][1];
    if (nc < 0 || nr < 0 || nc >= state.cols || nr >= state.rows) return -1;
    const at = nr * state.cols + nc;
    return state.playable[at] ? at : -1;
  };

  const tapCell = (cell: number) => {
    if (selected.has(cell)) {
      ctx.sound?.('tap');
      selected = new Set();
      return;
    }
    if (selected.size === 1) {
      const [only] = [...selected];
      if (adjacent(state, only, cell)) {
        trySwap(only, cell);
        return;
      }
    }
    selected = new Set([cell]);
    cursor = cell;
    say(T.msgSelected, 1.4);
    ctx.sound?.('tap');
  };

  const activateButton = (id: ButtonId) => {
    if (phase !== 'idle') {
      say(T.msgBusy, 1);
      return;
    }
    idleT = 0;
    noticeT = 0;
    if (id === 'hint' || id === 'shuffle') {
      pendingLeave = null;
      pendingLeaveT = 0;
    }
    if (id === 'hint') {
      showHint();
      if (hintCells.size === 0) say(T.msgShuffle, 1.8);
    } else if (id === 'shuffle') {
      shuffleFrom = placementsOf(state);
      if (shuffleBoard(state, ctx.random)) {
        selected = new Set(); // the chosen fruit has left its cell
        displayGen++;
        phase = 'shuffle';
        phaseT = 0;
        say(T.msgShuffleManual, 2.2);
        ctx.sound?.('card');
      }
    } else if ((id === 'prev' || id === 'next') && mode === 'aventure') {
      // Leaving a level once play has started takes a second tap.
      if (madeMove && pendingLeave !== id) {
        pendingLeave = id;
        pendingLeaveT = 3;
        say(T.msgLeave, 3);
        return;
      }
      pendingLeave = null;
      pendingLeaveT = 0;
      setLevel(levelNeighbour(id));
    }
  };

  const focusableButtons = (): ButtonId[] => {
    const rects = buttonRects(mode);
    return (['prev', 'hint', 'next', 'shuffle'] as const).filter((id) => rects[id].width > 0);
  };

  const buttonLabel = (id: ButtonId): string =>
    id === 'prev' ? T.prevButton : id === 'next' ? T.nextButton : id === 'hint' ? T.hintButton : T.shuffleButton;

  const cycleFocus = (step: 1 | -1) => {
    const order: (ButtonId | 'board')[] = ['board', ...focusableButtons()];
    const at = order.indexOf(kbFocus);
    kbFocus = order[(at + step + order.length) % order.length];
    if (kbFocus === 'board') {
      selected = new Set();
      clearHint();
      say(T.msgFocusBoard, 1.6);
    } else {
      say(T.msgFocusButton(buttonLabel(kbFocus)), 1.6);
    }
  };

  const buttonAt = (x: number, y: number): ButtonId | null => {
    const rects = buttonRects(mode);
    for (const id of ['prev', 'next', 'hint', 'shuffle'] as const) {
      if (hitButton(rects[id], x, y)) return id;
    }
    return null;
  };

  /** Point of the board under the finger, in fractional cells, or null outside its playable cells. */
  const boardPoint = (x: number, y: number): { x: number; y: number; cell: number } | null => {
    const at = solid ? solid.boardPoint(x, y) : pointAt(geom, x, y);
    if (!at) return null;
    const cell = Math.floor(at.y) * state.cols + Math.floor(at.x);
    return state.playable[cell] ? { ...at, cell } : null;
  };

  /**
   * Id of the one fruit drawn over a board point, or -1. Mid-animation this is
   * the fruit in the picture, not the one bound for that cell; where two fruits
   * cross, nobody can tell which one was meant, so neither is taken.
   */
  const drawnFruitAt = (x: number, y: number): number => {
    let found = -1;
    for (const f of buildDisplay(drawnReduced)) {
      const dx = x - f.x;
      const dy = y - f.y;
      if (dx < -0.5 || dx >= 0.5 || dy < -0.5 || dy >= 0.5) continue;
      if (found >= 0) return -1;
      found = f.id;
    }
    return found;
  };

  /** Notes, at the press, which fruits the player has under the finger and beside it. */
  const startGesture = (startX: number, startY: number): Gesture => {
    const at = boardPoint(startX, startY);
    const seen = (dir: Dir | null): number => {
      const cell = at && dir ? neighbourIn(at.cell, dir) : (at?.cell ?? -1);
      if (!at || cell < 0) return -1;
      // At rest the cell says it all, a refused swap's little shake included.
      if (phase === 'idle') return state.fruit[cell]?.id ?? -1;
      const [dx, dy] = dir ? STEP_OF[dir] : [0, 0];
      return drawnFruitAt(at.x + dx, at.y + dy);
    };
    return {
      startX,
      startY,
      startCell: at?.cell ?? -1,
      fruitId: seen(null),
      around: { up: seen('up'), down: seen('down'), left: seen('left'), right: seen('right') },
    };
  };

  /** Direction of a drag, or null while it is too short to be more than a tap. */
  const dragDir = (g: Gesture, x: number, y: number): Dir | null => {
    const dx = x - g.startX;
    const dy = y - g.startY;
    if (Math.hypot(dx, dy) < Math.max(DRAG_MIN, geom.cell * 0.28)) return null;
    return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
  };

  const cellOfFruit = (id: number): number => (id < 0 ? -1 : state.fruit.findIndex((f) => f?.id === id));

  /** Plays on the fruits noted at the press. A fruit that has gone, or a pair that has parted, plays nothing. */
  const playSeen = (p: Extract<PendingInput, { kind: 'tap' | 'swap' }>) => {
    if (p.kind === 'tap') {
      const cell = cellOfFruit(p.id);
      if (cell >= 0) tapCell(cell);
      return;
    }
    const a = cellOfFruit(p.aId);
    const b = cellOfFruit(p.bId);
    if (a < 0 || b < 0 || !adjacent(state, a, b)) return;
    selected = new Set([a]);
    trySwap(a, b);
  };

  const queueInput = (p: PendingInput) => {
    pending = p;
    say(T.msgQueued, 1.2);
  };

  const replayPending = (p: PendingInput) => {
    if (p.kind === 'tap' || p.kind === 'swap') {
      playSeen(p);
    } else if (p.kind === 'button') {
      activateButton(p.id);
    } else {
      input({ type: 'action', action: p.action, phase: 'down' });
    }
  };

  const levelNeighbour = (id: ButtonId): number =>
    id === 'next'
      ? levelId + 1 > LEVELS.length
        ? 1
        : levelId + 1
      : levelId - 1 < 1
        ? LEVELS.length
        : levelId - 1;

  const input = (event: InputEvent) => {
    // The session ends the round at the outcome and forwards no more input:
    // replaying (the same level) and choosing the next one are its business.
    if (outcome.value) return;
    if (event.type === 'action') {
      if (event.phase === 'up') return;
      idleT = 0;
      if (phase !== 'idle') {
        queueInput({ kind: 'action', action: event.action });
        return;
      }
      if (event.action === 'secondary') {
        cycleFocus(1);
        return;
      }
      if (kbFocus !== 'board') {
        if (event.action === 'primary') {
          activateButton(kbFocus);
          return;
        }
        cycleFocus(event.action === 'right' || event.action === 'down' ? 1 : -1);
        return;
      }
      clearHint();
      if (event.action === 'primary') {
        if (cursor >= 0 && state.playable[cursor]) {
          ctx.sound?.('tap');
          if (selected.has(cursor)) selected = new Set();
          else {
            selected = new Set([cursor]);
            say(T.msgSelected, 1.4);
          }
        }
        return;
      }
      const dir = event.action;
      if (selected.size === 1) {
        const [only] = [...selected];
        const target = neighbourIn(only, dir);
        if (target < 0) {
          bumpCells = [only];
          bumpT = 0.22;
          say(T.msgEdge, 1.2);
          ctx.sound?.('error');
          return;
        }
        trySwap(only, target);
        return;
      }
      const target = cursor >= 0 ? neighbourIn(cursor, dir) : -1;
      if (target < 0) {
        say(T.msgEdge, 1.2);
        return;
      }
      cursor = target;
      return;
    }
    if (event.type === 'swipe') return;
    // Pointer. Hover moves do nothing; what is pressed is what the release plays.
    if (event.phase === 'down') {
      idleT = 0;
      clearHint();
      const button = buttonAt(event.x, event.y);
      if (button) {
        kbFocus = button;
        pressedButton = button;
        gesture = null;
        pressedCell = -1;
        return;
      }
      pressedButton = null;
      gesture = startGesture(event.x, event.y);
      pressedCell = gesture.startCell;
      if (phase === 'idle') {
        kbFocus = 'board';
        if (pressedCell >= 0) cursor = pressedCell;
      }
      return;
    }
    if (event.phase === 'move') {
      if (!gesture || gesture.startCell < 0) return;
      const dir = dragDir(gesture, event.x, event.y);
      const target = dir ? neighbourIn(gesture.startCell, dir) : -1;
      pressedCell = target >= 0 ? target : gesture.startCell;
      return;
    }
    if (event.phase === 'cancel') {
      gesture = null;
      pressedCell = -1;
      pressedButton = null;
      return;
    }
    // up
    pressedCell = -1;
    if (pressedButton) {
      const id = pressedButton;
      pressedButton = null;
      if (buttonAt(event.x, event.y) !== id) return;
      if (phase === 'idle') activateButton(id);
      else queueInput({ kind: 'button', id });
      return;
    }
    if (!gesture) return;
    const done = gesture;
    gesture = null;
    if (done.startCell < 0) {
      if (phase === 'idle') say(T.msgTapFruit, 1.4);
      return;
    }
    // The release says tap or swipe, and which way: a drag that came back to
    // its start is a tap. The fruits are those seen at the press.
    const dir = dragDir(done, event.x, event.y);
    if (dir && neighbourIn(done.startCell, dir) < 0) {
      const cell = cellOfFruit(done.fruitId);
      if (phase === 'idle' && cell >= 0) {
        bumpCells = [cell];
        bumpT = 0.22;
        say(T.msgEdge, 1.2);
        ctx.sound?.('error');
      }
      return;
    }
    if (done.fruitId < 0 || (dir && done.around[dir] < 0)) return;
    const play = dir
      ? ({ kind: 'swap', aId: done.fruitId, bId: done.around[dir] } as const)
      : ({ kind: 'tap', id: done.fruitId } as const);
    if (phase === 'idle') playSeen(play);
    else queueInput(play);
  };

  const update = (dt: number) => {
    if (outcome.value) return;
    score.value = shown.score;
    if (noticeT > 0) noticeT = Math.max(0, noticeT - dt);
    if (pendingLeaveT > 0) {
      pendingLeaveT = Math.max(0, pendingLeaveT - dt);
      if (pendingLeaveT === 0) pendingLeave = null;
    }
    if (bumpT > 0) {
      bumpT = Math.max(0, bumpT - dt);
      if (bumpT === 0) displayDirty = true; // drop the bump offset
    }
    if (phase !== 'idle') {
      phaseT += dt;
      let guard = 0;
      while (guard++ < 8) {
        if (phase === 'swap' && phaseT >= SWAP_TIME) {
          phase = 'pop';
          phaseT -= SWAP_TIME;
          shown.moves = state.movesLeft;
          if (stage()) announceStage(stage() as Stage);
        } else if (phase === 'pop' && phaseT >= POP_TIME) {
          phase = 'fall';
          phaseT -= POP_TIME;
          // The harvest has been gathered: only now do score, goal and crates move.
          const st = stage();
          if (st) {
            shown.score = st.scoreAfter;
            shown.gathered = st.gatheredAfter;
            shown.cratesFreed = st.cratesFreedAfter;
            shown.orderIndex = st.orderAfter;
            shown.ripeGot = st.ripeGotAfter;
            for (const cell of st.cratesBrokenAt) if (shownCrates[cell] > 0) shownCrates[cell]--;
          }
        } else if (phase === 'fall' && phaseT >= FALL_TIME) {
          phaseT -= FALL_TIME;
          stageIndex++;
          if (plan && stageIndex < plan.stages.length) {
            phase = 'pop';
            if (stage()) announceStage(stage() as Stage);
          } else {
            finishPlan();
            break;
          }
        } else if (phase === 'shuffle' && phaseT >= SHUFFLE_TIME) {
          displayDirty = true;
          syncShown();
          phase = 'idle';
          phaseT = 0;
          idleT = 0;
          // A shuffle gathers nothing, so it cannot finish a level; kept general.
          if (mode === 'aventure' && goalDone(state)) {
            pending = null;
            pendingOutcome = { result: 'won', score: state.score, message: T.msgWin(state.level.id, state.level.name) };
            phase = 'ending';
            phaseT = 0;
          }
        } else if (phase === 'ending' && phaseT >= END_TIME) {
          // A key kept during the last chain dies here: replaying it after
          // the outcome is set would erase the win it lands on.
          pending = null;
          if (pendingOutcome) outcome.value = pendingOutcome;
          phase = 'idle';
          phaseT = 0;
        } else break;
      }
    } else {
      syncShown();
      phaseT = 0;
      idleT += dt;
      hintT += dt;
      if (idleT >= HINT_AFTER && !hintActive) showHint();
    }
    refreshDisplay();
    status.value = computeStatus();
    if (phase === 'idle' && pending && !outcome.value && !pendingOutcome) {
      const kept = pending;
      pending = null;
      replayPending(kept);
    }
  };

  const render = (r: Renderer) => {
    const palette = paletteFor(r.theme);
    drawnReduced = r.reducedMotion;
    if (!solid) r.clear();
    const hudInfo = {
      levelText: mode === 'libre' ? T.freeLabel : T.levelShort(state.level.id),
      goalText: mode === 'libre' ? T.freeMoves : goalText(state, shown),
      movesText: Number.isFinite(shown.moves) ? T.movesLeft(shown.moves) : String(shown.score),
      goalFruit:
        mode === 'aventure' && state.level.goal.kind === 'gather'
          ? state.level.goal.fruit
          : mode === 'aventure' && state.level.goal.kind === 'order'
            ? (state.level.goal.order?.[shown.orderIndex] ?? -1)
            : -1,
    };
    if (!solid) {
      drawBoard(r, palette, state, buildDisplay(r.reducedMotion), geom, {
        selected,
        cursor,
        hint: hintCells,
        hintPulse: r.reducedMotion ? 0.5 : (hintT * 1.6) % 1,
        pressedCell,
        crates: shownCrates,
      });
    }
    drawHud(r, palette, hudInfo);
    drawButtons(r, palette, T, mode, pressedButton, kbFocus === 'board' ? null : kbFocus);
  };

  setLevel(levelId);

  const game: GameInstance = {
    status,
    score,
    outcome,
    input,
    update,
    render,
    dispose: () => {
      gesture = null;
      pending = null;
      pressedCell = -1;
      pressedButton = null;
    },
  };
  if (solid)
    game.render3d = (r3) => {
      drawnReduced = r3.reducedMotion;
      solid?.draw(r3);
    };
  return game;
}

const module: GameModule = { meta, create, scene: SceneRenderer };
export default module;
