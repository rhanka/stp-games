import { computed, signal } from '@preact/signals';
import type { GameContext, GameInstance, GameModule, GameShape, Outcome } from '../../core/contract';
import { worded } from '../../core/words';
import { box } from './box';
import { coverPicture } from './picture';
import { CORNE_BLEUE, MARKS } from './corneBleue';
import { createPlay } from './descent/play';
import { RaceRenderer, RunRenderer } from './descent/render';
import { createHorizon, retainRigs, rigLoadFailed } from './descent/rigs';
import { createHand } from './hand';
import { drawHud } from './hud';
import { FIRST, type Level, LEVELS } from './levels';
import { after, recall, written } from './memory';
import { createRace, DT, idle, type Race, stand, step } from './race';
import { buildTrack, type Track } from './ribbon';
import { isRider, RIDER_IDS, type RiderId } from './riders';
import { createShow } from './show';
import { createSounds } from './sounds';
import { figureName, texts, type Tip } from './texts';

const VIEW = { width: 390, height: 620 };
/** Seconds of the board at the finish before the page tells the result; a touch ends it after the first ones. */
const BOARD = 6, LEAST = 1.6;
/** Races in which the words of help are shown. */
const HELPED = 3;
/** The flat picture of the catalogue, without a scene. */
const COVER = 'dessin';
/** A lesson can jump to an unprepared stretch of snow. */
const CLOUD = { seconds: .4, color: [.91, .88, .96] } as const;
export const courses = { 'corne-bleue': CORNE_BLEUE } as const;
export type Course = keyof typeof courses;
export const firstCourse: Course = 'corne-bleue';
export const isCourse = (id: unknown): id is Course => typeof id === 'string' && Object.hasOwn(courses, id);
const built = new Map<Course, Track>();
const track = (course: Course) => {
  let found = built.get(course);
  if (!found) { found = buildTrack(courses[course]); built.set(course, found); }
  return found;
};

/** The lessons: where each one begins and ends, and what ends it. The mountain waits for the hand; a rider who passes the end without the gesture is put back. */
const LESSONS: Readonly<Record<string, { way: string; s: number; vs: number; a?: number; va?: number; gauge: number; until: number; /** Begins over the snow, in the flight of the next leap. */ over?: true; done(race: Race): boolean }>> = {
  turn: { way: 'top', s: 70, vs: 13, gauge: 0, until: 320, done: ({ riders: [me] }) => !me.air && Math.abs(me.edge) > .7 && Math.abs(me.va) > 2 },
  jump: { way: 'end', s: 1031, vs: 20, gauge: 0, until: 1195, done: ({ riders: [me] }) => me.air && me.airTime > .25 && me.pushed >= 9 && me.pushed < 9 + me.airTime + .05 },
  trick: { way: 'top', s: 352, vs: 27, gauge: 0, until: 520, over: true, done: ({ events }) => events.some((e) => e.id === 'trick') },
  blast: { way: 'top', s: 80, vs: 14, gauge: 1, until: 330, done: ({ events }) => events.some((e) => e.id === 'turbo') },
  wall: { way: 'pipe', s: 690, vs: 24, a: 5, va: 8, gauge: 0, until: 925, done: ({ riders: [me], track: t }) => t.ways[me.way].spec.id === 'pipe' && me.air && me.airTime > .5 },
};

/** The help of the moment, in the first races. */
function tipOf(race: Race): Tip | '' {
  const [me] = race.riders, { s } = me;
  if (me.finish !== null || me.fall > 0 || me.rescue > 0) return '';
  if (race.time < .6) return 'hold';
  if (race.time > 1.3 && race.time < 4.4) return 'turn';
  if (s > MARKS.leap - 80 && s < MARKS.leap && !me.air) return 'lip';
  if (s > MARKS.leap && s < MARKS.leap + 90 && me.air && me.hang > .9) return 'figure';
  if (s > MARKS.leap + 80 && s < MARKS.fork - 50 && !me.air && me.gauge > .34 && me.boost <= 0) return 'blast';
  if (s > MARKS.fork - 50 && s < MARKS.fork + 20 && !race.shut) return 'fork';
  if (race.track.ways[me.way].spec.id === 'pipe' && s > MARKS.fork + 30 && s < MARKS.meet - 90 && !me.air) return 'wall';
  if (s > MARKS.bumps[0] - 20 && s < MARKS.bumps[0] + 90) return 'bumps';
  return '';
}

