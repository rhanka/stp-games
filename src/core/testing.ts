/** Helpers for game tests. They need neither a DOM nor WebGL. */
import { signal } from '@preact/signals';
import type { Color, Renderer, Theme } from '../gl/types';
import type { GameContext, GameInstance, GameMeta, Language, ReadonlySignal, Text } from './contract';
import { STEP } from './loop';
import { resolveOptions } from './options';
import { createRandom } from './random';

export { STEP };

export interface TestContextInit {
  seed?: number;
  /** When given, its option defaults are applied, as the shell does. */
  meta?: GameMeta<Text>;
  options?: Record<string, string>;
  /** French by default. Pass a signal to change the language during the round. */
  language?: Language | ReadonlySignal<Language>;
}

export function createTestContext({ seed = 1, meta, options = {}, language = 'fr' }: TestContextInit = {}): GameContext {
  return {
    random: createRandom(seed),
    options: meta ? resolveOptions(meta, options) : { ...options },
    language: typeof language === 'string' ? signal(language) : language,
  };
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

/**
 * Records drawing calls and throws on a non-finite number, a negative size or a malformed polygon.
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
      calls.push({ method: 'rect', args });
    },
    circle(...args) {
      const [cx, cy, radius, color, options] = args;
      check('circle', [cx, cy, ...color], [radius, options?.stroke ?? 0]);
      calls.push({ method: 'circle', args });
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
      const [, x, y, size, color] = args;
      check('text', [x, y, ...color], [size]);
      calls.push({ method: 'text', args });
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
