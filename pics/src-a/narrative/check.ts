/**
 * Proves that a scenario can be finished and has no dead end, that its answers are unique, that every text exists in both languages, and that
 * the length announced is the real one. It reads the conditions with the functions that play them. docs/NARRATIVE.md gives the reasoning.
 */
import { LANGUAGES } from '../core/i18n';
import { clockOf, isTimed } from './clock';
import type { Answer, Condition, Paragraph, Question, Rule, Scenario, Scene, Step } from './format';
import { gestureOf, turnsOf } from './moves';
import { broken, easier, holds, isPuzzle, shownOf as shown } from './rules';
import { shorter } from './shorter';
import { textsOf } from './texts';

const KINDS = ['escape', 'investigation', 'story', 'adventure'];
const LOOKS = ['dials', 'pick', 'order', 'beats', 'sentence', 'plan', 'trace', 'overlay'];
const FACT_TYPES = ['thing', 'clue', 'memory'];
const SIGNS = ['leaf', 'star', 'boat', 'key', 'moon', 'fish', 'bell', 'cloud'];
/** Limits by age, for the longer language: see "Size of a page" in ENGINE.md. The last line whose age is reached applies. */
const LIMITS = [
  { age: 0, page: 60, paragraph: 30, choice: 10, choices: 3 },
  { age: 7, page: 60, paragraph: 30, choice: 10, choices: 4 },
  { age: 9, page: 90, paragraph: 45, choice: 12, choices: 5 },
  { age: 13, page: 180, paragraph: 90, choice: 16, choices: 6 },
];
/**
 * How the length of a round is estimated: words a minute of a silent reading, then seconds for each step and each puzzle. Design values: no child
 * has been timed. The last line whose age is reached applies.
 */
const QUICK = { reading: 250, step: 3, puzzle: 15 };
const SLOW = [
  { age: 0, reading: 60, step: 10, puzzle: 60 },
  { age: 9, reading: 100, step: 10, puzzle: 90 },
  { age: 13, reading: 150, step: 12, puzzle: 150 },
];
/** Minutes that a timed scenario can announce. */
const LENGTHS = { least: 15, most: 90 };
/** The slow way fills at least this part of the length announced: nobody is promised an hour for twenty minutes. */
const FILLED = 0.5;
/** Beyond this, a scenario is too tangled to be proven, and probably to be played. */
const MAX_STATES = 20_000;

type Ids = ReadonlySet<string>;
const list = <T>(value: readonly T[] | undefined): readonly T[] => value ?? [];
/** The ids that a condition names. */
const idsOf = (condition: Condition | undefined): string[] => list(condition).flatMap((part) => (typeof part === 'string' ? [part] : part.of));
export const words = (text: string) => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
const plus = (set: Iterable<string>, ids: Iterable<string>): Ids => new Set([...set, ...ids]);
const NOTHING: Ids = new Set();
/** A step, and the scene where it is: none for a step of the bag. */
interface Placed { readonly step: Step; readonly scene: Scene | null }
/** A player who enters the scene `at`, by this way. */
interface Start { readonly at: string; readonly truths: Ids; readonly path: readonly string[] }
interface State extends Start { readonly all: Ids; readonly rounds: readonly Step[][] }
type Model = ReturnType<typeof model>;

/** The scenario as the proofs see it. */
function model(scenario: Scenario) {
  const chapters = new Map(list(scenario.chapters).map((chapter) => [chapter.id, chapter]));
  const scenes = new Map(scenario.scenes.map((scene) => [scene.id, scene]));
  const facts = scenario.facts ?? {};
  /** A roam chapter is one zone: its places are free. Any other scene is a zone of its own. */
  const zoneOf = (id: string) => (chapters.get(scenes.get(id)!.chapter)?.roam ? `*${scenes.get(id)!.chapter}` : id);
  const zones = new Map<string, Scene[]>();
  for (const scene of scenario.scenes) zones.set(zoneOf(scene.id), [...(zones.get(zoneOf(scene.id)) ?? []), scene]);
  const steps: Placed[] = [
    ...list(scenario.bag).map((step) => ({ step, scene: null })),
    ...scenario.scenes.flatMap((scene) => list(scene.steps).map((step) => ({ step, scene }))),
  ];
  const stepsIn = (zone: string) => steps.filter(({ scene }) => scene === null || zoneOf(scene.id) === zone);
  const leaves = ({ step, scene }: Placed) => step.to !== undefined && (scene === null || zoneOf(step.to) !== zoneOf(scene.id));
  /** Known options of the answer: the player cannot choose a fact that is not in the notebook yet. */
  const chosen = (ask: Question | undefined) => (ask ? Object.values(ask.answer).filter((option) => option in facts) : []);
  /** What a step asks for. With `guess`, a lucky answer needs no clue. */
  const wants = (step: Step, guess: boolean): Condition => [
    // A weather is changed at will and lost never: to own it is to be able to open it, whatever is open now.
    ...list(step.needs), ...list(step.uses), ...(step.air ? [step.air] : []), ...chosen(step.ask), ...(guess ? [] : list(step.ask?.from)),
  ];
  const brings = (step: Step) => [step.id, ...list(step.gives)];
  const arrives = (scene: Scene) => [scene.id, ...list(scene.gives)];
  /** Steps that exclude each other, by the name of their `choice`. */
  const choices = new Map<string, Step[]>();
  for (const { step } of steps) if (step.choice) choices.set(step.choice, [...list(choices.get(step.choice)), step]);

  /** The conditions that open something, and the ids that they name: these decide where a player can go. */
  const opening = [...steps.flatMap(({ step }) => wants(step, false)), ...scenario.scenes.flatMap((scene) => list(scene.needs))];
  const useful = new Set(idsOf(opening));
  /** The ids that change anything: the useful ones, and those that a text or an option waits for. */
  const read = new Set([
    ...useful,
    ...[...scenario.scenes.flatMap((scene) => list(scene.text)), ...steps.flatMap(({ step }) => list(step.reply)), ...list(scenario.people).flatMap((one) => list(one.says)),
      ...Object.values(scenario.play?.benches ?? {}).flat().flatMap(({ faces }) => faces.flat())]
      .flatMap((paragraph) => [...idsOf(paragraph.when), ...idsOf(paragraph.unless), ...(paragraph.air ? [paragraph.air] : [])]),
    ...list(scenario.quests).flatMap((quest) => [...idsOf(quest.start), ...idsOf(quest.done)]),
    ...Object.values(facts).flatMap((fact) => fact.until ?? []),
    ...steps.flatMap(({ step }) => list(step.ask?.slots).flatMap((slot) => slot.options ?? list(step.ask!.options))),
  ]);
  return { scenario, facts, scenes, zones, zoneOf, steps, stepsIn, leaves, wants, brings, arrives, choices, opening, useful, read };
}

