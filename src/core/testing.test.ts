import { describe, expect, it } from 'vitest';
import type { GameMeta } from './contract';
import { shuffled } from './random';
import { createRecordingRenderer, createTestContext, freshObjects, testTheme } from './testing';

const meta: GameMeta = {
  id: 'x', title: 'X', summary: '', learning: '', rules: [], players: 1, view: { width: 100, height: 200 },
  options: [{ id: 'level', label: 'Niveau', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], default: 'a' }],
};

describe('test context', () => {
  it('repeats the same sequence for the same seed', () => {
    const draw = (seed: number) => {
      const { random } = createTestContext({ seed });
      return Array.from({ length: 50 }, random);
    };
    expect(draw(7)).toEqual(draw(7));
    expect(draw(7)).not.toEqual(draw(8));
    expect(draw(7).every((value) => value >= 0 && value < 1)).toBe(true);
  });

  it('applies the option defaults and rejects unknown values', () => {
    expect(createTestContext({ meta }).options).toEqual({ level: 'a' });
    expect(createTestContext({ meta, options: { level: 'b' } }).options).toEqual({ level: 'b' });
    expect(createTestContext({ meta, options: { level: 'z' } }).options).toEqual({ level: 'a' });
  });

  it('shuffles without losing items', () => {
    const items = [1, 2, 3, 4, 5, 6];
    expect(shuffled(createTestContext().random, items).sort()).toEqual(items);
  });
});

describe('recording renderer', () => {
  it('records calls in order and exposes texts', () => {
    const r = createRecordingRenderer(meta.view);
    r.clear();
    r.text('Bonjour', 10, 10, 12, r.theme.text);
    expect([r.width, r.height]).toEqual([100, 200]);
    expect(r.calls.map((call) => call.method)).toEqual(['clear', 'text']);
    expect(r.texts()).toEqual(['Bonjour']);
    r.reset();
    expect(r.calls).toHaveLength(0);
  });

  it('rejects invalid geometry', () => {
    const r = createRecordingRenderer();
    expect(() => r.circle(NaN, 0, 1, testTheme.text)).toThrow('non-finite');
    expect(() => r.rect(0, 0, -1, 1, testTheme.text)).toThrow('negative');
    expect(() => r.poly([0, 0, 1, 1], testTheme.text)).toThrow('three');
  });
});

it('keeps the options of each call, and finds the objects made at each frame', () => {
  const r = createRecordingRenderer();
  const options = { radius: 1 };
  r.rect(0, 0, 1, 1, testTheme.text, options);
  options.radius = 2;
  r.rect(0, 0, 1, 1, testTheme.text, options);
  expect(r.calls.map(({ args }) => args[5])).toEqual([{ radius: 1 }, { radius: 2 }]);

  expect(freshObjects(r, (one) => one.rect(0, 0, 1, 1, testTheme.text, options))).toEqual([]);
  expect(freshObjects(r, (one) => one.circle(0, 0, 1, testTheme.text, { stroke: 3 }))).toEqual(['circle: {"stroke":3}']);
});
