import { signal } from '@preact/signals';
import type { Chapter, GameContext, GameInstance, GameMeta, GameModule, GameShape, Outcome, Rect } from '../../core/contract';
import { inputKind, type Words, worded } from '../../core/words';
import { ScaledRenderer } from '../../gl3d/scaled';
import { type Camera, createCamera, type Level, placeHero, readLevel, type State, stepCamera } from '../../platform';
import { box } from './box';
import { clamp } from './chunks';
import { drawFlat, drawThumbs, drawWound, type Window } from './flat';
import {
  type AdventureRound, keptOf, piecesOf, readAdventureHeader, readAdventureRound, readBest, readRound,
  restoreRoundOptions, type Round, writeAdventureRound, writeBest, writeRound,
} from './kept';
import { BAR } from './levels';
import { CLASSIC_SLOTS, type ClassicId, goldThreshold, MANIFEST, PILOT_ID, PILOT_SLOT } from './manifest';
import { LAST, LATER, levelsNow, narrowPart, ROAD, type WorldPart } from './part';
import { GIVE_LESSON_TICKS, isPracticeScene, PRACTICE_STRIP } from './practice';
import { isPilotPreview } from './preview';
import {
  hasAnyRecord, isNewerRecords, isR2Progress, isSlotGold, isSlotPunched, readRecords,
  recordSlotWin, summaryCounts, worldPunches, writeRecordsR2,
} from './records';
import {
  cancelReceiptTouch, createReceipt, inputReceipt, INTRO_TICKS, type ReceiptState,
  REF_CAMERA_W, referenceSight, revealBounds, SEEN_TILES, stepReceipt,
} from './rules';
import { createSounds } from './sounds';
import { texts } from './texts';
import { INK } from './theme';
import { createThumbs } from './thumbs';
import { drawIntroTicket, drawPunchBadge, drawReceipt, receiptLayout } from './ticket';
import { createToy, feelOf, givesTo, type Pace, PACES, stepToy, windersOf, woundOf } from './toy';
import { isFlying, nearness, placed } from './train';
import { createScene3D, type Scene3D } from './view3d';

const VIEW = { width: 360, height: 540 };
/** A round of all the classic levels, one after the other. */
const ALL = 'tout';
/** Where the thumbs are, for the lesson. */
const LEFT = { x: 50, y: 380, width: 90, height: 90 };
type Name = keyof typeof texts.levels;
const nameOf = (id: string): string => texts.levels[id as Name];

