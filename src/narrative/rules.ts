/** Plays a scenario: pure functions, without a page, a renderer, a clock of its own or chance. */
import { clockOf, isTimed, rankOf, type Result } from './clock';
import type { Answer, Condition, Fact, Paragraph, Question, Quest, Rule, Scenario, Scene, Step, Text } from './format';

export interface Play {
  readonly scenario: Scenario;
  /** Steps done and scenes entered, in order. */
  readonly log: readonly string[];
  /** The current scene. */
  readonly at: string;
  /** Hints opened, by step. */
  readonly rungs: Readonly<Record<string, number>>;
  /** Null: one screen. */
  readonly role: string | null;
  /** Whether the time and the penalties count. */
  readonly timed: boolean;
  readonly seconds: number;
  /** Each different mistake, once. */
  readonly faults: readonly string[];
  /** The same, for the wrong answers that have cost no minute. */
  readonly tried: readonly string[];
  /** Seconds before the next answer: see `PATIENCE`. */
  readonly pause: number;
  /** The open weather: src/narrative/format.ts, `airs`. */
  readonly air: string | null;
}

export type PlayAction =
  | { type: 'touch'; step: string }
  | { type: 'bring'; step: string; things: readonly string[] }
  | { type: 'join'; things: readonly string[] }
  | { type: 'answer'; step: string; answer: Answer }
  | { type: 'go'; scene: string }
  | { type: 'rung'; step: string }
  | { type: 'air'; air: string | null }
  | { type: 'back' };

export type ReplyKind = 'done' | 'again' | 'wrong' | 'moved' | 'nothing';
export interface Reply {
  readonly kind: ReplyKind;
  readonly paragraphs: readonly Paragraph[];
  /** Minutes that this action has just cost. */
  readonly penalty: number;
}

// 1. The scenario, by id

interface Index {
  readonly scenes: ReadonlyMap<string, Scene>;
  readonly steps: ReadonlyMap<string, { step: Step; scene: Scene | null }>;
  readonly roams: ReadonlySet<string>;
}
const indexes = new WeakMap<Scenario, Index>();
export function indexOf(scenario: Scenario): Index {
  let index = indexes.get(scenario);
  if (!index) {
    index = {
      scenes: new Map(scenario.scenes.map((scene) => [scene.id, scene])),
      steps: new Map<string, { step: Step; scene: Scene | null }>([
        ...(scenario.bag ?? []).map((step) => [step.id, { step, scene: null }] as const),
        ...scenario.scenes.flatMap((scene) => (scene.steps ?? []).map((step) => [step.id, { step, scene }] as const)),
      ]),
      roams: new Set(scenario.chapters.filter(({ roam }) => roam).map(({ id }) => id)),
    };
    indexes.set(scenario, index);
  }
  return index;
}
export const sceneOf = ({ scenario, at }: Play): Scene => indexOf(scenario).scenes.get(at)!;
const factOf = ({ scenario }: Play, id: string): Fact | undefined => (Object.hasOwn(scenario.facts, id) ? scenario.facts[id] : undefined);

/** To give a thing to a person is no puzzle. */
export const isPuzzle = (step: Step): boolean => Boolean(step.ask || (step.uses && !step.with));

// 2. What is true

export const holds = (condition: Condition | undefined, truths: ReadonlySet<string>): boolean =>
  (condition ?? []).every((part) => (typeof part === 'string' ? truths.has(part) : part.of.filter((id) => truths.has(id)).length >= part.count));

export const shownOf = (paragraphs: readonly Paragraph[] | undefined, truths: ReadonlySet<string>, open: string | null = null): Paragraph[] =>
  (paragraphs ?? []).filter(({ when, unless, air }) => holds(when, truths) && !(unless && holds(unless, truths)) && (!air || air === open));

const factsOfLogs = new WeakMap<readonly string[], ReadonlySet<string>>();
/** A fact never becomes false: each step and each scene of the log only adds some. */
export function truths({ scenario, log }: Pick<Play, 'scenario' | 'log'>): ReadonlySet<string> {
  let all: ReadonlySet<string> | undefined = factsOfLogs.get(log);
  if (!all) {
    const { scenes, steps } = indexOf(scenario);
    all = new Set<string>(log.flatMap((id) => [id, ...(steps.get(id)?.step.gives ?? scenes.get(id)?.gives ?? [])]));
    factsOfLogs.set(log, all);
  }
  return all;
}

