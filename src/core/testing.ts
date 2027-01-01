/** Helpers for game tests. They need neither a DOM nor WebGL. */
import type { Color, Renderer, Theme } from '../gl/types';
import { vividOf } from '../gl/vivid';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Rect, SoundEffect } from './contract';
import { STEP } from './loop';
import { resolveOptions } from './options';
import { createRandom } from './random';
import { createSession } from './session';
import { createTutorial, STEP_PAUSE, type Tutorial } from './tutorial';
import { isWide, tied, visualUnits } from './words';
import { uprightFor, VIEW_ROW } from '../shell/placeBoard';

export { STEP };

export interface TestContextInit {
  seed?: number;
  /** When given, its option defaults are applied, as the shell does. */
  meta?: GameMeta;
  options?: Record<string, string>;
  /** Position of a tutorial step. */
  prepared?: string;
  did?: (action: string) => void;
  sound?: GameContext['sound'];
  hold?: GameContext['hold'];
}

export function createTestContext({ seed = 1, meta, options = {}, prepared, did, sound, hold }: TestContextInit = {}): GameContext {
  return { random: createRandom(seed), options: meta ? resolveOptions(meta, options) : { ...options }, prepared, did, sound, hold };
}

/** The same game inside a session, as on the page: with `hands: 'one'` in the meta, it is the session that ends the touch of a finger before a key. */
export function createInSession<G extends GameInstance>(
  { create, meta }: { meta: GameMeta; create(ctx: GameContext): G }, { seed = 1, options = {}, prepared }: Pick<TestContextInit, 'seed' | 'options' | 'prepared'> = {},
): G {
  let game!: G;
  const session = createSession({ meta, create: (ctx) => (game = create({ ...ctx, prepared })) }, { seed: () => seed });
  session.start(options);
  return { ...game, input: session.input, update: session.tick };
}

/** Hears what a game plays: give `sound` to its context, then ask what an action has brought. */
export function createEar() {
  let heard: SoundEffect[] = [];
  return {
    sound: ((effect) => { heard.push(effect); }) as NonNullable<GameContext['sound']>,
    /** The effects of this action, in order. */
    of(action: () => void): SoundEffect[] {
      heard = [];
      action();
      return heard;
    },
  };
}

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];

/** Fixed copies of the theme of the page, for tests only: catalogue.test.ts compares them. The app reads the CSS variables. */
export const testTheme: Theme = {
  dark: false,
  background: hex(0xfbf3e3),
  surface: hex(0xf1e4ca),
  raised: hex(0xfffaf0),
  inverse: hex(0x2c1a0f),
  text: hex(0x2c1a0f),
  textSecondary: hex(0x63432a),
  textMuted: hex(0x75553a),
  textInverse: hex(0xfffaf0),
  border: hex(0xdcc79c),
  borderStrong: hex(0x93692f),
  accent: hex(0x8a4b0c),
  accentText: hex(0xfffaf0),
  success: hex(0x2c6b34),
  warning: hex(0x8a4b0c),
  error: hex(0xa5281b),
  info: hex(0x1d5c86),
  pieces: [
    hex(0x1f66a3), hex(0x7c4526), hex(0xb23a22), hex(0x1c7577),
    hex(0x2f7a45), hex(0x9a6206), hex(0x6d4a9e), hex(0xb13468),
  ],
  vivid: vividOf(false),
  fontFamily: 'sans-serif',
  titleFamily: 'serif',
  labelFamily: 'sans-serif',
};

