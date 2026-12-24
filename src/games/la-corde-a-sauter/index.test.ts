import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, checkTutorial, createInSession, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { spokenFaults } from '../../voice/check';
import module from './index';
import { placesOf, UPRIGHT, VIEW } from './layout';
import { LEVELS, MOMENT, notesOf, periodOf } from './rules';
import { ropeOf, sizeOf, standOf } from './scene';
import { en, fr } from './texts';
import { TUNES } from './tunes';
import { layWords, noteAt } from './view';
import { taskOf, voice } from './voice';

interface Heard { effect: string; note?: number }
/** A game, and all that it asks the sound engine to play. */
function open(options: Record<string, string> = {}, prepared?: string): { game: GameInstance; heard: Heard[] } {
  const heard: Heard[] = [];
  const context = createTestContext({ meta: module.meta, options, prepared });
  return { game: module.create({ ...context, sound: (effect, _after, note) => void heard.push({ effect, ...(note === undefined ? {} : { note }) }) }), heard };
}
const touch = (game: GameInstance) => tap(game, 168, 300);
/** What is written on the paper, under the feet of the friends. */
function paper(game: GameInstance): string {
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  return r.calls.flatMap(({ method, args }) => (method === 'text' && (args[2] as number) > UPRIGHT.paper.y ? [String(args[0])] : [])).join(' ').replace(/\s+/g, ' ');
}
const plain = (text: string) => text.replace(/\s+/g, ' ');

/** Jumps in time through a whole tune, from the still rope to its end. */
function playTune(game: GameInstance, level: (typeof LEVELS)[number], tune: number, jump: (game: GameInstance) => void = touch): void {
  jump(game);
  const notes = notesOf(level, tune);
  // The first pass is two turns away.
  advance(game, 2 * periodOf(level, 0) - 0.1);
  notes.forEach((_, note) => {
    jump(game);
    if (note + 1 < notes.length) advance(game, periodOf(level, note + 1));
  });
  advance(game, 0.2);
}

describe('a round', () => {
  it.each(LEVELS)('is played with one gesture up to the end at level %s: all the tunes, note after note, and eight friends', (niveau) => {
    const { game, heard } = open({ niveau });
    for (let tune = 0; tune < TUNES.length; tune++) {
      expect(game.chapter!.value).toEqual({ name: fr.tunes[tune], count: `${tune + 1}/6` });
      playTune(game, niveau, tune);
      expect(game.score.value).toBe(3 * (tune + 1));
      if (tune === TUNES.length - 1) break;
      expect(game.status.value).toBe(fr.sung(3));
      expect(game.saves!.value).toBe(`${LEVELS.indexOf(niveau)}|${'3'.repeat(tune + 1)}.0.0.0`);
      advance(game, 1.1);
      touch(game);
      expect(game.status.value).toBe(fr.start);
    }
    expect(heard.filter(({ effect }) => effect === 'low').map(({ note }) => note)).toEqual(TUNES.flatMap((_, tune) => notesOf(niveau, tune)));
    expect(game.outcome.value).toBeNull();
    // Who leaves now has the result when coming back.
    const { game: later } = open({}, game.saves!.value);
    expect([later.outcome.value, later.score.value]).toEqual([null, 18]);
    advance(later, 3);
    expect([later.outcome.value?.result, later.outcome.value?.score, later.saves!.value]).toEqual(['won', 18, '']);
    advance(game, 3);
    expect(game.outcome.value).toEqual({ result: 'won', score: 18, message: fr.won(18, 18) });
    expect(game.saves!.value).toBe('');
  });

  it('leaves the screen reader silent under the tune: it says only a change of pace, a rope at the feet and the end of a tune', () => {
    for (const niveau of LEVELS) {
      const { game } = open({ niveau });
      const said: string[] = [];
      const stop = game.status.subscribe((text) => { if (text !== '') said.push(text); });
      playTune(game, niveau, 0);
      stop();
      expect(said.filter((text) => ![fr.quicker, fr.slower].includes(text))).toEqual([fr.start, fr.sung(3)]);
    }
  });

  it('gives the ear what the mat gives the eye: a small noise before each note', () => {
    const { game, heard } = open();
    playTune(game, 'facile', 0);
    expect(heard.slice(0, 6).map(({ effect }) => effect)).toEqual(['tap', 'low', 'tap', 'low', 'tap', 'low']);
  });

  it('is played as well with the keyboard', () => {
    const { game } = open();
    playTune(game, 'facile', 0, (one) => press(one, 'primary'));
    expect(game.score.value).toBe(3);
  });

  it('never loses: the rope stops at the feet, a touch in the same second does nothing, and the next one goes on', () => {
    const { game, heard } = open();
    touch(game);
    advance(game, 4);
    expect(game.status.value).toBe(fr.trip);
    expect(heard.at(-1)).toEqual({ effect: 'thud' });
    advance(game, 120);
    expect([game.status.value, game.outcome.value]).toEqual([fr.trip, null]);
    playTune(game, 'facile', 0);
    expect(game.score.value).toBe(3);
  });

  it('does not start again by itself for who is still jumping when the rope stops', () => {
    const { game } = open();
    touch(game);
    advance(game, 2 * periodOf('facile', 0) + MOMENT.facile.late + 0.05);
    expect(game.status.value).toBe(fr.trip);
    touch(game);
    expect(game.status.value).toBe(fr.trip);
    advance(game, 0.6);
    touch(game);
    expect(paper(game)).toBe(plain(fr.jump));
    // Said again if it stops again.
    expect(game.status.value).toBe('');
  });

  it('says the change of pace before it comes, at the levels that have one', () => {
    const said = (niveau: (typeof LEVELS)[number]) => {
      const { game } = open({ niveau });
      const all = new Set<string>();
      playTune(game, niveau, 0, (one) => { touch(one); advance(one, 1 / 60); all.add(one.status.value); });
      return [fr.quicker, fr.slower].filter((text) => all.has(text));
    };
    expect(said('facile')).toEqual([]);
    expect(said('moyen').length).toBe(2);
    expect(said('difficile').length).toBe(2);
  });
});

