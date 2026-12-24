import { describe, expect, it, vi } from 'vitest';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, frenchFaults, HELP_LIMIT } from '../../core/testing';
import { WORLD_IDS } from '../../audio/worlds';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { withParts } from '../../core/parts';
import game from './index';
import './later';
import { LATER } from './ways';
import { look } from './look';
import { PARIS } from '../../cities/places/paris';
import paris from './parts/paris';
import paris1900 from './parts/paris1900';
import cartoon from './parts/cartoon';
import today from './parts/today';
import jungle from './parts/jungle';
import plage from './parts/plage';
import { en, fr } from './texts';

const module = withParts(game, (value) => ({ paris, paris1900, cartoon, today, jungle, plage })[value]);
const start = (options = {}) => module.create(createTestContext({ seed: 2, meta: module.meta, options: { vitesse: 'normal', pilote: 'nox', bolide: 'lame', ...options } }));

describe('degringolade', () => {
  it('plays a whole race with a thumb that does nothing clever', () => {
    const game = start({ vitesse: 'nuit' });
    expect(game.status.value).toBe(`Vesper te défie ! ${fr.ready}`);
    let turn = 0;
    for (let i = 0; i < 800 && !game.outcome.value; i++) {
      game.input({ type: 'action', action: (turn++ % 2 ? 'left' : 'right'), phase: 'down' });
      advance(game, 0.4);
      game.input({ type: 'action', action: (turn % 2 ? 'right' : 'left'), phase: 'up' });
      advance(game, 0.1);
      game.input({ type: 'action', action: (turn % 2 ? 'left' : 'right'), phase: 'up' });
    }
    expect(game.outcome.value?.message).toMatch(/^Tu finis .*Vesper, ton rival, est (derrière|devant) toi\. Ce temps ne peut pas être gardé ici\.$/);
  }, 60_000);

  it.each(['paris', 'paris1900', 'cartoon', 'today', 'plage', 'jungle'])('draws within the budget all along a lap of %s, and nothing that is not a number', (circuit) => {
    const game = start({ circuit });
    const most = { drawCalls: 0, triangles: 0 };
    const r3 = createRecordingRenderer3D(module.meta.view);
    for (let i = 0; i < 28; i++) {
      advance(game, 2.1);
      const { drawCalls, triangles } = r3.record(game).stats();
      most.drawCalls = Math.max(most.drawCalls, drawCalls);
      most.triangles = Math.max(most.triangles, triangles);
      const r = createRecordingRenderer();
      game.render(r);
      expect(r.calls.some(({ method }) => method === 'clear')).toBe(false);
    }
    expect(most.drawCalls).toBeLessThanOrEqual(40);
    expect(most.triangles).toBeLessThanOrEqual(60_000);
  });

  it('keeps the time on the line, not before it, not after, and nothing of a race that is left', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) });
    const quick = { vitesse: 'fou', tours: '1' };
    const left = start(quick);
    advance(left, 20);
    left.dispose();
    expect(store.size).toBe(0);
    const KEPT = 'stp-games.degringolade';
    const race = () => {
      const game = start(quick);
      const before = store.get(KEPT);
      for (let i = 0; i < 60 * 300 && store.get(KEPT) === before && !game.outcome.value; i++) advance(game, 1 / 60);
      return game;
    };
    // Written at the step of the finish: the podium has not come yet, and the player may leave.
    const first = race();
    const { time, trace } = JSON.parse(store.get(KEPT)!).best['paris/fou/1+'];
    expect(first.outcome.value).toBeNull();
    // As long as the trace says, within two marks: five seconds before the start are not in it.
    expect(Math.abs((trace.length / 3) * 0.2 - time)).toBeLessThan(0.41);
    first.dispose();
    // A better one of another tab stands, and the podium does not call this one a record.
    const second = start(quick);
    advance(second, 10);
    const better = store.get(KEPT)!.replace(String(time), '20.5');
    store.set(KEPT, better);
    const said = new Set<string>();
    for (let i = 0; i < 600 && !second.outcome.value; i++) {
      advance(second, 0.5);
      const r = createRecordingRenderer();
      second.render(r);
      for (const text of r.texts()) said.add(text);
    }
    vi.unstubAllGlobals();
    expect(store.get(KEPT)).toBe(better);
    expect(said).toContain(fr.best(fr.seconds(20.5)));
    expect(said).not.toContain(fr.record);
  }, 60_000);

  it('offers the same choices in the same order as before the lists came from the texts', () => {
    const values = Object.fromEntries(module.meta.options!.map(({ id, choices }) => [id, choices.map(({ value }) => value).join(' ')]));
    expect(values).toEqual({ circuit: 'paris plage jungle paris1900 cartoon today', vitesse: 'nuit normal fou', tours: '1 3', pilote: 'nox vesper bison moka suie remi croc', bolide: 'lame frelon bulldog comete', conduite: 'pouce boutons expert', aide: 'oui non', boutons: 'droite gauche' });
    for (const key of ['circuits', 'levels', 'laps', 'pilots', 'karts', 'sides', 'drives', 'helps'] as const) expect(Object.keys(en[key])).toEqual(Object.keys(fr[key]));
  });

  it('says the rival and the time of the race before, in both languages, not only on the picture', () => {
    const store = new Map([['stp-games.degringolade', '{"version":1,"best":{"paris/fou/1":{"time":61.5,"kart":"lame","pilot":"nox","trace":"000"}}}']]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) });
    const game = start({ vitesse: 'fou', tours: '1', pilote: 'vesper' });
    expect(game.status.value).toContain('Rémi te défie !');
    expect(game.written?.value).toBe(true);
    for (let i = 0; i < 600 && !game.outcome.value; i++) advance(game, 0.5);
    expect(game.written?.value).toBe(false);
    expect(game.outcome.value?.message).toMatch(/Rémi, ton rival, .* Ancienne course : 1:01,5\.$/);
    // Where nothing can be written, it is said.
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('full'); } });
    const lost = start({ vitesse: 'fou', tours: '1' });
    for (let i = 0; i < 600 && !lost.outcome.value; i++) advance(lost, 0.5);
    expect(lost.outcome.value?.message).toContain(fr.unkept);
    vi.unstubAllGlobals();
    // A lesson has no rival.
    const lesson = module.create(createTestContext({ meta: module.meta, prepared: 'route', options: { vitesse: 'fou', tours: '1' } }));
    expect(lesson.status.value).toBe(fr.ready);
    for (let i = 0; i < 600 && !lesson.outcome.value; i++) advance(lesson, 0.5);
    expect(lesson.outcome.value?.message).toMatch(/^Tu finis /);
    expect(lesson.outcome.value?.message).not.toContain('rival');
    expect(en.duel('Vesper', true)).toBe('Vesper, your rival, is behind you.');
    expect(en.duel('Vesper', false)).toBe('Vesper, your rival, is ahead of you.');
  }, 60_000);

  it('has a sky of night on a device without the lights, also when the page is light', () => {
    const r3 = createRecordingRenderer3D({ level: 'plain' });
    const game = module.create(createTestContext({ meta: module.meta }));
    r3.record(game);
    const [red, green, blue] = r3.look!.background!;
    expect(Math.max(red, green, blue)).toBeLessThan(0.55);
    expect(blue).toBeGreaterThan(red);
  });

  it('shows the credit of the map where there is a map', () => {
    const written = (circuit: string) => {
      const r = createRecordingRenderer();
      start({ circuit }).render(r);
      return r.calls.filter(({ method }) => method === 'text').map(({ args }) => String(args[0])).join(' ');
    };
    expect(written('paris')).toContain('IGN');
    expect(written('paris1900')).toContain('IGN');
    expect(written('cartoon')).toContain('IGN');
    expect(written('today')).toContain('IGN');
    expect(written('plage')).not.toContain('IGN');
  });

  it('keeps the credit of the map in each lesson of every Paris, beside the buttons', () => {
    for (const circuit of ['paris', 'paris1900', 'cartoon', 'today']) for (const prepared of ['route', 'virage', 'cube']) for (const boutons of ['droite', 'gauche']) {
      const r = createRecordingRenderer();
      const game = module.create(createTestContext({ meta: module.meta, prepared, options: { circuit, boutons } }));
      advance(game, 6);
      game.render(r);
      const written = r.calls.filter(({ method }) => method === 'text').map(({ args }) => String(args[0])).join(' ');
      expect(written, `${circuit}, ${prepared}`).toContain('IGN, BD TOPO');
    }
  });

  it('has one road for the three looks of Paris, so one best time, and a set of models and a music for each', () => {
    for (const part of [cartoon, today]) expect(part.circuit).toBe(paris.circuit);
    const looks = ['paris', 'cartoon', 'today'].map((circuit) => {
      const r3 = createRecordingRenderer3D(module.meta.view);
      const game = start({ circuit });
      r3.record(game);
      return [r3.look!.set, game.place];
    });
    expect(looks).toEqual([['paris', 'paris'], ['cartoon', 'cartoon'], ['today', 'today']]);
    // The night has the music of the game.
    expect(look.musicAt).not.toHaveProperty('paris');
    const played = [look.music, look.musicAt?.cartoon, look.musicAt?.today];
    expect(new Set(played).size).toBe(3);
    expect(WORLD_IDS).toEqual(expect.arrayContaining(played));
  });

  it('drives in the way that was chosen, and ends without a podium when its file has not come', () => {
    /** The left of the screen, pulled far: a slide for the expert alone. */
    const slides = (conduite: string) => {
      const game = start({ conduite, vitesse: 'fou', tours: '1' });
      const heard: string[] = [];
      const lesson = module.create(createTestContext({ meta: module.meta, prepared: 'virage', options: { conduite }, did: (action) => heard.push(action) }));
      game.dispose();
      lesson.input({ type: 'pointer', phase: 'down', x: 150, y: 300, finger: 0 });
      lesson.input({ type: 'pointer', phase: 'move', x: 60, y: 300, finger: 0 });
      advance(lesson, 0.8);
      return heard.includes('slide');
    };
    expect(['pouce', 'boutons', 'expert'].map(slides)).toEqual([false, false, true]);
    const { podium } = LATER;
    LATER.podium = undefined;
    const game = start({ vitesse: 'fou', tours: '1' });
    for (let i = 0; i < 600 && !game.outcome.value; i++) advance(game, 0.5);
    LATER.podium = podium;
    expect(game.outcome.value?.message).toMatch(/^Tu finis /);
  }, 60_000);

  it('teaches with the thumb, step by step', () => {
    // One swipe or one tap completes each step.
    expect(checkTutorial(module)).toEqual([]);
    for (const { text, keys } of module.meta.tutorial!) for (const words of [text, keys!]) expect(words.length).toBeLessThanOrEqual(HELP_LIMIT);
    const told: string[] = [];
    const lesson = (prepared: string) => module.create(createTestContext({ meta: module.meta, prepared, did: (action) => told.push(action) }));
    const curve = lesson('virage');
    advance(curve, 3.1);
    curve.input({ type: 'pointer', phase: 'down', x: 150, y: 300, finger: 0 });
    curve.input({ type: 'pointer', phase: 'move', x: 80, y: 300, finger: 0 });
    advance(curve, 0.05);
    curve.input({ type: 'pointer', phase: 'down', x: 284, y: 434, finger: 1 });
    advance(curve, 0.7);
    curve.input({ type: 'pointer', phase: 'up', x: 284, y: 434, finger: 1 });
    advance(curve, 0.2);
    expect(told).toEqual(expect.arrayContaining(['steer', 'slide', 'release']));
    const cube = lesson('cube');
    advance(cube, 0.2);
    cube.input({ type: 'action', action: 'secondary', phase: 'down' });
    advance(cube, 0.1);
    expect(told).toContain('gadget');
  });

  it('helps in short sentences, in two languages', () => {
    for (const texts of [fr, en]) for (const words of Object.values(texts.hints)) for (const text of words) expect(text.length).toBeLessThanOrEqual(HELP_LIMIT);
    expect(frenchFaults(fr)).toEqual([]);
    expect(fr.credit).toBe(PARIS.credit);
    expect(fr.state(3, 3).length).toBeLessThanOrEqual(38);
    expect(Object.keys(en)).toEqual(Object.keys(fr));
  });
});