/** Things in the bag, or clues in the notebook, from the oldest. A thing leaves the bag once every step that uses it, or waits for it, is done. */
export function known(play: Play, type: 'thing' | 'clue'): readonly string[] {
  const all = truths(play);
  const users = (id: string) => [...indexOf(play.scenario).steps.values()].filter(({ step }) => step.uses?.includes(id) || step.needs?.includes(id));
  const isSpent = (id: string) => users(id).length > 0 && users(id).every(({ step }) => all.has(step.id));
  return [...all].filter((id) => factOf(play, id)?.type === type && !(type === 'thing' && isSpent(id)));
}

export const quests = (play: Play): readonly { quest: Quest; state: 'open' | 'done' }[] =>
  (play.scenario.quests ?? []).filter(({ start }) => holds(start, truths(play)))
    .map((quest) => ({ quest, state: holds(quest.done, truths(play)) ? 'done' : 'open' }));

/** What a person says once nothing new is left: the last sentence that holds. */
export const told = (play: Play, person: string): Paragraph | null =>
  shownOf(play.scenario.people?.find(({ id }) => id === person)?.says, truths(play)).at(-1) ?? null;

// 3. What can be done

const isRoam = (play: Play) => indexOf(play.scenario).roams.has(sceneOf(play).chapter);

/** Fills the page: left by its own step only. */
const isPage = ({ scenario }: Play, id: string) => scenario.play?.page?.includes(id) ?? false;
/** The places where the player can go, the current one included. None from a place that fills the page, and never back to it. */
export const places = (play: Play): readonly Scene[] =>
  (isRoam(play) && !isPage(play, play.at) ? play.scenario.scenes.filter(({ id, chapter, needs, steps }) => chapter === sceneOf(play).chapter && holds(needs, truths(play))
    && !(isPage(play, id) && steps?.some((step) => step.to && truths(play).has(step.id)))) : []);

/** Another answer of the same choice closes this one. */
const isAnswered = (play: Play, { id, choice }: Step) =>
  choice !== undefined && [...indexOf(play.scenario).steps.values()].some(({ step }) => step.choice === choice && step.id !== id && truths(play).has(step.id));

/** The weather that this step waits for is open. */
const isUnder = (play: Play, { air }: Step) => !air || air === play.air;
/** The weathers that the player can open. */
export const airsOf = (play: Play): readonly string[] => (play.scenario.play?.airs ?? []).filter((id) => truths(play).has(id));

export interface Offer { readonly step: Step; readonly state: 'open' | 'locked' | 'done' }
/** The steps of the scene, and what can be said to a person met in this chapter. One that waits without a word stays hidden. */
export function offers(play: Play): readonly Offer[] {
  const all = truths(play);
  const here = sceneOf(play);
  return [...indexOf(play.scenario).steps.values()]
    .filter(({ step, scene }) => scene && (scene === here || (step.with && scene.chapter === here.chapter && all.has(scene.id))))
    .flatMap(({ step }): Offer[] => {
      if (all.has(step.id)) return [{ step, state: 'done' }];
      if (isAnswered(play, step)) return [];
      if (holds(step.needs, all)) return [{ step, state: isUnder(play, step) ? 'open' : 'locked' }];
      return step.locked ? [{ step, state: 'locked' }] : [];
    });
}
/** The steps of the bag that are still to be done: the page never lists them, they are for the player to find. */
export const joins = (play: Play): readonly Step[] =>
  (play.scenario.bag ?? []).filter((step) => !truths(play).has(step.id) && holds(step.needs, truths(play)));

/** Every clue of `from` is known. */
export const ready = (play: Play, step: Step): boolean => holds(step.ask?.from, truths(play));

/** An option that is a fact is offered only once it is known. */
export const optionsOf = (play: Play, ask: Question, slot: Question['slots'][number]): readonly string[] =>
  (slot.options ?? ask.options ?? []).filter((id) => !factOf(play, id) || truths(play).has(id));

/** True when a complete answer goes against a rule. */
export function broken(ask: Question, rule: Rule, answer: Answer): boolean {
  const place = (option: string) => ask.slots.findIndex((slot) => answer[slot.id] === option);
  return Object.entries(rule.is ?? {}).some(([slot, option]) => answer[slot] !== option)
    || Object.entries(rule.not ?? {}).some(([slot, options]) => options.includes(answer[slot]))
    || (rule.before !== undefined && place(rule.before[0]) >= place(rule.before[1]))
    || (rule.next !== undefined && place(rule.next[0]) + 1 !== place(rule.next[1]));
}
export const isRight = (ask: Question, answer: Answer): boolean =>
  [ask.answer, ...(ask.also ?? [])].some((right) => ask.slots.every(({ id }) => answer[id] === right[id]));

