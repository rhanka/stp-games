/** Helpers for game tests. They need neither a DOM nor WebGL. */
import type { Color, Renderer, Theme } from '../gl/types';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent } from './contract';
import { STEP } from './loop';
import { resolveOptions } from './options';
import { createRandom } from './random';
import { createTutorial, STEP_PAUSE, type Tutorial } from './tutorial';
import { tied } from './words';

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
}

export function createTestContext({ seed = 1, meta, options = {}, prepared, did, sound }: TestContextInit = {}): GameContext {
  return { random: createRandom(seed), options: meta ? resolveOptions(meta, options) : { ...options }, prepared, did, sound };
}

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];

/** Fixed copy of the light default theme, for tests only. The app reads the CSS variables. */
export const testTheme: Theme = {
  dark: false,
  background: hex(0xffffff),
  surface: hex(0xf8fafc),
  raised: hex(0xffffff),
  inverse: hex(0x0f172a),
  text: hex(0x0f172a),
  textSecondary: hex(0x475569),
  textMuted: hex(0x64748b),
  textInverse: hex(0xffffff),
  border: hex(0xe2e8f0),
  borderStrong: hex(0x94a3b8),
  accent: hex(0x0067a5),
  accentText: hex(0xffffff),
  success: hex(0x16a34a),
  warning: hex(0xd97706),
  error: hex(0xdc2626),
  info: hex(0x2563eb),
  pieces: [
    hex(0x4e79a7), hex(0xf28e2b), hex(0xe15759), hex(0x76b7b2),
    hex(0x59a14f), hex(0xedc948), hex(0xb07aa1), hex(0xff9da7),
  ],
  fontFamily: 'sans-serif',
  titleFamily: 'serif',
  labelFamily: 'sans-serif',
};

/** A colour given in OKLCH, as the dark theme is written. */
function oklch(lightness: number, chroma: number, hue: number): Color {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const screen = (value: number) => {
    const inside = Math.min(1, Math.max(0, value));
    return inside <= 0.0031308 ? inside * 12.92 : 1.055 * inside ** (1 / 2.4) - 0.055;
  };
  return [
    screen(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    screen(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    screen(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    1,
  ];
}

/** Fixed copy of the dark default theme, for tests only. */
export const darkTestTheme: Theme = {
  ...testTheme,
  dark: true,
  background: oklch(0.15, 0.012, 250),
  surface: oklch(0.19, 0.012, 250),
  raised: oklch(0.21, 0.012, 250),
  inverse: oklch(0.96, 0.005, 250),
  text: oklch(0.96, 0.005, 250),
  textSecondary: oklch(0.78, 0.01, 250),
  textMuted: oklch(0.66, 0.01, 250),
  textInverse: oklch(0.15, 0.012, 250),
  border: oklch(0.29, 0.014, 250),
  borderStrong: oklch(0.42, 0.016, 250),
  accent: oklch(0.62, 0.15, 242),
  accentText: oklch(0.17, 0.012, 250),
  warning: oklch(0.76, 0.15, 75),
  error: oklch(0.64, 0.19, 25),
  pieces: [
    oklch(0.6, 0.08, 242), oklch(0.75, 0.14, 67), oklch(0.68, 0.16, 23), oklch(0.73, 0.09, 195),
    oklch(0.68, 0.14, 148), oklch(0.83, 0.13, 90), oklch(0.65, 0.1, 320), oklch(0.78, 0.12, 15),
  ],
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
      return [...value].length * size * ((options?.weight ?? 'normal') === 'normal' ? 0.55 : 0.6);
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
  en: /\b(?:Enter|Space|Backspace|Shift|[Kk]eyboard|X|[A-Z] key|(?<!amber )arrows?(?! point)|Arrows)\b/,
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
function gesturesOf(meta: GameMeta, index: number): InputEvent[][] {
  const { x, y, width, height } = meta.tutorial![index].target ?? { x: 0, y: 0, ...meta.view };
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
      if ([...text].length > HELP_LIMIT) problems.push(`${name}: text longer than ${HELP_LIMIT} characters`);
      if (!/^[^\s.!?…][^.!?…]*[.!?…]$/.test(text)) problems.push(`${name}: text is not one sentence`);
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

  for (const played of [false, true]) {
    const path: InputEvent[][] = [];
    /** A new tutorial at this step. */
    const reach = (index: number) => {
      const tutorial = createTutorial(module)!;
      for (let i = 0; i < index; i++) {
        if (played && path[i].length > 0) {
          perform(tutorial, path[i]);
          run(tutorial, STEP_PAUSE / 1000);
        }
        tutorial.next();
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

      const gesture = step.action === undefined ? [] : gesturesOf(meta, i).find((candidate) => {
        const attempt = reach(i);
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
