import { expect, it } from 'vitest';
import { advance, checkTutorial, createTestContext, press, tap } from '../../core/testing';
import { flatEye, solidEye } from '../../tiles/eye';
import { upright } from '../../tiles/layout';
import { places, tray } from './hand';
import game from './index';
import first from './levels';
import straits from './parts/straits';
import { read } from './rules';
import { texts } from './texts';

it('can play the lesson including after a skipped step', () => {
  expect(checkTutorial(game)).toEqual([]);
});

for (const vue of ['2d', '3d']) {
  const open = (prepared?: string) => game.create({ ...createTestContext({ meta: game.meta, options: { vue }, prepared }), part: first });
  it('keeps undo on resume, explains a hint without playing and wins by touch in ' + vue, () => {
    const eye = (vue === '2d' ? flatEye : solidEye)(upright, 3, 3, tray);
    const at = places(read(first[0]), eye);
    let round = open();
    const hit = (i: number) => tap(round, at[i].x, at[i].y);
    hit(0);
    hit(1);
    const saved = round.saves!.value;
    expect(saved).toContain('|100');
    round = open(saved);
    press(round, 'secondary');
    expect(round.saves!.value).toBe('');
    const hint = upright.buttons.hint;
    tap(round, hint.x + 20, hint.y + 20);
    expect(round.saves!.value).toBe('');
    expect(round.status.value).toContain(texts.why.only);
    for (const i of [0, 1, 1, 2, 1, 3]) hit(i);
    advance(round, 3);
    expect(round.outcome.value?.result).toBe('won');
    expect(round.saves!.value).toBe('');
    expect(round.progress!.value).toBe('v1:1' + '0'.repeat(59));
    expect(game.kept!(round.progress!.value)).toBe(texts.kept(1));
  });

  it('finishes with the keys and announces the bridge count in ' + vue, () => {
    const round = open();
    for (const k of ['primary', 'right', 'primary'] as const) press(round, k);
    expect(round.status.value).toContain(texts.count(1, 3));
    for (const k of ['primary', 'right', 'primary', 'left', 'primary', 'down', 'primary'] as const) press(round, k);
    advance(round, 3);
    expect(round.outcome.value?.result).toBe('won');
  });
}

it('refuses a crossing with a reason and keeps the original bridge', () => {
  const round = game.create({ ...createTestContext({ meta: game.meta, options: { vue: '2d', region: 'straits' } }), part: straits });
  const map = read(straits[0]);
  const at = places(map, flatEye(upright, 5, 5, tray));
  const draw = ({ a, b }: { a: number; b: number }) => {
    tap(round, at[a].x, at[a].y);
    tap(round, at[b].x, at[b].y);
  };
  const edge = map.edges.find(e => e.crosses.length)!;
  draw(edge);
  const saved = round.saves!.value;
  draw(map.edges[edge.crosses[0]]);
  expect(round.status.value).toContain(texts.crossing);
  expect(round.saves!.value).toBe(saved);
});

it('places wins at the region and level slot and never overwrites a newer progress version', () => {
  const win = (options: Record<string, string>, progress = '') => {
    const round = game.create({
      ...createTestContext({ meta: game.meta, options: { vue: '2d', ...options } }),
      part: [first[0], first[0], first[0]], progress,
    });
    const at = places(read(first[0]), flatEye(upright, 3, 3, tray));
    for (const i of [0, 1, 1, 2, 1, 3]) tap(round, at[i].x, at[i].y);
    advance(round, 3);
    return round.progress!.value;
  };
  expect(win({ region: 'straits', niveau: '3' })).toBe('v1:' + '0'.repeat(32) + '1' + '0'.repeat(27));
  const newer = 'v2:' + '0'.repeat(75);
  expect(win({ region: 'start', niveau: '1' }, newer)).toBe(newer);
  expect(game.kept!(newer)).toBe('');
});

it('gives a removal hint from a wrong state without changing the save', () => {
  const round = game.create({ ...createTestContext({ meta: game.meta, options: { vue: '2d' } }), part: first });
  const at = places(read(first[0]), flatEye(upright, 3, 3, tray));
  for (const i of [0, 1, 0, 1]) tap(round, at[i].x, at[i].y);
  const saved = round.saves!.value;
  tap(round, upright.buttons.hint.x + 20, upright.buttons.hint.y + 20);
  expect(round.status.value).toContain(texts.remove);
  expect(round.status.value).toContain(texts.why.limit);
  expect(round.saves!.value).toBe(saved);
});

it('ignores damaged saves and starts empty', () => {
  for (const prepared of ['other|100', first[0] + '|12', first[0] + '|900', first[0] + '|111']) {
    const round = game.create({ ...createTestContext({ meta: game.meta, options: { vue: '2d' }, prepared }), part: first });
    expect(round.saves!.value).toBe('');
    expect(round.status.value).toBe(texts.start);
  }
});