describe('a round that was left', () => {
  it('goes on with the next tune, at its own level', () => {
    const { game } = open({ niveau: 'facile' }, '1|32.0.0.0');
    expect(game.status.value).toBe(fr.resumed(fr.tunes[2]));
    expect([game.score.value, game.chapter!.value.count, game.saves!.value]).toEqual([5, '3/6', '1|32.0.0.0']);
    playTune(game, 'moyen', 2);
    expect(game.saves!.value).toBe('1|323.0.0.0');
  });
  it('says so when it is damaged, and is still one that can be played', () => {
    for (const text of ['#%!', '1|', '9|3.0.0.0', '1|9.0.0.0']) {
      const { game } = open({}, text);
      expect(game.status.value).toContain(fr.damaged);
      playTune(game, 'facile', 0);
      expect(game.score.value).toBe(3);
    }
  });
});

const FLAT = [{ width: 1256, height: 776, over: 104 }, { width: 716, height: 336, over: 164 }, { width: 1000, height: 744, over: 104 }, { width: 616, height: 336, over: 164 }, { width: 544, height: 296, over: 164 }].map(({ width, height, over }) => {
  const pixels = height / 400;
  return { width: width / pixels, height: 400, wide: true, over: { left: over / pixels, right: 56 / pixels }, pixels };
});

