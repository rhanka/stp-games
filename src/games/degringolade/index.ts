import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, GameShape, InputEvent, Outcome, SoundEffect } from '../../core/contract';
import { partOf } from '../../core/parts';
import { type Words, worded } from '../../core/words';
import { ScaledRenderer } from '../../gl3d/scaled';
import type { Area, SceneLook } from '../../gl3d/types';
import { box } from './box';
import { addCircuit, trackOf } from './circuits';
import { assist } from './assist';
import { createWheel, VIEW } from './controls';
import { createEye, createEyeCamera, followKart } from './eye';
import { besideButtons, drawBanner, drawButtons, drawCount, drawCredit, drawFlat, drawRace, drawSocks, drawThumb, drawWarning, placeButtons } from './hud';
import { createRace, lapOf, step } from './rules';
import { createShow, drawShow, stepShow, tellShow } from './show';
import { bestOf, choiceOf, createTrace, keepChoices, type List, saveBest } from './memory';
import type { Course } from './parts/streets/course';
import { circuits, finishes, preview, review, streetSections } from './preview';
import { isReady } from './powers';
import { SPRINT, SPRINT_GRID, SPRINT_SEAT, sprintSeed } from './sprint';
import { createSteps } from './tutorial';
import { type KartId, LAPS, type Level, LOST, type PilotId, type RaceEvent, stageOf } from './state';
import { texts } from './texts';
import { threatTo } from './things';
import { roadAt, wrap } from './track';
import { LATER } from './ways';
import { createWorld, type Part } from './world';

const GRID: readonly { kart: KartId; pilot: PilotId }[] = [
  { kart: 'comete', pilot: 'suie' }, { kart: 'lame', pilot: 'nox' }, { kart: 'frelon', pilot: 'moka' }, { kart: 'bulldog', pilot: 'bison' },
  { kart: 'comete', pilot: 'remi' }, { kart: 'frelon', pilot: 'vesper' }, { kart: 'bulldog', pilot: 'croc' },
];

/** In the order of the texts, which is the same in both languages. */
const choicesOf = (labels: Readonly<Record<string, string>>, says?: Readonly<Record<string, string | undefined>>) => Object.entries(labels).map(([value, label]) => ({ value, label, ...(says?.[value] && { says: says[value] }) }));

const meta: GameMeta = {
  id: 'degringolade',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: [
    ...texts.rules,
    ...(Object.keys(texts.karts) as KartId[]).map(id => `${texts.karts[id]}. ${texts.handling[id]}`),
    `Paris. ${texts.credit}`,
  ],
  credits: [
    { text: texts.streets.credit, href: 'https://www.openstreetmap.org/copyright' },
    { text: texts.streets.data, href: 'https://raw.githubusercontent.com/stp-platform/stp-games/main/scripts/streets/etoile.json' },
    { text: texts.streets.sources, href: 'https://github.com/stp-platform/stp-games/blob/main/scripts/streets/ETOILE.md' },
  ],
  players: 1,
  view: VIEW,
  wide: { height: VIEW.height },
  categories: ['sport', 'adresse'],
  fingers: 2,
  energy: 'lively',
  parts: {
    option: 'circuit', first: 'paris',
    // Inventory includes every section. Only offered courses enter the carousel.
    only: [...circuits, 'cartoon', 'paris1900', ...streetSections, ...finishes],
    variants: { option: 'aspect', parent: 'paris', only: ['cartoon', 'paris1900'] },
  },
  tutorial: createSteps(texts),
  options: [
    { id: 'mode', label: texts.sprint.mode, choices: choicesOf(texts.sprint.modes), default: 'classic' },
    { id: 'circuit', remember: true, label: texts.options.circuit, choices: [...circuits.map(value => ({ value, label: texts.circuits[value] })), ...(preview ? [preview] : [])], default: 'paris' },
    { id: 'aspect', label: texts.options.look, choices: choicesOf(texts.looks, texts.layouts), default: 'paris', when: { option: 'circuit', value: 'paris' } },
    { id: 'vitesse', label: texts.options.level, choices: choicesOf(texts.levels, texts.alone), default: 'normal' },
    { id: 'tours', label: texts.options.laps, choices: choicesOf(texts.laps), default: String(LAPS) },
    { id: 'pilote', remember: true, label: texts.options.pilot, choices: choicesOf(texts.pilots, texts.powers), default: 'nox' },
    { id: 'bolide', remember: true, label: texts.options.kart, choices: choicesOf(texts.karts), default: 'lame' },
    { id: 'conduite', label: texts.options.drive, choices: choicesOf(texts.drives, texts.ways), get default() { return choiceOf('conduite', DRIVES); } },
    { id: 'aide', label: texts.options.help, choices: choicesOf(texts.helps, texts.where), get default() { return choiceOf('aide', HELPS); } },
    { id: 'boutons', label: texts.options.side, choices: choicesOf(texts.sides), default: 'droite' },
  ],
};

