import { batch, signal } from '@preact/signals';
import type { Chapter, GameContext, GameInstance, GameMeta, GameModule, GameShape, LateView, Outcome } from '../../core/contract';
import { inputKind } from '../../core/words';
import { ScaledRenderer } from '../../gl3d/scaled';
import { readLevel } from '../../platform';
import { type Dive, diverOf, enterRoom, isDrowned, type Landing, landingOf, type Moment, momentOf, type Pace, stepDive, wheelNear } from './dive';
import { createWatcher } from './cues';
import { createFramer } from './framing';
import { hasTablet, readRound, writeRound } from './kept';
import { awayOf, drawAway, drawGauge, drawThumbs, gaugeOf } from './over';
import { LATER } from './part';
import { ROOMS } from './rooms';
import { createSounds } from './sounds';
import { texts } from './texts';
import { createThumbs } from './thumbs';
import { createScene3D, type Neighbours } from './view3d';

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
    { id: 'allure', label: texts.pace, choices: Object.entries(texts.paces).map(([value, label]) => ({ value, label })), default: 'normal' },
    { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
};

/** Steps without a gesture before a help is written, between the way out and the next room, and between two looks at where a jump would end. */
const [HELP, LEAVE, LOOK] = [360, 45, 4];
/** Steps during which it is told, once, that the gauge shows the room. */
const TOLD = 300;
/** Steps during which a sentence that has to be read is shown over the scene. */
const READ = 240;

