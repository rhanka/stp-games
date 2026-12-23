/** Turns a scenario and its pictures into a game: all that a title calls. */
import { computed, type ReadonlySignal, signal, type Signal } from '@preact/signals';
import type { Chapter, GameContext, GameCover, GameInstance, GameMeta, GameModule, GameShape, InputEvent, Outcome, Renderer } from '../core/contract';
import { Framed } from '../gl/framed';
import { better, clockText, isTimed, clockOf, parseResult, type Result } from './clock';
import type { Answer, Paragraph, Scenario, Step } from './format';
import { type Gesture, gestureOf } from './moves';
import { panelOf } from './Panel';
import { drawDark, fieldIn, type Frame, frameIn, type Picture, type Seen, VIEW, WHOLE } from './picture';
import { act, begin, faultOf, fromPosition, type Offer, offers, type Play, type PlayAction, ready, type Reply, resultOf, sceneOf, timeLeft, toPosition, truths, wait } from './rules';
import { spokenText, texts } from './texts';

export interface Title {
  meta: Pick<GameMeta, 'id' | 'learning'> & Partial<GameMeta>;
  /** As a JSON file gives it: src/narrative/check.test.ts answers for its form. */
  scenario: unknown;
  pictures: Readonly<Record<string, Picture>>;
  /** Drawings of the things and of the options, by id: the paths of a 24 x 24 icon. */
  icons?: Readonly<Record<string, string>>;
  /** Steps done before the picture of the catalogue: it shows the scene where they lead. */
  cover?: readonly string[];
  /** Its box on the shelf. */
  box?: GameCover['box'];
}

/** The default export of later.ts: pictures that the round can wait for. */
export type Later = Title['pictures'];

/** What lies over the scene. */
export type Sheet =
  | { readonly kind: 'ask'; readonly step: Step }
  | { readonly kind: 'gesture'; readonly step: Step; readonly gesture: Gesture; readonly things: readonly string[] | null }
  | { readonly kind: 'book' }
  | { readonly kind: 'help'; readonly step: Step | null };

export interface Said {
  readonly kind: Reply['kind'] | 'scene';
  readonly paragraphs: readonly Paragraph[];
  /** What the player has just received. */
  readonly gained: readonly string[];
  readonly penalty: number;
  /** One more at each reply, so that the same words come again. */
  readonly turn: number;
}

/** A round, as the panel plays it. */
export interface Table {
  readonly scenario: Scenario;
  readonly pictures: Title['pictures'];
  readonly icons: NonNullable<Title['icons']>;
  readonly play: Signal<Play>;
  readonly said: Signal<Said>;
  readonly sheet: Signal<Sheet | null>;
  /** The thing in the hand. */
  readonly hand: Signal<string | null>;
  /** The answer that is being made, by step. */
  readonly drafts: Map<string, Answer>;
  /** The light of a search, in the units of the picture, and what it has found. */
  readonly light: Signal<{ x: number; y: number }>;
  readonly found: Signal<readonly number[]>;
  /** The picture of the sheet or of the place is on its way, or could not come. The texts say all that it shows. */
  readonly lacks: ReadonlySignal<false | 'coming' | 'failed'>;
  bring(): void;
  /** Seconds before the next try: see `PATIENCE`. */
  readonly pause: Signal<number>;
  /** Where the picture lies on a screen held flat, in shares of the width of the box: left, top, width. Null elsewhere: it is the box. */
  readonly frame: Signal<readonly [number, number, number] | null>;
  /** The step whose button has the focus. */
  readonly focus: Signal<string | null>;
  /** The keyboard comes from the scene: one more at each time. */
  readonly called: Signal<number>;
  readonly ended: Signal<boolean>;
  /** Of the scene, or of what is looked at closer. */
  readonly picture: () => Picture | undefined;
  touch(offer: Offer): void;
  hold(thing: string): void;
  answer(step: Step, answer: Answer): void;
  complete(): void;
  /** Puts away what lies over the scene. */
  close(): void;
  rung(step: Step): void;
  go(scene: string): void;
  back(): void;
  moveLight(x: number, y: number): void;
  sound: NonNullable<GameContext['sound']>;
  finish(): void;
}

/**
 * A wrong answer that costs no minute, because the step has reached its limit or because a clue is missing, makes the player wait a little: to try
 * every combination takes longer than to look. The first tries without all the clues are free of that too.
 */
const PATIENCE = { seconds: 20, freeTries: 3 };
const LIGHT = 34;
/** Seconds between two saved times, when nothing else is saved. */
const SAVE_EVERY = 5;
const NIGHT = [0.02, 0.03, 0.06, 1] as const;

