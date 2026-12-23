import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, Outcome, Rect, TutorialStep } from '../../core/contract';
import { project } from '../../gl3d/picking';
import { SceneRenderer } from '../../gl3d/renderer';
import type { Camera, MutableVec3 } from '../../gl3d/types';
import { createControls, type Way } from './controls';
import { createEffects } from './effects';
import { createEye, locate2D, locate3D, sceneX, sceneZ } from './eye';
import { createHud } from './hud';
import { BUTTON, inside, VIEW } from './layout';
import { createGame, type Game, type GameEvent, isOver, type Point, sectorCount, stepGame } from './rules';
import type { Level, Trip } from './sectors';
import { createSounds } from './sounds';
import { fr as texts, type LessonId, LESSONS } from './texts';
import { createView, flatX, flatY } from './view';
import { createView3D } from './view3d';

const choices = <T extends string>(labels: Record<T, string>) => (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));

const point: MutableVec3 = [0, 0, 0];
const shown3D = (camera: Camera, x: number, y: number, to: Point = { x: 0, y: 0 }): Point => {
  project(camera, sceneX(x), 0, sceneZ(y), point);
  to.x = point[0];
  to.y = point[1];
  return to;
};
const shown2D = (x: number, y: number, to: Point = { x: 0, y: 0 }): Point => {
  to.x = flatX(x);
  to.y = flatY(y);
  return to;
};

/** What each step points at, in metres of the field. */
const AIMS: Record<LessonId, Point | null> = {
  elan: { x: 5, y: 6.5 }, marteau: { x: 5, y: 5 }, cable: { x: 5, y: 7.6 }, phare: { x: 5, y: 4 }, lancer: null, bord: { x: 11.1, y: 9 },
};
const ACTIONS: Record<LessonId, string> = { elan: 'launched', marteau: 'cracked', cable: 'hooked', phare: 'delivered', lancer: 'thrown', bord: 'crossed' };

/** One rectangle for both views: the place is nearly the same in each of them. */
function targetOf(lesson: LessonId): Rect {
  const aim = AIMS[lesson];
  if (!aim) return BUTTON;
  const [a, b] = [shown2D(aim.x, aim.y), shown3D(createEye(), aim.x, aim.y)];
  const half = 26;
  const x = Math.max(0, Math.min(a.x, b.x) - half);
  const y = Math.min(a.y, b.y) - half;
  return { x, y, width: Math.min(VIEW.width, Math.max(a.x, b.x) + half) - x, height: Math.max(a.y, b.y) + half - y };
}

const tutorial = LESSONS.map((lesson): TutorialStep => {
  const [text, keys] = texts.tutorial[lesson];
  return { text, keys, start: { options: { niveau: 'facile' }, prepared: lesson }, target: targetOf(lesson), action: ACTIONS[lesson] };
});

const trips = choices(texts.trips).map((choice) => (choice.value === 'sansfin' ? { ...choice, energy: 'very-lively' as const } : choice));

