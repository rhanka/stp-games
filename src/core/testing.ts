/** Helpers for game tests. They need neither a DOM nor WebGL. */
import type { Color, Renderer, Theme } from '../gl/types';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent } from './contract';
import { STEP } from './loop';
import { resolveOptions } from './options';
import { createRandom } from './random';
import { createTutorial, STEP_PAUSE, type Tutorial } from './tutorial';

export { STEP };

export interface TestContextInit {
  seed?: number;
  /** When given, its option defaults are applied, as the shell does. */
  meta?: GameMeta;
  options?: Record<string, string>;
  /** Position of a tutorial step. */
  prepared?: string;
  did?: (action: string) => void;
}

export function createTestContext({ seed = 1, meta, options = {}, prepared, did }: TestContextInit = {}): GameContext {
  return { random: createRandom(seed), options: meta ? resolveOptions(meta, options) : { ...options }, prepared, did };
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
};

type DrawMethod = 'clear' | 'rect' | 'circle' | 'line' | 'poly' | 'text';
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
      return [...value].length * size * (options?.weight === 'bold' ? 0.6 : 0.55);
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