function metaOf(preview: boolean): GameMeta {
  const classicChoices = [
    { value: ALL, label: preview ? texts.originalFour : texts.all },
    ...ROAD.map((id) => ({ value: id, label: nameOf(id) })),
  ];
  const levelChoices = preview ? [{ value: PILOT_ID, label: texts.pilot }, ...classicChoices] : classicChoices;
  const tutorial = [
    { text: texts.lesson.run[0], keys: texts.lesson.run[1], start: { prepared: 'debut' }, target: LEFT, action: 'run' },
    { text: texts.lesson.jump[0], keys: texts.lesson.jump[1], target: { ...LEFT, x: 220 }, action: 'jump' },
    { text: texts.lesson.key[0], keys: texts.lesson.key[1], start: { prepared: 'cle' }, target: LEFT, action: 'key' },
    ...(preview ? [{ text: texts.lesson.give[0], keys: texts.lesson.give[1], start: { prepared: 'don' }, target: LEFT, action: 'give' }] : []),
  ];
  return {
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
    parts: { option: 'monde', first: 'atelier' },
    options: [
      { id: 'niveau', label: texts.level, choices: levelChoices, default: preview ? PILOT_ID : ALL },
      { id: 'allure', label: texts.pace, choices: Object.entries(texts.paces).map(([value, label]) => ({ value, label })), default: 'normal' },
      { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
    tutorial,
  };
}

/** Steps between the way out and the next level, during which the name of a level stays, and before a help is written for who does nothing. */
const LEAVE = 55;
/** Steps before a file that has not come is asked for again. */
const AGAIN = 300;
const NAMED = 150;
const HELP = { run: 240, jump: 780 };
/** Shares of the spring: said once when it is low, once when it is empty, and again only after it was wound up to `again`. */
const LOW = { low: 0.25, empty: 0.02, again: 0.5 };

interface Stage {
  readonly level: Level;
  readonly state: State;
  readonly camera: Camera;
  readonly solid: Scene3D | null;
  readonly pieces: number;
  got: number;
}

function create(ctx: GameContext, preview: boolean): GameInstance {
  const lesson = isPracticeScene(ctx.prepared) ? ctx.prepared : null;
  const asked = ctx.prepared && !lesson ? ctx.prepared : '';
  const adventureHeader = preview && asked ? readAdventureHeader(asked) : null;
  const isPilot = preview && !lesson && (adventureHeader !== null || ctx.options.niveau === PILOT_ID);

  // Strict narrowing of `ctx.part` for adventure/pilot rounds; never fall back to another course.
  let worldPart: WorldPart | undefined;
  let pilotData: ReturnType<WorldPart['slots'][number]['level']> | undefined;
  if (isPilot) {
    const manifest = MANIFEST[0];
    const narrowed = narrowPart(ctx.part, manifest.id, manifest.revision);
    const slot = narrowed?.slots.find((one) => one.slot === 1 && one.id === PILOT_ID && one.revision === manifest.revision);
    if (!narrowed || !slot) throw new Error(`The part ${manifest.id} of grand-ressort does not match revision ${manifest.revision}`);
    worldPart = narrowed;
    pilotData = slot.level();
  }

  const road = isPilot ? [PILOT_ID] : ROAD.includes(ctx.options.niveau) ? [ctx.options.niveau] : ROAD;
  const dataOf = (id: string) => (id === PILOT_ID ? pilotData ?? null : levelsNow().find((one) => one.id === id) ?? null);
  const titleOf = (id: string): string => (id === PILOT_ID ? (worldPart?.texts.courses[PILOT_ID] ?? texts.pilot) : nameOf(id));

  const readClassic = () => (!isPilot && asked ? readRound(asked, levelsNow().filter(({ id }) => road.includes(id)), readLevel) : null);
  const readPilot = (): AdventureRound | null => (isPilot && asked && pilotData
    ? readAdventureRound(asked, readLevel(pilotData), 1, MANIFEST[0].revision, MANIFEST[0].publishedMask)
    : null);

  let keptClassic = readClassic();
  const keptPilot = readPilot();
  const [, firstClassic, ownClassic] = asked.split(' ');
  const late = !isPilot && !lesson && !LATER.file && (road[0] === LAST.id || (firstClassic === LAST.id && road.includes(firstClassic)));
  const pace: Pace = keptPilot?.pace
    ?? keptClassic?.pace
    ?? (late && Object.hasOwn(PACES, ownClassic) ? (ownClassic as Pace) : (ctx.options.allure as Pace));
  const feel = feelOf(pace);
  const seed = Math.floor(ctx.random() * 1e6);
  const thumbs = createThumbs();
  const sounds = createSounds(lesson ? {} : ctx);
  let shape: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } };
  let view: Window = { ...VIEW, tile: VIEW.height / SEEN_TILES.upright };
  let [ran, jumped, leaving, steps, got, all] = [false, false, 0, 0, 0, 0];
  let giveTicks = 0;
  let gave = false;
  let top = 0;
  let lastPixels = 1;
  let heldKeys = 0;
  const heldPointers = new Set<number>();

  const sight = () => referenceSight(shape.wide);
  const boundsFor = (camera: Camera, level: Level) => (shape.wide && view.width / view.tile > REF_CAMERA_W + 0.05 ? revealBounds(camera.x, level.width) : undefined);

  const enter = (at: number, classic?: Round, pilot?: AdventureRound): Stage => {
    const level = readLevel(lesson ? PRACTICE_STRIP : dataOf(road[at]) ?? dataOf(ROAD[0])!);
    const state = createToy(level, pace, seed + at);
    if (lesson === 'cle') {
      const key = level.marks.find(({ name }) => name === 'key');
      if (key) {
        placeHero(state, key.x - 2.4, key.y);
        state.own[0] = 0.1;
      }
    } else if (lesson === 'don') {
      const winder = windersOf(level)[0];
      if (winder) {
        placeHero(state, winder.x - 3.2, winder.y);
        state.own[0] = 1;
      }
    } else if (pilot) {
      const { x, y } = level.marks[pilot.lamp] ?? level.start;
      placeHero(state, x, y);
      Object.assign(state, { lamp: pilot.lamp, steps: pilot.steps, taken: [...pilot.taken], own: [pilot.wound, ...state.own.slice(1)] });
    } else if (classic) {
      const { x, y } = level.marks[classic.lamp] ?? level.start;
      placeHero(state, x, y);
      Object.assign(state, { lamp: classic.lamp, steps: classic.steps, taken: [...classic.taken], own: [classic.wound, ...state.own.slice(1)] });
    }
    const camera = createCamera(state);
    const pieces = piecesOf(level);
    all += pieces;
    return {
      level, state, camera, pieces,
      got: level.marks.reduce((sum, { name }, i) => sum + (name === 'piece' && state.taken[i] ? 1 : 0), 0),
      solid: ctx.options.vue === '3d' ? createScene3D(level, state, isPilot ? worldPart : undefined) : null,
    };
  };

  const settle = () => {
    Object.assign(stage.camera, createCamera(stage.state));
    for (let i = 0; i < 300; i++) stepCamera(stage.camera, stage.level, stage.state, sight(), feel.run);
  };

  let place = 0;
  const begin = (): Stage => {
    [all, steps, got] = [0, 0, 0];
    place = keptClassic?.place ?? 0;
    if (keptClassic) {
      all = road.slice(0, place).reduce((sum, id) => sum + piecesOf(readLevel(dataOf(id)!)), 0);
      [steps, got] = [(place > 0 ? keptClassic.before : 0) + keptClassic.steps, Math.min(keptClassic.got, all)];
    } else if (keptPilot) {
      steps = keptPilot.steps;
    }
    const now = enter(place, keptClassic ?? undefined, keptPilot ?? undefined);
    got += now.got;
    return now;
  };

  let stage = begin();
  const classicBest = readBest(ctx.progress);
  const durable = readRecords(ctx.progress);
  const preserveNewer = isNewerRecords(ctx.progress);
  let pilotPunched = isSlotPunched(durable, PILOT_SLOT);
  let pilotGold = isSlotGold(durable, PILOT_SLOT);
  let news = '';
  let flew = false;
  let said: 'none' | 'low' | 'empty' = 'none';
  settle();

  const beatEntry = worldPart?.texts.beats[0] ?? '';
  let introTicks = isPilot && !keptPilot ? INTRO_TICKS : 0;

  const formatReceiptHonours = (receipt: ReceiptState): string => {
    const honours: string[] = [];
    if (receipt.newPunch) honours.push(texts.punched);
    if (receipt.gold && (receipt.newGold || !receipt.newPunch)) honours.push(texts.gold);
    if (receipt.newBest) honours.push(texts.record);
    else if (!receipt.newPunch && receipt.bestSteps < Infinity) honours.push(texts.best(texts.time(Math.round(receipt.bestSteps / 60))));
    return honours.join(' · ');
  };

  let receipt: ReceiptState | null = null;
  if (isPilot && keptPilot?.phase === 'e') {
    const existing = durable.entries[PILOT_SLOT * 3 + (['calme', 'normal', 'vif'] as const).indexOf(pace)];
    receipt = createReceipt({
      steps: keptPilot.steps,
      gears: stage.got,
      totalGears: stage.pieces,
      newPunch: false,
      gold: stage.got >= goldThreshold(PILOT_SLOT),
      newGold: false,
      newBest: false,
      bestSteps: existing?.steps ?? keptPilot.steps,
      worldClears: Math.max(1, worldPunches(durable, 1)),
      heldKeys: 0,
      heldPointers: [],
    });
  }

  const count = (): Chapter => ({ name: texts.gears, count: `${stage.got}/${stage.pieces}` });
  const named = (): Chapter => ({ name: titleOf(road[place]), count: isPilot ? '1/8' : road.length > 1 ? `${place + 1}/${road.length}` : '' });
  const hasKept = keptClassic !== null || keptPilot !== null;
  const chapter = signal(late ? { name: nameOf(LAST.id), count: road.length > 1 ? `${road.length}/${road.length}` : '' } : hasKept ? count() : named());
  const initialStatus = receipt
    ? [texts.receiptLine(texts.time(Math.round(receipt.steps / 60)), receipt.gears, receipt.totalGears), formatReceiptHonours(receipt)].filter(Boolean).join(' · ')
    : asked && !hasKept ? texts.lost : introTicks > 0 ? beatEntry : texts.ready;
  const status = signal(initialStatus);
  const written = signal(receipt !== null || !asked || hasKept);
  const saves = signal(lesson ? '' : hasKept ? asked : '');
  const progress = signal(ctx.progress ?? '');
  const hint = signal('');
  const tension = signal(0);
  const outcome = signal<Outcome | null>(null);

  const keep = (phase: 'p' | 'e' = 'p') => {
    if (lesson) return;
    const { level, state } = stage;
    if (isPilot) {
      saves.value = writeAdventureRound({
        world: 1, slot: 1, revision: MANIFEST[0].revision, mode: 's', start: 1, end: 1,
        pace, phase, lamp: state.lamp, wound: woundOf(state), steps: state.steps, before: 0, got: 0,
        taken: keptOf(level, state), trick: 0,
      });
      return;
    }
    saves.value = writeRound(road[place], {
      pace, lamp: state.lamp, wound: woundOf(state), steps: state.steps,
      before: steps - state.steps, got: got - stage.got, taken: keptOf(level, state),
    });
  };
  if (isPilot && !keptPilot && !lesson) keep('p');

  /** Commits classic bests (v1 JSON when preview is off; R2 when preview is on with existing R2 or pilot). */
  const finishClassic = () => {
    if (lesson) return;
    const id = road[place];
    const key = `${id}/${pace}`;
    const [time, gears] = classicBest[key] ?? [Infinity, 0];
    const own = stage.state.steps;
    news = road.length > 1 ? '' : own < time ? (time < Infinity ? texts.record : '') : texts.best(texts.time(Math.round(time / 60)));
    classicBest[key] = [Math.min(time, own), Math.max(gears, stage.got)];
    if (preview && isR2Progress(progress.value) && !preserveNewer) {
      const slot = CLASSIC_SLOTS[id as ClassicId];
      if (slot !== undefined) {
        recordSlotWin(durable, slot, pace, own, stage.got);
        progress.value = writeRecordsR2(durable);
      }
      return;
    }
    if (!preserveNewer) progress.value = writeBest(classicBest);
  };

  /** Atomic commit at exit Z of 1.1: updates durable R2 records before opening the stable receipt. */
  const finishPilot = () => {
    const own = Math.max(1, stage.state.steps);
    const win = recordSlotWin(durable, PILOT_SLOT, pace, own, stage.got);
    pilotPunched = true;
    pilotGold = win.isGold;
    if (!preserveNewer) progress.value = writeRecordsR2(durable);
    introTicks = 0;
    receipt = createReceipt({
      steps: own,
      gears: stage.got,
      totalGears: stage.pieces,
      newPunch: !win.wasPunched,
      gold: stage.got >= goldThreshold(PILOT_SLOT),
      newGold: !win.wasGold && stage.got >= goldThreshold(PILOT_SLOT),
      newBest: win.isNewBest,
      bestSteps: Math.min(win.previousSteps, own),
      worldClears: worldPunches(durable, 1),
      heldKeys,
      heldPointers,
    });
    thumbs.renew();
    keep('e');
    const summary = texts.receiptLine(texts.time(Math.round(own / 60)), stage.got, stage.pieces);
    const honours = formatReceiptHonours(receipt);
    status.value = honours ? `${summary} · ${honours}` : summary;
    written.value = true;
    hint.value = '';
  };

  const concludeReceipt = () => {
    if (!receipt) return;
    const msg = [texts.won(receipt.gears, receipt.totalGears, texts.time(Math.round(receipt.steps / 60))), formatReceiptHonours(receipt)].filter(Boolean).join(' ');
    outcome.value = { result: 'won', score: receipt.worldClears, message: msg };
  };

  const next = () => {
    stage = enter(++place);
    thumbs.renew();
    settle();
    keep();
    chapter.value = named();
    status.value = titleOf(road[place]);
  };

  let need: { readonly come: () => void; left: number; here: boolean } | null = null;
  const bare = () => late && need !== null;
  const wait = (come: () => void) => {
    const again = need !== null;
    need = { come, left: AGAIN, here: false };
    status.value = again ? texts.missing : texts.coming;
    written.value = false;
    (ctx.later?.() ?? Promise.reject(new Error('there is no such file'))).then(() => {
      if (need && LATER.file) need.here = true;
    }, () => { status.value = texts.missing; });
  };
  if (late) wait(() => {
    keptClassic = readClassic();
    stage = begin();
    settle();
    saves.value = keptClassic ? asked : '';
    chapter.value = keptClassic ? count() : named();
    status.value = asked && !keptClassic ? texts.lost : texts.ready;
  });

  const tell = (words: Words) => { hint.value = worded(words); };
  const currentReceiptButton = (): Rect => receiptLayout(view, shape, lastPixels).button;

  return {
    status, hint, outcome, chapter, tension, written, saves, progress,
    score: signal(null),
    pulse: { tempo: (4 * 60) / BAR, now: () => (stage.state.steps / 60) * (4 / BAR) },
    fit(nextShape) {
      if (nextShape.wide !== shape.wide) {
        for (const finger of [0, 1] as const) thumbs.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0, finger });
        heldPointers.clear();
        if (receipt) cancelReceiptTouch(receipt);
      }
      shape = nextShape;
      view = { width: nextShape.width, height: nextShape.height, tile: nextShape.height / (nextShape.wide ? SEEN_TILES.wide : SEEN_TILES.upright) };
      settle();
    },
    field: () => [0, 0, shape.width, 0, shape.width, shape.height, 0, shape.height],
    pause() {
      for (const finger of [0, 1] as const) thumbs.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0, finger });
      heldPointers.clear();
      heldKeys = 0;
      thumbs.renew();
      if (receipt) cancelReceiptTouch(receipt);
    },
    input(event) {
      if (outcome.value) return;
      if (event.type === 'action') {
        heldKeys = Math.max(0, heldKeys + (event.phase === 'down' ? 1 : -1));
      } else if (event.type === 'pointer') {
        const finger = event.finger ?? 0;
        if (event.phase === 'down') heldPointers.add(finger);
        else if (event.phase === 'up' || event.phase === 'cancel') heldPointers.delete(finger);
      }
      if (receipt) {
        if (inputReceipt(receipt, event, currentReceiptButton())) concludeReceipt();
        return;
      }
      if ('phase' in event && event.phase === 'down') written.value = true;
      thumbs.input(event);
    },
    update() {
      if (outcome.value) return;
      if (receipt) {
        stepReceipt(receipt);
        return;
      }
      if (need) {
        const { come, here } = need;
        if (here) {
          need = null;
          written.value = true;
          come();
        } else if (--need.left <= 0) wait(come);
        return;
      }
      if (leaving > 0) {
        if (--leaving > 0) return;
        if (place === road.length - 1) {
          outcome.value = { result: 'won', message: [texts.won(got, all, texts.time(Math.round(steps / 60))), news].filter(Boolean).join(' ') };
          return;
        }
        if (dataOf(road[place + 1])) next(); else wait(next);
        if (need) return;
      }
      const { level, state, camera } = stage;
      steps++;
      const givingBefore = lesson === 'don' && state.own[0] > 0 && windersOf(level).some((w) => givesTo(state, w));
      stepToy(level, state, thumbs.step(), pace, feel);
      stepCamera(camera, level, state, sight(), feel.run);
      if (introTicks > 0) {
        introTicks--;
        if (state.hero.x > 16) introTicks = 0;
      }
      if (state.steps === NAMED) chapter.value = count();
      if (!ran && Math.abs(state.hero.vx) > 3) { ran = true; ctx.did?.('run'); }
      if (lesson === 'don' && !gave && givingBefore) {
        if (++giveTicks >= GIVE_LESSON_TICKS) {
          gave = true;
          ctx.did?.('give');
        }
      }
      for (const event of state.events) {
        const { type, name = '' } = event;
        sounds.hear(event, woundOf(state));
        if (type === 'jump') { jumped = true; ctx.did?.('jump'); }
        if (type === 'down') {
          status.value = texts.back;
          introTicks = 0;
        }
        if (type !== 'mark') continue;
        if (name === 'piece') {
          got++;
          stage.got++;
          chapter.value = count();
          status.value = texts.pieces(stage.got, stage.pieces);
        }
        if (name === 'lamp') {
          status.value = texts.lamp;
          introTicks = 0;
        }
        if (name === 'key') { status.value = texts.wound; ctx.did?.('key'); }
        if (name === 'piece' || name === 'lamp') keep();
      }
      const wound = woundOf(state);
      const now = wound <= LOW.empty ? 'empty' : wound <= LOW.low && said !== 'empty' ? 'low' : wound >= LOW.again ? 'none' : said;
      if (now !== said) {
        said = now;
        if (now !== 'none') {
          status.value = texts[now];
          if (!lesson) ctx.sound?.('creak');
        }
      }
      sounds.play();
      const under = level.movers?.[state.hero.rider];
      const flies = under !== undefined && isFlying(under, placed(under, state.steps));
      if (flew && !flies && under && !lesson) ctx.sound?.('thud');
      flew = flies;
      const near = flies || lesson ? 0 : nearness(level, state.steps, state.hero.x, state.hero.y);
      if (near > 0) ctx.hold?.('motor', near * 0.35, 0.55);
      tell(!ran && steps > HELP.run ? texts.lesson.run : ran && !jumped && steps > HELP.jump ? texts.lesson.jump : wound <= LOW.low && windersOf(level).some((one) => givesTo(state, one)) ? '' : state.own[2] === 0 && state.steps > HELP.run && windersOf(level).some(({ x, runs }) => Math.abs(state.hero.x - x) < 6 && state.own[runs] === 0) ? texts.give : '');
      const share = Math.floor(clamp((state.hero.x / level.width) * 1.04, 0, 1) * 20) / 20;
      if (share > tension.value || state.steps === 1) tension.value = place === road.length - 1 ? share : Math.min(0.8, share);
      if (state.won) {
        if (isPilot) finishPilot();
        else { leaving = LEAVE; finishClassic(); }
      }
    },
    render(r) {
      const pixels = r.pixels ?? 1;
      lastPixels = pixels;
      const { level, state, camera, solid } = stage;
      thumbs.fit(pixels, Math.min(view.width, view.height) * pixels, view.width / 2);
      if (bare()) {
        if (!solid) r.clear(INK.plum);
        return;
      }
      const bounds = boundsFor(camera, level);
      if (!solid) drawFlat(r, level, state, camera, view, { part: isPilot ? worldPart : undefined, bounds });
      if (shape.wide) {
        drawWound(r, 60 / pixels, 18 / pixels, 110 / pixels, 11 / pixels, state);
        if (isPilot && pilotPunched && !receipt) drawPunchBadge(r, 178 / pixels, 16 / pixels, 15 / pixels, pilotGold);
      } else {
        drawWound(r, view.width / 2 - 55 / pixels, top + 3 / pixels, 110 / pixels, 9 / pixels, state);
        if (isPilot && pilotPunched && !receipt) drawPunchBadge(r, view.width / 2 + 62 / pixels, top + 1 / pixels, 13 / pixels, pilotGold);
      }
      if (isPilot && introTicks > 0 && !receipt) {
        const alpha = r.reducedMotion ? 1 : Math.min(1, introTicks / 25);
        drawIntroTicket(r, { view, shape, topOffset: top, beat: beatEntry, punched: pilotPunched, gold: pilotGold, alpha });
      }
      if (receipt) {
        drawReceipt(r, view, shape, receipt, {
          title: `1.1 · ${titleOf(PILOT_ID)}`,
          stats: texts.receiptLine(texts.time(Math.round(receipt.steps / 60)), receipt.gears, receipt.totalGears),
          honours: formatReceiptHonours(receipt),
          finish: texts.finish,
        });
        return;
      }
      const shows = inputKind.peek() === 'touch' && steps > 30;
      drawThumbs(r, thumbs, view, shows && !ran, shows && ran && !jumped, r.reducedMotion ? 0.5 : (steps / 90) % 1);
      const veil = leaving > 0 ? 1 - leaving / LEAVE : place > 0 ? Math.max(0, 1 - state.steps / 30) : 0;
      if (veil > 0) r.rect(-view.width, -view.height, view.width * 3, view.height * 3, [INK.lamp[0], INK.lamp[1], INK.lamp[2], r.reducedMotion ? veil * 0.5 : veil]);
    },
    render3d: ctx.options.vue === '3d' ? (r3) => {
      top = r3.free.y;
      const bounds = boundsFor(stage.camera, stage.level);
      stage.solid!.draw(r3, stage.camera, view, view.width / 2, shape.wide ? { x: 0, y: 0, width: view.width, height: view.height } : r3.free, bare(), bounds);
    } : undefined,
    dispose() {},
  };
}

