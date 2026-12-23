import themeCss from '@sentropic/design-system-themes/css/sent-tech.css?raw';
import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { createRecordingRenderer, testTheme, type DrawCall } from '../../core/testing';
import { type ButtonLook, drawButton } from '../../gl/ivory';
import type { Color, Theme } from '../../gl/types';
import roundCss from '../../shell/theme/round.css?raw';
import { createSudoku, type SudokuGame } from './game';
import { drawPuzzle, levelsOf } from './grids';
import { BOARD, PANEL, PANEL_KEYS, PLAY_KEYS, VIEW, cellAt, cellBox, keyAt, type KeyId } from './layout';
import { SIZES, geometryOf, uniqueSolution, type Size } from './rules';
import { en, fr, type SymbolMode, type Texts } from './texts';
import { contrast } from './view';

/** First value of a property among the rules of a round that end with this selector. */
function shellValue(selector: string, property: string): string {
  const rules = roundCss.matchAll(new RegExp(`(?:^|\\n)${selector.replace('.', '\\.')} \\{([^}]*)\\}`, 'g'));
  for (const [, rule] of rules) {
    const value = new RegExp(`(?:^|[\\s;])${property}: ([^;]+);`).exec(rule)?.[1];
    if (value) return value;
  }
  throw new Error(`${selector} has no ${property}`);
}

/** Lengths of a value, in CSS px at the default font size, with the variables of the theme. */
function lengths(value: string): number[] {
  const resolved = value.replace(/var\((--[\w-]+)\)/g, (_, name: string) =>
    new RegExp(`${name}: ([^;]+);`).exec(themeCss)?.[1] ?? '');
  return [...resolved.matchAll(/([\d.]+)(rem|em|px)/g)].map(([, count, unit]) => Number(count) * (unit === 'px' ? 1 : 16));
}

/** What the shell leaves to the canvas on a 360 x 640 screen. */
function stage() {
  const [top, right, bottom, left] = lengths(shellValue('.play-body', 'padding'));
  const [gap] = lengths(shellValue('.play-body', 'gap'));
  const [bar] = lengths(shellValue('.play-bar', 'height'));
  return { width: 360 - left - right, height: 640 - top - bottom - bar - gap };
}

const scale = Math.min(stage().width / VIEW.width, stage().height / VIEW.height);

/** sRGB of an oklch() colour. */
function oklch(lightness: number, chroma: number, hue: number): Color {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const encode = (c: number) => {
    const value = Math.min(1, Math.max(0, c));
    return value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
  };
  return [
    encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    1,
  ];
}

/** The real dark theme, read from the style sheet that the app loads. */
function darkTheme(): Theme {
  const block = themeCss.slice(themeCss.indexOf(':root[data-color-mode="dark"]'));
  const color = (name: string): Color => {
    const found = new RegExp(`--st-semantic-${name}: oklch\\(([\\d.]+)% ([\\d.]+) ([\\d.]+)\\)`).exec(block);
    if (!found) throw new Error(`No dark ${name}`);
    return oklch(Number(found[1]) / 100, Number(found[2]), Number(found[3]));
  };
  return {
    ...testTheme,
    dark: true,
    background: color('surface-default'),
    surface: color('surface-subtle'),
    raised: color('surface-raised'),
    inverse: color('surface-inverse'),
    text: color('text-primary'),
    textSecondary: color('text-secondary'),
    textMuted: color('text-muted'),
    textInverse: color('text-inverse'),
    border: color('border-subtle'),
    borderStrong: color('border-strong'),
    accent: color('action-primary'),
    accentText: color('action-primaryText'),
    success: color('feedback-success'),
    warning: color('feedback-warning'),
    error: color('feedback-error'),
    info: color('feedback-info'),
  };
}

const themes = { light: testTheme, dark: darkTheme() };

function draw(game: SudokuGame, theme: Theme): DrawCall[] {
  const r = { ...createRecordingRenderer(VIEW), theme };
  game.render(r);
  return r.calls;
}

