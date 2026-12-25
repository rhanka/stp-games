import { signal } from '@preact/signals';
import type { Chapter, GameContext, GameInstance, GameMeta, GameModule, GameShape, Outcome } from '../../core/contract';
import { inputKind, type Words, worded } from '../../core/words';
import { ScaledRenderer } from '../../gl3d/scaled';
import { type Camera, createCamera, type Level, placeHero, readLevel, type State, stepCamera, TILE, tileAt } from '../../platform';
import { box } from './box';
import { clamp } from './chunks';
import { drawFlat, drawThumbs, drawWound, type Window } from './flat';
import { keptOf, piecesOf, readBest, readRound, type Round, writeBest, writeRound } from './kept';
import { BAR, LEVELS } from './levels';
import { createScene3D, type Scene3D } from './view3d';
import { createSounds } from './sounds';
import { texts } from './texts';
import { INK } from './theme';
import { createThumbs } from './thumbs';
import { isFlying, nearness, placed } from './train';
import { createToy, feelOf, type Pace, stepToy, woundOf } from './toy';

const VIEW = { width: 360, height: 540 };
/** A round of all the levels, one after the other. */
const ALL = 'tout';
/** A scene of the lesson: beside the first key, the spring nearly run down. */
const KEY = 'cle';
const SCENES = ['debut', KEY];
/** Where the thumbs are, for the lesson. */
const LEFT = { x: 50, y: 380, width: 90, height: 90 };
type Name = keyof typeof texts.levels;
const nameOf = (id: string): string => texts.levels[id as Name];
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
  options: [
    { id: 'niveau', label: texts.level, choices: [{ value: ALL, label: texts.all }, ...LEVELS.map(({ id }) => ({ value: id, label: nameOf(id) }))], default: ALL },
    { id: 'allure', label: texts.pace, choices: Object.entries(texts.paces).map(([value, label]) => ({ value, label })), default: 'normal' },
    { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
  tutorial: [
    { text: texts.lesson.run[0], keys: texts.lesson.run[1], start: { prepared: 'debut' }, target: LEFT, action: 'run' },
    { text: texts.lesson.jump[0], keys: texts.lesson.jump[1], target: { ...LEFT, x: 220 }, action: 'jump' },
    { text: texts.lesson.key[0], keys: texts.lesson.key[1], start: { prepared: KEY }, target: LEFT, action: 'key' },
  ],
};

/** Tiles seen from the top to the bottom, on an upright screen then on a wide one; and those under the ground, for the thumbs. */
const SEEN = { upright: 16, wide: 14.5 };
const UNDER = 4;
/** Steps between the way out and the next level, during which the name of a level stays, and before a help is written for who does nothing. */
const LEAVE = 55;
const NAMED = 150;
const HELP = { run: 240, jump: 780, flat: 360 };
/** Tiles in front of the toy where it sees a wall, and those that an empty spring cannot jump. */
const [FRONT, TALL] = [3, 3];
/** The first thing in its way is too tall for an empty spring. The sides of a level are none: only what is drawn counts. */
function facesWall(level: Level, { hero }: State): boolean {
  if (!hero.ground) return false;
  const y = Math.round(hero.y);
  const solid = (x: number, up: number) => x >= 0 && x < level.width && (tileAt(level, x, y + up) & TILE.solid) !== 0;
  for (let i = 1; i <= FRONT; i++) {
    const x = Math.floor(hero.x + hero.face * i);
    if (solid(x, 0)) return Array.from({ length: TALL }, (_, up) => solid(x, up)).every(Boolean);
  }
  return false;
}
/** Shares of the spring: said once when it is low, once when it is empty, and again only after it was wound up to `again`. */
const LOW = { low: 0.25, empty: 0.02, again: 0.5 };

interface Stage { readonly level: Level; readonly state: State; readonly camera: Camera; readonly solid: Scene3D | null; readonly pieces: number; got: number }

function create(ctx: GameContext): GameInstance {
  const only = LEVELS.findIndex(({ id }) => id === ctx.options.niveau);
  const road = only < 0 ? LEVELS : [LEVELS[only]];
  const asked = ctx.prepared && !SCENES.includes(ctx.prepared) ? ctx.prepared : '';
  const kept = asked ? readRound(asked, road, readLevel) : null;
  const pace = kept?.pace ?? (ctx.options.allure as Pace);
  const feel = feelOf(pace);
  const seed = Math.floor(ctx.random() * 1e6);
  const thumbs = createThumbs();
  const sounds = createSounds(ctx);
  let shape: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } };
  let view: Window = { ...VIEW, tile: VIEW.height / SEEN.upright };
  let [ran, jumped, leaving, steps, got, all] = [false, false, 0, 0, 0, 0];
  /** Where the page leaves an upright scene free, from the top of the box. */
  let top = 0;
  const sight = () => ({ w: view.width / view.tile, h: view.height / view.tile, under: shape.wide ? 1 : UNDER });

  const enter = (at: number, kept?: Round): Stage => {
    const level = readLevel(road[at]);
    const state = createToy(level, pace, seed + at);
    if (ctx.prepared === KEY) {
      const { x, y } = level.marks.find(({ name }) => name === 'key')!;
      placeHero(state, x - 2.4, y);
      state.own[0] = 0.1;
    }
    if (kept) {
      const { x, y } = level.marks[kept.lamp] ?? level.start;
      placeHero(state, x, y);
      Object.assign(state, { lamp: kept.lamp, steps: kept.steps, taken: [...kept.taken], own: [kept.wound] });
    }
    const camera = createCamera(state);
    const pieces = piecesOf(level);
    all += pieces;
    return { level, state, camera, pieces, got: level.marks.reduce((sum, { name }, i) => sum + (name === 'piece' && state.taken[i] ? 1 : 0), 0), solid: ctx.options.vue === '3d' ? createScene3D(level, state) : null };
  };
  /** The picture of a new box does not remember the one before. */
  const settle = () => { Object.assign(stage.camera, createCamera(stage.state)); for (let i = 0; i < 300; i++) stepCamera(stage.camera, stage.level, stage.state, sight(), feel.run); };
  let place = kept?.place ?? 0;
  if (kept) { // the levels before it are those of this row, whatever the row was when it was left
    all = road.slice(0, place).reduce((sum, data) => sum + piecesOf(readLevel(data)), 0);
    [steps, got] = [(place > 0 ? kept.before : 0) + kept.steps, Math.min(kept.got, all)];
  }
  let stage = enter(place, kept ?? undefined);
  got += stage.got;
  const best = readBest(ctx.progress);
  let news = '';
  /** The step until which the help for an empty spring stays; 0 as long as it has not been said: once in a round. */
  let flat = 0;
  let flew = false;
  let said: 'none' | 'low' | 'empty' = 'none';
  settle();
  const count = (): Chapter => ({ name: texts.gears, count: `${stage.got}/${stage.pieces}` });
  const named = (): Chapter => ({ name: nameOf(road[place].id), count: road.length > 1 ? `${place + 1}/${road.length}` : '' });
  const chapter = signal(kept ? count() : named());
  const status = signal(asked && !kept ? texts.lost : texts.ready);
  // The count is in the capsule at the top: only a help comes over the play, and the news of a round that cannot be read, until the first press.
  const written = signal(!asked || kept !== null);
  const saves = signal(kept ? asked : '');
  const progress = signal(ctx.progress ?? '');
  const hint = signal('');
  const tension = signal(0);
  const outcome = signal<Outcome | null>(null);
  const keep = () => {
    const { level, state } = stage;
    saves.value = writeRound(road[place].id, { pace, lamp: state.lamp, wound: woundOf(state), steps: state.steps, before: steps - state.steps, got: got - stage.got, taken: keptOf(level, state) });
  };
  /** The best of a level that is finished, whether it is played alone or in the row. */
  const finish = () => {
    const key = `${road[place].id}/${pace}`;
    const [time, gears] = best[key] ?? [Infinity, 0];
    const own = stage.state.steps;
    news = road.length > 1 ? '' : own < time ? (time < Infinity ? texts.record : '') : texts.best(texts.time(Math.round(time / 60)));
    best[key] = [Math.min(time, own), Math.max(gears, stage.got)];
    progress.value = writeBest(best);
  };
  const tell = (words: Words) => { hint.value = worded(words); };

  return {
    status, hint, outcome, chapter, tension, written, saves, progress,
    score: signal(null),
    pulse: { tempo: (4 * 60) / BAR, now: () => (stage.state.steps / 60) * (4 / BAR) },
    fit(next) {
      if (next.wide !== shape.wide) for (const finger of [0, 1] as const) thumbs.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0, finger });
      shape = next;
      view = { width: next.width, height: next.height, tile: next.height / (next.wide ? SEEN.wide : SEEN.upright) };
      settle();
    },
    field: () => [0, 0, shape.width, 0, shape.width, shape.height, 0, shape.height],
    input(event) {
      if (outcome.value) return;
      if ('phase' in event && event.phase === 'down') written.value = true;
      thumbs.input(event);
    },
    update() {
      if (outcome.value) return;
      if (leaving > 0) {
        if (--leaving > 0) return;
        if (place === road.length - 1) {
          outcome.value = { result: 'won', message: [texts.won(got, all, texts.time(Math.round(steps / 60))), news].filter(Boolean).join(' ') };
          return;
        }
        stage = enter(++place);
        thumbs.renew();
        settle();
        keep();
        chapter.value = named();
        status.value = nameOf(road[place].id);
      }
      const { level, state, camera } = stage;
      steps++;
      stepToy(level, state, thumbs.step(), pace, feel);
      stepCamera(camera, level, state, sight(), feel.run);
      if (state.steps === NAMED) chapter.value = count();
      if (!ran && Math.abs(state.hero.vx) > 3) { ran = true; ctx.did?.('run'); }
      for (const event of state.events) {
        const { type, name = '' } = event;
        sounds.hear(event, woundOf(state));
        if (type === 'jump') { jumped = true; ctx.did?.('jump'); }
        if (type === 'down') status.value = texts.back;
        if (type !== 'mark') continue;
        if (name === 'piece') { got++; stage.got++; chapter.value = count(); status.value = texts.pieces(stage.got, stage.pieces); }
        if (name === 'lamp') status.value = texts.lamp;
        if (name === 'key') { status.value = texts.wound; ctx.did?.('key'); }
        if (name === 'piece' || name === 'lamp') keep();
      }
      // The spring that runs down is said and heard, not only seen.
      const wound = woundOf(state);
      const now = wound <= LOW.empty ? 'empty' : wound <= LOW.low && said !== 'empty' ? 'low' : wound >= LOW.again ? 'none' : said;
      if (now !== said) {
        said = now;
        if (now !== 'none') { status.value = texts[now]; ctx.sound?.('creak'); }
      }
      sounds.play();
      const under = level.movers?.[state.hero.rider];
      const flies = under !== undefined && isFlying(under, placed(under, state.steps));
      // Its wheels find the rails again.
      if (flew && !flies && under) ctx.sound?.('thud');
      flew = flies;
      const near = flies ? 0 : nearness(level, state.steps, state.hero.x, state.hero.y);
      if (near > 0) ctx.hold?.('motor', near * 0.35, 0.55);
      // Only once both first helps are over, so that it is seen when it counts as said; wound again to the half, it goes and does not come back.
      if (!flat && ran && jumped && wound <= LOW.empty && facesWall(level, state)) flat = steps + HELP.flat;
      if (flat > steps && wound >= LOW.again) flat = steps;
      // Nothing to read for who plays: a help comes only to who has found nothing by then.
      tell(!ran && steps > HELP.run ? texts.lesson.run : ran && !jumped && steps > HELP.jump ? texts.lesson.jump : steps < flat ? texts.lesson.flat : '');
      const share = Math.floor(clamp((state.hero.x / level.width) * 1.04, 0, 1) * 20) / 20;
      if (share > tension.value || state.steps === 1) tension.value = place === road.length - 1 ? share : Math.min(0.8, share);
      if (state.won) { leaving = LEAVE; finish(); }
    },
    render(r) {
      const pixels = r.pixels ?? 1;
      const { level, state, camera, solid } = stage;
      thumbs.fit(pixels, Math.min(view.width, view.height) * pixels, view.width / 2);
      if (!solid) drawFlat(r, level, state, camera, view);
      // Under the capsule that counts, as its underline. On a wide screen beside the button of the corner, above the play.
      if (shape.wide) drawWound(r, 60 / pixels, 18 / pixels, 110 / pixels, 11 / pixels, state);
      else drawWound(r, view.width / 2 - 55 / pixels, top + 3 / pixels, 110 / pixels, 9 / pixels, state);
      const shows = inputKind.peek() === 'touch' && steps > 30;
      drawThumbs(r, thumbs, view, shows && !ran, shows && ran && !jumped, r.reducedMotion ? 0.5 : (steps / 90) % 1);
      // The light of the way out fills the picture, then fades on the next level.
      const veil = leaving > 0 ? 1 - leaving / LEAVE : place > 0 ? Math.max(0, 1 - state.steps / 30) : 0;
      if (veil > 0) r.rect(-view.width, -view.height, view.width * 3, view.height * 3, [INK.lamp[0], INK.lamp[1], INK.lamp[2], r.reducedMotion ? veil * 0.5 : veil]);
    },
    render3d: stage.solid ? (r3) => {
      top = r3.free.y;
      stage.solid!.draw(r3, stage.camera, view, view.width / 2, shape.wide ? { x: 0, y: 0, width: view.width, height: view.height } : r3.free);
    } : undefined,
    dispose() {},
  };
}

/** The best of each level, at whichever pace. */
const kept = (progress: string): string => {
  const best = Object.entries(readBest(progress));
  const lines = LEVELS.flatMap(({ id }) => {
    const own = best.filter(([key]) => key.startsWith(`${id}/`)).map(([, one]) => one);
    return own.length ? [texts.kept(nameOf(id), texts.time(Math.round(Math.min(...own.map(([time]) => time)) / 60)), Math.max(...own.map(([, gears]) => gears)))] : [];
  });
  return lines.length ? texts.records(lines.join(', ')) : '';
};

const module: GameModule = { meta, create, kept, scene: ScaledRenderer, cover: { box, area: { x: 0, y: 140, size: 360 }, options: { vue: '2d' }, play: ({ press }) => press('right') } };
export default module;