export function createRound(title: Title, ctx: GameContext): GameInstance & { table: Table } {
  const scenario = title.scenario as Scenario;
  const play = signal(ctx.prepared ? fromPosition(scenario, ctx.prepared, ctx.options.chrono !== 'non') : begin(scenario, ctx.options.chrono !== 'non'));
  // A position is kept from the first step on: without one, it could not be read.
  const isAnew = Boolean(ctx.prepared) && play.peek().log.length < 2;
  const said = signal<Said>({ kind: 'scene', paragraphs: isAnew ? [{ fr: texts.anew, en: texts.anew }] : [], gained: [], penalty: 0, turn: 0 });
  const sheet = signal<Sheet | null>(null);
  const hand = signal<string | null>(null);
  const light = signal({ x: VIEW.width / 2, y: 118 });
  const found = signal<readonly number[]>([]);
  const pause = signal(0);
  const tries = new Map<string, Set<string>>(); // different wrong answers that have cost nothing, by step
  const pictures = { ...title.pictures };
  const later = signal<false | 'coming' | 'failed'>(false);
  const bring = async () => {
    later.value = 'coming';
    try {
      Object.assign(pictures, await ctx.later!());
      later.value = false;
    } catch {
      later.value = 'failed';
    }
  };
  const lacks = computed(() => {
    const key = pictureKey();
    return later.value !== false && key !== undefined && !pictures[key] ? later.value : false;
  });
  const focus = signal<string | null>(null);
  const shares: Table['frame'] = signal(null);
  let frame: Frame = WHOLE;
  const framed = new Framed();
  const called = signal(0);
  const ended = signal(sceneOf(play.peek()).ending !== undefined);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const progress = signal(ctx.progress ?? '');
  const left = signal(clockText(timeLeft(play.peek())));
  let unsaved = 0; // seconds that `play` does not know yet
  let time = 0;
  let sinceSave = 0;
  let waited = 0; // what is left of `pause`, to the frame
  const sound = ctx.sound ?? (() => {});

  const now = () => wait(play.peek(), unsaved);
  const save = (next: Play) => {
    unsaved = sinceSave = 0;
    if (next.log.length > 1) saves.value = toPosition(next);
  };
  const showTime = (next: Play) => {
    if (next.timed) left.value = clockText(timeLeft(next));
  };
  const change = (action: PlayAction): Reply => {
    if (later.peek() === 'failed') void bring();
    const before = play.peek();
    const { play: next, reply } = act(now(), action);
    const gained = [...truths(next)].filter((id) => !truths(before).has(id) && scenario.facts[id] && scenario.facts[id].type !== 'memory');
    if (next.at !== before.at) time = 0;
    play.value = next;
    save(next);
    showTime(next);
    said.value = { kind: reply.kind === 'moved' ? 'scene' : reply.kind, paragraphs: reply.paragraphs, gained, penalty: reply.penalty, turn: said.peek().turn + 1 };
    if (hand.peek() && truths(next) !== truths(before)) hand.value = null;
    ended.value = sceneOf(next).ending !== undefined;
    if (ended.peek()) sheet.value = null;
    if (reply.kind === 'wrong') sound('error');
    else if (reply.kind === 'moved') sound('step');
    else if (gained.some((id) => scenario.facts[id].type === 'thing')) sound('pickup');
    else if (reply.kind === 'done') sound('flip');
    else sound('tap');
    return reply;
  };
  const say = (kind: Said['kind'], text?: string) => {
    said.value = { kind, paragraphs: text === undefined ? [] : [{ fr: text, en: text }], gained: [], penalty: 0, turn: said.peek().turn + 1 };
  };
  const openGesture = (step: Step, things: readonly string[] | null) => {
    found.value = [];
    light.value = { x: VIEW.width / 2, y: 118 };
    sheet.value = { kind: 'gesture', step, gesture: gestureOf(scenario, step)!, things };
  };
  const pictureKey = () => {
    const open = sheet.value;
    return open?.kind === 'gesture' && 'picture' in open.gesture ? open.gesture.picture : sceneOf(play.value).picture;
  };

  const table: Table = {
    scenario, pictures, lacks, bring: () => void bring(), pause, icons: title.icons ?? {}, play, said, sheet, hand, drafts: new Map(), light, found, frame: shares, focus, called, ended, sound,
    picture: () => pictures[pictureKey() ?? ''],
    touch({ step, state }) {
      const thing = hand.peek();
      const gesture = gestureOf(scenario, step);
      if (state === 'open' && step.uses && thing) {
        const isRight = step.uses.length === 1 && step.uses[0] === thing;
        if (isRight && gesture) openGesture(step, [thing]);
        else change({ type: 'bring', step: step.id, things: [thing] });
      } else if (thing && state === 'open') {
        say('nothing', texts.noUse);
        hand.value = null;
      } else if (state === 'open' && step.ask) {
        sheet.value = { kind: 'ask', step };
        sound('tap');
      } else if (state !== 'locked' && gesture && !step.uses) {
        openGesture(step, null);
        if (gesture.kind === 'look') change({ type: 'touch', step: step.id });
        else sound('tap');
      } else {
        change({ type: 'touch', step: step.id });
      }
    },
    hold(thing) {
      const other = hand.peek();
      if (other === thing) hand.value = null;
      else if (other === null) {
        hand.value = thing;
        sound('tap');
      } else {
        const { kind, paragraphs } = change({ type: 'join', things: [other, thing] });
        if (kind === 'wrong' && !paragraphs.length) said.value = { ...said.peek(), paragraphs: [{ fr: texts.mismatch, en: texts.mismatch }] };
        if (kind === 'nothing') say('nothing', texts.almost);
        hand.value = null;
      }
    },
    answer(step, answer) {
      if (pause.peek() > 0) return;
      const fault = faultOf(step, answer);
      const free = tries.get(step.id) ?? new Set();
      tries.set(step.id, free);
      const isNew = !free.has(fault) && !play.peek().faults.includes(fault);
      const { kind, penalty } = change({ type: 'answer', step: step.id, answer });
      if (kind === 'wrong') {
        if (!isNew || penalty > 0 || !play.peek().timed) return;
        free.add(fault);
        if (ready(play.peek(), step) || free.size > PATIENCE.freeTries) pause.value = waited = PATIENCE.seconds;
        return;
      }
      sheet.value = null;
      sound('pop', 0.15);
    },
    complete() {
      const open = sheet.peek();
      if (open?.kind !== 'gesture') return;
      sheet.value = null;
      if (open.gesture.kind === 'look') return;
      change(open.things ? { type: 'bring', step: open.step.id, things: open.things } : { type: 'touch', step: open.step.id });
      sound('pop', 0.15);
    },
    close() {
      const open = sheet.peek();
      if (open?.kind === 'gesture' && open.gesture.kind === 'look') table.complete();
      else sheet.value = null;
    },
    rung: (step) => void change({ type: 'rung', step: step.id }),
    go(scene) {
      hand.value = null;
      change({ type: 'go', scene });
    },
    back: () => void change({ type: 'back' }),
    moveLight(x, y) {
      const open = sheet.peek();
      if (open?.kind !== 'gesture' || open.gesture.kind !== 'search') return;
      light.value = { x: Math.min(VIEW.width, Math.max(0, x)), y: Math.min(VIEW.height, Math.max(0, y)) };
      const near = open.gesture.finds.flatMap((find, index) =>
        (!found.peek().includes(index) && Math.hypot((find.x / 100) * VIEW.width - x, (find.y / 100) * VIEW.height - y) < LIGHT * 0.62 ? [index] : []));
      if (!near.length) return;
      found.value = [...found.peek(), ...near];
      sound('pop');
    },
    finish() {
      if (outcome.peek() || !ended.peek()) return;
      const result: Result = resultOf(play.peek());
      const story = !isTimed(scenario);
      if (!story) progress.value = JSON.stringify(better(parseResult(progress.peek()), result));
      outcome.value = {
        result: story || sceneOf(play.peek()).ending !== 'success' ? 'finished' : 'won',
        message: story ? texts.finished : told(result, scenario),
      };
    },
  };

  const chapter = computed((): Chapter => {
    const scene = sceneOf(play.value);
    const name = spokenText(scene.name ?? scenario.chapters.find(({ id }) => id === scene.chapter)!.title);
    return { name: name.length > 26 ? spokenText(scenario.title).slice(0, 26) : name, count: play.value.timed ? left.value : '' };
  });

  /** The nearest step under a finger that touches the scene itself. */
  const touchScene = (x: number, y: number) => {
    const spots = table.picture()?.spots;
    if (!spots || sheet.peek() || ended.peek()) return;
    const far = ({ x: left, y: top, width, height }: { x: number; y: number; width: number; height: number }) =>
      Math.hypot(Math.max(left - x, 0, x - left - width), Math.max(top - y, 0, y - top - height));
    const near = offers(play.peek()).filter(({ step }) => spots[step.id]).map((offer) => ({ offer, distance: far(spots[offer.step.id]) }))
      .sort((a, b) => a.distance - b.distance)[0];
    if (near && near.distance < 16) table.touch(near.offer);
  };

  const see = (still: boolean): Seen => ({ has: (id) => truths(play.peek()).has(id), time: still ? 60 : time });
  if (ctx.later) void bring();
  return {
    table,
    status: computed(() => chapter.value.name),
    score: signal(null),
    outcome,
    chapter,
    saves,
    progress,
    tension: computed(() => (play.value.timed && !ended.value ? Math.min(1, Math.max(0, 1 - timeLeft(play.value) / (clockOf(scenario).minutes * 60))) : 0)),
    panel: panelOf(table),
    fit(shape: GameShape) {
      frame = shape.wide ? frameIn(shape) : WHOLE;
      shares.value = shape.wide ? [frame.left / shape.width, frame.top / shape.width, (VIEW.width * frame.zoom) / shape.width] : null;
    },
    field: () => fieldIn(frame),
    input(event: InputEvent) {
      if (event.type === 'action' && event.phase === 'down') called.value++;
      if (event.type !== 'pointer') return;
      const [x, y] = [(event.x - frame.left) / frame.zoom, (event.y - frame.top) / frame.zoom];
      const open = sheet.peek();
      if (open?.kind === 'gesture' && open.gesture.kind === 'search') {
        if (event.phase === 'down' || event.phase === 'move') table.moveLight(x, y);
      } else if (event.phase !== 'up') return;
      else if (open) table.close(); // a touch beside it
      else touchScene(x, y);
    },
    update(dt) {
      time += dt;
      if (ended.peek()) return;
      if (pause.peek() > 0) {
        waited -= dt;
        if (Math.ceil(waited) < pause.peek()) pause.value = Math.max(0, Math.ceil(waited));
      }
      unsaved += dt;
      sinceSave += dt;
      showTime(now());
      if (sinceSave < SAVE_EVERY) return;
      const next = now();
      play.value = next;
      save(next);
    },
    render(under: Renderer) {
      const r = frame === WHOLE ? under : framed.on(under, { ...VIEW, ...frame });
      const seen = see(r.reducedMotion);
      const picture = table.picture();
      if (picture) picture.draw(r, seen);
      else r.clear(NIGHT);
      const open = sheet.peek();
      if (open?.kind === 'gesture' && open.gesture.kind === 'search') {
        const { x, y } = light.peek();
        drawDark(r, x, y, LIGHT, NIGHT);
        for (const index of found.peek()) {
          const find = open.gesture.finds[index];
          r.circle((find.x / 100) * VIEW.width, (find.y / 100) * VIEW.height, 11, [1, 0.86, 0.5, 0.9], { stroke: 1.5 });
        }
        return;
      }
      const spot = picture?.spots?.[focus.peek() ?? ''];
      if (spot && !open) r.rect(spot.x, spot.y, spot.width, spot.height, [1, 0.9, 0.62, 0.95], { radius: 9, stroke: 1.8 });
    },
    dispose() {},
  };
}