interface Box { left: number; top: number; right: number; bottom: number }

/** Extent of a line of text: its advance, and the height of its capitals and digits. */
function textBox([value, x, y, size, , options]: Extract<DrawCall, { method: 'text' }>['args']): Box {
  const half = createRecordingRenderer().measureText(value, size, options) / 2;
  return { left: x - half, right: x + half, top: y - size * 0.37, bottom: y + size * 0.37 };
}

const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** What a call paints, as boxes: an outline gives its four sides. */
function painted(call: DrawCall): Box[] {
  if (call.method === 'line') {
    const [x1, y1, x2, y2, width] = call.args;
    // Short pieces, so that a diagonal does not count for its whole bounding box.
    const pieces = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / width));
    return Array.from({ length: pieces }, (_, piece) => {
      const t = (piece + 0.5) / pieces;
      const [x, y] = [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
      return { left: x - width / 2, right: x + width / 2, top: y - width / 2, bottom: y + width / 2 };
    });
  }
  if (call.method !== 'rect') return [];
  const [x, y, w, h, , options] = call.args;
  const box = { left: x, top: y, right: x + w, bottom: y + h };
  const stroke = options?.stroke;
  if (stroke === undefined) return h <= 4 || w <= 4 ? [box] : [];
  return [
    { ...box, right: x + stroke }, { ...box, left: x + w - stroke }, { ...box, bottom: y + stroke }, { ...box, top: y + h - stroke },
  ];
}

function keyPoint(game: SudokuGame, id: KeyId) {
  const key = (game.state.hint ? PANEL_KEYS : PLAY_KEYS[game.state.size]).find((candidate) => candidate.id === id)!;
  return { x: key.x + key.width / 2, y: key.y + key.height / 2 };
}

function tapAt(game: SudokuGame, { x, y }: { x: number; y: number }) {
  game.input({ type: 'pointer', phase: 'down', x, y });
  game.input({ type: 'pointer', phase: 'up', x, y });
}

/** Many states of a game: selection, notes, conflicts, modes, every kind of hint, keyboard focus, win. */
function* scenes(size: Size, mode: SymbolMode, texts: Texts): Generator<{ name: string; game: SudokuGame }> {
  const key = (game: SudokuGame, id: KeyId) => tapAt(game, keyPoint(game, id));
  const cell = (game: SudokuGame, at: number) => {
    const { x, y, pitch } = cellBox(size, at);
    tapAt(game, { x: x + pitch / 2, y: y + pitch / 2 });
  };
  for (const level of levelsOf(size)) {
    const puzzle = drawPuzzle(createRandom(4), size, level);
    const game = createSudoku({ puzzle, mode, markConflicts: true, texts });
    const empties = puzzle.givens.flatMap((value, at) => (value ? [] : [at]));
    yield { name: 'start', game };
    key(game, 'notes');
    for (const at of empties.slice(0, 4)) {
      cell(game, at);
      for (let value = 1; value <= size; value++) key(game, value);
    }
    yield { name: 'notes', game };
    key(game, 'notes');
    // The same value as a starting cell of the row, column or box: a conflict, on highlighted cells.
    const at = empties[empties.length - 1];
    const clash = geometryOf(size).peers[at].find((peer) => puzzle.givens[peer])!;
    cell(game, at);
    key(game, puzzle.givens[clash]);
    expect(game.state.conflicts.size).toBeGreaterThan(1);
    yield { name: 'conflict', game };
    cell(game, clash);
    yield { name: 'conflict, seen from the starting cell', game };
    cell(game, empties[0]);
    yield { name: 'conflict, seen from elsewhere', game };
    key(game, 'hint');
    yield { name: 'mistake', game };
    key(game, 'apply');
    key(game, 'digitFirst');
    key(game, 2);
    yield { name: 'digit first', game };
    key(game, 'erase');
    yield { name: 'eraser', game };
    key(game, 'digitFirst');
    for (let i = 0; i < 400 && game.state.win === null; i++) {
      key(game, 'hint');
      yield { name: 'hint', game };
      key(game, 'apply');
    }
    game.update(0.3);
    yield { name: 'win', game };
  }
  if (size !== 9) return;
  const givens = [...'800000000003600000070090200050007000000045700000100030001000068008500010090000400'].map(Number);
  const game = createSudoku({ puzzle: { size, givens, solution: uniqueSolution(givens, 9)! }, mode, markConflicts: true, texts });
  key(game, 'hint');
  yield { name: 'reveal', game };
}

