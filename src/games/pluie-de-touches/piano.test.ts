import { expect, it } from 'vitest';
import { advance, createTestContext } from '../../core/testing';
import pianoGame from './index';
import { highwayLayout, PORTRAIT } from '../../note-highway/layout';
import { tunes } from '../../note-highway/scores';
import { piano } from './piano';

it('lands each melody note over its own touch target on phones and tablets', () => {
  for (const shape of [PORTRAIT, { ...PORTRAIT, width: 790, wide: true }]) {
    const layout = highwayLayout(shape);
    for (const { tones } of Object.values(tunes)) {
      const instrument = piano(tones);
      for (const { lane, pitch } of instrument.arrange(tones).notes) {
        const x = instrument.position(layout, lane);
        const black = [1, 3, 6, 8, 10].includes(pitch % 12);
        const y = layout.line + (black ? 25 : 76);
        expect(instrument.target(layout, x, y)).toBe(lane);
      }
    }
  }
});

it('plays an entire excerpt with alternating fingers and reports every struck pitch', () => {
  const toneChart = tunes.fifth.tones;
  const played: number[] = [];
  const game = pianoGame.create(createTestContext({
    meta: pianoGame.meta,
    options: { piece: 'fifth' },
    sound: (name, _after, pitch) => {
      expect(name).toBe('piano-note');
      played.push(pitch!);
    },
  }));
  const instrument = piano(toneChart);
  const layout = highwayLayout(PORTRAIT);
  for (const [i, { lane, pitch }] of instrument.arrange(toneChart).notes.entries()) {
    advance(game, 4);
    const x = instrument.position(layout, lane);
    const y = layout.line + (pitch % 12 === 3 ? 26 : 76);
    const finger = i % 2 === 0 ? 0 : 1;
    game.input({ type: 'pointer', phase: 'down', x, y, finger });
    game.input({ type: 'pointer', phase: 'up', x, y, finger });
  }
  advance(game, 1);
  expect(played).toEqual(toneChart.map(({ pitch }) => pitch));
  expect(game.outcome.value).toMatchObject({ result: 'finished', score: toneChart.length });
});

it('damps a released piano key when the sustain pedal comes up', () => {
  let releases = 0;
  const game = pianoGame.create({
    ...createTestContext({ meta: pianoGame.meta, options: { piece: 'fifth' } }),
    note: () => () => { releases++; },
  });
  advance(game, 4);
  game.input({ type: 'action', action: 'secondary', phase: 'down' });
  game.input({ type: 'action', action: 'primary', phase: 'down' });
  game.input({ type: 'action', action: 'primary', phase: 'up' });
  expect(releases).toBe(0);
  game.input({ type: 'action', action: 'secondary', phase: 'up' });
  expect(releases).toBe(1);
});

it.each([
  ['elise', 60, 76, 62],
  ['farmer', 48, 65, 52],
  ['minuet', 65, 79, 77],
] as const)('shows a continuous keyboard for %s, including unused white keys', (id, first, last, unused) => {
  const { tones } = tunes[id];
  const instrument = piano(tones);
  const chart = instrument.arrange(tones);
  const layout = highwayLayout(PORTRAIT);
  expect(chart.lanes).toBe(last - first + 1);
  for (const note of chart.notes) expect(note.lane).toBe(note.pitch - first);
  const lane = unused - first;
  expect(chart.notes.some((note) => note.lane === lane)).toBe(false);
  const x = instrument.position(layout, lane);
  expect(instrument.target(layout, x, layout.line + 76)).toBe(lane);
  if (id === 'minuet') {
    const sharp = instrument.position(layout, lane + 1);
    expect(sharp).toBeCloseTo((x + instrument.position(layout, lane + 2)) / 2);
  }
});
