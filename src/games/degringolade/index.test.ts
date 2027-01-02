import { describe, expect, it, vi } from 'vitest';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, frenchFaults, HELP_LIMIT } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { partOf, withParts } from '../../core/parts';
import { resolveOptions } from '../../core/options';
import { recordSolid } from '../../shell/build/solids';
import { otherSettings } from '../../shell/gameSelection';
import { planStart } from '../../shell/startPlan';
import game from './index';
import * as preview from './preview';
import { localReview } from './review/local';
import './later';
import { LATER } from './ways';
import { PARIS } from '../../cities/places/paris';
import paris from './parts/paris';
import paris1900 from './parts/paris1900';
import cartoon from './parts/cartoon';
import col from './parts/col';
import jungle from './parts/jungle';
import plage from './parts/plage';
import { en, fr } from './texts';
import * as rules from './rules';
import { note, type RaceEvent } from './state';

const module = withParts(game, (value) => ({ paris, paris1900, cartoon, col, jungle, plage })[value]);
const start = (options = {}) => module.create(createTestContext({ seed: 2, meta: module.meta, options: { vitesse: 'normal', pilote: 'nox', bolide: 'lame', ...options } }));

describe('degringolade', () => {
  it.each([
    ['lap', fr.last], ['hit', fr.struck.other], ['splash', fr.splash], ['parry', fr.saved],
  ] as const)('shows the %s banner while a hazard is visible and announced', (type, banner) => {
    let event: RaceEvent['type'] | null = type;
    let hazard = true;
    const step = vi.spyOn(rules, 'step').mockImplementation((race) => {
      const seat = 5;
      const player = race.karts[seat];
      race.time = 5;
      player.vs = 30;
      race.foams = hazard ? [{ s: player.s + 20, d: player.d, age: 2, by: 0 }] : [];
      race.events.length = 0;
      if (event) note(race, event, seat, undefined, race.laps);
      event = null;
    });
    try {
      const game = start({ conduite: 'pouce', tours: '3' });
      const draw = () => {
        const r = createRecordingRenderer();
        game.render(r);
        return r;
      };
      const [name, counter] = fr.warnings.mousse;
      advance(game, 1 / 60);
      const r = draw();
      expect(r.texts()).toEqual(expect.arrayContaining([banner, name, counter]));
      const yOf = (text: string) => Number(r.calls.findLast(({ method, args }) => method === 'text' && args[0] === text)?.args[2]);
      expect(yOf(name) - yOf(banner)).toBeGreaterThanOrEqual(30);
      expect(game.status.value).toBe(`${name} ${counter}`);
      expect(game.written?.value).toBe(true);

      advance(game, 2);
      expect(draw().texts()).not.toContain(banner);
      expect(game.status.value).toBe(`${name} ${counter}`);
      hazard = false;
      advance(game, 1 / 60);
      expect(draw().texts()).not.toContain(name);
      expect(game.status.value).toBe(fr.state(1, 3));
      expect(game.written?.value).toBe(false);
    } finally {
      step.mockRestore();
    }
  });

  it('plays a whole race with a thumb that does nothing clever', () => {
    const game = start({ vitesse: 'nuit' });
    expect(game.status.value).toBe(fr.ready);
    let turn = 0;
    for (let i = 0; i < 800 && !game.outcome.value; i++) {
      game.input({ type: 'action', action: (turn++ % 2 ? 'left' : 'right'), phase: 'down' });
      advance(game, 0.4);
      game.input({ type: 'action', action: (turn % 2 ? 'right' : 'left'), phase: 'up' });
      advance(game, 0.1);
      game.input({ type: 'action', action: (turn % 2 ? 'left' : 'right'), phase: 'up' });
    }
    expect(game.outcome.value?.message).toContain('Tu finis');
  }, 60_000);

  it.each(['paris', 'paris1900', 'cartoon', 'plage', 'jungle', 'col'])('draws within the budget all along a lap of %s, and nothing that is not a number', (circuit) => {
    const game = start({ circuit });
    const most = { drawCalls: 0, triangles: 0 };
    const r3 = createRecordingRenderer3D(module.meta.view);
    // Down to the second lap: with the help, a kart that nobody steers goes round by itself.
    let i = 0;
    for (; i < 90 && !game.status.value.includes('Tour 2'); i++) {
      advance(game, 1);
      const { drawCalls, triangles } = r3.record(game).stats();
      most.drawCalls = Math.max(most.drawCalls, drawCalls);
      most.triangles = Math.max(most.triangles, triangles);
      const r = createRecordingRenderer();
      game.render(r);
      expect(r.calls.some(({ method }) => method === 'clear')).toBe(false);
    }
    expect(game.status.value).toContain('Tour 2');
    expect(i).toBeGreaterThan(30);
    expect(most.drawCalls).toBeLessThanOrEqual(40);
    expect(most.triangles).toBeLessThanOrEqual(60_000);
  });

  it('offers the exact circuit list and keeps the Paris looks available after any race', () => {
    const values = Object.fromEntries(module.meta.options!.map(({ id, choices }) => [id, choices.map(({ value }) => value).join(' ')]));
    expect(values).toEqual({ mode: 'classic sprint', circuit: 'paris plage jungle col paris-etoile', aspect: 'paris cartoon paris1900', vitesse: 'nuit normal fou', tours: '1 3', pilote: 'nox vesper bison moka suie remi croc', bolide: 'lame frelon bulldog comete', conduite: 'pouce boutons expert', aide: 'oui non', boutons: 'droite gauche' });
    for (const key of ['circuits', 'looks', 'levels', 'laps', 'pilots', 'karts', 'sides', 'drives', 'helps'] as const) expect(Object.keys(en[key])).toEqual(Object.keys(fr[key]));
    for (const circuit of Object.keys(fr.circuits)) {
      const options = { circuit };
      const settings = otherSettings(module.meta, options, planStart(module.meta, options), module.selection!.options);
      const ids = settings.map(({ id }) => id);
      expect(ids).toContain('aspect');
      expect(ids).not.toContain('mode');
    }
    for (const aspect of ['cartoon', 'paris1900']) {
      const saved = resolveOptions(module.meta, { circuit: aspect });
      expect(saved).toMatchObject({ circuit: 'paris', aspect });
      expect(partOf(module, saved)).toBe(aspect);
      expect(partOf(module, { circuit: 'plage', aspect })).toBe('plage');
    }
  });

  it('opens Paris in daylight even without the lights', () => {
    const r3 = createRecordingRenderer3D({ level: 'plain' });
    const game = module.create(createTestContext({ meta: module.meta }));
    r3.record(game);
    const [red, green, blue] = r3.look!.background!;
    expect(red).toBeGreaterThan(0.7);
    expect(green).toBeGreaterThan(red);
    expect(blue).toBeGreaterThan(red);
  });

  it('uses the night sky only in the local capture preview', () => {
    vi.stubGlobal('location', new URL('https://example.test/?debug=kart-race-night#/jeu/course'));
    const local = vi.spyOn(preview, 'review', 'get');
    try {
      const day = createRecordingRenderer3D({ level: 'plain' });
      day.record(start());
      expect(day.look!.background![0]).toBeGreaterThan(0.7);
      local.mockReturnValue(localReview());
      const r3 = createRecordingRenderer3D({ level: 'plain' });
      r3.record(start());
      const [red, green, blue] = r3.look!.background!;
      expect(red).toBeLessThan(0.4);
      expect(blue).toBeGreaterThan(green);
      expect(green).toBeGreaterThan(red);
    } finally {
      local.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('draws distinct flat machines and shows Essorage on the solid catalogue cover', () => {
    const pictures = Object.keys(fr.karts).map((bolide) => {
      const r = createRecordingRenderer();
      const cover = module.create(createTestContext({ meta: module.meta, prepared: module.cover!.prepared, options: { bolide } }));
      cover.render(r);
      expect(cover.render3d).toBeUndefined();
      return JSON.stringify(r.calls);
    });
    expect(new Set(pictures).size).toBe(4);
    const solid = recordSolid(module, darkTestTheme);
    expect(solid.shapes.some(([kind, profile]) => kind === 'l' && Array.isArray(profile) && profile[0] === 0.33)).toBe(true);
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
    expect(written('plage')).not.toContain('IGN');
  });

  it('keeps the credit of the map in each lesson of every Paris, beside the buttons', () => {
    for (const circuit of ['paris', 'paris1900', 'cartoon']) for (const prepared of ['route', 'virage', 'cube']) for (const boutons of ['droite', 'gauche']) {
      const r = createRecordingRenderer();
      const game = module.create(createTestContext({ meta: module.meta, prepared, options: { circuit, boutons } }));
      advance(game, 6);
      game.render(r);
      const written = r.calls.filter(({ method }) => method === 'text').map(({ args }) => String(args[0])).join(' ');
      expect(written, `${circuit}, ${prepared}`).toContain('IGN, BD TOPO');
    }
  });

  it('keeps the forward record key for both looks and the reverse key for 1900', () => {
    expect(cartoon.circuit).toBe(paris.circuit);
    expect([paris.circuit.id, paris1900.circuit.id]).toEqual(['paris', 'paris1900']);
    const looks = ['paris', 'cartoon', 'paris1900'].map((aspect) => {
      const r3 = createRecordingRenderer3D(module.meta.view);
      const game = start({ circuit: 'paris', aspect });
      r3.record(game);
      return [r3.look!.set, game.place];
    });
    expect(looks).toEqual([['paris', 'paris'], ['cartoon', 'cartoon'], ['paris1900', 'paris1900']]);
  });

  it('drives in the way that was chosen, and keeps the time without a podium when its file has not come', () => {
    const quick = { vitesse: 'fou', tours: '1' };
    /** The left of the screen, pulled far, after the start: a slide for the expert alone. */
    const slides = (conduite: string) => {
      const heard: string[] = [];
      const game = module.create(createTestContext({ meta: module.meta, options: { ...quick, conduite }, did: (action) => heard.push(action) }));
      advance(game, 9);
      game.input({ type: 'pointer', phase: 'down', x: 150, y: 300, finger: 0 });
      game.input({ type: 'pointer', phase: 'move', x: 60, y: 300, finger: 0 });
      advance(game, 0.8);
      return heard.includes('slide');
    };
    expect(['pouce', 'boutons', 'expert'].map(slides)).toEqual([false, false, true]);
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) });
    const { podium } = LATER;
    LATER.podium = undefined;
    // With the help, without it, and at the speed that has none.
    for (const options of [{ tours: '1' }, { tours: '1', aide: 'non' }, quick]) {
      const game = start(options);
      for (let i = 0; i < 600 && !game.outcome.value; i++) advance(game, 0.5);
      expect(game.outcome.value?.message).toMatch(/^Tu finis /);
    }
    LATER.podium = podium;
    vi.unstubAllGlobals();
    expect(Object.keys(JSON.parse(store.get('stp-games.degringolade')!).best)).toEqual(['paris/normal/1+aide', 'paris/normal/1', 'paris/fou/1']);
  }, 60_000);

  it('opens again with the way to drive of the last race, not with that of a lesson, and writes nothing for who keeps what is offered', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) });
    const shown = () => ['conduite', 'aide'].map((id) => module.meta.options!.find((option) => option.id === id)!.default);
    expect(shown()).toEqual(['pouce', 'oui']);
    start({});
    expect(store.size).toBe(0);
    start({ conduite: 'boutons', aide: 'non' });
    expect(shown()).toEqual(['boutons', 'non']);
    module.create(createTestContext({ meta: module.meta, prepared: 'virage', options: { conduite: 'expert', aide: 'oui' } }));
    expect(shown()).toEqual(['boutons', 'non']);
    start({ conduite: 'pouce', aide: 'oui' });
    expect(shown()).toEqual(['pouce', 'oui']);
    vi.unstubAllGlobals();
  });

  it('shows the two arrows from the start, under the credit of the map', () => {
    const game = start({ conduite: 'boutons' });
    advance(game, 0.5);
    const r = createRecordingRenderer();
    game.render(r);
    expect(r.calls.filter(({ method }) => method === 'poly').length).toBeGreaterThanOrEqual(2);
    expect(r.texts().join(' ')).toContain('IGN');
  });

  it('waits at the start for the way to drive that was chosen, and never takes the wheel from under a finger', () => {
    const { drives } = LATER;
    const begins = (game: ReturnType<typeof start>) => game.status.value !== fr.ready;
    try {
      LATER.drives = undefined;
      const game = start({ conduite: 'expert' });
      advance(game, 7);
      expect(begins(game)).toBe(false);
      game.input({ type: 'pointer', phase: 'down', x: 100, y: 300, finger: 0 });
      LATER.drives = drives;
      advance(game, 7);
      expect(begins(game), 'under a finger').toBe(false);
      game.input({ type: 'pointer', phase: 'up', x: 100, y: 300, finger: 0 });
      advance(game, 7);
      expect(begins(game)).toBe(true);
      // Never there: the thumb drives, and the screen says it.
      LATER.drives = undefined;
      const lost = start({ conduite: 'boutons' });
      advance(lost, 8.5);
      const r = createRecordingRenderer();
      lost.render(r);
      expect(r.texts()).toContain(fr.drives.pouce);
      advance(lost, 7);
      expect(begins(lost)).toBe(true);
      // The thumb waits for nothing.
      const thumb = start();
      advance(thumb, 7);
      expect(begins(thumb)).toBe(true);
    } finally {
      LATER.drives = drives;
    }
  });

  it('stops the lesson until the gesture is made, and again until the thumb lets go', () => {
    const told: string[] = [];
    const lesson = (prepared: string, conduite = 'pouce') => module.create(createTestContext({ meta: module.meta, prepared, options: { conduite, vitesse: 'fou', aide: 'non' }, did: (action) => told.push(action) }));
    const button = (phase: 'down' | 'up') => ({ type: 'pointer', phase, x: 284, y: 434, finger: 1 }) as const;
    for (const [wait, hold] of [[0, 0.05], [3, 1], [30, 6]]) {
      told.length = 0;
      const curve = lesson('virage');
      advance(curve, wait);
      expect(told).toEqual([]);
      curve.input(button('down'));
      advance(curve, hold);
      curve.input(button('up'));
      advance(curve, 1);
      expect(told, `after ${wait} s, held ${hold} s`).toEqual(expect.arrayContaining(['slide', 'release']));
    }
    // It teaches the thumb whatever was chosen: the credit never meets the two arrows.
    const [thumb, two] = ['pouce', 'boutons'].map((conduite) => {
      const r = createRecordingRenderer();
      lesson('virage', conduite).render(r);
      return JSON.stringify(r.calls);
    });
    expect(two).toBe(thumb);
  });

  it('lets go of the fingers when the screen is turned', () => {
    const heard: string[] = [];
    const game = module.create(createTestContext({ meta: module.meta, options: { vitesse: 'fou' }, did: (action) => heard.push(action) }));
    game.fit!({ width: 336, height: 494, wide: false, over: { left: 0, right: 0 } });
    advance(game, 9);
    game.input({ type: 'pointer', phase: 'down', x: 150, y: 300, finger: 0 });
    game.input({ type: 'pointer', phase: 'move', x: 60, y: 300, finger: 0 });
    game.fit!({ width: 1015, height: 494, wide: true, over: { left: 0, right: 0 } });
    advance(game, 1);
    expect(heard).not.toContain('steer');
  });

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