function create(ctx: GameContext): GameInstance {
  const road = ctx.options.salle === ALL ? ROOMS : ROOMS.filter(({ id }) => id === ctx.options.salle);
  const thumbs = createThumbs();
  const asked = ctx.prepared ?? '';
  const kept = asked ? readRound(asked, road) : null;
  const pace = kept?.pace ?? (ctx.options.allure as Pace);
  const enter = (at: number): Dive => enterRoom(road[at], pace);
  const sounds = createSounds(ctx);
  const first = kept?.place ?? 0;
  let [at, dive] = [first, enter(first)];
  let shape: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } };
  let watcher = createWatcher(dive);
  let landing: Landing | null = null;
  let sea: Moment | undefined = momentOf(dive, dive.state)?.name;
  let [steps, leaving, moved, jumped, turned, asks, reading] = [kept?.steps ?? 0, 0, !!kept, !!kept, false, TOLD, 0];
  /** Steps of this visit, for the helps. */
  let idle = 0;
  // That of a room is hers once she has left it: the sea takes it back with the room.
  let got: readonly string[] = kept?.tablets ?? [];
  const tablets = () => (dive.level.marks.some(({ name }, i) => name === 'piece' && dive.state.taken[i]) ? [...got, road[at].id] : got);
  const all = road.filter(hasTablet).length;
  const named = (): Chapter => ({ name: texts.rooms[road[at].id], count: road.length > 1 ? `${at + 1}/${road.length}` : '' });
  const [status, hint, chapter, outcome] = [signal(asked && !kept ? texts.lost : texts.enter[road[at].id] ?? texts.ready), signal(''), signal(named()), signal<Outcome | null>(null)];
  // From the first to the last moments of a room: the music comes nearer with the sea.
  const tension = signal(0);
  /** True while nothing has to be read: the place shows it, and the sentence is for the screen readers. */
  const written = signal(!(asked && !kept) && !texts.enter[road[at].id]);
  if (!written.value) reading = READ;
  const say = (text: string, shown = false) => batch(() => { [status.value, written.value, reading] = [text, !shown, shown ? READ : 0]; });
  const saves = signal(kept ? asked : '');
  const save = () => { saves.value = at > 0 ? writeRound(road[at].id, { pace, steps, tablets: got }) : ''; };
  // A mouse alone cannot hold two thumbs: at a desk the help speaks of the keys.
  const tell = (words: readonly [touch: string, keys: string] | null) => { hint.value = words ? words[inputKind.value === 'touch' ? 0 : 1] : ''; };

  let framer = createFramer(dive.level.width, dive.level.height);
  // The citadel in section: the room before is above, the next one is below.
  const around = (): Neighbours => { const here = ROOMS.indexOf(road[at]); const [above, below] = [-1, 1].map((by) => ROOMS[here + by] && readLevel(ROOMS[here + by])); return { above, below }; };
  const solid = () => createScene3D(dive, around());
  const shown = signal<'2d' | '3d'>(ctx.options.vue === '2d' ? '2d' : '3d');
  const late = signal<LateView | null>(null);
  /** Shows the flat view, or asks for its file: a round that began in 3D goes on meanwhile, another one waits. */
  const flatten = () => {
    if (LATER.flat) { late.value = null; shown.value = '2d'; return; }
    if (late.peek()?.phase === 'coming') return;
    const held = shown.peek() === '2d';
    late.value = { phase: 'coming', held };
    (ctx.later?.() ?? Promise.reject(new Error('no flat view'))).then(() => { if (late.peek()) flatten(); }).catch((error) => {
      console.warn('The flat view has not come.', error);
      if (late.peek()) late.value = { phase: 'failed', held };
    });
  };
  const show = (view: '2d' | '3d') => { if (view === '2d') flatten(); else { late.value = null; shown.value = '3d'; } };
  if (shown.value === '2d') flatten();
  let asleep = around();
  let scene = solid();
  let still = false;
  const change = (to: number) => { [at, dive, landing] = [to, enter(to), null]; watcher = createWatcher(dive); sea = momentOf(dive, dive.state)?.name; asleep = around(); scene = solid(); framer = createFramer(dive.level.width, dive.level.height); framer.fit(shape); };

  return {
    status, hint, chapter, outcome, tension, written, saves,
    score: signal(null),
    fit(next) {
      if (next.wide !== shape.wide) for (const finger of [0, 1] as const) thumbs.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0, finger });
      shape = next;
      framer.fit(next);
    },
    field: () => [0, 0, shape.width, 0, shape.width, shape.height, 0, shape.height],
    input(event) { if (!outcome.value) thumbs.input(event); },
    update() {
      if (outcome.value || late.peek()?.held) return;
      steps++;
      idle++;
      if (reading > 0 && --reading === 0) written.value = true;
      if (leaving > 0) {
        if (--leaving > 0) return;
        if (at === road.length - 1) {
          const seconds = Math.round(steps / 60);
          const count = texts.won(tablets().length, all, seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`);
          saves.value = '';
          outcome.value = { result: 'won', message: road.length > 1 ? `${texts.end} ${count}` : count };
          return;
        }
        got = tablets();
        change(at + 1);
        save();
        const { id } = road[at];
        chapter.value = named();
        say(texts.enter[id] ?? texts.rooms[id], !!texts.enter[id]);
      }
      const { state } = dive;
      const input = thumbs.step();
      stepDive(dive, state, input, input.use);
      const answer = watcher.step(state, input);
      framer.step(state.hero.x, state.hero.face, thumbs.looks, still, watcher.look, state.hero.y);
      if (answer) { say(texts[answer], true); if (answer === 'shut') ctx.sound?.('bump'); }
      sounds.hear(dive, state);
      moved ||= Math.abs(state.hero.vx) > 1;
      for (const { type, name = '' } of state.events) {
        if (type === 'jump') jumped = true;
        if (name === 'piece') say(texts.tablet);
        if (name === 'lamp') say(texts.bell);
        if (name === 'turned') { turned = true; say(texts.turned); }
      }
      const moment = momentOf(dive, state);
      if (moment?.name !== sea) {
        sea = moment?.name;
        if (sea) say(texts.sea[sea], sea === 'flood');
        if (sea === 'flood') ctx.sound?.('bell');
      }
      if (state.steps % 30 === 0) tension.value = moment?.near ?? 0;
      if (state.steps % LOOK === 0) landing = landingOf(dive, state);
      // Nothing to read for who plays: the place shows what to do, and a help comes only to who has found nothing by then.
      const asking = jumped && asks > 0 && watcher.look === null && !shape.wide && awayOf(framer.now, shape, dive.level) !== null;
      if (thumbs.looks) asks = 0; else if (asking) asks--;
      tell(watcher.floats ? texts.help.float : !moved && idle > HELP ? texts.help.move : moved && !jumped && idle > HELP * 3 ? texts.help.jump : !turned && wheelNear(dive, state) >= 0 && diverOf(state).since > 120 ? texts.help.wheel : asking ? texts.help.look : null);
      if (state.won) leaving = LEAVE;
      else if (isDrowned(dive, state)) { change(at); save(); say(texts.drowned, true); }
    },
    render(r) {
      const pixels = r.pixels ?? 1;
      const uses = wheelNear(dive, dive.state) >= 0;
      still = r.reducedMotion;
      const gauge = gaugeOf(framer.now, shape, shape.wide, pixels, dive.level);
      thumbs.fit(pixels, shape.width, shape.height, uses, shape.wide ? null : { right: 44 / pixels, top: gauge.top, bottom: gauge.bottom });
      if (shown.peek() === '2d') LATER.flat?.(r, dive, dive.state, framer.now, shape, landing, r.reducedMotion, asleep, watcher.now);
      drawGauge(r, dive, dive.state, gauge, hint.peek() === texts.help.look[0] || hint.peek() === texts.help.look[1]);
      drawAway(r, framer.now, shape, dive.level, pixels);
      drawThumbs(r, thumbs, uses, inputKind.peek() === 'touch');
    },
    render3d: (r3) => scene.draw(r3, dive.state, framer.now, landing, shape.wide ? { x: 0, y: 0, width: shape.width, height: shape.height } : r3.free, shape, watcher.now),
    view: {
      shown, late, moved: signal(false),
      ask: flatten,
      show,
      turn(event) { if ('key' in event && event.key === 'switch' && event.phase === 'down') show(shown.peek() === '2d' ? '3d' : '2d'); },
    },
    dispose() {},
  };
}

const module: GameModule = { meta, create, scene: ScaledRenderer, cover: { area: { x: 0, y: 40, size: 360 }, options: { vue: '2d' }, play: ({ press }) => press('right') } };
export default module;