// 4. The time

export const paidHints = ({ scenario, rungs }: Play): number =>
  Object.values(rungs).reduce((sum, count) => sum + clockOf(scenario).hint.slice(0, count).filter((price) => price > 0).length, 0);

/** Minutes by step, without a limit. A repeated mistake is one mistake. Those of the bag count together. */
function costs({ scenario, rungs, faults }: Play): Map<string, number> {
  const { penalty, hint } = clockOf(scenario);
  const all = new Map<string, number>();
  const add = (step: string, minutes: number) => all.set(step, (all.get(step) ?? 0) + minutes);
  for (const fault of faults) {
    const [step, kind] = fault.split(':');
    add(step, penalty[kind as keyof typeof penalty] ?? 0);
  }
  for (const [step, count] of Object.entries(rungs)) add(step, hint.slice(0, count).reduce((a, b) => a + b, 0));
  return all;
}
/** In minutes. A step never costs more than its `most`. */
export function penalties(play: Play): number {
  const { most = Infinity } = clockOf(play.scenario);
  return play.timed ? [...costs(play).values()].reduce((sum, cost) => sum + Math.min(most, cost), 0) : 0;
}
/** What `minutes` more would really cost for this step, or for the pairs of the `bag`: nothing once its limit is reached. */
export function priceOf(play: Play, step: string, minutes: number): number {
  const { most = Infinity } = clockOf(play.scenario);
  return play.timed ? Math.max(0, Math.min(minutes, most - (costs(play).get(step) ?? 0))) : 0;
}
/** Seconds left, below zero once the length announced has passed: the round goes on. */
export const timeLeft = (play: Play): number => clockOf(play.scenario).minutes * 60 - play.seconds - penalties(play) * 60;

/** The clock runs until the ending, except where the scenario stops it. */
export const wait = (play: Play, seconds: number): Play => (sceneOf(play).ending ? play : {
  ...play,
  pause: Math.max(0, play.pause - seconds),
  seconds: play.seconds + (clockOf(play.scenario).stops?.includes(`scene:${play.at}`) ? 0 : seconds),
});

/**
 * A wrong answer that costs no minute, because the step has reached its limit or because a clue is missing, makes the player wait a little: to try
 * every combination takes longer than to look. The first tries without all the clues are free of that too.
 */
export const PATIENCE = { seconds: 20, freeTries: 3 };

export function resultOf(play: Play): Result {
  const cost = penalties(play);
  const hints = Object.values(play.rungs).reduce((sum, count) => sum + count, 0);
  return {
    seconds: Math.round(play.seconds), penalties: cost, hints,
    rank: play.timed ? rankOf(play.seconds + cost * 60, clockOf(play.scenario).minutes, paidHints(play)) : null,
  };
}

// 5. To play

/**
 * The scenario at its easy level: the same places, and the same steps but for the `hard` ones, so that a saved round reads both. Null when it has one
 * level only. No condition names what the easy level does not have; a text that is told only with it is not told.
 */
export function easier(scenario: Scenario): Scenario | null {
  const [steps, facts] = [scenario.scenes.flatMap((scene) => scene.steps ?? []), Object.values(scenario.facts)];
  if (![...steps, ...facts].some(({ easy }) => easy)) return null;
  const kept = new Set([...steps.filter(({ hard }) => !hard).flatMap(({ id, gives = [], easy }) => [id, ...(easy?.gives ?? gives)]), ...scenario.scenes.flatMap(({ gives = [] }) => gives)]);
  const gone = new Set(steps.flatMap(({ id, gives = [] }) => [id, ...gives]).filter((id) => !kept.has(id)));
  const without = (condition?: Condition) => condition?.flatMap((part) => (typeof part === 'string' ? (gone.has(part) ? [] : part) : { ...part, of: part.of.filter((id) => !gone.has(id)) }));
  const told = (paragraphs: Paragraph[]) => paragraphs.filter(({ when = [] }) => !when.some((part) => typeof part === 'string' && gone.has(part))).map((one) => (one.unless ? { ...one, unless: without(one.unless) } : one));
  const { play } = scenario;
  return {
    ...scenario,
    play: play && {
      ...play,
      clock: play.clock && { ...play.clock, ...play.clock.easy },
      moves: play.moves && Object.fromEntries(Object.entries(play.moves).filter(([id]) => !gone.has(id)).map(([id, move]) => [id, { ...move, ...move.easy }])),
    },
    quests: scenario.quests?.map((quest) => ({ ...quest, start: without(quest.start), done: without(quest.done)! })),
    facts: Object.fromEntries(Object.entries(scenario.facts).filter(([id]) => !gone.has(id)).map(([id, fact]) => [id, { ...fact, ...fact.easy }])),
    scenes: scenario.scenes.map((scene) => ({
      ...scene,
      needs: without(scene.needs),
      text: told(scene.text),
      steps: scene.steps?.filter(({ hard }) => !hard).map((step) => ({ ...step, needs: without(step.needs), ...step.easy })),
    })),
  };
}

