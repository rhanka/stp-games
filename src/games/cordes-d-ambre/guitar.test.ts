import { expect, it, vi } from 'vitest';
import type { InputEvent } from '../../core/contract';
import { createSession } from '../../core/session';
import { advance, createRecordingRenderer, createTestContext, STEP, tap } from '../../core/testing';
import { highwayLayout, PORTRAIT } from '../../note-highway/layout';
import { APPROACH, highway, LEVELS } from '../../note-highway/rules';
import { tunes } from '../../note-highway/scores';
import guitarGame from './index';
import { fretChart, guitar, OPEN } from './guitar';

it('credits the next string at the start of its window after skipping the previous note', () => {
  let pairs = 0;
  for (const [piece, { tones, bpm }] of Object.entries(tunes)) {
    const chart = guitar(tones, false).arrange(tones);
    for (const level of LEVELS) {
      const secondsPerBeat = 60 / (bpm * level.speed);
      const notes = chart.notes.map((note, i) => ({
        ...note,
        at: tones[i].beat * secondsPerBeat,
        hold: tones[i].beats >= 1.5 ? tones[i].beats * secondsPerBeat * 0.76 : 0,
      }));
      for (const [i, next] of notes.entries()) {
        const previous = notes[i - 1];
        if (!previous) continue;
        pairs++;
        const game = highway([previous, next], level, false, () => {}, true);
        const gap = next.at - previous.at;
        // On a repeated string, wait for the previous note to expire before tapping it again.
        const early = Math.min(level.early, previous.lane === next.lane ? gap / 8 : gap / 2);
        game.advance(APPROACH + next.at - early + 0.001);
        const context = `${piece} ${level.speed}, notes ${i} and ${i + 1}`;
        expect(game.press(next.lane, 0), context).toBe(next);
        game.advance(early + next.hold);
        expect({ hits: game.hits, misses: game.misses, wrongs: game.wrongs, score: game.score }, context)
          .toEqual({ hits: 1, misses: 1, wrongs: 0, score: 1 });
      }
    }
  }
  expect(pairs).toBe(630);
});

it('gives full credit for a consistent 160 ms delay in Für Elise on level 2', () => {
  const { tones, bpm } = tunes.elise;
  const notes = fretChart(tones);
  const layout = highwayLayout(PORTRAIT);
  const instrument = guitar(tones, false);
  const game = guitarGame.create(createTestContext({
    meta: guitarGame.meta, options: { mode: 'timed', piece: 'elise', level: '2' },
  }));
  let clock = -APPROACH;
  for (const [i, tone] of tones.entries()) {
    const at = tone.beat * 60 / (bpm * LEVELS[1].speed) + 0.16;
    game.update(at - clock);
    clock = at;
    tap(game, instrument.position(layout, notes[i].lane), layout.line + 50);
  }
  game.update(1);
  expect(game.outcome.value?.score).toBe(tones.length);
});

it('awards no points for repeatedly tapping one string or all six strings', () => {
  const layout = highwayLayout(PORTRAIT);
  const patterns = [...OPEN.map((_, lane) => [lane]), OPEN.map((_, lane) => lane)];
  for (const [piece, { tones, bpm }] of Object.entries(tunes)) {
    const instrument = guitar(tones, false);
    const positions = OPEN.map((_, lane) => instrument.position(layout, lane));
    for (const [i, level] of LEVELS.entries()) {
      const last = tones.at(-1)!;
      const end = APPROACH + (last.beat + last.beats) * 60 / (bpm * level.speed) + 1;
      for (const lanes of patterns) {
        const game = guitarGame.create(createTestContext({
          meta: guitarGame.meta, options: { mode: 'timed', piece, level: String(i + 1) },
        }));
        for (let time = 0; time < end && !game.outcome.value; time += 0.05) {
          for (const lane of lanes) tap(game, positions[lane], layout.line + 50);
          game.update(0.05);
        }
        expect(game.outcome.value?.score, `${piece} level ${i + 1}, strings ${lanes.join(',')}`).toBe(0);
      }
    }
  }
});

it('fingers every tune in standard tuning, preserving intervals and timing', () => {
  for (const { tones } of Object.values(tunes)) {
    const chart = fretChart(tones);
    const shift = tones[0].pitch - chart[0].pitch;
    expect([0, 12]).toContain(shift);
    expect(new Set(chart.map(({ lane }) => lane)).size).toBeGreaterThan(1);
    for (const [i, { pitch, lane, fret }] of chart.entries()) {
      expect(OPEN[lane] + fret).toBe(pitch);
      expect(fret).toBeGreaterThanOrEqual(0);
      expect(fret).toBeLessThanOrEqual(5);
      expect(pitch + shift).toBe(tones[i].pitch);
    }
  }
});