function create(ctx: GameContext): GameInstance {
  const level = (ctx.options.niveau in LEVELS ? ctx.options.niveau : 'tranquille') as Level, hero: RiderId = isRider(ctx.options.qui) ? ctx.options.qui : 'sacha';
  const flat = ctx.prepared === COVER, lesson = LESSONS[ctx.prepared ?? ''], memory = recall(ctx.progress);
  const needsPicture = typeof window !== 'undefined';
  // A text of a later version says that the game is known, and nothing else.
  const races = memory.sealed ? HELPED : memory.races;
  const others = RIDER_IDS.filter((id) => id !== hero);
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(ctx.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  const help = lesson ? LEVELS.tranquille : races === 0 ? FIRST : LEVELS[level];
  const course = !lesson && isCourse(ctx.options.piste) ? ctx.options.piste : firstCourse;
  const race = createRace(track(course), lesson ? [hero] : [hero, ...others], Math.floor(ctx.random() * 1e9), help), me = race.riders[0];
  const status = signal(texts.ready), outcome = signal<Outcome | null>(null), progress = signal(ctx.progress ?? ''), tension = signal(0);
  const hand = createHand(), own = idle(), commands = race.riders.map((_, i) => (i ? null : own)), sounds = createSounds(ctx), note = { text: '', big: false, age: 99 };
  let shape: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } }, tip: Tip | '' = '', done: number | null = null, record = false, taught = false, clock = 0, drawn = 0, cloud = 0, calm = false, skip = false, waits = !!lesson, rank = me.rank;
  let scene: ReturnType<typeof createPlay> | undefined, horizon: ReturnType<typeof createHorizon> | undefined, snowReady = false;
  const releaseRigs = flat ? undefined : retainRigs(true);
  const startError = computed(() => releaseRigs && rigLoadFailed.value ? texts.ridersMissing : '');
  const ready = () => !needsPicture || Boolean(scene?.dressed && snowReady);

  const begin = () => {
    if (!lesson) return;
    const way = race.track.ways.findIndex(({ spec }) => spec.id === lesson.way);
    Object.assign(me, { air: false, airTime: 0, hang: 0, fall: 0, rescue: 0, wobble: 0, boost: 0, flame: 0, spin: 0, spinV: 0, flip: 0, flipV: 0, signed: false, finish: null });
    race.time = Math.max(race.time, 1);
    stand(race, 0, { way, s: lesson.s, a: lesson.a ?? 0, vs: lesson.vs, va: lesson.va ?? 0, gauge: lesson.gauge });
    waits = true;
    if (lesson.over) for (let i = 0; i < 300 && !(me.air && me.airTime > .8); i++) step(race, [{ ...idle(), low: me.s < MARKS.leap - 3 }]);
    hand.read(me.air, own);
  };
  begin();

  const say = (text: string, big = false) => { Object.assign(note, { text, big, age: 0 }); status.value = text; };
  function tell() {
    for (const e of race.events) {
      if (e.id === 'go') say(texts.go, true);
      if ((e.id === 'bump') && e.by === 0) say(texts.shoulder);
      if (e.seat !== 0) continue;
      if (e.id === 'trick' && me.last) say(figureName(me.last.key, hero), true);
      else if (e.id === 'loop') say(texts.loop, true);
      else if (e.id === 'fall') say(texts.fall, true);
      else if (e.id === 'rescue') say(texts.rescue);
      else if (e.id === 'turbo') say(e.n === 2 ? texts.horns : texts.blast, e.n === 2);
      else if (e.id === 'revenge') say(texts.revenge, true);
    }
    if (rank !== me.rank) { rank = me.rank; if (note.age > 1) status.value = texts.youAre(texts.places[rank]); }
  }
  function close() {
    const time = me.finish!, place = texts.places[me.rank];
    outcome.value = { result: me.rank ? 'finished' : 'won', message: `${texts.result(place, texts.clock(time))} ${record ? texts.record : texts.flight(texts.number(me.longest))}` };
  }

  return {
    status, score: signal(null), outcome, progress, tension, startError, written: signal(!lesson),
    boardLabel: texts.boardLabel(texts.riders[hero]),
    fit(next) { shape = next; hand.fit(next.pixels ?? 1); },
    // On an upright screen the race is under the horns, the clock and the speed.
    field: () => { const top = shape.wide ? 0 : 70; return [0, top, shape.width, top, shape.width, shape.height, 0, shape.height]; },
    input(event) {
      if (startError.peek()) return;
      if (done !== null && done > LEAST && (event.type === 'action' || event.type === 'pointer') && event.phase === 'down') skip = true;
      if (event.type === 'pointer' ? event.phase === 'down' : event.type === 'action' && event.phase === 'down') waits = false;
      hand.input(event);
    },
    pause() { hand.release(); },
    update() {
      if (outcome.value || flat) return;
      clock += DT;
      hand.read(me.air, own);
      if (waits || lesson && !ready()) return;
      // The last beat waits for the snow and every outfit. The scene keeps drawing during the wait.
      if (race.time < 0 && race.time > -2 * DT && !ready()) return;
      note.age += DT;
      step(race, commands);
      scene?.step(calm);
      sounds(race, 0);
      if (lesson) {
        if (!taught && lesson.done(race)) { taught = true; ctx.did?.(ctx.prepared!); }
        if (me.s > lesson.until && !me.air && !taught || me.s > race.track.length) begin();
        if (taught) for (const e of race.events) if (e.id === 'trick' && me.last) status.value = figureName(me.last.key, hero);
        return;
      }
      tell();
      tension.value = Math.round(Math.min(1, me.s / race.track.length) * 20) / 20;
      const next = races < HELPED ? tipOf(race) : '';
      if (next !== tip) { tip = next; if (tip) status.value = worded(texts.tips[tip]); }
      if (me.finish === null) return;
      if (done === null) {
        const kept = after(memory, level, me.finish);
        record = kept.record;
        if (!memory.sealed) progress.value = written(kept.memory);
        status.value = me.rank ? texts.atFinish(texts.places[me.rank]) : texts.first;
      }
      done = (done ?? 0) + DT;
      if (skip || done > BOARD || (done > 3.4 && race.riders.every((r) => r.finish !== null))) close();
    },
    render(r) {
      if (flat) { coverPicture(r); return; }
      if (r.pixels) hand.fit(r.pixels);
      if (race.time < 0) {
        const held = race.time > -2 * DT && !ready();
        note.text = held ? texts.ready : String(Math.ceil(-race.time));
        note.big = !held;
        note.age = -race.time % 1 > .9 ? 1 - (-race.time % 1) : .2;
      }
      // On a flat screen the page tells the result where the board was.
      if (cloud > 0) r.rect(-shape.width, -shape.height, shape.width * 3, shape.height * 3, [...CLOUD.color, Math.min(1, cloud)]);
      drawHud(r, race, { seat: 0, note, tip: tip && worded(texts.tips[tip]), best: memory.best[level], record, done: shape.wide && outcome.value ? null : done, lesson: !!lesson }, shape, shape.wide ? 0 : 6, clock);
    },
    sceneRenderer: RaceRenderer,
    render3d: flat ? undefined : (r3) => {
      calm = r3.reducedMotion;
      if (!scene) { scene = createPlay(race, 0); scene.prime(r3.level === 'low' || r3.level === 'plain'); }
      horizon ??= createHorizon();
      const since = clock - drawn;
      snowReady = scene.draw(r3, Math.min(.1, since), clock * 1000, horizon.horizon());
      if (lesson) cloud = snowReady ? Math.max(0, cloud - since / CLOUD.seconds) : 1;
      drawn = clock;
    },
    dispose() { releaseRigs?.(); horizon?.dispose(); },
  };
}