/** Everything that a player can make true in a zone without leaving it, but for the `refused` ids. */
function settle(m: Model, zone: string, truths: Ids, { guess, refused }: { guess: boolean; refused: Ids }) {
  const all = new Set(truths);
  const rounds: Step[][] = [];
  const free = (ids: readonly string[]) => !ids.some((id) => refused.has(id));
  for (;;) {
    const before = all.size;
    for (const scene of m.zones.get(zone)!) if (holds(scene.needs, all) && free(m.arrives(scene))) m.arrives(scene).forEach((id) => all.add(id));
    const ready = m.stepsIn(zone).filter((one) => !m.leaves(one) && !all.has(one.step.id) && free(m.brings(one.step)) && isOpen(m, one, all, guess));
    ready.forEach(({ step }) => m.brings(step).forEach((id) => all.add(id)));
    if (ready.length) rounds.push(ready.map(({ step }) => step));
    if (all.size === before) return { truths: all, rounds };
  }
}

/** A step of a place is within reach once the place is entered. */
const isOpen = (m: Model, { step, scene }: Placed, truths: Ids, guess: boolean) => (scene === null || truths.has(scene.id)) && holds(m.wants(step, guess), truths);

/**
 * Plays every way out, and everything else on the way. To do more never closes anything, so this finds all that can be reached.
 * - `guess`: answers without the clues, by luck.
 * - `refused`: ids that this player never makes true.
 */
function explore(m: Model, start: Start, { guess = false, refused = NOTHING }: { guess?: boolean; refused?: Ids } = {}) {
  const seen = new Map<string, State>();
  const queue = [start];
  const reached = new Set<string>();
  const endings = new Set<string>();
  for (const { at, truths, path } of queue) {
    const key = `${at} ${[...truths].filter((id) => m.useful.has(id)).sort().join(' ')}`;
    if (seen.has(key)) continue;
    if (seen.size > MAX_STATES) throw new Error('too many states to prove anything');
    const zone = m.zoneOf(at);
    const { truths: all, rounds } = settle(m, zone, truths, { guess, refused });
    seen.set(key, { at, truths, all, rounds, path });
    all.forEach((id) => reached.add(id));
    if (m.scenes.get(at)!.ending) {
      endings.add(at);
      continue;
    }
    for (const one of m.stepsIn(zone).filter((step) => m.leaves(step) && isOpen(m, step, all, guess))) {
      const gained = [...m.brings(one.step), ...m.arrives(m.scenes.get(one.step.to!)!)];
      if (gained.some((id) => refused.has(id))) continue;
      gained.forEach((id) => reached.add(id));
      queue.push({ at: one.step.to!, truths: plus(all, gained), path: [...path, one.step.id] });
    }
  }
  return { states: [...seen.values()], reached, endings };
}

/**
 * Looks for a player who can be stuck. A player who enters a scene finishes, unless something needed further on was left behind.
 * So, for each scene, take a player who did everything and find what this player still needs from before; then, for each of these
 * things, see whether a player who refuses it can enter the scene, and start again with that player. Lucky answers count to come in,
 * never to finish.
 */
function trap(m: Model, start: Start) {
  const entering = new Map<string, State[]>();
  const enter = (refused: Ids) => {
    const key = [...refused].sort().join(' ');
    if (!entering.has(key)) entering.set(key, explore(m, start, { guess: true, refused }).states);
    if (entering.size > MAX_STATES) throw new Error('too many players to prove anything');
    return entering.get(key)!;
  };
  const finishes = (at: string, truths: Ids) => explore(m, { at, truths, path: [] }).endings.size > 0;
  /** A smallest part of what the player brings with which this player still finishes. */
  const required = (at: string, truths: Ids) => {
    let kept = truths;
    for (const id of [...truths].filter((one) => m.useful.has(one) && !m.arrives(m.scenes.get(at)!).includes(one))) {
      const less = new Set([...kept].filter((one) => one !== id));
      if (finishes(at, less)) kept = less;
    }
    return [...kept].filter((id) => m.useful.has(id) && !m.arrives(m.scenes.get(at)!).includes(id));
  };
  const done = new Set<string>();
  const search = (at: string, refused: Ids): (State & { refused: Ids }) | null => {
    const key = `${at} ${[...refused].sort().join(' ')}`;
    if (done.has(key)) return null;
    done.add(key);
    for (const state of enter(refused).filter((one) => one.at === at)) {
      if (!finishes(at, state.truths)) return { ...state, refused: new Set([...refused].filter((id) => !state.truths.has(id))) };
      for (const id of required(at, state.truths)) {
        const found = search(at, plus(refused, [id]));
        if (found) return found;
      }
    }
    return null;
  };
  const traps = m.scenario.scenes.map((scene) => search(scene.id, NOTHING)).filter((found) => found !== null);
  return { traps, players: entering.size };
}