const variants = [
  { size: 4, mode: 'shapes' }, { size: 4, mode: 'digits' }, { size: 6, mode: 'digits' }, { size: 9, mode: 'digits' },
] as const;

describe('real size at 360 x 640', () => {
  it('uses the whole width that the shell leaves', () => {
    expect(stage().width).toBe(336);
    expect(stage().height).toBe(556);
    expect(VIEW.width * scale).toBeGreaterThanOrEqual(stage().width - 0.5);
    expect((BOARD.size / 9) * scale).toBeGreaterThan(37);
  });

  it('gives every key 44 CSS px, inside the view, without overlap or dead strip', () => {
    for (const keys of [...SIZES.map((size) => PLAY_KEYS[size]), PANEL_KEYS]) {
      for (const key of keys) {
        expect(Math.min(key.width, key.height) * scale, String(key.id)).toBeGreaterThanOrEqual(44);
        expect(key.x).toBeGreaterThanOrEqual(2.5);
        expect(key.x + key.width).toBeLessThanOrEqual(VIEW.width - 2.5);
        expect(key.y + key.height).toBeLessThanOrEqual(VIEW.height - 2.5);
        expect(key.y).toBeGreaterThan(BOARD.y + BOARD.size + 2.5);
        for (const other of keys) {
          if (other === key) continue;
          expect(overlap(
            { left: key.x, right: key.x + key.width, top: key.y, bottom: key.y + key.height },
            { left: other.x, right: other.x + other.width, top: other.y, bottom: other.y + other.height },
          )).toBe(false);
        }
        expect(keyAt(keys, key.x - 1, key.y - 1)).toBe(key.id);
      }
    }
    expect(PLAY_KEYS[9].filter(({ id }) => typeof id === 'number')).toHaveLength(9);
  });

  it('finds the cell under a point', () => {
    for (const size of SIZES) {
      for (let cell = 0; cell < size * size; cell++) {
        const { x, y, pitch } = cellBox(size, cell);
        expect(cellAt(size, x + 1, y + 1)).toBe(cell);
        expect(cellAt(size, x + pitch - 1, y + pitch - 1)).toBe(cell);
      }
      expect(cellAt(size, BOARD.x - 1, 50)).toBeNull();
      expect(cellAt(size, 50, BOARD.y + BOARD.size + 1)).toBeNull();
    }
  });
});