describe('the places', () => {
  it('hold the friends, the rope over the heads, the notes and the words, on every screen', () => {
    for (const at of [UPRIGHT, ...FLAT.map(placesOf)]) {
      const name = `${at.width} x ${at.height}`;
      // Those who turn it, half a friend further out.
      expect(at.x - (2.05 + 0.45 * sizeOf(1)) * at.unit, name).toBeGreaterThanOrEqual(0);
      const top = Math.max(...Array.from(ropeOf(0.5)).filter((_, i) => i % 3 === 1));
      expect(at.ground - top * at.unit, name).toBeGreaterThan(at.score.y + at.score.height - 1);
      expect(at.ground + 0.3 * at.unit, name).toBeLessThanOrEqual(at.paper.y + 1);
      expect(at.paper.y + at.paper.height, name).toBeLessThanOrEqual(at.height);
      expect(at.score.x, name).toBeGreaterThanOrEqual(0);
    }
    // On a phone on its side, the notes leave the name of the tune alone.
    for (const shape of FLAT) {
      const at = placesOf(shape);
      if (shape.over.left > 160) expect(at.score.x, `${shape.width}`).toBeGreaterThanOrEqual(shape.over.left);
    }
    for (const at of [UPRIGHT, ...FLAT.map(placesOf)]) {
      const name = `${at.width} x ${at.height}`;
      const [low, high] = [noteAt(at, 0, 0), noteAt(at, 7, 10)];
      expect(low.y, name).toBeLessThan(at.score.y + at.score.height - 24);
      expect(high.y - 9.5, name).toBeGreaterThan(at.score.y);
    }
  });

  it('put the friends side by side, on the mat, none in the place of another one', () => {
    for (let count = 1; count <= 6; count++) {
      const xs = Array.from({ length: count }, (_, i) => standOf(i, count).x).sort((a, b) => a - b);
      expect(Math.abs(xs[0] + xs[count - 1])).toBeLessThan(1e-9);
      for (let i = 1; i < count; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(0.45);
      expect(xs[count - 1]).toBeLessThan(1.3);
    }
  });

  it('writes every sentence on the paper, in letters of 12 pixels at least', () => {
    for (const shape of [undefined, ...FLAT]) {
      const at = placesOf(shape);
      const pixels = shape?.pixels ?? 320 / 336;
      for (const t of [fr, en]) {
        for (const text of [t.start, t.jump, t.good, t.quicker, t.slower, t.trip, t.kinder, t.sung(1), t.sung(2), t.sung(3), ...t.tunes.map(t.resumed), t.damaged]) {
          const r = { ...createRecordingRenderer(VIEW), pixels };
          const { lines, size } = layWords(r, text, at);
          expect(size * pixels, `${text} ${at.width}`).toBeGreaterThanOrEqual(12);
          expect(lines.length * size * 1.3, `${text} ${at.width}`).toBeLessThanOrEqual(at.paper.height);
        }
      }
    }
  });
});

describe('reduced motion', () => {
  const stillPicture = (game: GameInstance) => {
    const r = Object.assign(createRecordingRenderer(VIEW), { reducedMotion: true });
    game.render(r);
    return JSON.stringify(r.calls);
  };
  it('shows the coming rope as an arc that fills, and the moment by the mat: the rope itself does not go round', () => {
    const { game } = open({ vue: '2d' });
    touch(game);
    advance(game, 1.4);
    const early = stillPicture(game);
    advance(game, 0.02);
    // Nothing glides from one picture to the next.
    expect(stillPicture(game)).toBe(early);
    advance(game, 0.4);
    expect(stillPicture(game)).not.toBe(early);
  });
  it('is played by the same rules in 3D: a whole tune, note after note, in pictures that follow it', () => {
    const { game, heard } = open({ niveau: 'moyen', vue: '3d' });
    const seen = new Set<string>();
    const look = () => seen.add(JSON.stringify(createRecordingRenderer3D(VIEW).record(game).shapes()));
    look();
    playTune(game, 'moyen', 0, (one) => { look(); touch(one); look(); });
    look();
    expect(heard.filter(({ effect }) => effect === 'low').map(({ note }) => note)).toEqual(notesOf('moyen', 0));
    expect(game.score.value).toBe(3);
    expect(seen.size).toBeGreaterThan(3);
  });
});

describe('the voice and the lesson', () => {
  it('says what to do in short sentences', () => {
    expect(spokenFaults(voice.start)).toEqual([]);
    for (const step of ['wait', 'turn', 'sung', 'done'] as const) expect(spokenFaults(taskOf({ step }))).toEqual([]);
  });
  it('is done by who follows it', () => {
    const done: string[] = [];
    const context = createTestContext({ meta: module.meta, options: { niveau: 'facile' } });
    const game = module.create({ ...context, did: (action) => void done.push(action) });
    playTune(game, 'facile', 0);
    expect(done.slice(0, 2)).toEqual(['start', 'note']);
    expect(checkTutorial(module).join("; ")).toBe("");
  });
  it('keeps the rope at the feet, the mat lit, as long as the first jump has not come', () => {
    const { game, heard } = open({ niveau: 'facile' }, module.meta.tutorial![1].start!.prepared);
    advance(game, 60);
    expect([paper(game), heard]).toEqual([plain(fr.jump), []]);
    touch(game);
    advance(game, 0.5);
    expect(heard.filter(({ effect }) => effect === 'low')).toHaveLength(1);
  });
  it('ends no tutorial by itself: a session takes the same touches', () => {
    const game = createInSession(module, { options: { niveau: 'facile' } });
    playTune(game, 'facile', 0);
    expect(game.score.value).toBe(3);
  });
});