/**
 * Every way to answer the choices that change one of these ids: the steps that the player then never does. The rest of the proof
 * lets a player do every step of a choice, which `checkChoices` makes harmless.
 */
const answers = (m: Model, ids: readonly string[]) => [...m.choices.values()]
  .filter((steps) => steps.some((step) => m.brings(step).some((id) => ids.includes(id))))
  .reduce((all, steps) => all.flatMap((others) => steps.map((picked) => [...others, ...steps.filter((step) => step !== picked).map((step) => step.id)])), [[]] as string[][]);

/** Every set of paragraphs that a player can find on a scene, by the facts that these paragraphs read. */
function views(m: Model, start: Start, scene: Scene) {
  const read = [...new Set(list(scene.text).flatMap((paragraph) => [...idsOf(paragraph.when), ...idsOf(paragraph.unless)]))];
  if (read.length > 10) throw new Error(`${scene.id}: too many conditions on one page`);
  const found: Paragraph[][] = [];
  for (let mask = 0; mask < 2 ** read.length; mask += 1) {
    const truths = new Set(read.filter((_, at) => mask & (1 << at)));
    const refused = read.filter((id) => !truths.has(id));
    const possible = () => answers(m, read).some((others) => explore(m, start, { guess: true, refused: new Set([...refused, ...others]) }).states
      .some(({ at, all }) => m.zoneOf(at) === m.zoneOf(scene.id) && [scene.id, ...truths].every((id) => all.has(id))));
    // Under each weather, and under none.
    if (!read.length || possible()) for (const air of [null, ...new Set(list(scene.text).flatMap((paragraph) => paragraph.air ?? []))]) found.push(shown(scene.text, truths, air));
  }
  return found;
}

/** Every way to fill the slots that breaks no rule. */
export function solutions(ask: Question, rules: readonly Rule[] = list(ask.rules)) {
  const slots = ask.slots.map((slot) => ({ id: slot.id, options: slot.options ?? list(ask.options) }));
  const found: Answer[] = [];
  const fits = (answer: Answer) => rules.every((rule) => !broken(ask, rule, answer));
  const fill = (at: number, answer: Answer) => {
    if (found.length > 50) return;
    if (at === slots.length) {
      if (fits(answer)) found.push(answer);
      return;
    }
    for (const option of slots[at].options) {
      if (ask.once && Object.values(answer).includes(option)) continue;
      fill(at + 1, { ...answer, [slots[at].id]: option });
    }
  };
  fill(0, {});
  return found;
}

/** Pages, words and choices of every way through a story: one state per page and per set of facts. */
interface Way { readonly pages: number; readonly words: number; readonly choices: number }
interface Ways { readonly count: number; readonly short: Way | null; readonly long: Way | null }
function paths(m: Model, start: Start) {
  const memo = new Map<string, Ways | null>();
  let loop = false;
  const measure = (at: string, truths: Ids): Ways => {
    const key = `${at} ${[...truths].filter((id) => m.read.has(id)).sort().join(' ')}`;
    if (memo.has(key)) {
      if (memo.get(key) === null) loop = true;
      return memo.get(key) ?? { count: 0, short: null, long: null };
    }
    memo.set(key, null);
    const scene = m.scenes.get(at)!;
    const own = Math.max(...LANGUAGES.map((language) => shown(scene.text, truths).reduce((sum, paragraph) => sum + words(paragraph[language]), 0)));
    const open = list(scene.steps).filter((step) => step.to && holds(m.wants(step, false), truths));
    const next = open.map((step) => measure(step.to!, plus(plus(truths, m.brings(step)), m.arrives(m.scenes.get(step.to!)!)))).filter(({ short }) => short);
    const choice = open.length > 1 ? 1 : 0;
    const extend = (tail: Way): Way => ({ pages: tail.pages + 1, words: tail.words + own, choices: tail.choices + choice });
    const best = (pick: (a: number, b: number) => number, side: 'short' | 'long') => next.map((one) => one[side]!).reduce((a, b) => (pick(a.words, b.words) === a.words ? a : b));
    const end = { pages: 1, words: own, choices: 0 };
    const result: Ways = scene.ending
      ? { count: 1, short: end, long: end }
      : next.length === 0
        ? { count: 0, short: null, long: null }
        : { count: next.reduce((sum, one) => sum + one.count, 0), short: extend(best(Math.min, 'short')), long: extend(best(Math.max, 'long')) };
    memo.set(key, result);
    return result;
  };
  return { ...measure(start.at, start.truths), loop };
}

/** Scenes that every way from the start to an ending goes through. */
function crossroads(m: Model, start: Start) {
  const reachesEnd = (removed: string) => {
    const seen = new Set([removed]);
    const queue = [start.at];
    while (queue.length) {
      const at = queue.shift()!;
      if (seen.has(at)) continue;
      seen.add(at);
      if (m.scenes.get(at)!.ending) return true;
      queue.push(...list(m.scenes.get(at)!.steps).flatMap((step) => step.to ?? []));
    }
    return false;
  };
  return m.scenario.scenes.filter((scene) => scene.id !== start.at && !scene.ending && !reachesEnd(scene.id)).map((scene) => scene.id);
}