describe.each(variants)('legibility of $size with $mode', ({ size, mode }) => {
  it.each([['fr', fr], ['en', en]] as const)('draws clear texts in both themes: %s', (_, texts) => {
    const kinds = new Set<string>();
    for (const { name, game } of scenes(size, mode, texts)) {
      kinds.add(name);
      for (const [themeName, theme] of Object.entries(themes)) {
        const calls = draw(game, theme);
        const boxes = calls.map((call) => (call.method === 'text' ? [textBox(call.args)] : painted(call)));
        const problems: string[] = [];
        calls.forEach((call, at) => {
          if (call.method === 'text') {
            const [box] = boxes[at];
            const [value, x, y, fontSize, color] = call.args;
            const report = (problem: string) => problems.push(`"${value}" ${problem}`);
            if (fontSize * scale < 12) report('is too small');
            if (box.left < 0 || box.right > VIEW.width || box.top < 0 || box.bottom > VIEW.height) report('leaves the view');
            const under = calls.slice(0, at).filter((other) => other.method === 'rect' && other.args[5]?.stroke === undefined
              && x > other.args[0] && x < other.args[0] + other.args[2] && y > other.args[1] && y < other.args[1] + other.args[3]);
            const fill = under[under.length - 1];
            if (fill?.method !== 'rect') {
              report('has no background');
              return;
            }
            if (contrast(color, fill.args[4]) < 4.5) report(`has a contrast of ${contrast(color, fill.args[4]).toFixed(2)}`);
            boxes.forEach((parts, index) => {
              if (index !== at && parts.some((part) => overlap(box, part))) report(`is crossed by a ${calls[index].method}`);
            });
            // Labels and explanations keep 6 units from the edge of their button or panel.
            if (/\D/.test(value)) {
              const [left, top, width, height] = fill.args;
              if (Math.min(box.left - left, box.top - top, left + width - box.right, top + height - box.bottom) < 6) report('touches its edge');
            }
          }
        });
        expect(problems, `${name}, ${themeName}`).toEqual([]);
      }
    }
    expect([...kinds]).toEqual(expect.arrayContaining(['notes', 'conflict', 'mistake', 'digit first', 'eraser', 'hint', 'win']));
  });

  it('puts a cross beside each repeated symbol, at 4.5:1 or more', () => {
    for (const { name, game } of scenes(size, mode, fr)) {
      if (!name.startsWith('conflict')) continue;
      for (const [themeName, theme] of Object.entries(themes)) {
        const calls = draw(game, theme);
        const pitch = BOARD.size / size;
        for (const cell of game.state.conflicts) {
          const { x, y } = cellBox(size, cell);
          const cross = calls.filter((call) => call.method === 'line' && call.args[4] === 2
            && Math.min(call.args[0], call.args[2]) > x + 1 && Math.max(call.args[0], call.args[2]) < x + pitch - 1
            && Math.min(call.args[1], call.args[3]) > y + 1 && Math.max(call.args[1], call.args[3]) < y + pitch / 2 - 1);
          expect(cross, `${name}, cell ${cell}`).toHaveLength(2);
          const fill = calls.find((call) => call.method === 'rect' && call.args[0] === x && call.args[1] === y)!;
          for (const line of cross) {
            if (line.method !== 'line' || fill.method !== 'rect') continue;
            expect(contrast(line.args[5], fill.args[4]), `${name}, ${themeName}`).toBeGreaterThanOrEqual(4.5);
            // Beside the symbol: outside the square that it fills.
            expect(Math.min(line.args[0], line.args[2]) - 1).toBeGreaterThan(x + pitch / 2 + pitch * 0.18);
          }
        }
      }
    }
  });
});