export const begin = (scenario: Scenario, timed = false): Play =>
  ({ scenario, log: [scenario.start], at: scenario.start, rungs: {}, role: null, timed: timed && isTimed(scenario), seconds: 0, faults: [], tried: [], pause: 0, air: null });

const enter = (play: Play, scene: string): Play => ({ ...play, at: scene, log: truths(play).has(scene) ? play.log : [...play.log, scene] });
const doStep = (play: Play, step: Step): Play => {
  const done = { ...play, log: [...play.log, step.id] };
  return step.to ? enter(done, step.to) : done;
};
/** What is told once a step is done: its own words, or those of what it gives. */
export function replyOf(play: Play, step: Step): readonly Paragraph[] {
  const own = shownOf(step.reply, truths(play), play.air);
  return own.length ? own : (step.gives ?? []).flatMap((id) => factOf(play, id)?.text ?? []);
}

const says = (...texts: (Text | undefined)[]) => texts.filter((text) => text !== undefined);
const same = (some: readonly string[], others: readonly string[]) => some.length === others.length && some.every((id) => others.includes(id));

/** The name of a wrong answer: the same one is counted once. */
export const faultOf = (step: Step, answer: Answer): string => `${step.id}:answer:${step.ask!.slots.map(({ id }) => answer[id]).join(',')}`;

export function act(play: Play, action: PlayAction): { play: Play; reply: Reply } {
  const answer = (next: Play, kind: ReplyKind, paragraphs: readonly Paragraph[] = []) =>
    ({ play: next, reply: { kind, paragraphs, penalty: penalties(next) - penalties(play) } });
  const nothing = (...texts: (Text | undefined)[]) => answer(play, 'nothing', says(...texts));
  const wrong = (fault: string, text: Text | undefined) =>
    answer(play.faults.includes(fault) ? play : { ...play, faults: [...play.faults, fault] }, 'wrong', says(text));
  const finish = (step: Step) => {
    const next = doStep(play, step);
    return answer(next, step.to ? 'moved' : 'done', replyOf(next, step));
  };

  if (sceneOf(play).ending && action.type !== 'back') return nothing();
  if (action.type === 'go') {
    const open = places(play).some(({ id }) => id === action.scene);
    return open && action.scene !== play.at ? answer(enter(play, action.scene), 'moved') : nothing();
  }
  if (action.type === 'air') return action.air === null || airsOf(play).includes(action.air) ? answer({ ...play, air: action.air }, 'moved') : nothing();
  if (action.type === 'back') {
    if (play.scenario.kind !== 'story') return nothing();
    const last = play.log.findLastIndex((id) => indexOf(play.scenario).steps.has(id));
    if (last < 0) return nothing();
    const log = play.log.slice(0, last);
    return answer({ ...play, log, at: log.findLast((id) => indexOf(play.scenario).scenes.has(id))! }, 'moved');
  }
  if (action.type === 'join') {
    const { things } = action;
    if (things.length < 2 || !things.every((id) => known(play, 'thing').includes(id))) return nothing();
    const step = joins(play).find(({ uses }) => same(uses!, things));
    if (step) return finish(step);
    // A part of the right things is no mistake.
    if (joins(play).some(({ uses }) => things.every((id) => uses!.includes(id)))) return nothing();
    return wrong(`bag:pair:${[...things].sort().join('+')}`, joins(play).find(({ uses }) => uses!.some((id) => things.includes(id)))?.wrong);
  }

  const offer = offers(play).find(({ step }) => step.id === action.step) ?? joins(play).filter(({ id }) => id === action.step).map((step): Offer => ({ step, state: 'open' }))[0];
  if (!offer) return nothing();
  const { step, state } = offer;
  if (action.type === 'rung') {
    const rung = play.rungs[step.id] ?? 0;
    if (state === 'done' || !step.hints || rung >= step.hints.length) return nothing();
    return answer({ ...play, rungs: { ...play.rungs, [step.id]: rung + 1 } }, 'nothing', [step.hints[rung]]);
  }
  if (state === 'done') return answer(play, 'again', replyOf(play, step));
  if (state === 'locked') return nothing(isUnder(play, step) || !holds(step.needs, truths(play)) ? step.locked : step.still);
  if (action.type === 'touch') return step.uses || step.ask ? nothing(step.uses ? step.wrong : step.ask!.text) : finish(step);
  if (action.type === 'bring') {
    if (!step.uses || !action.things.length || !action.things.every((id) => known(play, 'thing').includes(id))) return nothing();
    // A part of the right things is no mistake, nor a thing that this step waited for.
    if (!step.uses.every((id) => action.things.includes(id)) && action.things.every((id) => step.uses!.includes(id) || step.needs?.includes(id))) return nothing(step.wrong);
    return same(step.uses, action.things) ? finish(step) : wrong(`${step.id}:object:${[...action.things].sort().join('+')}`, step.wrong);
  }
  const { ask } = step;
  if (!ask || !ask.slots.every((slot) => optionsOf(play, ask, slot).includes(action.answer[slot.id]))) return nothing();
  if (ask.once && new Set(ask.slots.map(({ id }) => action.answer[id])).size < ask.slots.length) return nothing();
  if (isRight(ask, action.answer)) return finish(step);
  // The first clue that this answer contradicts, among those that the player has.
  const rule = ask.rules?.find((one) => holds(one.clues, truths(play)) && broken(ask, one, action.answer));
  // Nobody pays for a puzzle with a part missing. The page says that one is.
  if (!ready(play, step)) return answer(play, 'wrong', says(rule?.text ?? step.wrong));
  return wrong(faultOf(step, action.answer), rule?.text ?? step.wrong);
}