/** The time, what was lost, and a rank or the sentence of the scenario. */
function told({ seconds, penalties, hints, rank }: Result, scenario: Scenario): string {
  if (!rank) return texts.calmResult(hints);
  const { minutes, end } = clockOf(scenario);
  const total = seconds + penalties * 60;
  const word = end ? spokenText(total <= minutes * 60 ? end.inTime : end.over) : `${texts.rank(texts.ranks[rank])}.`;
  return `${word} ${texts.result(clockText(total), penalties, hints)}`;
}

export function narrativeGame(title: Title): GameModule {
  const scenario = title.scenario as Scenario;
  const timed = isTimed(scenario);
  /** Goes through the steps of the picture of the catalogue. Throws when one of them cannot be done. */
  const prepared = title.cover?.reduce((play, step) => {
    const next = act(play, { type: 'touch', step });
    if (next.reply.kind !== 'done' && next.reply.kind !== 'moved') throw new Error(`${scenario.id}: "${step}" cannot be done before the picture`);
    return next.play;
  }, begin(scenario));
  return {
    meta: {
      title: spokenText(scenario.title),
      summary: `${spokenText(scenario.goal)} ${texts.length(scenario.minutes, scenario.age)}`,
      rules: [...texts.rules],
      players: 1,
      view: VIEW,
      wide: { height: VIEW.height },
      categories: [scenario.kind === 'escape' ? 'escape' : 'reflexion'],
      energy: 'calm',
      options: timed ? [{
        id: 'chrono',
        label: texts.clock,
        choices: [{ value: 'oui', label: texts.timed(clockOf(scenario).minutes) }, { value: 'non', label: texts.calm }],
        default: clockOf(scenario).start === 'countdown' ? 'oui' : 'non',
      }] : undefined,
      ...title.meta,
    },
    create: (ctx) => createRound(title, ctx),
    cover: { prepared: prepared && toPosition(prepared), area: { x: 60, y: 0, size: 240 }, play: () => {}, box: title.box },
    kept(progress) {
      const result = parseResult(progress);
      return result ? texts.best(told(result, scenario)) : '';
    },
  };
}
