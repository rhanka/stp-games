import { describe, expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import { PLAY_KEYS } from './layout';
import { SIZES, boxPlace, geometryOf, type Unit } from './rules';
import { MAX_STATUS, en, fr, type SymbolMode, type Texts } from './texts';
import { PANEL_TEXT, wrap } from './view';

const languages = { fr, en };

/** Every unit of every size, by name. */
function unitsOf(texts: Texts) {
  return SIZES.flatMap((size) => geometryOf(size).units.map(({ kind, index }: Unit) => ({
    size, kind, name: texts.unit(kind, index, kind === 'box' ? boxPlace(size, index) : null),
  })));
}

const modes = [{ mode: 'digits', values: 9 }, { mode: 'shapes', values: 4 }] as const;
const symbolsOf = (texts: Texts, mode: SymbolMode, count: number) =>
  Array.from({ length: count }, (_, i) => texts.symbol(mode, i + 1));

function statusesOf(texts: Texts): string[] {
  const { status } = texts;
  const plain = Object.values(status).flatMap((entry) =>
    typeof entry === 'string' ? [entry] : typeof entry === 'object' ? Object.values(entry) as string[] : []);
  const built = modes.flatMap(({ mode, values }) => symbolsOf(texts, mode, values).flatMap((symbol) => [
    ...[status.toolReady, status.noteAdded, status.noteRemoved, status.placed, status.already].map((write) => write(symbol)),
    ...unitsOf(texts).filter(({ size }) => mode === 'digits' || size === 4).map(({ name }) => status.conflict(symbol, name)),
  ]));
  return [...plain, ...built];
}

function explanationsOf(texts: Texts): string[] {
  const { explain } = texts;
  return [explain.reveal, ...modes.flatMap(({ mode, values }) => {
    const symbols = symbolsOf(texts, mode, values);
    const units = unitsOf(texts).filter(({ size }) => mode === 'digits' || size === 4);
    return symbols.flatMap((symbol) => [
      explain.mistake(symbol),
      explain.nakedSingle(symbol, mode, true),
      explain.nakedSingle(symbol, mode, false),
      ...units.flatMap(({ size, kind, name }) => [
        explain.hiddenSingle(symbol, kind, name, true),
        explain.hiddenSingle(symbol, kind, name, false),
        explain.nakedPair(symbol, symbols[0], kind, name),
        ...units.filter((other) => other.size === size && other.kind !== kind)
          .map((other) => explain.lockedCandidates(symbol, kind, name, other.kind, other.name)),
      ]),
    ]);
  })];
}

/** Paths of every leaf. */
function shapeOf(value: unknown, path = ''): string[] {
  if (typeof value !== 'object' || value === null) return [`${path}:${typeof value}`];
  return Object.entries(value).flatMap(([key, child]) => shapeOf(child, Array.isArray(value) ? `${path}[]` : `${path}.${key}`));
}

it('has the same keys in both languages', () => {
  expect(new Set(shapeOf(en))).toEqual(new Set(shapeOf(fr)));
});

describe.each(Object.entries(languages))('%s', (_, texts) => {
  const r = createRecordingRenderer();

  it('keeps each status on one line', () => {
    const statuses = statusesOf(texts);
    expect(statuses.length).toBeGreaterThan(100);
    expect(statuses.filter((text) => text.length > MAX_STATUS || !text.trim())).toEqual([]);
  });

  it('fits each explanation in the hint panel', () => {
    const texts14 = explanationsOf(texts);
    const tooLong = texts14.filter((text) => {
      const lines = wrap(r, text, PANEL_TEXT.size, PANEL_TEXT.width);
      return lines.length > PANEL_TEXT.lines || lines.some((line) => r.measureText(line, PANEL_TEXT.size) > PANEL_TEXT.width);
    });
    expect(tooLong).toEqual([]);
  });

  it('never starts a line with a punctuation mark', () => {
    const lines = explanationsOf(texts).flatMap((text) => wrap(r, text, PANEL_TEXT.size, PANEL_TEXT.width));
    expect(lines.filter((line) => /^[:?!;,.]/.test(line))).toEqual([]);
  });

  it('has a label for each key', () => {
    for (const { id } of PLAY_KEYS[9]) {
      if (typeof id === 'number' || id === 'close' || id === 'apply' || id === 'digitFirst') continue;
      expect(texts.keys[id].join('')).not.toBe('');
    }
  });
});

it('names every box in correct French', () => {
  const names = Array.from({ length: 9 }, (_, box) => fr.unit('box', box, boxPlace(9, box)));
  expect(names).toEqual([
    'bloc en haut à gauche', 'bloc en haut au centre', 'bloc en haut à droite',
    'bloc au milieu à gauche', 'bloc central', 'bloc au milieu à droite',
    'bloc en bas à gauche', 'bloc en bas au centre', 'bloc en bas à droite',
  ]);
});