const meta: GameMeta = {
  id: 'asteroides',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1, // no `hands`: a finger leads the tug while a key uses the line, and has the helm again after the keys
  view: VIEW,
  categories: ['adresse'],
  // The comets keep moving by themselves. A trip ends after five sectors; without an end, the next one always calls.
  energy: 'lively',
  tutorial,
  options: [
    { id: 'voyage', label: texts.options.trip, choices: trips, default: 'proche' },
    { id: 'niveau', label: texts.options.level, choices: choices(texts.levels), default: 'facile' },
    { id: 'pilotage', label: texts.options.steering, choices: choices(texts.ways), default: 'doigt' },
    { id: 'vue', label: texts.options.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
};

/** Seconds during which the status tells what just happened. */
const NOTICE_TIME = 2.4;
/** A shorter chain is not worth a word. */
const LONG_ROW = 4;

/** What an event says, or null. */
function announce(event: GameEvent): string | null {
  switch (event.type) {
    case 'hit': return event.shield ? texts.shieldHeld : texts.hullHit;
    case 'shield': return texts.shieldBack;
    case 'cut': return texts.cut(event.count);
    case 'opened': return texts.surprises[event.surprise];
    case 'delivered': return event.row >= LONG_ROW ? texts.longRow(event.row) : null;
    case 'merged': case 'grabbed': case 'nothing': case 'smuggler': case 'stolen': case 'caught': case 'clear': case 'winning': case 'losing':
      return texts[event.type];
    default: return null;
  }
}

function conclude(game: Game): Outcome {
  const { score, total, index, phase } = game;
  if (phase === 'won') return { result: 'won', score, message: texts.won(total) };
  if (sectorCount(game) === null) return { result: 'finished', score, message: texts.finished(index + 1, total) };
  return { result: 'lost', score, message: texts.lost(index + 1, total) };
}

function create(ctx: GameContext): GameInstance {
  const { voyage, niveau, pilotage, vue } = ctx.options;
  const way = pilotage as Way;
  const game = createGame({ random: ctx.random, level: niveau as Level, trip: voyage as Trip, lesson: ctx.prepared });
  const fx = createEffects(game);
  const sounds = createSounds(ctx.sound);
  const flat = createView(game, fx);
  const solid = vue === '3d' ? createView3D(game, fx) : null;
  const hud = createHud(game, fx, texts);
  const controls = createControls({
    game, way,
    locate: (x, y) => (solid ? locate3D(solid.camera, x, y) : locate2D(x, y)),
    onButton: (x, y) => inside(BUTTON, x, y),
  });
  const place: Point = { x: 0, y: 0 };
  const show = (x: number, y: number) => (solid ? shown3D(solid.camera, x, y, place) : shown2D(x, y, place));

  const status = signal('');
  const hint = signal('');
  const score = signal(0);
  const outcome = signal<Outcome | null>(null);
  let notice = 0;
  /** What the sector says, written again only when a crystal arrives or when another sector opens. */
  const told = { index: -1, brought: -1, name: '', lesson: '', progress: '' };

  const listen = () => {
    if (game.events.length === 0) return;
    for (const event of game.events) {
      fx.hear(event);
      sounds.hear(event);
      ctx.did?.(event.type);
      const text = announce(event);
      if (text === null) continue;
      status.value = text;
      notice = NOTICE_TIME;
    }
    sounds.play();
    game.events.length = 0;
  };
  const sync = () => {
    listen();
    score.value = game.score;
    const { phase, sector } = game;
    if (told.index !== game.index || told.brought !== game.brought) {
      const [name, lesson] = texts.sectors[sector.id];
      Object.assign(told, { index: game.index, brought: game.brought, lesson, name: texts.sector(name, game.index + 1), progress: texts.progress(game.brought, sector.goal) });
    }
    if (phase === 'ready') notice = 0;
    // Each sector says its lesson before it starts, then leaves the player alone.
    hint.value = phase === 'ready' ? told.lesson : '';
    if (notice === 0) status.value = phase === 'ready' ? told.name : told.progress;
    if (isOver(game)) outcome.value = conclude(game);
  };
  sync();

  return {
    status,
    score,
    outcome,
    hint,
    input(event) {
      if (outcome.value) return;
      controls.input(event);
      sync();
    },
    update(dt) {
      if (outcome.value) return;
      stepGame(game, controls.helm, dt);
      notice = Math.max(0, notice - dt);
      sync();
      fx.update(dt);
      solid?.update(dt);
    },
    render(r) {
      if (!solid) flat.draw(r, controls.helm);
      hud.draw(r, controls, way === 'barre', show);
    },
    render3d: solid ? (r3) => solid.draw(r3, controls.helm) : undefined,
    dispose() {},
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  // The tug pulls four crystals away from a lump of clay that has just split.
  cover: {
    seed: 738,
    options: { voyage: 'large', niveau: 'moyen' },
    area: { x: 170, y: 132, size: 190 },
    play({ tap, wait }) {
      tap(253, 163);
      wait(1.2);
      tap(119, 151);
      wait(1.3);
      tap(258, 165);
      wait(1.3);
      tap(270, 241);
      wait(0.9);
    },
  },
};
export default module;