/** Seconds after the finish before the round ends: the kart rolls on, and one sees who follows. */
const AFTER = 2.2;
/** Seconds on the podium, and those after which a touch ends it. Where it stands, in metres after the line. */
const PODIUM = { time: 6, least: 1.2, s: 12 };
/** The first of each is that of who has never chosen. */
const DRIVES = Object.keys(texts.drives);
const HELPS = Object.keys(texts.helps);
/** Until this time the credit of the map has the bottom of the screen for itself: four seconds, then again on the podium. A lesson begins later, and keeps it beside the buttons. */
const CREDITED = -1;
/** Seconds at most before a race begins without the file of the other ways to drive. */
const COMING = 8;
/** Where the player starts, from the front. */
const START = 5;
const SOUNDS: Partial<Record<RaceEvent['type'], SoundEffect>> = {
  slide: 'move', boost: 'hop', land: 'bump', wall: 'bump', bump: 'step', box: 'pickup', gadget: 'card', use: 'tap', back: 'warn', splash: 'splash', power: 'dive', nut: 'pop', hit: 'error', struck: 'error', parry: 'flip', spring: 'hop', foam: 'splash', trick: 'flip', pass: 'capture',
};
const knock = (milliseconds: number) => void globalThis.navigator?.vibrate?.(milliseconds);

/** The scene of the pictures of the catalogue. */
const FLAT = 'dessin';
let latest = 0;