/** The same in the evening. */
export const darkTestTheme: Theme = {
  dark: true,
  background: hex(0x22150d),
  surface: hex(0x2b1c12),
  raised: hex(0x34241a),
  inverse: hex(0xf8eedc),
  text: hex(0xf8eedc),
  textSecondary: hex(0xd3bfa1),
  textMuted: hex(0xb59d7d),
  textInverse: hex(0x2c1a0f),
  border: hex(0x4a3423),
  borderStrong: hex(0x9b7a4f),
  accent: hex(0xf1b043),
  accentText: hex(0x2c1a0f),
  success: hex(0x7fc487),
  warning: hex(0xf1b043),
  error: hex(0xf2917f),
  info: hex(0x8cc6ec),
  pieces: [
    hex(0x6db3ea), hex(0xd1996f), hex(0xf08a72), hex(0x5fc4c4),
    hex(0x7dc48a), hex(0xf0bd52), hex(0xb79be6), hex(0xf08db4),
  ],
  vivid: vividOf(true),
  fontFamily: 'sans-serif',
  titleFamily: 'serif',
  labelFamily: 'sans-serif',
};

type DrawMethod = 'opacity' | 'clear' | 'rect' | 'circle' | 'line' | 'poly' | 'text';
export type DrawCall = { [M in DrawMethod]: { method: M; args: Parameters<Renderer[M]> } }[DrawMethod];

export interface RecordingRenderer extends Renderer {
  /** Every drawing call since the creation or the last `reset`, in order. */
  readonly calls: DrawCall[];
  /** The strings drawn by `text`, in order. */
  texts(): string[];
  reset(): void;
}

export interface RecordingRendererInit {
  width?: number;
  height?: number;
  reducedMotion?: boolean;
}

const copies = new WeakMap<object, object>();
/** The values of an object now. The same copy comes back as long as they do not change: a test can still tell a new object from a kept one. */
function valuesOf<T extends object>(options: T): T {
  const last = copies.get(options) as T | undefined;
  const keys = Object.keys(options) as (keyof T)[];
  if (last && keys.length === Object.keys(last).length && keys.every((key) => last[key] === options[key])) return last;
  const copy = { ...options };
  copies.set(options, copy);
  return copy;
}

/**
 * Records drawing calls and throws on a non-finite number, a negative size or a malformed polygon. Options are copied: a game may
 * write the same object again for the next call.
 * Pass `meta.view` as `init` to get the size of a game.
 */
export function createRecordingRenderer(init: RecordingRendererInit = {}): RecordingRenderer {
  const calls: DrawCall[] = [];
  const check = (method: string, numbers: readonly number[], sizes: readonly number[] = []) => {
    if (![...numbers, ...sizes].every(Number.isFinite)) throw new Error(`${method}: non-finite number`);
    if (sizes.some((size) => size < 0)) throw new Error(`${method}: negative size`);
  };
  return {
    theme: testTheme,
    width: init.width ?? 360,
    height: init.height ?? 480,
    reducedMotion: init.reducedMotion ?? false,
    calls,
    opacity(...args) {
      check('opacity', args);
      if (args[0] < 0 || args[0] > 1) throw new Error('opacity: outside 0 to 1');
      calls.push({ method: 'opacity', args });
    },
    clear(...args) {
      check('clear', args[0] ?? []);
      calls.push({ method: 'clear', args });
    },
    rect(...args) {
      const [x, y, width, height, color, options] = args;
      check('rect', [x, y, ...color, options?.rotation ?? 0], [width, height, options?.radius ?? 0, options?.stroke ?? 0]);
      calls.push({ method: 'rect', args: options ? [x, y, width, height, color, valuesOf(options)] : args });
    },
    circle(...args) {
      const [cx, cy, radius, color, options] = args;
      check('circle', [cx, cy, ...color], [radius, options?.stroke ?? 0]);
      calls.push({ method: 'circle', args: options ? [cx, cy, radius, color, valuesOf(options)] : args });
    },
    line(...args) {
      const [x1, y1, x2, y2, width, color] = args;
      check('line', [x1, y1, x2, y2, ...color], [width]);
      calls.push({ method: 'line', args });
    },
    poly(...args) {
      const [points, color] = args;
      check('poly', [...points, ...color]);
      if (points.length < 6 || points.length % 2 !== 0) throw new Error('poly: needs at least three x, y pairs');
      calls.push({ method: 'poly', args: [[...points], color] });
    },
    text(...args) {
      const [value, x, y, size, color, options] = args;
      check('text', [x, y, ...color], [size]);
      calls.push({ method: 'text', args: options ? [value, x, y, size, color, valuesOf(options)] : args });
    },
    measureText(value, size, options) {
      const letters = [...value];
      const wide = letters.filter(isWide).length;
      return size * wide + (letters.length - wide) * size * ((options?.weight ?? 'normal') === 'normal' ? 0.55 : 0.6);
    },
    texts: () => calls.flatMap((call) => (call.method === 'text' ? [call.args[0]] : [])),
    reset() {
      calls.length = 0;
    },
  };
}

