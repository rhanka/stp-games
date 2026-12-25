/** La corde à sauter: two friends turn a rope, the others jump, and each jump in time plays the next note of a tune. Nobody loses. */
import { signal } from '@preact/signals';
import type { Chapter, GameContext, GameInstance, GameMeta, GameModule, GameShape, InputEvent, Outcome, Rect, TutorialStep } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { box } from './box';
import { outlineOf, type Places, placesOf, UPRIGHT, VIEW, WIDE } from './layout';
import { advance, changeOf, type Event, isMoment, lateOf, type Level, LEVELS, MOMENT, resume, savedOf, start, type State, type Step, touch } from './rules';
import type { Shown } from './scene';
import { type Texts, texts } from './texts';
import { TUNES } from './tunes';
import { createOver, createView2D } from './view';
import { createView3D } from './view3d';
import { taskOf, voice } from './voice';

/** Seconds during which a touch does nothing: who was still jumping does not start again without seeing what has happened. */
const PAUSE = { trip: 0.5, sung: 1 };
/** Seconds of a picture at most: after a longer one the game slows down. See src/core/loop.ts. */
const LONGEST = 0.1;
/** Seconds of the last picture, all the friends together, before the round is over. */
const PARTY = 2.6;
/** Where the second step of the tutorial starts: the rope is at the feet, and waits for the first jump. */
const HELD = 'saute';
function held(): State {
  let { state } = touch(start('facile'));
  while (!isMoment(state)) state = advance(state, 1 / 60).state;
  return advance(state, 0.8 * MOMENT.facile.early).state;
}

const matOf = ({ x, ground, unit }: Places): Rect => ({ x: x - 1.52 * unit, y: ground - 0.6 * unit, width: 3.04 * unit, height: 0.9 * unit });
const LESSON = { options: { niveau: 'facile' } };
const tutorialOf = ({ tutorial }: Texts): TutorialStep[] => tutorial.map(({ text, keys }, i) => ({
  text, keys, target: matOf(UPRIGHT), action: ['start', 'note'][i], ...(i < 2 ? { start: i ? { ...LESSON, prepared: HELD } : LESSON } : {}),
}));
const parseLevel = (value: string | undefined): Level => LEVELS.find((level) => level === value) ?? 'facile';

