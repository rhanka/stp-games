import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameMeta } from './contract';
import { shuffled } from './random';
import { costsOf, createRecordingRenderer, createTestContext, frenchFaults, freshObjects, KEYS, sentencesOf, testTheme } from './testing';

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

it('finds the French that a player must not read', () => {
  const wrong = [
    'Tirez !', 'Il est à vous', 'Présentez-vous', 'Ne lui dites pas', 'Bravo!', 'Dis « oui»', '«oui »', 'Bravo\u00a0!', 'Appuie sur Entrée', 'La flèche gauche tourne', 'La touche V',
    'Garde la flèche du bas', 'Prends les flèches',
  ];
  const right = ['Chez la grand-mère', 'Encore un ! Tu as « lu » : assez ?', 'Touche le caillou 5.', 'Vers la flèche ambre.'];
  expect(frenchFaults([wrong, { deep: right }])).toEqual(wrong);
  expect(frenchFaults(['Tirez !', 'Bravo!'], { formal: true })).toEqual(['Bravo!']);
});

it('knows what is said to the keyboard: the second side of a pair, and what is called so', () => {
  expect(frenchFaults([['Touche-la.', 'Au clavier : flèches, puis Entrée.'], { text: 'Tire.', keys: 'Presse Espace.' }])).toEqual([]);
  expect(frenchFaults([['Presse Entrée.', 'Presse Entrée.'], { keys: ['Pressez Espace.', 'Flèche !'] }])).toEqual(['Presse Entrée.', 'Pressez Espace.']);
  expect(sentencesOf([['Tap.', 'Press Enter.'], ['One', 'two']], KEYS.en)).toEqual([
    { text: 'Tap.', keys: false }, { text: 'Press Enter.', keys: true }, { text: 'One', keys: false }, { text: 'two', keys: false },
  ]);
});

describe('what a step costs', () => {
  afterEach(() => void vi.unstubAllGlobals());
  /** A clock on which each unit of work is slower at some moments: `slow` gives by how much, from the number of the reading. */
  const measured = (slow: (reading: number) => number, steps: readonly number[], replays?: number) => {
    let now = 0;
    let readings = 0;
    let inStep = false;
    vi.stubGlobal('performance', { now: () => {
      readings++;
      if (readings % 2 === 0 && !inStep) now += slow(readings); // the reference work: one millisecond, or more
      inStep = false;
      return now;
    } });
    return costsOf((measure) => steps.forEach((step) => measure(() => {
      now += step * slow(readings);
      inStep = true;
    })), replays).map((cost) => Math.round(cost * 100) / 100);
  };

  it('is the same on a machine that is five times slower', () => {
    expect(measured(() => 1, [2, 6, 3])).toEqual([2, 6, 3]);
    expect(measured(() => 5, [2, 6, 3])).toEqual([2, 6, 3]);
  });

  it('leaves out a pause of the machine, and keeps a step that is long each time', () => {
    expect(measured((reading) => (reading === 5 ? 40 : 1), [2, 6, 3])).toEqual([2, 6, 3]);
    expect(Math.max(...measured(() => 1, [2, 60, 3]))).toBe(60);
  });

  it('refuses replays that differ', () => {
    let steps = 0;
    expect(() => costsOf((measure) => { for (let step = 0; step <= steps; step++) measure(() => {}); steps++; })).toThrow('The replays differ');
  });
});