/** Formats durable progress for the game page: preserves exact v1 wording for classic JSON records and concise summary for R2. */
const kept = (progress: string): string => {
  if (isR2Progress(progress)) {
    const records = readRecords(progress);
    if (!hasAnyRecord(records)) return '';
    const { courses, parts, shadows, tricks } = summaryCounts(records);
    return texts.keptSummary(courses, parts, shadows, tricks);
  }
  const best = Object.entries(readBest(progress));
  const lines = ROAD.flatMap((id) => {
    const own = best.filter(([key]) => key.startsWith(`${id}/`)).map(([, one]) => one);
    return own.length ? [texts.kept(nameOf(id), texts.time(Math.round(Math.min(...own.map(([time]) => time)) / 60)), Math.max(...own.map(([, gears]) => gears)))] : [];
  });
  return lines.length ? texts.records(lines.join(', ')) : '';
};

export function createModule(preview: boolean): GameModule {
  return {
    meta: metaOf(preview),
    create: (ctx) => create(ctx, preview),
    restoreRound: (options, position) => restoreRoundOptions(options, position, preview),
    kept,
    scene: ScaledRenderer,
    cover: { box, area: { x: 0, y: 140, size: 360 }, options: { niveau: 'etabli', vue: '2d' }, play: ({ press }) => press('right') },
  };
}

/** Explicit preview module for Lot 1 (off by default on the published export until dual-storage lands in `saved.ts`). */
export const pilotModule: GameModule = createModule(true);

const module: GameModule = createModule(isPilotPreview());
export default module;