function create(ctx: GameContext): GameInstance {
  const sprint = ctx.options.mode === 'sprint' && ctx.prepared === undefined;
  const { vitesse, tours, pilote, bolide, conduite: asked, aide } = sprint ? SPRINT : ctx.options;
  const source = ctx.part as Part | Course;
  const part = source && 'prepare' in source ? source.grid ?? source.ready : source;
  const place = partOf({ meta }, ctx.options);
  if (sprint && (place !== 'paris' || part?.rolls) ||
      !part || part.circuit.id !== (place === 'cartoon' ? 'paris' : place) ||
      !Object.hasOwn(texts.pilots, pilote) || !Object.hasOwn(texts.karts, bolide)) throw new Error('Invalid kart setup');
  const circuit = part.circuit;
  const streets = circuit.streets;
  const credit = streets ? part.place.credit : texts.credit;
  const splits: number[] = [];
  addCircuit(circuit);
  const others = GRID.filter(({ pilot }) => pilot !== pilote);
  // One more rival in a second machine. Keep the player's colour reserved for the player.
  others.push(pilote === 'bison' ? { kart: 'lame', pilot: 'remi' } : { kart: 'lame', pilot: 'bison' });
  others.splice(START, 0, { kart: bolide as KartId, pilot: pilote as PilotId });
  const seed = Math.floor(ctx.random() * 1e6);
  const road = trackOf(circuit.id);
  const track = sprint ? { ...road, boxes: [] } : road;
  const race = createRace({ circuit: circuit.id, level: vitesse as Level, laps: Number(tours) || LAPS,
    seed: sprint ? sprintSeed(ctx.options, seed) : seed, karts: sprint ? SPRINT_GRID : others }, track, sprint);
  const seat = sprint ? SPRINT_SEAT : START;
  const socks = race.socks?.[seat];
  const flat = ctx.prepared === FLAT;
  const lesson = ctx.prepared === undefined ? undefined : part.circuit.lessons?.[ctx.prepared];
  // A lesson teaches the thumb, with its help, whatever was chosen.
  const conduite = lesson === undefined ? asked : 'pouce';
  const helped = lesson !== undefined || (aide !== 'non' && vitesse !== 'fou');
  /** For the whole race: nothing changes the help on its way. */
  const list: List = helped ? 'helped' : 'alone';
  // Who keeps what is offered writes nothing. A lesson is not a choice.
  if (!streets && !sprint && ctx.prepared === undefined && (asked !== choiceOf('conduite', DRIVES) || aide !== choiceOf('aide', HELPS))) keepChoices({ conduite: asked, aide });
  const mine = race.karts[seat];
  const map = streets?.dial(track, streets.turns, race, seat, splits);
  if (lesson !== undefined) {
    // On the road at once, with the others around.
    race.time = 5;
    race.karts.forEach((kart, i) => {
      kart.s = lesson * track.length + (seat - i) * 16;
      kart.vs = 26;
    });
    mine.spent = false;
    if (ctx.prepared === 'cube') [mine.gadget, mine.count] = ['canette', 1];
  }
  // The race of the best time, seen again beside this one.
  const best = !streets && !sprint && lesson === undefined ? bestOf(race.circuit, race.level, race.laps, list) : null;
  const trace = !streets && !sprint ? createTrace() : undefined;
  let ghost: ReturnType<NonNullable<typeof LATER.ghost>> | undefined;
  let steered = 0;
  let praise = '';
  let wheel = createWheel();
  /** Fingers on the glass, by their number. */
  const down = [false, false];
  /** Seconds that the start still waits for the way to drive that was chosen, on its way since the page of the game. Then the thumb steers, and the banner says so. */
  let coming = conduite === 'pouce' ? 0 : COMING;
  if (!LATER.drives) ctx.later?.().catch(() => (coming = Math.min(coming, 0.01)));
  wheel.shown.slide = lesson !== undefined;
  wheel.shown.use = mine.gadget !== null;
  /** What a lesson waits for, with the road at rest: who takes the time to read misses nothing. */
  let waits = lesson !== undefined;
  const camera = createEyeCamera(VIEW);
  const eye = createEye();
  const show = createShow(race, part);
  let world = createWorld(part, track);
  const commands = race.karts.map((): ReturnType<typeof wheel.step> | null => null);
  // The simplest rendering has no backdrop: its sky is one colour, that of the horizon, and never the paper of the page.
  const mood = review?.night ?? world.mood;
  const [red, green, blue] = mood.backdrop!.middle.map((light) => light ** 0.45);
  const look: SceneLook = { mood, background: [red, green, blue, 1], whole: true, set: place, stage: { min: [-1, -1, -1], max: [1, 1, 1] }, shadows: 0 };
  // A newer start owns the grid even before the older round is disposed.
  let ticket = flat ? 0 : ++latest;
  let candidate: typeof world | undefined;
  const watch = part.watch?.();
  let cold = !!watch;
  const active = () => ticket === latest && race.time < 0 && watch?.allow !== false;
  if (!flat && active()) void part.refine?.(active).then(next => {
    if (next && active()) candidate = createWorld(next, track);
  });
  let shape: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } };
  let free: Area = { x: 0, y: 0, ...VIEW };
  const corner = { x: 0, y: 0 };
  let stagedAt = Infinity;
  let banner = '';
  let bannered = 0;
  let warning: readonly [string, string] | null = null;
  let gadgetUntil = 0;
  const learnt = { slide: conduite === 'expert', boost: conduite === 'expert', used: false, power: false, trick: false };

  let hum: ReturnType<NonNullable<typeof LATER.hum>> | undefined;

  /** Seconds on the podium; below 0, the race. */
  let honour = -1;
  let order: number[] = [];
  const tension = signal(0);
  const status = signal(texts.ready);
  const written = signal(false);
  const startHint = sprint ? texts.sprint.hint : texts.hints.start;
  const hint = signal(worded(startHint));
  const outcome = signal<Outcome | null>(null);
  const pairs = () => `${texts.sprint.pairs} ${socks!.unique >> 1}/3`;
  followKart(eye, track, mine, [], seat, 0);

  function conclude(): void {
    const rank = texts.rank(mine.rank + 1);
    const time = texts.seconds(mine.finish ?? 0);
    const timed = mine.finish !== null;
    outcome.value = { result: timed && mine.rank === 0 ? 'won' : 'finished',
      message: socks ? `${timed ? `${rank} · ${time}` : texts.sprint.unfinished} · ${pairs()}` : texts.outcome(rank, time, mine.passed) };
  }

  function advise(): Words {
    const { hints } = texts;
    if (race.time < 0) return startHint;
    if (mine.finish !== null) return '';
    if (track.fork && mine.s < track.length && wrap(track, track.fork.s - mine.s) < 190) return hints.fork;
    if (mine.air && mine.vy > 2 && !learnt.trick) return hints.trick;
    if (mine.slide !== 0 && stageOf(mine.charge) > 0 && !learnt.boost) return hints.release;
    if (mine.gadget && !learnt.used) return hints.gadget;
    if (isReady(mine) && !learnt.power) return hints.power;
    if (socks && socks.unique < 2) return startHint;
    if (!learnt.slide) return race.time < 4 ? hints.steer : hints.slide;
    return '';
  }

  function say(words: string, seconds: number): void {
    banner = words;
    bannered = seconds;
  }

  function tell(): void {
    const paired = socks?.pairedAt === race.time;
    if (paired) {
      ctx.sound?.('pickup');
      ctx.sound?.('hop');
    }
    for (const event of race.events) {
      if (event.kart === seat) {
        const sound = SOUNDS[event.type];
        if (sound && !(paired && sound === 'hop')) ctx.sound?.(sound);
        if (event.type === 'slide') {
          learnt.slide = true;
          ctx.did?.('slide');
        }
        if (event.type === 'use') {
          learnt.used = true;
          ctx.did?.('gadget');
        }
        if (event.type === 'gadget') gadgetUntil = race.time + 2;
        if (event.type === 'power') learnt.power = true;
        if (event.type === 'trick') learnt.trick = true;
        if (event.type === 'boost' && (event.what === 'one' || event.what === 'two' || event.what === 'three')) {
          learnt.boost = true;
          ctx.did?.('release');
        }
        if (event.type === 'stage') knock(6 + 5 * (event.amount ?? 1));
        if (event.type === 'hit' || event.type === 'struck') {
          knock(40);
          say(event.what === 'bison' || event.type === 'struck' ? texts.struck[event.what as keyof typeof texts.struck] : texts.struck.other, 1);
        }
        if (event.type === 'splash') {
          knock(40);
          say(texts.splash, 1);
        }
        if (event.type === 'parry') say(texts.saved, 1);
        if (event.type === 'back') bannered = 0;
        if (event.type === 'lap' && event.amount === race.laps && race.laps > 1 && mine.finish === null) {
          say(texts.last, 1.6);
        }
      }
      if (event.type === 'go') ctx.sound?.('warn');
    }
  }

  return {
    status,
    written,
    score: signal(null),
    outcome,
    hint,
    tension,
    // Its look too: two of them may have the same road.
    place,
    fit(next) {
      // The screen was turned: the fingers are no longer where they were.
      if (next.wide !== shape.wide) for (const finger of [0, 1] as const) wheel.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0, finger });
      shape = next;
      camera.fit(next);
      free = { x: 0, y: 0, width: next.width, height: next.height };
    },
    /** All that is under the horizon: the road goes from one side of the screen to the other, and the machines jump over it. */
    field() {
      const { width, height } = shape;
      const top = height * camera.horizon(width / height);
      return [0, top, width, top, width, height, 0, height];
    },
    input(event: InputEvent) {
      if (outcome.value || (sprint && mine.finish !== null)) return;
      if (event.type === 'pointer' && event.phase !== 'move') down[event.finger ?? 0] = event.phase === 'down';
      wheel.input(event);
      if (honour > PODIUM.least && 'phase' in event && event.phase === 'down') conclude();
    },
    update(dt) {
      if (outcome.value) return;
      if (honour >= 0) {
        honour += dt;
        LATER.podium!.stepPodium(show, race, track, PODIUM.s, dt);
        if (honour > PODIUM.time) conclude();
        return;
      }
      if (coming > 0) {
        // Never under a finger: it would no longer be felt.
        const drive = LATER.drives?.[conduite];
        if (drive && (down[0] || down[1])) return;
        coming = drive ? 0 : coming - dt;
        if (drive) wheel = drive();
        else if (coming > 0) return;
        else say(texts.drives.pouce, 3);
      }
      const command = wheel.step(mine.slide);
      if (lesson !== undefined) {
        waits &&= !(ctx.prepared === 'route' ? Math.abs(command.pull) > 20 : ctx.prepared === 'cube' ? command.use : command.slide);
        // The first stage is there: it waits for the thumb that lets go.
        if (waits || (mine.slide !== 0 && command.slide && stageOf(mine.charge) > 0)) return;
      }
      const long = steered;
      steered = Math.abs(command.pull) > 45 ? steered + dt : 0;
      if (helped) assist(command, mine, track);
      commands[seat] = command;
      step(race, commands, track);
      if (streets && splits.length < mine.lapsDone) splits.push(race.time);
      if (steered > 0.35 && long <= 0.35) ctx.did?.('steer');
      if (race.time >= 0 && mine.finish === null) trace?.step(race.time, mine);
      tell();
      const racing = mine.finish === null && race.time > CREDITED;
      wheel.shown.slide = racing && (wheel.touched || lesson !== undefined);
      wheel.shown.use = !sprint && racing && (mine.gadget !== null || mine.opening > 0 || isReady(mine));
      tellShow(show, race, track, race.events);
      stepShow(show, race, track, command.pull, seat, dt);
      followKart(eye, track, mine, race.events, seat, dt);
      hum ??= ctx.hold && LATER.hum?.(ctx.hold, race.level, mine);
      hum?.(race.time < 0 && down[0], eye.rush, dt);
      bannered -= dt;
      hint.value = worded(advise());
      const lap = lapOf(race, mine, track);
      tension.value = race.time < 0 ? 0 : mine.s > (race.laps - (race.laps === 1 ? 0.4 : 1)) * track.length ? 1 : 0.15 + 0.3 * (lap - 1) + (mine.rank === 0 ? 0.1 : 0);
      if (mine.lost > LOST.said) {
        say(texts.turn, 0.2);
      }
      const threat = !flat && race.time > 0.9 && mine.finish === null ? threatTo(race, track, seat) : null;
      if (threat) {
        const [name, counter] = texts.warnings[threat];
        warning = [name, mine.gadget === 'parapluie' && threat !== 'mousse' ? texts.openUmbrella : counter];
      } else warning = null;
      written.value = warning !== null;
      if (race.time >= 0) status.value = warning ? warning.join(' ') : mine.lost > LOST.said ? texts.turn : socks ? pairs() : texts.state(lap, race.laps);
      // After Bison finishes, give the player another minute to cross for a time.
      const rivalFinish = sprint ? race.karts[0].finish : null;
      if (mine.finish === null && rivalFinish !== null && race.time > rivalFinish + 60) return conclude();
      if (mine.finish !== null && race.time > mine.finish + AFTER) {
        if (sprint) return conclude();
        if (streets) praise = splits.map((t, i) => texts.seconds(t - (splits[i - 1] ?? 0))).join(' · ');
        else if (trace && lesson === undefined) {
          const record = !best || mine.finish < best.time;
          praise = record ? texts.record(helped) : texts.best(texts.seconds(best.time), helped);
          if (record) saveBest(race.circuit, race.level, { time: mine.finish, kart: mine.kart, pilot: mine.pilot, trace: trace.text }, race.laps, list);
        }
        // The time is kept even when the podium has not come.
        if (!LATER.podium) return conclude();
        honour = 0;
        order = race.karts.map((_, i) => i).sort((a, b) => race.karts[a].rank - race.karts[b].rank).slice(0, 3);
        for (const one of show.sparks) one.life = 0;
        Object.assign(eye, createEye());
        followKart(eye, track, { ...mine, s: PODIUM.s, d: 0, y: 0, vs: 0, vd: 0, slide: 0, boost: 0, air: false }, [], seat, 0);
        hint.value = '';
      }
    },
    render(r) {
      if (flat) return drawFlat(r, mine.kart, mine.pilot);
      if (honour >= 0) {
        if (outcome.value) return; // the panel of the page says it from now on
        LATER.podium!.drawEnd(r, free, texts.rank(mine.rank + 1), texts.seconds(mine.finish ?? 0), praise, mine.rank === 0);
        if (part.place.credit) drawCredit(r, free, credit);
        return;
      }
      placeButtons(r, free, wheel, ctx.options.boutons === 'gauche');
      drawThumb(r, wheel, mine);
      // The page has its own pieces in the corner of a wide box: the place is under them.
      corner.x = free.x + 14;
      corner.y = free.y + (shape.wide ? shape.over.left + 4 : 70);
      drawRace(r, texts, corner, mine, race.karts.length);
      map?.(r, free);
      if (socks) drawSocks(r, corner, socks.unique, race.time - socks.pairedAt);
      const { left } = wheel.buttons;
      if (wheel.shown.use || wheel.shown.slide || (left && mine.finish === null)) drawButtons(r, texts, wheel, mine);
      drawCount(r, texts, free, race.time, sprint);
      if (part.place.credit && lesson !== undefined) drawCredit(r, besideButtons(free, wheel.buttons, ctx.options.boutons === 'gauche'), credit);
      else if (part.place.credit && race.time <= CREDITED) drawCredit(r, left ? { ...free, height: left.y - left.r - 8 - free.y } : free, credit);
      if (bannered > 0) drawBanner(r, free, banner);
      if (warning) drawWarning(r, free, ...warning, bannered > 0);
      else if (bannered <= 0 && mine.gadget && race.time > 0 && race.time < gadgetUntil) {
        drawWarning(r, free, texts.gadgets[mine.gadget], texts.gadgetTips[mine.gadget]);
      }
    },
    /** A lesson points at the button of the slide, the lowest one, or at that of the gadget. */
    target3d(target) {
      const { x, y, r } = wheel.buttons[target.y > VIEW.height - 110 ? 'slide' : 'use'];
      return { x: x - r, y: y - r, width: 2 * r, height: 2 * r };
    },
    render3d: flat ? undefined : (r3) => {
      if (!shape.wide) free = r3.free;
      const turn = honour >= 0 ? Math.PI + (r3.reducedMotion ? 0 : 0.42 * Math.sin(honour * 0.7 - 0.6))
        : 0;
      camera.look(eye, track, free.width / free.height, r3.reducedMotion, turn, honour >= 0 ? 2.1 : 1);
      const { x, z, lookX, lookZ } = camera.sight;
      // The part of the world with real shadows goes with the eye, by steps: each one draws the shadows of the town again.
      const [cx, cz] = [Math.round((x + lookX * 26) / 16) * 16, Math.round((z + lookZ * 26) / 16) * 16];
      const cy = Math.round(roadAt(track, mine.s) / 12) * 12;
      const key = cx * 4096 + cz + cy / 4096;
      if (key !== stagedAt) {
        stagedAt = key;
        look.stage = { min: [cx - 34, cy - 16, cz - 34], max: [cx + 34, cy + 18, cz + 34] };
      }
      if (r3.level === 'high' || r3.level === 'medium') look.shadows = show.shadows;
      look.fog = r3.level === 'plain' ? part.theme.fog : undefined;
      look.ambient = look.fog && 0.52;
      // Prepare the actual view in small steps. No late response can
      // replace a picture once the lights have changed.
      if (ticket === latest) watch?.sample(r3, race.time >= 0 && mine.finish === null);
      // Use the lead-in before the first numeral for the plain grid too.
      // The race clock never waits for scenery.
      if (cold && r3.resolution && race.time < -3) {
        if (!world.city.draw(r3, camera.sight, mine.s, true, performance.now() + 3)) {
          r3.begin(camera, look);
          return;
        }
        cold = false;
      }
      if (candidate && !active()) candidate = undefined;
      if (candidate && candidate.city.draw(r3, camera.sight, mine.s, false, performance.now() + 3)) {
        world = candidate;
        candidate = undefined;
        look.mood = review?.night ?? world.mood;
      }
      r3.begin(camera, look);
      world.draw(r3, camera.sight, honour >= 0 ? PODIUM.s : mine.s, race.time < 0);
      if (honour >= 0) LATER.podium!.drawPodium(r3, show, race, track, PODIUM.s, order, seat);
      else {
        drawShow(r3, show, race, track, seat, camera.sight);
        if (best) (ghost ??= LATER.ghost?.(best, track))?.(r3, race.time, mine);
      }
    },
    dispose() { ticket = 0; candidate = undefined; },
  };
}

const module: GameModule = {
  meta,
  create,
  scene: ScaledRenderer,
  selection: {
    options: ['bolide', 'pilote', 'circuit', 'mode'],
    // Only the chooser can set the sprint's Paris circuit, kart and driver together.
    panelOnly: ['mode'],
    rememberSelection: ({ mode = 'classic', circuit }) => mode === 'classic' && !circuit?.startsWith('paris-'),
  },
  cover: {
    box,
    prepared: FLAT,
    area: { x: 8, y: 170, size: 320 },
    play: () => {},
  },
};
export default module;