export const levels = ['tranquille', 'vif', 'feroce'] as const;
export const levelOption = { id: 'niveau', label: texts.level, default: 'tranquille', choices: levels.map((value) => ({ value, label: texts.levels[value] })) };
const game: GameModule = {
  meta: {
    id: 'par-les-cornes',
    title: texts.title,
    boxLabel: texts.boxLabel,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    players: 1,
    view: VIEW,
    wide: { height: 390 },
    upright: { width: 390, height: 520 },
    categories: ['sport', 'adresse'],
    educational: false,
    energy: 'very-lively',
    // Four dressed rigs, a painted horizon and the code of a mountain: taken when the player asks for it.
    weight: 'large',
    // The whole glass is for the thumb; a second finger is not read.
    options: [
      { id: 'qui', label: texts.rider, default: 'sacha', choices: RIDER_IDS.map((value) => ({ value, label: texts.riders[value] })) },
      { id: 'piste', label: texts.course, default: firstCourse, choices: (Object.keys(courses) as Course[]).map(value => ({ value, label: texts.courses[value] })) },
      levelOption,
    ],
    tutorial: Object.keys(LESSONS).map((prepared, i) => ({ ...texts.lessons[i], start: { prepared }, action: prepared })),
  },
  create,
  selection: { options: ['qui', 'piste', 'niveau'] },
  createShowcase: createShow,
  kept(progress) {
    const times = Object.values(recall(progress).best);
    return times.length ? texts.kept(texts.clock(Math.min(...times) / 100)) : '';
  },
  scene: RunRenderer,
  cover: { prepared: COVER, area: { x: 0, y: 130, size: VIEW.width }, play: () => {}, box },
};
export default game;