const meta: GameMeta = {
  id: 'la-corde-a-sauter',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: [...texts.rules],
  players: 1,
  view: VIEW,
  wide: WIDE,
  categories: ['adresse'],
  energy: 'lively',
  options: [
    { id: 'niveau', label: texts.optionLevel, choices: LEVELS.map((value) => ({ value, label: texts.levels[value] })), default: 'facile' },
    { id: 'vue', label: texts.optionView, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
  tutorial: tutorialOf(texts),
};

function create(ctx: GameContext): GameInstance {
  let holds = ctx.prepared === HELD;
  const kept = holds ? held() : ctx.prepared ? resume(ctx.prepared) : null;
  const shown: Shown = { state: kept ?? start(parseLevel(ctx.options.niveau)), places: UPRIGHT, text: '', time: 0, tripped: -Infinity, played: -Infinity, came: -Infinity };
  const status = signal('');
  /** The paper of the scene holds all that is said. */
  const written = signal(true);
  const score = signal(0);
  const outcome = signal<Outcome | null>(null);
  const chapter = signal<Chapter>({ name: '', count: '' });
  const saves = signal('');
  /** Seconds before a touch does something again, then before the end. */
  let wait = 0;
  let party = kept?.step === 'done' ? PARTY : -1;
  /** Steps of the game in the last picture. */
  let steps = 0;
  let drawn = false;

  /** On the paper only: the screen reader would speak over the tune. */
  const show = (text: string) => { shown.text = text; };
  const say = (text: string) => { show(text); status.value = text; };
  const tuneOf = ({ tune }: State) => Math.min(tune, TUNES.length - 1);
  const news = () => {
    const { state } = shown;
    const at = tuneOf(state);
    if (chapter.value.count !== `${at + 1}/${TUNES.length}`) chapter.value = { name: texts.tunes[at], count: `${at + 1}/${TUNES.length}` };
    score.value = state.stars.reduce((all, one) => all + one, 0);
    saves.value = savedOf(state);
  };
  const happened = (event: Event) => {
    const { state } = shown;
    // The rope is the beat: a small noise when it is time to jump, then its note when it is at the feet.
    if (event.kind === 'comes') ctx.sound?.('tap');
    else if (event.kind === 'pass') ctx.sound?.('low', 0, event.note);
    else if (event.kind === 'note') {
      shown.played = shown.time;
      ctx.did?.('note');
      const change = changeOf(state);
      if (change === 0) show(texts.good);
      else say(change > 0 ? texts.quicker : texts.slower);
    } else if (event.kind === 'trip') {
      shown.tripped = shown.time;
      wait = PAUSE.trip;
      ctx.sound?.('thud');
      say(lateOf(state) > MOMENT[state.level].late ? texts.kinder : texts.trip);
    } else if (event.kind === 'sung') {
      wait = PAUSE.sung;
      ctx.sound?.('pickup', 0.4);
      if (state.stars.length === TUNES.length) party = PARTY;
      say(state.stars.length === TUNES.length ? texts.tunes[TUNES.length - 1] : texts.sung(state.stars.at(-1)!));
    }
  };
  const take = ({ state, events }: Step) => {
    shown.state = state;
    for (const event of events) happened(event);
    if (events.length > 0) news();
  };
  const press = () => {
    if (outcome.value || wait > 0 || party >= 0) return;
    holds = false;
    const { step } = shown.state;
    take(touch(shown.state, drawn ? Math.min(steps / 60, LONGEST) : 0));
    if (step === 'sung') {
      shown.came = shown.time;
      news();
      say(texts.start);
    } else if (step === 'wait') {
      show(texts.jump);
      // The next rope at the feet is said again, in the same words.
      status.value = '';
      ctx.did?.('start');
    }
  };

  news();
  say(holds ? texts.jump : party >= 0 ? texts.tunes[TUNES.length - 1] : kept ? texts.resumed(texts.tunes[tuneOf(kept)]) : ctx.prepared ? texts.damaged : texts.start);
  const view3d = ctx.options.vue === '3d' ? createView3D(shown) : null;
  const flat = view3d ? createOver(shown) : createView2D(shown);
  return {
    status, written, score, outcome, chapter, saves,
    task: () => taskOf(shown.state),
    fit(shape: GameShape) { shown.places = placesOf(shape); },
    field: () => outlineOf(shown.places),
    // The steps of the tutorial point at the mat of the upright box.
    target3d: () => matOf(shown.places),
    input(event: InputEvent) {
      if (event.type === 'pointer' ? event.phase === 'down' : event.type === 'action' && event.phase === 'down' && (event.action === 'primary' || event.action === 'up')) press();
    },
    update(dt: number) {
      if (outcome.value) return;
      if (drawn) steps = 0;
      drawn = false;
      steps++;
      shown.time += dt;
      wait = Math.max(0, wait - dt);
      if (!holds) take(advance(shown.state, dt));
      if (party >= 0 && (party -= dt) < 0) {
        outcome.value = { result: 'won', score: score.value, message: texts.won(score.value, 3 * TUNES.length) };
        saves.value = '';
      }
    },
    render(r) {
      drawn = true;
      flat(r);
    },
    render3d: view3d ? (r3) => view3d.draw(r3) : undefined,
    dispose() {},
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  voice,
  cover: {
    box,
    options: { niveau: 'facile', vue: '2d' },
    area: { x: 0, y: 140, size: 336 },
    play({ press, wait }) {
      press('primary');
      wait(2.55);
      press('primary');
      wait(0.2);
    },
  },
};
export default module;