it.each(LEVELS.map((level, i) => [i + 1, level.early] as const))('lights the string and rests its pick when level %i accepts the note', (level, early) => {
  const { tones } = tunes.ode;
  const layout = highwayLayout(PORTRAIT);
  const instrument = guitar(tones, false);
  const [first] = instrument.arrange(tones).notes;
  const sound = vi.fn();
  const game = guitarGame.create(createTestContext({ meta: guitarGame.meta, sound, options: { mode: 'timed', level: String(level) } }));
  const x = instrument.position(layout, first.lane);
  const y = layout.line + 50;
  const hasFretAt = (position: number, reducedMotion: boolean) => {
    const renderer = createRecordingRenderer({ ...PORTRAIT, reducedMotion });
    game.render(renderer);
    return renderer.calls.some(({ method, args }) => method === 'text' && args[0] === first.label && args[1] === x && args[2] === position);
  };

  game.update(APPROACH - early - STEP / 2);
  game.between!(STEP * 0.9);
  expect(hasFretAt(layout.line + 35, false)).toBe(false);
  expect(hasFretAt(layout.line - 1, true)).toBe(false);
  tap(game, x, y);
  expect(sound).not.toHaveBeenCalled();

  game.update(STEP);
  expect(hasFretAt(layout.line + 35, false)).toBe(true);
  expect(hasFretAt(layout.line - 1, true)).toBe(true);
  tap(game, x, y);
  expect(sound).toHaveBeenCalledWith('electric-guitar-note', 0, first.pitch);
});

it.each([false, true])('completes a tune after retaking a hold (with wrong taps: %s)', (wrongTaps) => {
  const sound = vi.fn();
  const options: Record<string, string> = wrongTaps ? { guitar: 'acoustic' } : {};
  const game = guitarGame.create(createTestContext({ meta: guitarGame.meta, sound, options }));
  const instrument = wrongTaps ? 'guitar-note' : 'electric-guitar-note';
  expect(game.instrument).toBe(instrument);
  const layout = highwayLayout(PORTRAIT);
  const chart = fretChart(tunes.ode.tones);
  for (const [i, { pitch, lane }] of chart.entries()) {
    advance(game, 4);
    const x = layout.left + layout.width * (lane + 0.5) / OPEN.length;
    const y = layout.line + 50;
    if (wrongTaps) {
      const wrongX = layout.left + layout.width * ((lane + 1) % OPEN.length + 0.5) / OPEN.length;
      game.input({ type: 'pointer', phase: 'down', x: wrongX, y, finger: 1 });
      game.input({ type: 'pointer', phase: 'up', x: wrongX, y, finger: 1 });
    }
    game.input({ type: 'pointer', phase: 'down', x, y, finger: 0 });
    expect(sound).toHaveBeenLastCalledWith(instrument, 0, pitch);
    if (i === 0) {
      advance(game, 0.30);
      expect(game.status.value).not.toContain('Justes');
      game.input({ type: 'pointer', phase: 'cancel', x, y, finger: 0 });
      game.input({ type: 'pointer', phase: 'down', x, y, finger: 1 });
    }
    advance(game, 0.78 * tunes.ode.tones[i].beats * 60 / (104 * 0.72));
    game.input({ type: 'pointer', phase: 'up', x, y, finger: i === 0 ? 1 : 0 });
  }
  advance(game, 1);
  expect(game.outcome.value).toMatchObject({ result: 'finished', score: wrongTaps ? 0 : chart.length });
});

it('keeps a string held by the second finger when the first lifts', () => {
  const damp = vi.fn();
  const note = vi.fn(() => damp);
  const game = guitarGame.create({ ...createTestContext({ meta: guitarGame.meta }), note });
  const layout = highwayLayout(PORTRAIT);
  const [{ lane }] = fretChart(tunes.ode.tones);
  const x = layout.left + layout.width * (lane + 0.5) / OPEN.length;
  const y = layout.line + 50;
  advance(game, 3);
  game.input({ type: 'pointer', phase: 'down', x, y, finger: 0 });
  advance(game, 0.4);
  game.input({ type: 'pointer', phase: 'down', x, y, finger: 1 });
  game.input({ type: 'pointer', phase: 'up', x, y, finger: 0 });
  expect(damp).not.toHaveBeenCalled();
  advance(game, 0.2);
  expect(game.status.value).not.toContain('Justes');
  advance(game, 0.7);
  expect(game.status.value).toBe('Justes 1');
  expect(note).toHaveBeenCalledTimes(1);
  game.input({ type: 'pointer', phase: 'up', x, y, finger: 1 });
  expect(damp).toHaveBeenCalledTimes(1);
});

it.each(['pointer', 'action'] as const)('resumes a timed hold after a session pause with %s input', (type) => {
  const session = createSession(guitarGame, { seed: () => 1 });
  const layout = highwayLayout(PORTRAIT);
  const [{ lane }] = fretChart(tunes.ode.tones);
  const x = layout.left + layout.width * (lane + 0.5) / OPEN.length;
  const y = layout.line + 50;
  const down: InputEvent = type === 'pointer'
    ? { type, phase: 'down', x, y, finger: 0 }
    : { type, phase: 'down', action: 'primary' };
  session.onInterrupt(() => {
    session.input(down.type === 'pointer' ? { ...down, phase: 'cancel' } : { ...down, phase: 'up' });
  });
  const tick = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) session.tick(STEP);
  };
  session.start({ mode: 'timed' });
  tick(2.15);
  session.input(down);
  tick(0.5);
  session.pause();
  tick(2);
  session.resume();
  tick(2);
  const renderer = createRecordingRenderer(PORTRAIT);
  session.render(renderer);
  expect(renderer.texts()).toContain('Reprends la note tenue');
  session.input(down);
  tick(0.6);
  const state = session.state.value;
  expect(state.phase).toBe('playing');
  if (state.phase !== 'playing') throw new Error('The round should still be playing');
  expect(state.game.status.value).not.toContain('Justes');
  tick(0.2);
  expect(state.game.status.value).toBe('Justes 1');
});
