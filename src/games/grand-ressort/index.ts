import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, GameShape, Outcome, SoundEffect } from '../../core/contract';
import { worded } from '../../core/words';
import { createCamera, type EventType, readLevel, stepCamera } from '../../platform';
import { drawFlat, drawThumbs, drawWound, type Window } from './flat';
import { BAR, LEVELS } from './levels';
import { texts } from './texts';
import { createThumbs } from './thumbs';
import { createToy, feelOf, type Pace, stepToy, woundOf } from './toy';

const VIEW = { width: 360, height: 540 };
const meta: GameMeta = {
  id: 'grand-ressort',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  view: VIEW,
  wide: { height: VIEW.height },
  around: true,
  categories: ['adresse'],
  fingers: 2,
  energy: 'lively',
  draft: true,
  options: [{ id: 'allure', label: texts.pace, choices: Object.entries(texts.paces).map(([value, label]) => ({ value, label })), default: 'normal' }],
};

/** Tiles seen from the top to the bottom, on an upright screen then on a wide one; and those under the ground, for the thumbs. */
const SEEN = { upright: 18, wide: 14.5 };
const UNDER = 4;
const SOUNDS: Partial<Record<EventType, SoundEffect>> = { jump: 'hop', spring: 'whistle', bump: 'bump', hop: 'pop', down: 'error', land: 'step' };

function create(ctx: GameContext): GameInstance {
  const pace = ctx.options.allure as Pace;
  const level = readLevel(LEVELS[0]);
  const feel = feelOf(pace);
  const state = createToy(level, pace, Math.floor(ctx.random() * 1e6));
  const camera = createCamera(state);
  const thumbs = createThumbs();
  const pieces = level.marks.filter(({ name }) => name === 'piece').length;
  const got = () => level.marks.reduce((count, { name }, i) => count + (name === 'piece' && state.taken[i] ? 1 : 0), 0);
  let shape: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } };
  let view: Window = { ...VIEW, tile: VIEW.height / SEEN.upright };
  let [ran, jumped] = [false, false];
  const status = signal(texts.ready);
  const hint = signal(worded(texts.hints.run));
  const outcome = signal<Outcome | null>(null);
  const sight = () => ({ w: view.width / view.tile, h: view.height / view.tile, under: shape.wide ? 1 : UNDER });
  for (let i = 0; i < 300; i++) stepCamera(camera, level, state, sight(), feel.run);

  return {
    status, hint, outcome,
    score: signal(null),
    pulse: { tempo: (4 * 60) / BAR, now: () => (state.steps / 60) * (4 / BAR) },
    fit(next) {
      if (next.wide !== shape.wide) for (const finger of [0, 1] as const) thumbs.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0, finger });
      shape = next;
      view = { width: next.width, height: next.height, tile: next.height / (next.wide ? SEEN.wide : SEEN.upright) };
    },
    field: () => [0, 0, shape.width, 0, shape.width, shape.height, 0, shape.height],
    input(event) { if (!outcome.value) thumbs.input(event); },
    update() {
      if (outcome.value) return;
      const input = thumbs.step();
      stepToy(level, state, input, pace, feel);
      stepCamera(camera, level, state, sight(), feel.run);
      ran ||= Math.abs(state.hero.vx) > 3;
      for (const { type, name } of state.events) {
        if (type === 'jump') jumped = true;
        const sound = type === 'mark' ? (name === 'piece' ? 'pickup' : name === 'lamp' ? 'bell' : 'card') : SOUNDS[type];
        if (sound) ctx.sound?.(sound);
        if (type === 'down') status.value = texts.back;
        if (type === 'mark') status.value = texts.pieces(got(), pieces);
      }
      hint.value = !ran ? worded(texts.hints.run) : !jumped ? worded(texts.hints.jump) : woundOf(state) < 0.12 ? texts.hints.low : '';
      if (state.won) outcome.value = { result: 'won', message: texts.won(got(), pieces, `${Math.round(state.steps / 60)} s`) };
    },
    render(r) {
      const pixels = r.pixels ?? 1;
      thumbs.fit(pixels, Math.min(view.width, view.height) * pixels, view.width / 2);
      drawFlat(r, level, state, camera, view);
      drawWound(r, 14, shape.wide ? shape.over.left + 8 : 12, state);
      drawThumbs(r, thumbs);
    },
    dispose() {},
  };
}

const module: GameModule = { meta, create, cover: { area: { x: 0, y: 120, size: 360 }, play: ({ press }) => press('right') } };
export default module;
