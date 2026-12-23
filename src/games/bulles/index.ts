import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import type { Theme } from '../../gl/types';
import { createAim, isAiming } from './aim';
import { createEffects } from './effects';
import { drawHud, drawNews, drawWay } from './hud';
import { BASKET, inside, VIEW } from './layout';
import { paletteOf } from './palette';
import {
  createGame, DIFFICULTIES, type Difficulty, type GameEvent, type GameState, isHigh, type Mode, shoot, step, swap, untilTurn,
} from './rules';
import { createSounds } from './sounds';
import { fr as texts } from './texts';
import { LESSONS, tutorial } from './tutorial';
import { createView, locateFlat, pointFlat } from './view';
import { createView3D } from './view3d';

const MODES: readonly Mode[] = ['voyage', 'sansfin'];
const choices = <T extends string>(ids: readonly T[], labels: Record<T, string>) => ids.map((value) => ({ value, label: labels[value] }));

const meta: GameMeta = {
  id: 'bulles',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  // The finger aims and the key shoots: lifted afterwards, the finger would shoot a second time.
  hands: 'one',
  view: VIEW,
  categories: ['adresse', 'reflexion'],
  // The reef and the tide only move after a shot: there is all the time needed to aim.
  energy: 'calm',
  options: [
    { id: 'partie', label: texts.options.mode, choices: choices(MODES, texts.modes), default: 'voyage' },
    {
      id: 'escale', label: texts.options.stage, choices: texts.stages.map((label, i) => ({ value: String(i + 1), label })), default: '1',
      when: { option: 'partie', value: 'voyage' },
    },
    { id: 'niveau', label: texts.options.level, choices: choices(DIFFICULTIES, texts.levels), default: 'facile' },
    { id: 'vue', label: texts.options.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
  tutorial,
};

/** Seconds during which the status tells what just happened. */
const NOTICE_TIME = 2.2;
/** The tip of a reef stays for its first shots. */
const TIP_SHOTS = 4;

/** The state of the round in one line. */
export function describe(state: GameState): string {
  const { level, tide } = state;
  if (state.mode === 'sansfin') return texts.stateEndless(state.descent);
  const left = state.left ?? 0;
  return tide ? texts.stateTide(level + 1, left, isHigh(tide), untilTurn(tide)) : texts.state(level + 1, left);
}

/** What an event says, or null. */
function announce(event: GameEvent): string | null {
  switch (event.type) {
    case 'popped': return texts.freed(event.places[0].kind, event.places.length);
    case 'fell': return texts.fell(event.places.length, event.points);
    case 'swapped': return texts.swapped;
    case 'tide': return event.high ? texts.high : texts.low;
    case 'descended': return texts.descended;
    case 'cleared': return texts.cleared(event.points);
    case 'retry': return texts.retry[event.why];
    default: return null;
  }
}

function conclude(state: GameState): Outcome {
  const { score, freed } = state;
  if (state.mode === 'sansfin') return { result: 'finished', score, message: texts.finished(freed, state.level) };
  return state.won ? { result: 'won', score, message: texts.won(freed) } : { result: 'lost', score, message: texts.lost[state.why] };
}

function create(ctx: GameContext): GameInstance {
  const { partie, escale, niveau, vue } = ctx.options;
  const status = signal('');
  const score = signal<number | null>(0);
  const hint = signal('');
  const outcome = signal<Outcome | null>(null);
  let notice = 0;
  /** Shots of the round when the current reef began. */
  let since = 0;

  const fx = createEffects();
  const sounds = createSounds(ctx.sound);
  let bounced = false;
  const tell = (event: GameEvent) => {
    fx.tell(event);
    sounds.hear(event);
    const text = announce(event);
    if (text !== null) {
      status.value = text;
      notice = NOTICE_TIME;
    }
    switch (event.type) {
      case 'level': // its own state is the news
        since = event.shots;
        notice = 0;
        return;
      case 'shot': bounced = false; return;
      case 'bounced': bounced = true; return;
      case 'landed': if (bounced) ctx.did?.('bounce'); return;
      case 'popped': ctx.did?.('pop'); return;
      case 'fell': ctx.did?.('drop'); return;
      case 'swapped': ctx.did?.('swap'); return;
      case 'tide': ctx.did?.('tide'); return;
      default:
    }
  };
  const state = createGame({
    mode: partie as Mode,
    difficulty: niveau as Difficulty,
    stage: Number(escale) - 1,
    random: ctx.random,
    tell,
    plan: ctx.prepared === undefined ? undefined : LESSONS[Number(ctx.prepared)],
  });

  const aim = createAim(state);
  const { effects } = fx;
  const paletteFor = ({ theme }: { theme: Theme }) => paletteOf(theme);
  const flat = createView(state, effects, aim, paletteFor);
  const solid = vue === '3d' ? createView3D(state, effects, aim) : null;
  const locate = solid ? solid.locate : locateFlat;
  const pointAt = solid ? solid.pointAt : pointFlat;

  const keys = { left: false, right: false };
  /** Where the finger went down: on the basket, on the board, or nowhere. */
  let finger: 'none' | 'basket' | 'board' = 'none';
  const place = { x: 0, y: 0 };
  const pointTo = (x: number, y: number) => {
    pointAt(x, y, place);
    return aim.point(place.x, place.y);
  };
  const sync = () => {
    sounds.play();
    if (notice === 0) status.value = describe(state);
    score.value = state.score;
    const tips = ctx.prepared !== undefined ? '' : state.mode === 'sansfin' ? texts.endlessTip : texts.tips[state.level];
    hint.value = state.shots - since < TIP_SHOTS ? tips : '';
    if (state.phase === 'aim') aim.refresh();
  };
  const exchange = () => {
    if (!swap(state) && state.next < 0) {
      status.value = texts.noSwap;
      notice = NOTICE_TIME;
    }
  };
  sync();

  return {
    status,
    score,
    hint,
    outcome,
    input(event) {
      if (outcome.value) return;
      if (event.type === 'action') {
        const down = event.phase === 'down';
        if (event.action === 'left' || event.action === 'right') keys[event.action] = down;
        else if (!down) return;
        else if (event.action === 'primary') shoot(state);
        else if (event.action === 'up') state.angle = 0;
        else exchange();
      } else if (event.type === 'pointer') {
        const { x, y } = event;
        switch (event.phase) {
          case 'down':
            finger = inside(BASKET, x, y) ? 'basket' : 'board';
            aim.held = finger === 'board' && pointTo(x, y);
            break;
          case 'move':
            // A mouse aims without a button.
            if (finger === 'board') aim.held = pointTo(x, y);
            else if (finger === 'none' && !inside(BASKET, x, y)) pointTo(x, y);
            break;
          case 'up':
            if (finger === 'basket' && inside(BASKET, x, y)) exchange();
            else if (finger === 'board' && pointTo(x, y)) shoot(state);
            finger = 'none';
            aim.held = false;
            break;
          case 'cancel':
            finger = 'none';
            aim.held = false;
        }
      }
      sync();
    },
    update(dt) {
      if (outcome.value) return;
      aim.turn((keys.right ? 1 : 0) - (keys.left ? 1 : 0), dt);
      notice = Math.max(0, notice - dt);
      fx.update(dt);
      step(state, dt);
      sync();
      if (state.phase === 'over') outcome.value = conclude(state);
    },
    render(r) {
      const palette = paletteFor(r);
      if (!solid) flat.draw(r);
      if (isAiming(state)) drawWay(r, palette, state, aim.path, aim.spot, effects.now, locate);
      drawNews(r, palette, state, effects, texts, locate);
      drawHud(r, palette, state, texts);
    },
    render3d: solid ? solid.draw : undefined,
    dispose() {},
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  // The fifth reef, once its first bunch is on the way to the water.
  cover: {
    seed: 4,
    options: { escale: '4' },
    area: { x: 40, y: 34, size: 280 },
    play({ tap, wait }) {
      wait(0.8);
      tap(120, 200);
      wait(0.62);
    },
  },
};
export default module;
