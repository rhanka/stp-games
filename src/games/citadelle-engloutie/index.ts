import { signal } from '@preact/signals';
import type { Chapter, GameContext, GameInstance, GameMeta, GameModule, GameShape, Outcome, SoundEffect } from '../../core/contract';
import { inputKind, type Words, worded } from '../../core/words';
import type { EventType } from '../../platform';
import { type BodyName, createDive, type Dive, diverOf, isDrowned, type Landing, landingOf, stepDive, type TideName, wheelNear } from './dive';
import { drawFlat, drawThumbs, type Place } from './flat';
import { ROOMS } from './rooms';
import { texts } from './texts';
import { createThumbs } from './thumbs';

const VIEW = { width: 360, height: 540 };
/** A round of all the rooms, one after the other. */
const ALL = 'toutes';
const meta: GameMeta = {
  id: 'citadelle-engloutie',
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
  options: [
    { id: 'salle', label: texts.room, choices: [{ value: ALL, label: texts.all }, ...ROOMS.map(({ id }) => ({ value: id, label: texts.rooms[id] }))], default: ALL },
    { id: 'depart', label: texts.body, choices: Object.entries(texts.bodies).map(([value, label]) => ({ value, label })), default: 'vif' },
    { id: 'maree', label: texts.tide, choices: Object.entries(texts.tides).map(([value, label]) => ({ value, label })), default: 'basse' },
  ],
};

/** Steps without a gesture before a help is written, between the way out and the next room, and between two looks at where a jump would end. */
const [HELP, LEAVE, LOOK] = [360, 45, 4];
const SOUNDS: Partial<Record<EventType, SoundEffect>> = { jump: 'hop', land: 'step', bump: 'bump', hold: 'card', down: 'error' };
const MARKS: Readonly<Record<string, SoundEffect>> = { piece: 'pickup', lamp: 'bell', splash: 'pop', crack: 'card', break: 'bump', turned: 'card' };

function create(ctx: GameContext): GameInstance {
  const road = ctx.options.salle === ALL ? ROOMS : ROOMS.filter(({ id }) => id === ctx.options.salle);
  const thumbs = createThumbs();
  const enter = (at: number): Dive => createDive(road[at], ctx.options.depart as BodyName, ctx.options.maree as TideName);
  let [at, dive] = [0, enter(0)];
  let shape: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } };
  let landing: Landing | null = null;
  let [steps, leaving, moved, jumped, turned, tablets] = [0, 0, false, false, false, 0];
  const all = road.reduce((sum, { rows }) => sum + rows.join('').split('T').length - 1, 0);
  const named = (): Chapter => ({ name: texts.rooms[road[at].id], count: road.length > 1 ? `${at + 1}/${road.length}` : '' });
  const [status, hint, chapter, outcome] = [signal(texts.ready), signal(''), signal(named()), signal<Outcome | null>(null)];
  const tell = (words: Words) => { hint.value = worded(words); };

  /** All of the room is in sight: at the top on an upright screen, with the thumbs under it. */
  const placeOf = (): Place => {
    const { width: across, height: up } = dive.level;
    const tile = Math.min(shape.width / across, shape.height / up);
    return { x: (shape.width - tile * across) / 2, y: tile * up + (shape.wide ? (shape.height - tile * up) / 2 : 0), tile };
  };

  return {
    status, hint, chapter, outcome,
    written: signal(true),
    score: signal(null),
    fit(next) {
      if (next.wide !== shape.wide) for (const finger of [0, 1] as const) thumbs.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0, finger });
      shape = next;
    },
    field: () => [0, 0, shape.width, 0, shape.width, shape.height, 0, shape.height],
    input(event) { if (!outcome.value) thumbs.input(event); },
    update() {
      if (outcome.value) return;
      steps++;
      if (leaving > 0) {
        if (--leaving > 0) return;
        if (at === road.length - 1) {
          const seconds = Math.round(steps / 60);
          outcome.value = { result: 'won', message: texts.won(tablets, all, seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`) };
          return;
        }
        dive = enter(++at);
        [chapter.value, status.value, landing] = [named(), texts.rooms[road[at].id], null];
      }
      const { state } = dive;
      const input = thumbs.step();
      stepDive(dive, state, input, input.use);
      moved ||= Math.abs(state.hero.vx) > 1;
      for (const { type, name = '' } of state.events) {
        const sound = type === 'mark' ? MARKS[name] : SOUNDS[type];
        if (sound) ctx.sound?.(sound);
        if (type === 'jump') jumped = true;
        if (type === 'down') status.value = texts.back;
        if (name === 'piece') { tablets++; status.value = texts.tablet; }
        if (name === 'lamp') status.value = texts.bell;
        if (name === 'turned') { turned = true; status.value = texts.turned; }
      }
      if (state.steps % LOOK === 0) landing = landingOf(dive, state);
      // Nothing to read for who plays: the place shows what to do, and a help comes only to who has found nothing by then.
      tell(!moved && steps > HELP ? texts.help.move : moved && !jumped && steps > HELP * 3 ? texts.help.jump : !turned && wheelNear(dive, state) >= 0 && diverOf(state).since > 120 ? texts.help.wheel : '');
      if (state.won) leaving = LEAVE;
      else if (isDrowned(dive, state)) [dive, status.value, landing] = [enter(at), texts.drowned, null];
    },
    render(r) {
      const pixels = r.pixels ?? 1;
      const uses = wheelNear(dive, dive.state) >= 0;
      thumbs.fit(pixels, shape.width, shape.height, uses);
      drawFlat(r, dive, dive.state, placeOf(), landing, r.reducedMotion);
      drawThumbs(r, thumbs, uses, inputKind.peek() === 'touch');
    },
    dispose() {},
  };
}

const module: GameModule = { meta, create, cover: { area: { x: 0, y: 40, size: 360 }, play: ({ press }) => press('right') } };
export default module;