/** Runs fixed steps like the shell: it stops as soon as the outcome is set. Returns the steps run. */
export function advance(game: GameInstance, seconds: number): number {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (game.outcome.value) return i;
    game.update(STEP);
  }
  return steps;
}

/** Presses and releases a key or a button. */
export function press(game: GameInstance, action: 'up' | 'down' | 'left' | 'right' | 'primary' | 'secondary'): void {
  game.input({ type: 'action', action, phase: 'down' });
  game.input({ type: 'action', action, phase: 'up' });
}

/** Taps at a position in logical units. */
export function tap(game: GameInstance, x: number, y: number): void {
  game.input({ type: 'pointer', phase: 'down', x, y });
  game.input({ type: 'pointer', phase: 'up', x, y });
}

/** A key, by its name. The arrows drawn on a screen or on a table are not keys: "touche une flèche du bas", "the amber arrow". */
export const KEYS = {
  fr: /Entrée|Espace|[Cc]lavier|Retour arrière|(?<!\p{L})(?:Maj|X)(?!\p{L})|[Tt]ouches? (?:fléchée|Début|[A-Z](?!\p{L}))|(?<!touche les |sens des )flèches(?! opposées)|[Tt]iens (?:une|les) flèche|Flèche|une flèche ou|(?<!une )flèche (?:gauche|droite|du )|La flèche du bas/u,
  en: /\b(?:Enter|Space|Backspace|Shift|[Kk]eyboard|X|[A-Z] key|(?<!amber |tap an |tap the |another |opposite )arrows?(?! point)|Arrows)\b/,
};

/**
 * Every string of a value, however deep, and whether only a player with a keyboard reads it: the second side of a pair of src/core/words.ts,
 * known by its keys, and all that is called `keys`. A function says nothing: give an example of what it returns.
 */
export function sentencesOf(value: unknown, names: RegExp = KEYS.fr, keys = false): { text: string; keys: boolean }[] {
  if (typeof value === 'string') return [{ text: value, keys }];
  if (Array.isArray(value)) {
    const pair = value.length === 2 && value.every((side) => typeof side === 'string') && names.test(value[1]);
    return value.flatMap((one, side) => sentencesOf(one, names, keys || (pair && side === 1)));
  }
  return value && typeof value === 'object' ? Object.entries(value).flatMap(([name, one]) => sentencesOf(one, names, keys || name === 'keys')) : [];
}

const FORMAL = /(?<!\p{L})(?:vous|votre|vos|êtes|(?:re)?dites|(?:re)?faites|(?!(?:chez|assez|nez)(?!\p{L}))\p{L}+ez)(?!\p{L})/iu;
const LOOSE = /(?<!\u00a0)[:!?;»]|«(?!\u00a0)/;

/**
 * The French that a player must not read: "vous", unless the game is `formal`; a sign that stays apart from its word, or stuck to it, once
 * the page has set the spaces; a space that does not break, since the page alone sets them; a key outside the texts for the keyboard.
 */
export const frenchFaults = (texts: unknown, { formal = false } = {}): string[] => sentencesOf(texts)
  .filter(({ text, keys }) => (!formal && FORMAL.test(text)) || /[\u00a0\u202f]/.test(text) || LOOSE.test(tied(text)) || (!keys && KEYS.fr.test(text)))
  .map(({ text }) => text);

/** Longest French text of a tutorial step or of a hint. */
export const HELP_LIMIT = 60;

const SWIPES = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;