function checkTexts(scenario: Scenario, errors: string[]) {
  const limit = LIMITS.filter(({ age }) => scenario.age >= age).at(-1)!;
  for (const { key, text } of textsOf(scenario)) {
    for (const language of LANGUAGES) {
      const value = text?.[language];
      if (typeof value !== 'string' || value.trim() === '') {
        errors.push(`${key}: no text in ${language}`);
        continue;
      }
      if (value !== value.trim() || /\s{2}/.test(value)) errors.push(`${key}: spaces to remove in ${language}`);
      if (/['"]/.test(value)) errors.push(`${key}: straight quote in ${language}`);
      const length = words(value);
      if (/\.(text|reply|says|hints|wrong|locked|still|rule|ask|closed|gesture)(\.\w+)?$/.test(key) && length > limit.paragraph) errors.push(`${key}: ${length} words in ${language}, ${limit.paragraph} at most`);
    }
  }
  return limit;
}

function checkStructure(scenario: Scenario, errors: string[]) {
  const seen = new Map<string, string>();
  const declare = (id: string, what: string) => {
    if (typeof id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) errors.push(`${what} "${id}": an id is made of small letters, digits and hyphens`);
    if (seen.has(id)) errors.push(`"${id}" names both a ${seen.get(id)} and a ${what}`);
    seen.set(id, what);
  };
  const steps = [...list(scenario.bag), ...list(scenario.scenes).flatMap((scene) => list(scene.steps))];
  list(scenario.roles).forEach(({ id }) => declare(id, 'role'));
  list(scenario.people).forEach(({ id }) => declare(id, 'person'));
  list(scenario.chapters).forEach(({ id }) => declare(id, 'chapter'));
  Object.keys(scenario.facts ?? {}).forEach((id) => declare(id, 'fact'));
  list(scenario.scenes).forEach(({ id }) => declare(id, 'scene'));
  steps.forEach(({ id }) => declare(id, 'step'));
  new Set(steps.flatMap((step) => step.choice ?? [])).forEach((id) => declare(id, 'choice'));
  list(scenario.quests).forEach(({ id }) => declare(id, 'quest'));

  const expect = (id: string, kinds: readonly string[], where: string) => {
    if (!kinds.includes(seen.get(id) ?? '')) errors.push(`${where}: "${id}" is not a ${kinds.join(', a ')}`);
  };
  const truth = ['fact', 'scene', 'step'];
  const airs = list(scenario.play?.airs);
  for (const id of airs) if (scenario.facts?.[id]?.type !== 'memory' || !scenario.facts[id].name) errors.push(`play: the weather "${id}" is a memory with a name`);
  const condition = (value: Condition | undefined, where: string) => {
    for (const part of list(value)) {
      if (typeof part === 'string') expect(part, truth, where);
      else if (!Array.isArray(part?.of) || !(part.count >= 1 && part.count <= part.of.length)) errors.push(`${where}: a group needs a count and enough facts`);
      else part.of.forEach((id) => expect(id, truth, where));
    }
  };
  const paragraphs = (value: readonly Paragraph[] | undefined, where: string) => list(value).forEach((paragraph, at) => {
    condition(paragraph.when, `${where}.${at}`);
    condition(paragraph.unless, `${where}.${at}`);
    if (paragraph.by) expect(paragraph.by, ['person'], `${where}.${at}`);
    if (paragraph.air && !airs.includes(paragraph.air)) errors.push(`${where}.${at}: "${paragraph.air}" is not a weather`);
  });

  if (scenario.format !== 1) errors.push('format: 1 is the only one');
  if (!KINDS.includes(scenario.kind)) errors.push(`kind: one of ${KINDS.join(', ')}`);
  if (!Number.isInteger(scenario.version) || scenario.version < 1) errors.push('version: a whole number from 1');
  if (![1, '1-2'].includes(scenario.players)) errors.push('players: 1 or "1-2"');
  for (const field of ['age', 'minutes'] as const) if (!(scenario[field] > 0)) errors.push(`${field}: a number above 0`);
  if (scenario.roles && (scenario.roles.length !== 2 || scenario.players !== '1-2')) errors.push('roles: two, for players "1-2"');
  expect(scenario.start, ['scene'], 'start');

  for (const { id, says } of list(scenario.people)) {
    paragraphs(says, `${id}.says`);
    if (says && (says[0]?.when || says[0]?.unless)) errors.push(`${id}: the first thing that a person says has no condition`);
  }
  for (const quest of list(scenario.quests)) {
    condition(quest.start, quest.id);
    condition(quest.done, quest.id);
    if (!quest.name || !quest.text || !list(quest.done).length) errors.push(`${quest.id}: a quest needs a name, a text and an end`);
  }
  for (const [id, fact] of Object.entries(scenario.facts ?? {})) {
    if (!FACT_TYPES.includes(fact.type)) errors.push(`${id}: unknown type of fact`);
    if (fact.type !== 'memory' && !(fact.name && fact.text)) errors.push(`${id}: a ${fact.type} needs a name and a text`);
    if (fact.by) expect(fact.by, ['person'], id);
    if (fact.role) expect(fact.role, ['role'], id);
    if (fact.until && fact.type !== 'clue') errors.push(`${id}: only a clue can be corrected`);
    if (fact.sound && fact.type !== 'clue') errors.push(`${id}: only a clue can be heard`);
    if (fact.until) expect(fact.until, truth, id);
  }
  for (const scene of list(scenario.scenes)) {
    const roam = list(scenario.chapters).find(({ id }) => id === scene.chapter)?.roam;
    expect(scene.chapter, ['chapter'], scene.id);
    if (scene.role) expect(scene.role, ['role'], scene.id);
    condition(scene.needs, scene.id);
    list(scene.gives).forEach((id) => expect(id, ['fact'], scene.id));
    paragraphs(scene.text, `${scene.id}.text`);
    if (!list(scene.text).length) errors.push(`${scene.id}: no text`);
    if (Boolean(scene.picture) !== Boolean(scene.alt)) errors.push(`${scene.id}: a picture needs its words, and the other way round`);
    if ((roam || scene.ending) && !scene.name) errors.push(`${scene.id}: a place or an ending needs a name`);
    if (scene.needs && !roam) errors.push(`${scene.id}: only a place of a roam chapter can open later`);
    if (Boolean(scene.room) !== (scenario.kind === 'adventure' && Boolean(roam))) errors.push(`${scene.id}: the places of an adventure have a room, and no other scene`);
    if (scene.hints && scene.hints.length !== 3) errors.push(`${scene.id}: three hints, or none`);
    if (scene.hints && scenario.kind !== 'adventure') errors.push(`${scene.id}: the help has the hints of the steps, nobody could ask for those of a place`);
    if (scene.ending && !['success', 'other'].includes(scene.ending)) errors.push(`${scene.id}: unknown ending`);
    if (scene.ending && scene.steps) errors.push(`${scene.id}: an ending has no step`);
    if (scene.ending && roam) errors.push(`${scene.id}: an ending is a page of its own, outside a roam chapter`);
  }
  for (const step of steps) {
    condition(step.needs, step.id);
    if (step.label === undefined) errors.push(`${step.id}: no label`);
    paragraphs(step.reply, `${step.id}.reply`);
    list(step.gives).forEach((id) => expect(id, ['fact'], step.id));
    if (step.to) expect(step.to, ['scene'], step.id);
    if (step.with) expect(step.with, ['person'], step.id);
    if (step.locked && !step.needs) errors.push(`${step.id}: locked without needs`);
    if (step.air && !airs.includes(step.air)) errors.push(`${step.id}: "${step.air}" is not a weather`);
    if (Boolean(step.air) !== Boolean(step.still)) errors.push(`${step.id}: a step under a weather says something under the others`);
    if (step.sign && !SIGNS.includes(step.sign)) errors.push(`${step.id}: unknown sign`);
    for (const id of list(step.uses)) if (scenario.facts?.[id]?.type !== 'thing') errors.push(`${step.id}: "${id}" is not a thing to use`);
    if ((step.hints || isPuzzle(step)) && step.hints?.length !== 3) errors.push(`${step.id}: a puzzle needs three hints: what is needed, a nudge, the solution`);
    if (isPuzzle(step)) {
      if (!step.wrong) errors.push(`${step.id}: a puzzle needs a reply to a wrong try`);
    }
    if (!step.to && !step.reply && !list(step.gives).some((id) => scenario.facts?.[id]?.text)) errors.push(`${step.id}: nothing is told once it is done`);
    if (step.ask) checkQuestion(step.id, step.ask, seen, errors);
  }
  for (const step of list(scenario.bag)) if (list(step.uses).length < 2) errors.push(`${step.id}: a step of the bag puts two things together`);
  for (const step of list(scenario.bag)) if (step.air) errors.push(`${step.id}: a step of the bag waits for no weather`);
  for (const step of list(scenario.bag)) if (gestureOf(scenario, step)) errors.push(`${step.id}: a step of the bag has no gesture, it is done as soon as the things are together`);
  checkStaging(scenario, steps, seen, errors);
  return steps;
}

function checkStaging({ play, scenes }: Scenario, steps: readonly Step[], seen: ReadonlyMap<string, string>, errors: string[]) {
  if (!play) return;
  if (play.format !== 1) errors.push('play: format 1 is the only one');
  for (const id of [...list(play.page), ...(play.rest ? [play.rest.scene] : [])]) if (seen.get(id) !== 'scene') errors.push(`play: "${id}" is not a scene`);
  for (const id of list(play.after)) if (!scenes.some((scene) => scene.steps?.some((step) => step.id === id))) errors.push(`play: "${id}" is not a step of a place`);
  for (const id of list(play.page)) {
    const scene = scenes.find((one) => one.id === id);
    if (!scene?.steps?.some(({ to, needs }) => to && !needs)) errors.push(`${id}: a place that fills the page needs a step that leaves it, always open`);
  }
  for (const [at, things] of Object.entries(play.benches ?? {})) {
    const here = list(scenes.find(({ id }) => id === at)?.steps);
    if (!here.length) errors.push(`play: the bench "${at}" is not a place with something to do`);
    if (things[0]?.needs) errors.push(`${at}: the first thing of a bench is there from the start`);
    for (const { id } of here) if (things.filter(({ on }) => id in on).length !== 1) errors.push(`${id}: a step of a bench is on one thing`);
    for (const { id, needs, faces, on } of things) {
      if (faces.length !== 5 || faces.some((face) => !face.length)) errors.push(`${id}: a thing of a bench tells its five faces`);
      for (const [step, { face, until }] of Object.entries(on)) {
        const found = here.find((one) => one.id === step);
        if (!found) errors.push(`${id}: "${step}" is not a step of ${at}`);
        if (!(face >= 0 && face < faces.length)) errors.push(`${step}: no such face`);
        if (until && !here.some((one) => one.id === until)) errors.push(`${step}: "${until}" is not a step of ${at}`);
        // The proofs count a step as soon as its needs are met: the thing has to be there then.
        if (list(needs).some((need) => !list(found?.needs).includes(need))) errors.push(`${step}: needs what brings "${id}" under the lamp`);
      }
    }
  }
  for (const [id, move] of Object.entries(play.moves ?? {})) {
    const step = steps.find((one) => one.id === id);
    const turns = turnsOf(move);
    if (!step) errors.push(`play: "${id}" is not a step`);
    if (!['combine', 'set', 'code', 'look', 'move', 'listen', 'shadow'].includes(move.kind)) errors.push(`${id}: unknown kind of move`);
    if (move.kind === 'shadow' && (!move.stage || step?.ask || step?.uses)) errors.push(`${id}: a shadow has its stage, and nothing to answer or to bring`);
    if (move.picture && !move.alt) errors.push(`${id}: a picture needs its words`);
    if (turns !== null && !(turns >= 1 && turns <= 6)) errors.push(`${id}: one to six turns`);
    if (move.notes && !(move.notes.length >= 1 && move.notes.length <= 12)) errors.push(`${id}: one to twelve notes`);
    if (move.finds && (!move.finds.length || move.finds.some(({ x, y }) => !(x >= 5 && x <= 95 && y >= 5 && y <= 95)))) errors.push(`${id}: a thing to find is missing or out of the picture`);
    if (step?.uses && ((move.picture && !move.how) || move.notes)) errors.push(`${id}: after a thing is brought, only a mechanism to turn or a place to reach`);
    if (move.how && move.how !== 'wipe' && (move.finds?.length !== 1 || (move.how === 'throw' && !move.from))) errors.push(`${id}: one place to reach, and where the throw starts`);
    if (move.tones && move.tones.length !== step?.ask?.options?.length) errors.push(`${id}: a tone for each option`);
    if (move.control && step?.ask?.look !== 'dials') errors.push(`${id}: only dials have another control`);
  }
}

function checkQuestion(id: string, ask: Question, seen: ReadonlyMap<string, string>, errors: string[]): void {
  const say = (text: string): void => void errors.push(`${id}: ${text}`);
  if (!LOOKS.includes(ask.look)) say('unknown look');
  if (ask.look === 'trace' && !(ask.once && ask.options?.length && ask.options.every((option) => ask.at?.[option]?.every((part) => part >= 10 && part <= 90)))) say('a line joins each point once, and `at` says where they are');
  if (!list(ask.slots).length) return say('a question needs slots');
  if (!list(ask.from).length) say('no clue leads to the answer');
  for (const clue of list(ask.from)) if (!['fact', 'scene', 'step'].includes(seen.get(clue) ?? '')) say(`"${clue}" is not a clue`);
  const accepted = [ask.answer, ...list(ask.also)];
  for (const slot of ask.slots) {
    const options = slot.options ?? ask.options;
    if (!options?.length) return say(`no option for the slot "${slot.id}"`);
    for (const option of options) {
      if (!/^\d+$/.test(option) && !ask.words?.[option] && !['fact', 'person', 'scene'].includes(seen.get(option) ?? '')) say(`the option "${option}" has no name`);
    }
    for (const answer of accepted) if (!options.includes(answer?.[slot.id])) say(`no answer among the options of the slot "${slot.id}"`);
    if (ask.look === 'sentence') for (const language of LANGUAGES) if (!ask.text?.[language]?.includes(`{${slot.id}}`)) say(`{${slot.id}} is not in the sentence, in ${language}`);
  }
  if (ask.once) for (const answer of accepted) if (new Set(Object.values(answer ?? {})).size !== ask.slots.length) say('an option serves twice in the answer');
  for (const rule of list(ask.rules)) {
    if (!list(rule.clues).length) say('a rule rests on no clue');
    for (const clue of list(rule.clues)) if (!list(ask.from).includes(clue)) say(`a rule rests on "${clue}", which is not in "from"`);
    if (accepted.some((answer) => broken(ask, rule, answer))) say(`the answer breaks the rule of "${list(rule.clues).join(', ')}"`);
  }
}

/**
 * Steps with the same `choice` exclude each other: the only thing in a scenario that closes something. So what tells them apart may
 * change what is told, and may open nothing, unless every answer opens it.
 */
function checkChoices(m: Model, errors: string[]) {
  for (const [name, steps] of m.choices) {
    const brought = steps.map(m.brings);
    const own = new Set(brought.flat().filter((id) => !brought.every((ids) => ids.includes(id))));
    if (steps.length < 2) errors.push(`${name}: a choice has two answers at least`);
    if (steps.some((step) => step.to || step.ask || step.uses)) errors.push(`${name}: an answer is only said, it does not leave the page, ask or use a thing`);
    if (new Set(steps.map((step) => JSON.stringify(list(step.needs)))).size > 1) errors.push(`${name}: the answers of a choice are offered together`);
    for (const part of m.opening) {
      if (!idsOf([part]).some((id) => own.has(id))) continue;
      if (typeof part === 'string' || part.count !== 1 || !brought.every((ids) => part.of.some((id) => ids.includes(id)))) errors.push(`${name}: "${idsOf([part]).join(', ')}" opens a way for one answer and not for the other`);
    }
  }
}

/**
 * Two players: each role has something of its own, either places with a puzzle in them, or clues that only this role sees. With two
 * screens, everything that the other side needs has a sign.
 */
function checkRoles(m: Model, steps: readonly Step[], errors: string[]) {
  const { scenario } = m;
  if (!scenario.roles) return;
  const signed = steps.filter((step) => step.sign);
  const puzzles = (role: string) => m.steps.filter(({ step, scene }) => isPuzzle(step) && scene?.role === role).length;
  const placed = scenario.scenes.some((scene) => scene.role);
  for (const { id } of scenario.roles) {
    if (placed && !puzzles(id)) errors.push(`the role "${id}" has no puzzle of its own`);
    if (!placed && !Object.values(m.facts).some((fact) => fact.role === id)) errors.push(`the role "${id}" holds no clue`);
  }
  if (new Set(signed.map((step) => step.sign)).size !== signed.length) errors.push('two steps have the same sign');
  if (!signed.length) return;
  for (const { step, scene } of m.steps) {
    const mine = scene?.role;
    if (step.sign || !mine) continue; // what both see, and what is done in the bag, is done on each device
    const elsewhere = [
      ...m.steps.filter((one) => one.scene?.role !== mine).flatMap((one) => idsOf(m.wants(one.step, true))),
      ...scenario.scenes.filter((other) => other.role !== mine).flatMap((other) => idsOf(other.needs)),
    ];
    const missing = m.brings(step).filter((id) => elsewhere.includes(id));
    if (step.to || missing.length) errors.push(`${step.id}: needs a sign, the other player depends on ${missing.join(', ') || 'this step'}`);
  }
}

/** Minutes of the shortest way, and of a slow and normal one: everything is read and done, with one mistake for two puzzles. */
function lengths(m: Model, start: Start) {
  const slow = SLOW.filter(({ age }) => m.scenario.age >= age).at(-1)!;
  // A step is needed when the ending cannot be reached without it. Those that can replace each other are kept one by one.
  const spared = new Set<string>();
  for (const { step } of m.steps) {
    const without = plus(spared, [step.id]);
    const { endings } = explore(m, start, { refused: without });
    if ([...endings].some((id) => m.scenes.get(id)!.ending === 'success')) spared.add(step.id);
  }
  const measure = (steps: readonly Step[], scenes: readonly Scene[], pace: typeof QUICK) => {
    const read = [
      ...scenes.flatMap(({ text }) => text),
      ...steps.flatMap((step) => [step.label, ...list([gestureOf(m.scenario, step)?.text].filter((text) => text !== undefined)), ...(step.ask ? [step.ask.text] : []),
        ...(step.reply ?? list(step.gives).flatMap((id) => m.facts[id].text ?? []))]),
    ];
    const count = Math.max(...LANGUAGES.map((language) => read.reduce((sum, text) => sum + words(text[language]), 0)));
    const puzzles = steps.filter(isPuzzle).length;
    return count / pace.reading + (steps.length * pace.step + puzzles * pace.puzzle) / 60;
  };
  const all = m.steps.map(({ step }) => step);
  const needed = all.filter(({ id }) => !spared.has(id));
  const ways = new Set([start.at, ...m.steps.filter(({ step }) => !spared.has(step.id)).flatMap(({ step, scene }) => [...(scene ? [scene.id] : []), ...(step.to ? [step.to] : [])])]);
  const quick = measure(needed, m.scenario.scenes.filter(({ id }) => ways.has(id)), QUICK);
  const mistakes = Math.ceil(all.filter(isPuzzle).length / 2) * clockOf(m.scenario).penalty.answer;
  return { needed: needed.length, quick: Math.round(quick * 10) / 10, slow: Math.round((measure(all, m.scenario.scenes, slow) + mistakes) * 10) / 10 };
}

function checkLength(scenario: Scenario, { quick, slow }: NonNullable<Facts['time']>, errors: string[]) {
  const { minutes, penalty, hint, most } = clockOf(scenario);
  if (minutes < LENGTHS.least || minutes > LENGTHS.most) errors.push(`minutes: from ${LENGTHS.least} to ${LENGTHS.most} with a clock`);
  if (quick > minutes) errors.push(`minutes: the shortest way takes ${quick}, more than the ${minutes} announced`);
  if (slow > minutes) errors.push(`minutes: a slow way takes ${slow}, more than the ${minutes} announced`);
  if (slow < minutes * FILLED) errors.push(`minutes: a slow way takes ${slow}, less than half of the ${minutes} announced`);
  const prices = [penalty.answer, penalty.object, penalty.pair, ...hint, ...(most === undefined ? [] : [most])];
  if (hint.length !== 3 || prices.some((price) => !Number.isInteger(price) || price < 0)) errors.push('clock: a price is a whole number of minutes, with three for the hints');
  if (most !== undefined && hint.reduce((sum, price) => sum + price, 0) > most) errors.push('clock: to ask for everything costs more than the most of a step');
}

export interface Facts {
  scenes: number;
  steps: number;
  puzzles: number;
  endings: number;
  words: { fr: number; en: number };
  states: number;
  players: number;
  longestPage: number;
  /** Questions with one answer only. */
  proven: string[];
  /** Clues that others confirm. */
  spare: string[];
  /** Questions that need the clues of both players. */
  shared: string[];
  time?: { needed: number; quick: number; slow: number };
  /** Puzzles open together. */
  rounds?: string[][];
  story?: Ways & { paths: number; loop: boolean; shared: string[] };
}

type Checked = { errors: string[]; warnings: string[]; facts: Partial<Facts> };

/** Both levels, when the scenario has two: each is proven as a story of its own. */
export function check(scenario: Scenario): Checked {
  const checked = checkOne(scenario);
  const easy = scenario.facts && scenario.scenes ? easier(shorter(scenario)) : null;
  if (!easy) return checked;
  const { errors, warnings } = checkOne(easy);
  const added = (all: string[], known: string[]) => all.filter((text) => !known.includes(text)).map((text) => `easy level: ${text}`);
  return { ...checked, errors: [...checked.errors, ...added(errors, checked.errors)], warnings: [...checked.warnings, ...added(warnings, checked.warnings)] };
}

function checkOne(scenario: Scenario): Checked {
  const errors: string[] = [];
  const warnings: string[] = [];
  const limit = checkTexts(scenario, errors);
  const steps = checkStructure(scenario, errors);
  const empty = { errors, warnings, facts: {} as Partial<Facts> };
  if (errors.some((text) => / is not a |no answer among|needs slots|no option for/.test(text))) return empty; // nothing can be proven on broken links

  const m = model(scenario);
  checkRoles(m, steps, errors);
  checkChoices(m, errors);
  const first = m.scenes.get(scenario.start)!;
  const start: Start = { at: first.id, truths: new Set(m.arrives(first)), path: [] };
  const best = explore(m, start);
  const describe = (path: readonly string[]) => (path.length ? path.join(' > ') : 'the start');

  // It can be finished, everything is reached.
  if (![...best.endings].some((id) => m.scenes.get(id)!.ending === 'success')) errors.push('no success ending can be reached');
  for (const { step } of m.steps) {
    if (best.reached.has(step.id)) continue;
    const missing = m.wants(step, false).filter((part) => !holds([part], best.reached)).map((part) => (typeof part === 'string' ? part : `${part.count} of ${part.of.join(', ')}`));
    errors.push(`${step.id}: never opens${missing.length ? `, it waits for ${missing.join(' and ')}` : ''}`);
  }
  for (const scene of scenario.scenes) if (!best.reached.has(scene.id)) errors.push(`${scene.id}: never reached`);
  for (const id of Object.keys(m.facts)) if (!best.reached.has(id)) errors.push(`${id}: nothing gives it`);
  for (const quest of list(scenario.quests)) if (![...list(quest.start), ...quest.done].every((part) => holds([part], best.reached))) errors.push(`${quest.id}: this quest never ends`);

  // No dead end.
  const { traps, players } = trap(m, start);
  for (const { at, path, refused } of traps) {
    errors.push(`dead end at "${at}" after ${describe(path)}${refused.size ? `, without ${[...refused].join(', ')}` : ''}`);
  }

  // Answers.
  const proven: string[] = [];
  const spare: string[] = [];
  for (const { step } of m.steps.filter(({ step: one }) => one.ask)) {
    const ask = step.ask!;
    if (!ask.rules) {
      warnings.push(`${step.id}: no rules, a person has to check that only one answer fits`);
      continue;
    }
    const same = (a: Answer, b: Answer) => ask.slots.every((slot) => a[slot.id] === b[slot.id]);
    const accepted = [ask.answer, ...list(ask.also)];
    const found = solutions(ask);
    const other = found.find((answer) => !accepted.some((one) => same(one, answer)));
    if (other) errors.push(`${step.id}: the clues also allow ${JSON.stringify(other)}`);
    else proven.push(step.id);
    for (const clue of ask.from) {
      const others = ask.rules.filter((rule) => !rule.clues.includes(clue));
      if (others.length === ask.rules.length) warnings.push(`${step.id}: "${clue}" is in "from" but no rule rests on it`);
      else if (solutions(ask, others).length === found.length) spare.push(`${step.id}: ${clue}`);
    }
  }

  // Choices and memories.
  for (const [id, fact] of Object.entries(m.facts)) if (!m.read.has(id) && !fact.decor) warnings.push(`${id}: nothing reads it, remove it or mark it decor`);
  for (const scene of scenario.scenes) {
    if (scenario.kind !== 'story') break;
    const choices = list(scene.steps).filter((step) => step.to);
    if (choices.length > limit.choices) errors.push(`${scene.id}: ${choices.length} choices, ${limit.choices} at most`);
    for (const step of choices) {
      const twin = choices.find((other) => other !== step && other.to === step.to
        && ![step, other].some((one) => m.brings(one).some((id) => m.read.has(id))));
      if (twin && twin.id > step.id) errors.push(`${step.id} and ${twin.id}: same page, and nothing remembers the choice`);
      for (const language of LANGUAGES) {
        const length = words(step.label?.[language] ?? '');
        if (length > limit.choice) errors.push(`${step.id}: ${length} words in ${language}, ${limit.choice} at most for a choice`);
      }
    }
  }

  // Length of the pages, as they are really shown.
  let longestPage = 0;
  for (const scene of scenario.scenes) {
    const pages = views(m, start, scene);
    for (const language of LANGUAGES) {
      const longest = Math.max(0, ...pages.map((page) => page.reduce((sum, paragraph) => sum + words(paragraph[language]), 0)));
      if (longest > limit.page) errors.push(`${scene.id}: ${longest} words in ${language}, ${limit.page} at most for a page`);
      longestPage = Math.max(longestPage, longest);
    }
    if (pages.some((page) => !page.length)) errors.push(`${scene.id}: a player can find it without any text`);
  }

  const count = (language: (typeof LANGUAGES)[number]) => textsOf(scenario).reduce((sum, { text }) => sum + words(text?.[language] ?? ''), 0);
  /** Questions whose clues are held by both players. */
  const shared = steps.filter((step) => new Set(list(step.ask?.from).map((id) => m.facts[id]?.role).filter(Boolean)).size > 1).map((step) => step.id);
  const facts: Facts = {
    scenes: scenario.scenes.length,
    steps: steps.length,
    puzzles: steps.filter(isPuzzle).length,
    endings: best.endings.size,
    words: { fr: count('fr'), en: count('en') },
    states: best.states.length,
    players,
    longestPage,
    proven,
    spare,
    shared,
  };
  if (isTimed(scenario)) {
    facts.time = lengths(m, start);
    if (scenario.play?.clock) checkLength(scenario, facts.time, errors);
  }
  if (scenario.kind === 'story') {
    const { count: ways_, short, long, loop } = paths(m, start);
    facts.story = { count: ways_, paths: ways_, loop, short, long, shared: crossroads(m, start) };
  } else {
    facts.rounds = best.states.flatMap(({ rounds }) => rounds.map((round) => round.filter(isPuzzle).map((step) => step.id))).filter((round) => round.length);
  }
  return { errors, warnings, facts };
}