describe('what the drawing says', () => {
  const start = (size: Size, level: 'easy' | 'hard' = 'easy') => {
    const puzzle = drawPuzzle(createRandom(4), size, level);
    return createSudoku({ puzzle, mode: 'digits', markConflicts: true, texts: fr });
  };
  /** On the board: the keys under it have rings of their own. */
  const frames = (calls: DrawCall[], stroke: number) =>
    calls.flatMap((call) => (call.method === 'rect' && call.args[5]?.stroke === stroke && call.args[1] < PANEL.y ? [[call.args[0], call.args[1]]] : []));

  it('frames the cell that the release will choose', () => {
    const game = start(9);
    const at = (cell: number) => {
      const { x, y, pitch } = cellBox(9, cell);
      return { x: x + pitch / 2, y: y + pitch / 2 };
    };
    game.input({ type: 'pointer', phase: 'down', ...at(0) });
    game.input({ type: 'pointer', phase: 'move', ...at(50) });
    const { x, y } = cellBox(9, 50);
    expect(frames(draw(game, testTheme), 3.2)).toEqual([[x - 1, y - 1]]);
    game.input({ type: 'pointer', phase: 'move', x: 100, y: 480 });
    expect(frames(draw(game, testTheme), 3.2)).toEqual([]);
  });

  it('lights a digit only while it is picked, not when the cell holds it', () => {
    const game = start(9);
    const fillOf = (id: KeyId) => {
      const key = PLAY_KEYS[9].find((candidate) => candidate.id === id)!;
      const call = draw(game, testTheme).find((c) => c.method === 'rect' && c.args[0] === key.x && c.args[1] === key.y);
      return call?.method === 'rect' ? call.args[4] : null;
    };
    const faceOf = (look: ButtonLook) => {
      const r = createRecordingRenderer(VIEW);
      drawButton(r, { x: 0, y: 0, width: 50, height: 46 }, look);
      return r.calls.find((c) => c.method === 'rect' && c.args[1] === 0)!.args[4];
    };
    const cell = game.state.grid.indexOf(0);
    const { x, y } = cellBox(9, cell);
    tapAt(game, { x: x + 5, y: y + 5 });
    tapAt(game, keyPoint(game, 5));
    expect(game.state.grid[cell]).toBe(5);
    expect(fillOf(5)).toEqual(faceOf('ready'));
    expect(fillOf('digitFirst')).toEqual(faceOf('ready'));
    tapAt(game, keyPoint(game, 'digitFirst'));
    tapAt(game, keyPoint(game, 5));
    expect(fillOf(5)).toEqual(faceOf('strong'));
    expect(fillOf('digitFirst')).toEqual(faceOf('strong'));
  });

  it('frames every cell of an elimination, and dashes every cell that it cleans', () => {
    const game = start(9, 'hard');
    tapAt(game, keyPoint(game, 'hint'));
    while (game.state.hint!.hint.kind !== 'eliminate') {
      tapAt(game, keyPoint(game, 'apply'));
      tapAt(game, keyPoint(game, 'hint'));
    }
    const { hint } = game.state.hint!;
    if (hint.kind !== 'eliminate') throw new Error('unreachable');
    const calls = draw(game, testTheme);
    const corner = (cell: number, inset: number) => [cellBox(9, cell).x + inset, cellBox(9, cell).y + inset];
    expect(frames(calls, 2)).toEqual(hint.because.map((cell) => corner(cell, 0.5)));
    const dashes = calls.filter((call) => call.method === 'line' && call.args[4] === 1.8);
    expect(dashes).toHaveLength(hint.removals.length * 16);
    // Without any note of the player, these cells still show their candidates.
    expect(game.state.hint!.candidates.size).toBe(hint.because.length + hint.removals.length);
  });

  it('makes the value of the hint stand out, not the one of the cell selected before', () => {
    const game = start(9, 'hard');
    const barsUnder = () => {
      const pitch = BOARD.size / 9;
      return draw(game, testTheme).flatMap((call) => (call.method === 'rect' && call.args[3] === 2
        ? [cellAt(9, call.args[0] + call.args[2] / 2, call.args[1] - pitch / 2)!] : []));
    };
    const holding = (value: number) => game.state.grid.flatMap((held, cell) => (held === value ? [cell] : []));
    for (let i = 0; i < 12; i++) {
      const { x, y } = cellBox(9, i % 2 ? 0 : 40);
      tapAt(game, { x: x + 9, y: y + 9 });
      tapAt(game, keyPoint(game, 'hint'));
      const { hint } = game.state.hint!;
      const value = hint.kind === 'eliminate' ? (hint.values.length === 1 ? hint.values[0] : 0) : hint.value;
      expect(barsUnder()).toEqual(value ? holding(value) : []);
      tapAt(game, keyPoint(game, 'apply'));
    }
  });

  it('does not repeat the status, the title or the score in the canvas', () => {
    for (const { game } of scenes(9, 'digits', fr)) {
      const texts = createRecordingRenderer(VIEW);
      game.render(texts);
      expect(texts.texts()).not.toContain(game.status.value);
      expect(texts.texts().join(' ')).not.toContain('Bravo');
    }
  });
});