/** What a finger can do in one gesture: a tap on the target, or a swipe from it. */
function gesturesOf(meta: GameMeta, target: Rect | undefined): InputEvent[][] {
  const { x, y, width, height } = target ?? { x: 0, y: 0, ...meta.view };
  const from = { x: x + width / 2, y: y + height / 2 };
  const drag = (dx: number, dy: number): InputEvent[] => [
    { type: 'pointer', phase: 'down', ...from },
    ...[0.5, 1].map((t): InputEvent => ({ type: 'pointer', phase: 'move', x: from.x + dx * t, y: from.y + dy * t })),
    { type: 'pointer', phase: 'up', x: from.x + dx, y: from.y + dy },
  ];
  const reach = Math.min(meta.view.width, meta.view.height) * 0.25;
  return [
    drag(0, 0),
    ...(['up', 'down', 'left', 'right'] as const).map((direction) => [
      ...drag(SWIPES[direction][0] * reach, SWIPES[direction][1] * reach),
      { type: 'swipe', direction } as const,
    ]),
  ];
}

function run(tutorial: Tutorial, seconds: number, until = () => false) {
  for (let i = 0; i < seconds / STEP && !until(); i++) tutorial.session.tick(STEP);
}

/** Where the target of a step is seen now: a camera that arrives is given the time to do it. */
function seenTarget(tutorial: Tutorial, target: Rect | undefined): Rect | undefined {
  const state = tutorial.session.state.peek();
  if (!target || !('game' in state) || !state.game.target3d) return target;
  run(tutorial, 1);
  return state.game.target3d(target) ?? target;
}

function perform(tutorial: Tutorial, gesture: readonly InputEvent[]): boolean {
  for (const event of gesture) tutorial.session.input(event);
  run(tutorial, 3, () => tutorial.completed.peek());
  return tutorial.completed.peek();
}

/**
 * Problems of a declared tutorial, in English; empty when it respects the contract. Every step is played in the real game,
 * once after skipping the previous ones and once after playing them.
 */
export function checkTutorial(module: GameModule): string[] {
  const { meta } = module;
  const { tutorial: steps, view } = meta;
  if (!steps) return [];
  const problems: string[] = [];
  if (steps.length < 3 || steps.length > 6) problems.push('needs three to six steps');

  steps.forEach((step, i) => {
    const name = `step ${i + 1}`;
    for (const text of [step.text, step.keys]) {
      if (text === undefined) continue;
      if (visualUnits(text, true) > HELP_LIMIT) problems.push(`${name}: text longer than ${HELP_LIMIT} characters`);
      if (!/^[^\s.!?…。！？][^.!?…。！？]*[.!?…。！？]$/.test(text)) problems.push(`${name}: text is not one sentence`);
    }
    if (step.target) {
      const { x, y, width, height } = step.target;
      const inside = x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= view.width && y + height <= view.height;
      if (!inside) problems.push(`${name}: target outside the view`);
    }
    const chosen = step.start?.options ?? {};
    const resolved = resolveOptions(meta, chosen);
    for (const [id, value] of Object.entries(chosen)) {
      if (resolved[id] !== value) problems.push(`${name}: unknown option ${id}=${value}`);
    }
  });
  if (problems.length > 0) return problems;

  // A game that takes the upright stage is played in the shape really given on the phone of the checks (360 x 640:
  // a stage of 336 x 556), with the row of its view buttons at the foot when it has a view — as on the page.
  const fitUpright = (tutorial: Tutorial) => {
    if (!meta.upright) return;
    const state = tutorial.session.state.peek();
    const shown = 'game' in state ? state.game : undefined;
    const row = shown?.view ? { width: 300, height: VIEW_ROW } : null;
    const placed = uprightFor({ width: 336, height: 556 }, meta, row, true);
    if (placed) tutorial.session.fit(placed.shape);
  };

  for (const played of [false, true]) {
    const path: InputEvent[][] = [];
    /** A new tutorial at this step. */
    const reach = (index: number) => {
      const tutorial = createTutorial(module)!;
      fitUpright(tutorial);
      for (let i = 0; i < index; i++) {
        if (played && path[i].length > 0) {
          seenTarget(tutorial, steps[i].target);
          perform(tutorial, path[i]);
          run(tutorial, STEP_PAUSE / 1000);
        }
        tutorial.next();
        fitUpright(tutorial);
      }
      return tutorial;
    };
    for (const [i, step] of steps.entries()) {
      const name = `step ${i + 1}, previous steps ${played ? 'played' : 'skipped'}`;
      const tutorial = reach(i);
      tutorial.session.render(createRecordingRenderer(view));
      const { phase } = tutorial.session.state.peek();
      tutorial.stop();
      if (phase !== 'playing') return [...problems, `${name}: the game is ${phase}`];

      const looked = reach(i);
      const gestures = step.action === undefined ? [] : gesturesOf(meta, seenTarget(looked, step.target));
      looked.stop();
      const gesture = step.action === undefined ? [] : gestures.find((candidate) => {
        const attempt = reach(i);
        seenTarget(attempt, step.target);
        const done = perform(attempt, candidate);
        attempt.stop();
        return done;
      });
      if (!gesture) problems.push(`${name}: no tap on the target and no swipe reports "${step.action}"`);
      path.push(gesture ?? []);
    }
  }
  return problems;
}

