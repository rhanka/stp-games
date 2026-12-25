import { batch, signal } from '@preact/signals';
import type { Chapter, GameContext, GameInstance, GameMeta, GameModule, GameShape, LateView, Outcome } from '../../core/contract';
import { inputKind } from '../../core/words';
import { ScaledRenderer } from '../../gl3d/scaled';
import { readLevel } from '../../platform';
import { type Dive, diverOf, enterRoom, isDrowned, type Landing, landingOf, type Moment, momentOf, type Pace, stepDive, wheelNear } from './dive';
import { box } from './box';
import { createWatcher } from './cues';
import { createFramer } from './framing';
import { hasTablet, readRound, writeRound } from './kept';
import { againAt, awayOf, drawAgain, drawAway, drawGauge, drawThumbs, gaugeOf } from './over';
import { LATER } from './part';
import { FIRST, ROAD, type Room, type RoomId } from './rooms';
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
  // A narrow message, beside the room: on a phone held flat it would lie over the first ledge.
  wide: { height: VIEW.height, paper: 120 },
  around: true,
  categories: ['adresse'],
  fingers: 2,
  energy: 'lively',
  draft: true,
  options: [
    { id: 'salle', label: texts.room, choices: [{ value: ALL, label: texts.all }, ...ROAD.map((id) => ({ value: id, label: texts.rooms[id] }))], default: ALL },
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
/** Steps without an answer after which a room counts as refused; if it still comes, it is taken. */
const SILENCE = 600;
const roomOf = (id: RoomId): Room | undefined => (id === FIRST.id ? FIRST : LATER.file?.rooms.find((room) => room.id === id));

function create(ctx: GameContext): GameInstance {
  const road = ctx.options.salle === ALL ? ROAD : ROAD.filter((id) => id === ctx.options.salle);
  const thumbs = createThumbs();
  const asked = ctx.prepared ?? '';
  const read = asked ? readRound(asked, road) : null;
  const kept = read === 'gone' ? null : read;
  const pace = kept?.pace ?? (ctx.options.allure as Pace);
  const sounds = createSounds(ctx);
  const first = kept?.place ?? 0;
  // -1: in the first room, because hers has not come yet.
  let at = roomOf(road[first]) ? first : -1;
  let room = roomOf(road[first]) ?? FIRST;
  let dive: Dive = enterRoom(room, pace);
  let shape: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } };
  let watcher = createWatcher(dive);
  let landing: Landing | null = null;
  let sea: Moment | undefined = momentOf(dive, dive.state)?.name;
  let [steps, leaving, moved, jumped, turned, asks, reading] = [kept?.steps ?? 0, 0, !!kept, !!kept, false, TOLD, 0];
  /** Steps of this visit, for the helps. */
  let idle = 0;
  // That of a room is hers once she has left it: the sea takes it back with the room.
  let got: readonly string[] = kept?.tablets ?? [];
  const tablets = () => (dive.level.marks.some(({ name }, i) => name === 'piece' && dive.state.taken[i]) ? [...got, room.id] : got);
  const named = (): Chapter => ({ name: texts.rooms[room.id], count: road.length > 1 ? `${Math.max(0, at) + 1}/${road.length}` : '' });
  const met = () => LATER.file?.words.enter[room.id];
  const [status, hint, chapter, outcome] = [signal(asked && !kept ? (read === 'gone' ? texts.gone : texts.lost) : met() ?? texts.ready), signal(''), signal(named()), signal<Outcome | null>(null)];
  // From the first to the last moments of a room: the music comes nearer with the sea.
  const tension = signal(0);
  /** True while nothing has to be read: the place shows it, and the sentence is for the screen readers. */
  const written = signal(!(asked && !kept) && !met());
  if (!written.value) reading = READ;
  const say = (text: string, shown = false) => batch(() => { [status.value, written.value, reading] = [text, !shown, shown ? READ : 0]; });
  const saves = signal(kept ? asked : '');
  /** Not in the first room, nor in a room played alone: it would begin again at the same door, with nothing more than a new round. */
  const save = () => { saves.value = at > 0 ? writeRound(room.id, { pace, steps, tablets: got }) : ''; };
  // A mouse alone cannot hold two thumbs: at a desk the help speaks of the keys.
  const tell = (words: readonly [touch: string, keys: string] | null) => { hint.value = words ? words[inputKind.value === 'touch' ? 0 : 1] : ''; };

  let framer = createFramer(dive.level.width, dive.level.height);
  // The citadel in section: the room before is above, the next one is below.
  const around = (): Neighbours => { const [above, below] = [-1, 1].map((by) => { const id = ROAD[ROAD.indexOf(room.id) + by]; const other = id && LATER.file && roomOf(id); return other ? readLevel(other) : undefined; }); return { above, below }; };
  const solid = () => createScene3D(dive, around());
  const shown = signal<'2d' | '3d'>(ctx.options.vue === '2d' ? '2d' : '3d');
  const late = signal<LateView | null>(null);
  let asleep = around();
  let scene = solid();
  // The flat view and the other rooms come in one file, asked for with the game.
  let file: 'absent' | 'coming' | 'failed' = 'absent';
  let flat = shown.peek() === '2d';
  /** What waits for a room that is not there: the round stands still. At 0 it has been refused, and the player asks again. */
  let need: { readonly come: () => void; readonly fail: () => void; left: number } | null = null;
  let scale = 1;
  const fail = () => { if (need) { need.left = 0; need.fail(); } };
  const tellLate = () => { late.value = LATER.file || !flat || file === 'absent' ? null : { phase: file, held: shown.peek() === '2d' }; };
  const arrive = () => {
    if (!LATER.file) return refuse(new Error('it is empty'));
    if (flat) shown.value = '2d';
    tellLate();
    // The room below is seen now.
    asleep = around();
    scene = solid();
    const now = need;
    need = null;
    now?.come();
  };
  const refuse = (error: unknown) => {
    console.warn('The flat view and the other rooms have not come.', error);
    file = 'failed';
    tellLate();
    fail();
  };
  const bring = () => {
    if (!LATER.file && file !== 'coming') {
      file = 'coming';
      (ctx.later?.() ?? Promise.reject(new Error('there is no such file'))).then(arrive, refuse);
    }
    tellLate();
  };
  /** At once, for a device that has lost its 3D too: without its file, the round waits and the page says it. */
  const show = (view: '2d' | '3d') => {
    flat = view === '2d';
    shown.value = view;
    if (flat) bring(); else tellLate();
  };
  let still = false;
  /** Into this room, or again from its door. */
  const change = (next: Room) => { room = next; dive = enterRoom(room, pace); landing = null; watcher = createWatcher(dive); sea = momentOf(dive, dive.state)?.name; asleep = around(); scene = solid(); framer = createFramer(dive.level.width, dive.level.height); framer.fit(shape); };
  const go = (to: number) => {
    at = to;
    change(roomOf(road[to])!);
    save();
    chapter.value = named();
    say(met() ?? texts.rooms[room.id], !!met());
  };
  const wait = (come: () => void, fail: () => void) => {
    if (LATER.file) return come();
    need = { come, fail, left: SILENCE };
    tell(null);
    say(texts.coming, true);
    bring();
  };
  if (at < 0) wait(() => go(first), () => { need = null; say(texts.missing, true); });
  else if (!LATER.file) bring();

  return {
    status, hint, chapter, outcome, tension, written, saves,
    score: signal(null),
    fit(next) {
      if (next.wide !== shape.wide) for (const finger of [0, 1] as const) thumbs.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0, finger });
      shape = next;
      framer.fit(next);
    },
    field: () => [0, 0, shape.width, 0, shape.width, shape.height, 0, shape.height],
    input(event) {
      if (outcome.value) return;
      thumbs.input(event);
      if (!need || need.left > 0) return;
      const { x, y, w, h } = againAt(shape, scale);
      const isAsked = event.type === 'pointer' ? event.phase === 'down' && event.x > x && event.x < x + w && event.y > y && event.y < y + h : event.type === 'action' && event.phase === 'down' && event.action === 'primary';
      if (isAsked) wait(need.come, need.fail);
    },
    update() {
      if (outcome.value || late.peek()?.held) return;
      if (need) {
        if (need.left > 0 && --need.left === 0) fail();
        if (need && need.left === 0) tell(texts.help.again);
        return;
      }
      steps++;
      idle++;
      if (reading > 0 && --reading === 0) written.value = true;
      if (leaving > 0) {
        if (--leaving > 0) return;
        if (at === road.length - 1) {
          const seconds = Math.round(steps / 60);
          const marked = road.filter((id) => { const one = roomOf(id); return one && hasTablet(one); });
          const count = texts.won(tablets().filter((id) => marked.some((one) => one === id)).length, marked.length, seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`);
          saves.value = '';
          outcome.value = { result: 'won', message: road.length > 1 ? `${LATER.file?.words.end} ${count}` : count };
          return;
        }
        if (at >= 0) got = tablets();
        const next = at < 0 ? first : at + 1;
        // Left here, the round goes on at the next door.
        if (road.length > 1) saves.value = writeRound(road[next], { pace, steps, tablets: got });
        wait(() => go(next), () => say(texts.absent[inputKind.value === 'touch' ? 0 : 1], true));
        return;
      }
      const { state } = dive;
      const input = thumbs.step();
      stepDive(dive, state, input, input.use);
      const answer = watcher.step(state, input);
      framer.step(state.hero.x, state.hero.face, thumbs.looks, still, watcher.look, state.hero.y);
      if (answer) { say(answer === 'fell' ? texts.fell : LATER.file!.words[answer], true); if (answer === 'shut') ctx.sound?.('bump'); }
      sounds.hear(dive, state);
      moved ||= Math.abs(state.hero.vx) > 1;
      for (const { type, name = '' } of state.events) {
        if (type === 'jump') jumped = true;
        if (name === 'piece') say(LATER.file!.words.tablet);
        if (name === 'lamp') say(texts.bell);
        if (name === 'turned') { turned = true; say(LATER.file!.words.turned); }
      }
      const moment = momentOf(dive, state);
      if (moment?.name !== sea) {
        sea = moment?.name;
        if (sea) say(LATER.file!.words.sea[sea], sea === 'flood');
        if (sea === 'flood') ctx.sound?.('bell');
      }
      if (state.steps % 30 === 0) tension.value = moment?.near ?? 0;
      if (state.steps % LOOK === 0) landing = landingOf(dive, state);
      // Nothing to read for who plays: the place shows what to do, and a help comes only to who has found nothing by then.
      const asking = jumped && asks > 0 && watcher.look === null && !shape.wide && awayOf(framer.now, shape, dive.level) !== null;
      if (thumbs.looks) asks = 0; else if (asking) asks--;
      const words = LATER.file?.words;
      tell(words && watcher.floats ? [words.float, words.float] : !moved && idle > HELP ? texts.help.move : moved && !jumped && idle > HELP * 3 ? texts.help.jump : words && !turned && wheelNear(dive, state) >= 0 && diverOf(state).since > 120 ? words.wheel : asking ? texts.help.look : null);
      if (state.won) leaving = LEAVE;
      else if (isDrowned(dive, state)) { change(room); save(); say(LATER.file!.words.drowned, true); }
    },
    render(r) {
      const pixels = scale = r.pixels ?? 1;
      const uses = wheelNear(dive, dive.state) >= 0;
      still = r.reducedMotion;
      const gauge = gaugeOf(framer.now, shape, shape.wide, pixels, dive.level);
      thumbs.fit(pixels, shape.width, shape.height, uses, shape.wide ? null : { right: 44 / pixels, top: gauge.top, bottom: gauge.bottom });
      if (shown.peek() === '2d') LATER.file?.flat(r, dive, dive.state, framer.now, shape, landing, r.reducedMotion, asleep, watcher.now);
      drawGauge(r, dive, dive.state, gauge, hint.peek() === texts.help.look[0] || hint.peek() === texts.help.look[1]);
      drawAway(r, framer.now, shape, dive.level, pixels);
      if (need?.left === 0) drawAgain(r, shape, pixels, texts.again);
      else drawThumbs(r, thumbs, uses, inputKind.peek() === 'touch');
    },
    render3d: (r3) => scene.draw(r3, dive.state, framer.now, landing, shape.wide ? { x: 0, y: 0, width: shape.width, height: shape.height } : r3.free, shape, watcher.now),
    view: {
      shown, late, moved: signal(false),
      ask: bring,
      show,
      turn(event) {
        if (!('key' in event) || event.key !== 'switch' || event.phase !== 'down') return;
        // Asked for too early, the flat view leaves the round in 3D until it is there; asked for again meanwhile, it is not wanted any more.
        if (shown.peek() === '2d' || (flat && file === 'coming')) return show('3d');
        if (LATER.file) return show('2d');
        flat = true;
        bring();
      },
    },
    dispose() {},
  };
}

const module: GameModule = { meta, create, scene: ScaledRenderer, cover: { area: { x: 0, y: 40, size: 360 }, options: { vue: '2d' }, play: ({ press }) => press('right'), box } };
export default module;