// 6. To save

export const toPosition = ({ scenario, log, at, rungs, role, timed, seconds, faults, tried, pause, air }: Play): string =>
  JSON.stringify({ version: scenario.version, log, at, rungs, role, timed, seconds: Math.round(seconds), faults, tried, pause: Math.ceil(pause), ...(air && { air }) });

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one) => typeof one === 'string') : []);
const faultsIn = (value: unknown) => [...new Set(strings(value))].filter((fault) => /^[a-z0-9-]+:(answer|object|pair):/.test(fault));

/** A round has no use for more: a damaged number stays readable. */
const LONGEST = 24 * 3600;

/**
 * Plays the list again, and leaves out what the scenario refuses. Never throws. A text that cannot be read, or that comes from another version of the
 * story, whose answers may have changed, gives the start: with the clock that the player has chosen, `timed`.
 */
export function fromPosition(scenario: Scenario, text: string, timed = false): Play {
  let data: Record<string, unknown> | null = null;
  try {
    data = JSON.parse(text);
  } catch { /* The start is a good position too. */ }
  if (typeof data !== 'object' || data === null || data.version !== scenario.version) return begin(scenario, timed);
  const { scenes, steps } = indexOf(scenario);
  let play = begin(scenario, typeof data.timed === 'boolean' ? data.timed : timed);
  for (const id of strings(data.log)) {
    const found = steps.get(id);
    const all = truths(play);
    if (scenes.has(id)) {
      if (places(play).some((scene) => scene.id === id)) play = enter(play, id);
    } else if (found && !all.has(id) && !sceneOf(play).ending && !isAnswered(play, found.step)
      && holds(found.step.needs, all) && holds(found.step.uses, all) && (!found.step.air || all.has(found.step.air))
      && (found.scene === null || found.scene.id === play.at || (isRoam(play) && found.scene.chapter === sceneOf(play).chapter && all.has(found.scene.id)))) {
      play = doStep(play, found.step);
    }
  }
  if (typeof data.at === 'string' && truths(play).has(data.at) && places(play).some(({ id }) => id === data.at)) play = { ...play, at: data.at };
  const rungs = Object.entries((data.rungs ?? {}) as Record<string, number>).flatMap(([id, count]) =>
    (steps.get(id)?.step.hints && Number.isInteger(count) && count > 0 ? [[id, Math.min(count, 3)] as const] : []));
  return {
    ...play,
    rungs: Object.fromEntries(rungs),
    role: scenario.roles?.some(({ id }) => id === data.role) ? (data.role as string) : null,
    seconds: typeof data.seconds === 'number' && data.seconds > 0 ? Math.min(data.seconds, LONGEST) : 0,
    faults: faultsIn(data.faults),
    tried: faultsIn(data.tried),
    pause: typeof data.pause === 'number' ? Math.min(Math.max(0, data.pause), PATIENCE.seconds) : 0,
    air: airsOf(play).find((id) => id === data.air) ?? null,
  };
}