/**
 * Draws the same picture three times and returns the objects that only the last one gave to the renderer: colours, options, points.
 * A frame loop should make none. It works with both renderers.
 */
export function freshObjects<R extends object>(renderer: R, draw: (renderer: R) => void): string[] {
  const known = new Set<unknown>();
  let found: string[] = [];
  const watched = new Proxy(renderer, {
    get(target, name) {
      const value: unknown = Reflect.get(target, name);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        for (const arg of args) {
          if (typeof arg !== 'object' || arg === null || known.has(arg)) continue;
          known.add(arg);
          found.push(`${String(name)}: ${JSON.stringify(arg)}`);
        }
        return value.apply(target, args) as unknown;
      };
    },
  });
  for (let frame = 0; frame < 3; frame++) {
    found = [];
    draw(watched);
  }
  return found;
}

/** What the reference work leaves, so that no engine takes it for useless. */
let left = 0;
/** About one millisecond on the machine of a developer: lists, maps and sums, as in the rules of a game. */
function reference(): void {
  const counts = new Map<number, number>();
  let list: { key: number; at: number }[] = [];
  for (let at = 0; at < 40000; at++) {
    const key = (at * 7919) % 97;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    list.push({ key, at });
    if (list.length > 200) list = list.filter((one) => one.key < 0);
    left += Math.sqrt(key + at);
  }
  left += counts.size + list.length;
}

const timeOf = (run: () => void) => {
  const start = performance.now();
  run();
  return performance.now() - start;
};

/**
 * What each measured step costs, in the milliseconds of a normal machine: a slow or a loaded one is slow for the reference work too, which is measured
 * around the steps. `replay` plays the same thing each time it is called, from the start, and gives each step to `measure`; the least time of each step
 * counts, because a pause of the machine does not fall on the same step again and again. So the longest step can be judged too.
 */
export function costsOf(replay: (measure: (step: () => void) => void) => void, replays = 3): number[] {
  timeOf(reference); // it is compiled first
  let least: number[] = [];
  for (let turn = 0; turn < replays; turn++) {
    const times: number[] = [];
    const units = [timeOf(reference)];
    let since = 0;
    replay((step) => {
      const time = timeOf(step);
      times.push(time);
      since += time;
      if (since < 10) return;
      since = 0;
      units.push(timeOf(reference));
    });
    units.push(timeOf(reference), timeOf(reference));
    if (turn > 0 && times.length !== least.length) throw new Error(`The replays differ: ${times.length} steps, then ${least.length}`);
    const unit = units.sort((a, b) => a - b)[Math.floor(units.length / 2)];
    least = times.map((time, index) => Math.min(time / unit, least[index] ?? Infinity));
  }
  return least;
}
