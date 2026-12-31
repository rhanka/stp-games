import { describe, expect, it } from 'vitest';
import type { GameShape, InputEvent, SoundEffect } from '../../core/contract';
import { withParts } from '../../core/parts';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, frenchFaults } from '../../core/testing';
import { contrast } from '../../gl/color';
import { createRecordingRenderer3D, RecordingRenderer3D } from '../../gl3d/testing';
import { placeHero, readLevel, TILE, tileAt } from '../../platform';
import { explore, replay, type Run } from '../../platform/robot';
import { wordsOf } from '../../shell/build/languages';
import module, { pilotModule } from './index';
import { piecesOf, readAdventureRound, readRound, writeBest, writeRound } from './kept';
import './later';
import { LEVELS } from './levels';
import { look } from './look';
import { MANIFEST, PILOT_ID, PILOT_SLOT } from './manifest';
import { music } from './music';
import atelierPart from './parts/atelier';
import { isSlotGold, isSlotPunched, readRecords, writeRecordsR2 } from './records';
import { HINT_INSET, RECEIPT_TOUCH_GUARD, REF_CAMERA_W, revealBounds } from './rules';
import { boxKey, nearby, readWay, searchAll } from './testWays';
import { INK } from './theme';
import { receiptLayout } from './ticket';
import { createToy, feelOf, type Pace, stepToy, windersOf } from './toy';
import { createBillet } from './worlds/atelier/courses';
import { en as atelierEn, fr as atelierFr } from './worlds/atelier/texts';
import pilotWays from './worlds/atelier/ways.json';

const PACES: readonly Pace[] = ['calme', 'normal', 'vif'];
const withAtelier = (base = pilotModule) => withParts(base, (value) => (value === 'atelier' ? atelierPart : undefined));

function follow(game: ReturnType<typeof pilotModule.create>, run: Run): void {
  const held = { right: false, left: false, up: false, down: false };
  const press = (action: keyof typeof held, phase: 'down' | 'up') => game.input({ type: 'action', action, phase });
  for (const [input, count] of run) {
    for (const [action, down] of [['right', input.x > 0], ['left', input.x < 0], ['up', !!input.jump], ['down', !!input.down]] as const) {
      if (held[action] !== down) {
        held[action] = down;
        press(action, down ? 'down' : 'up');
      }
    }
    for (let i = 0; i < count; i++) game.update(1 / 60);
  }
  for (const [action, down] of Object.entries(held) as [keyof typeof held, boolean][]) {
    if (down) press(action, 'up');
  }
}

describe('shipped W1 regression fixtures', () => {
  const SHIPPED = [
    { data: LEVELS[0], id: 'etabli', width: 237, height: 16, marks: 40, lamps: 8, gears: 30, movers: 9, winders: 0 },
    { data: LEVELS[1], id: 'horloge', width: 170, height: 18, marks: 31, lamps: 5, gears: 24, movers: 22, winders: 0 },
    { data: LEVELS[2], id: 'train', width: 602, height: 28, marks: 105, lamps: 22, gears: 80, movers: 36, winders: 0 },
    { data: music, id: 'boite', width: 629, height: 30, marks: 125, lamps: 22, gears: 102, movers: 94, winders: 3 },
  ] as const;

  it('freezes layouts, ids, mark counts, lamps, gears and machine counts for all four shipped courses', () => {
    let totalGears = 0;
    let totalLamps = 0;
    for (const expected of SHIPPED) {
      const level = readLevel(expected.data);
      const lamps = level.marks.filter((m) => m.name === 'lamp').length;
      const gears = piecesOf(level);
      expect(level.id).toBe(expected.id);
      expect([level.width, level.height]).toEqual([expected.width, expected.height]);
      expect(level.marks.length).toBe(expected.marks);
      expect(lamps).toBe(expected.lamps);
      expect(gears).toBe(expected.gears);
      expect((expected.data.movers ?? []).length).toBe(expected.movers);
      expect(windersOf(expected.data).length).toBe(expected.winders);
      // Ordered marks by x then y (excluding start).
      for (let i = 1; i < level.marks.length; i++) {
        const [a, b] = [level.marks[i - 1], level.marks[i]];
        expect(a.x < b.x || (a.x === b.x && a.y <= b.y)).toBe(true);
      }
      totalGears += gears;
      totalLamps += lamps;
    }
    expect(totalGears).toBe(236);
    expect(totalLamps).toBe(57);
  });
});

describe('course 1.1 billet geometry and 3-pace winning traces', () => {
  const billetData = createBillet();
  const billet = readLevel(billetData);

  it('matches the exact pilot geometry, lamps, keys, gears and socket/lift placement', () => {
    expect(billet.id).toBe(PILOT_ID);
    expect([billet.width, billet.height]).toEqual([96, 16]);
    expect(piecesOf(billet)).toBe(16);
    expect(billet.start).toMatchObject({ x: 2.5, y: 2 });
    const lamps = billet.marks.filter((m) => m.name === 'lamp');
    const keys = billet.marks.filter((m) => m.name === 'key');
    const exit = billet.marks.find((m) => m.name === 'exit')!;
    expect(lamps.map((m) => [m.x, m.y])).toEqual([[24.5, 2], [48.5, 2], [72.5, 2]]);
    expect(keys.map((m) => [m.x, m.y])).toEqual([[19.5, 2], [50.5, 2]]);
    expect([exit.x, exit.y]).toEqual([93.5, 2]);
    // Flush spring at (29, 1) and cleared fold at x=80..82 y=1.
    expect(tileAt(billet, 29, 1) & TILE.spring).not.toBe(0);
    for (const x of [80, 81, 82]) expect(tileAt(billet, x, 1) & TILE.solid).toBe(0);
    expect(windersOf(billetData)).toEqual([{ x: 54.5, y: 2, w: 3, runs: 1 }]);
    expect(billetData.movers).toEqual([{ x: 58, y: 1.6, w: 4, h: 0.4, every: 6, path: [[0, 4]], runs: 1 }]);
    // Distance between lamps <= 32 tiles.
    const stops = [billet.start.x, ...lamps.map((m) => m.x), exit.x];
    for (let i = 1; i < stops.length; i++) expect(stops[i] - stops[i - 1]).toBeLessThanOrEqual(32);
  });

  it.each(PACES)('wins via straight gold route at %s with real drain, zero falls and <600 ticks between lamps', (pace) => {
    const feel = feelOf(pace);
    const lit: number[] = [];
    const springs: number[] = [];
    const end = replay(billet, readWay(pilotWays.billet.straight[pace]), {
      from: createToy(billet, pace, 1),
      step: (s, input) => {
        stepToy(billet, s, input, pace, feel);
        springs.push(s.own[0]);
        if (s.events.some(({ type, name }) => type === 'won' || (type === 'mark' && name === 'lamp'))) lit.push(s.steps);
      },
    });
    const gears = billet.marks.filter((m, i) => m.name === 'piece' && end.taken[i]).length;
    expect(end.won).toBe(true);
    expect(end.falls).toBe(0);
    expect(gears).toBeGreaterThanOrEqual(8); // single-run gold proof
    expect(Math.min(...springs)).toBeLessThan(0.95);
    expect(springs.at(-1)!).toBeGreaterThan(Math.min(...springs));
    const between = lit.map((step, i) => step - (lit[i - 1] ?? 0));
    if (pace === 'normal') {
      expect(end.steps).toBe(585);
      expect(gears).toBe(10);
      expect(Math.max(...between)).toBeLessThan(600);
    }
  });

  it.each(PACES)('wins via power-and-ride lift route at %s, powering the socket and collecting both upper shelf gears', (pace) => {
    const feel = feelOf(pace);
    let rodeHigh = false;
    const end = replay(billet, readWay(pilotWays.billet.lift[pace]), {
      from: createToy(billet, pace, 1),
      step: (s, input) => {
        stepToy(billet, s, input, pace, feel);
        if (s.hero.rider >= 0 && s.hero.y >= 5) rodeHigh = true;
      },
    });
    const gears = billet.marks.filter((m, i) => m.name === 'piece' && end.taken[i]).length;
    const highGears = billet.marks.filter((m, i) => m.name === 'piece' && m.y === 6 && m.x > 60 && end.taken[i]).length;
    expect(end.won).toBe(true);
    expect(end.falls).toBe(0);
    expect(rodeHigh).toBe(true);
    expect(highGears).toBe(2);
    expect(gears).toBeGreaterThanOrEqual(11);
    if (pace === 'normal') {
      expect(end.steps).toBe(730);
      expect(gears).toBe(11);
    }
  });

  it('reaches all 16 gears with a wound toy, solves with an empty spring, and has no cut search or locked spots', () => {
    const wound = searchAll(billet, 1);
    expect(wound.report).toMatchObject({ won: true, cut: false, locked: [] });
    expect(wound.wins).toBe(true);
    expect(billet.marks.filter((_, i) => !wound.report.reached[i])).toEqual([]);

    const empty = searchAll(billet, 0);
    expect(empty.report).toMatchObject({ won: true, cut: false, locked: [] });
    expect(empty.wins).toBe(true);
  }, 30_000);

  it.each(PACES)('reaches the next lamp or exit from start and every lamp with empty and full initial charge at %s', (pace) => {
    const feel = feelOf(pace);
    const lamps = [-1, ...billet.marks.flatMap(({ name }, i) => (name === 'lamp' ? [i] : []))];
    const exit = billet.marks.findIndex(({ name }) => name === 'exit');
    for (let idx = 0; idx < lamps.length; idx++) {
      const lamp = lamps[idx];
      const next = lamps[idx + 1] ?? exit;
      for (const initialWound of [0, 1]) {
        const from = createToy(billet, pace, 1, initialWound);
        const { x, y } = billet.marks[lamp] ?? billet.start;
        placeHero(from, x, y);
        from.lamp = lamp;
        if (lamp >= 0) from.taken[lamp] = true;
        const found = explore(billet, {
          feel, from,
          step: nearby(billet, (where, st, input) => {
            stepToy(where, st, input, pace, feel);
            st.won ||= st.taken[next];
          }),
          key: boxKey(billet),
          first: true,
        });
        expect(found.won, `pace=${pace} lamp=${lamp} wound=${initialWound}`).toBe(true);
      }
    }
  }, 30_000);
});

describe('resume-at-every-lamp across course 1.1 and all shipped W1 courses', () => {
  it('resumes course 1.1 at start and every lamp, stands stable, and finishes through the receipt', () => {
    const billet = readLevel(createBillet());
    const pilot = withAtelier(pilotModule);
    const lamps = [-1, ...billet.marks.flatMap(({ name }, i) => (name === 'lamp' ? [i] : []))];
    expect(lamps).toHaveLength(4);

    // First play a full run to capture genuine saved strings at start and each lamp.
    const captured = new Map<number, string>();
    const live = pilot.create(createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, allure: 'normal', vue: '2d' } }));
    captured.set(-1, live.saves!.value);
    const trace = readWay(pilotWays.billet.straight.normal);
    const held = { right: false, left: false, up: false, down: false };
    for (const [input, count] of trace) {
      for (const [action, down] of [['right', input.x > 0], ['left', input.x < 0], ['up', !!input.jump], ['down', !!input.down]] as const) {
        if (held[action] !== down) { held[action] = down; live.input({ type: 'action', action, phase: down ? 'down' : 'up' }); }
      }
      for (let i = 0; i < count; i++) {
        live.update(1 / 60);
        const parsed = readAdventureRound(live.saves!.value, billet, 1, 1, MANIFEST[0].publishedMask);
        if (parsed && parsed.phase === 'p' && !captured.has(parsed.lamp)) captured.set(parsed.lamp, live.saves!.value);
      }
    }
    expect([...captured.keys()].sort((a, b) => a - b)).toEqual(lamps);

    // Resume at every single captured lamp, verify stability on solid floor, then finish to receipt + won.
    for (const lamp of lamps) {
      const savedPos = captured.get(lamp)!;
      const parsed = readAdventureRound(savedPos, billet, 1, 1, MANIFEST[0].publishedMask)!;
      expect(parsed.lamp).toBe(lamp);
      const { x, y } = billet.marks[lamp] ?? billet.start;
      expect(tileAt(billet, Math.floor(x), Math.round(y) - 1) & TILE.solid).not.toBe(0);

      const resumed = pilot.create(createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, allure: 'vif', vue: '2d' }, prepared: savedPos }));
      expect(resumed.saves!.value).toBe(savedPos);
      expect(resumed.written!.value).toBe(true);
      // Stand still for 60 ticks: no falls, exact save unchanged.
      advance(resumed, 1);
      expect(resumed.saves!.value).toBe(savedPos);
      expect(resumed.outcome.value).toBeNull();

      // Reopen freshly at this lamp and finish to exit Z + receipt + Finish.
      const finishRun = pilot.create(createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, allure: 'vif', vue: '2d' }, prepared: savedPos }));
      const feel = feelOf(parsed.pace);
      const from = createToy(billet, parsed.pace, 1, parsed.wound);
      placeHero(from, x, y);
      Object.assign(from, { lamp: parsed.lamp, steps: parsed.steps, taken: [...parsed.taken] });
      const { run, won } = explore(billet, {
        feel, from,
        step: nearby(billet, (where, st, input) => stepToy(where, st, input, parsed.pace, feel)),
        key: boxKey(billet),
        first: true,
      });
      expect(won, `resume lamp ${lamp}`).toBe(true);
      follow(finishRun, run);
      // In receipt phase: physics frozen, R2 committed, phase='e' saved.
      expect(finishRun.outcome.value).toBeNull();
      expect(readAdventureRound(finishRun.saves!.value, billet, 1, 1, MANIFEST[0].publishedMask)?.phase).toBe('e');
      expect(isSlotPunched(readRecords(finishRun.progress!.value), PILOT_SLOT)).toBe(true);
      // Press primary after inputs lifted to finish cleanly.
      finishRun.input({ type: 'action', action: 'primary', phase: 'down' });
      finishRun.input({ type: 'action', action: 'primary', phase: 'up' });
      expect(finishRun.outcome.value?.result).toBe('won');
      expect(finishRun.outcome.value?.score).toBe(1);
    }
  }, 30_000);

  it('resumes every lamp across all 4 shipped W1 courses (57 lamps) on a free floor without falling', () => {
    const shipped = [...LEVELS, music];
    let checked = 0;
    for (const data of shipped) {
      const level = readLevel(data);
      const lamps = level.marks.flatMap(({ name }, i) => (name === 'lamp' ? [i] : []));
      for (const lamp of lamps) {
        const { x, y } = level.marks[lamp];
        for (const up of [0, 1]) expect(tileAt(level, Math.floor(x), Math.round(y) + up) & TILE.solid, `${data.id}:${lamp}`).toBe(0);
        const taken = level.marks.map((_, i) => i === lamp);
        const text = writeRound(data.id, { pace: 'normal', lamp, wound: 0.75, steps: 600, before: 0, got: 0, taken });
        expect(readRound(text, [data], readLevel)?.lamp).toBe(lamp);
        const game = module.create(createTestContext({ meta: module.meta, options: { niveau: data.id, allure: 'normal', vue: '2d' }, prepared: text }));
        expect(game.saves!.value).toBe(text);
        expect(game.written!.value).toBe(true);
        advance(game, 1);
        expect(game.saves!.value).toBe(text);
        checked++;
      }
    }
    expect(checked).toBe(57);
  });
});

describe('preview-off default parity and Lot 1 preview pilot lifecycle', () => {
  it('keeps default export strictly backward-compatible (preview off) and effects-only in look.ts', () => {
    expect(look.effects).toBe(true);
    expect(look.music).toBeUndefined();
    const niveau = module.meta.options!.find((o) => o.id === 'niveau')!;
    expect(niveau.default).toBe('tout');
    expect(niveau.choices.map((c) => c.value)).toEqual(['tout', 'etabli', 'horloge', 'train', 'boite']);
    expect(module.meta.options!.some((o) => o.id === 'monde')).toBe(false);
    expect(module.meta.parts).toEqual({ option: 'monde', first: 'atelier' });
    expect(module.meta.tutorial).toHaveLength(3);
    // Classic v1 kept() formatting unchanged.
    expect(module.kept!(writeBest({ 'etabli/normal': [1500, 12], 'etabli/vif': [1200, 9] }))).toBe('Tes records : L’établi en 20 s et 12 engrenages.');
  });

  it('narrows ctx.part strictly on pilot rounds and never falls back on missing or mismatched revision', () => {
    const missing = () => pilotModule.create(createTestContext({ meta: pilotModule.meta, options: { niveau: PILOT_ID, vue: '2d' } }));
    expect(missing).toThrow(/atelier/);
    const wrongWorld = withParts(pilotModule, () => ({ ...atelierPart, id: 'sechoir' }));
    expect(() => wrongWorld.create(createTestContext({ meta: pilotModule.meta, options: { niveau: PILOT_ID, vue: '2d' } }))).toThrow(/atelier/);
    const wrongRev = withParts(pilotModule, () => ({ ...atelierPart, revision: 2 }));
    expect(() => wrongRev.create(createTestContext({ meta: pilotModule.meta, options: { niveau: PILOT_ID, vue: '2d' } }))).toThrow(/revision 1/);
  });

  it('commits R2 progress atomically at Z, enforces receipt touch/key arming guards, persists punch on re-entry, and prevents double clears', () => {
    const pilot = withAtelier(pilotModule);
    const game = pilot.create(createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, allure: 'normal', vue: '2d' } }));
    expect(game.score.value).toBeNull();
    expect(game.stars).toBeUndefined();
    expect(game.status.value).toBe(atelierFr.beats[0]);

    // Hold right across the exit line so an input is still held when entering the receipt!
    const trace = readWay(pilotWays.billet.straight.normal);
    const held = { right: false, left: false, up: false, down: false };
    for (const [input, count] of trace) {
      for (const [action, down] of [['right', input.x > 0], ['left', input.x < 0], ['up', !!input.jump], ['down', !!input.down]] as const) {
        if (held[action] !== down) { held[action] = down; game.input({ type: 'action', action, phase: down ? 'down' : 'up' }); }
      }
      for (let i = 0; i < count; i++) game.update(1 / 60);
    }
    // At exit Z: committed before animation, receipt open, physics frozen.
    const committedProgress = game.progress!.value;
    const receiptSave = game.saves!.value;
    expect(committedProgress.startsWith('R2.')).toBe(true);
    expect(committedProgress.length).toBe(1031);
    expect(isSlotPunched(readRecords(committedProgress), PILOT_SLOT)).toBe(true);
    expect(isSlotGold(readRecords(committedProgress), PILOT_SLOT)).toBe(true);
    expect(game.outcome.value).toBeNull();
    expect(pilot.kept!(committedProgress)).toBe('1 parcours.');

    // Held key across exit prevents premature primary dismissal.
    game.input({ type: 'action', action: 'primary', phase: 'down' });
    game.input({ type: 'action', action: 'primary', phase: 'up' });
    expect(game.outcome.value).toBeNull();

    // Release right key; touch is still guarded for 12 ticks!
    if (held.right) game.input({ type: 'action', action: 'right', phase: 'up' });
    const r = createRecordingRenderer(pilot.meta.view);
    game.render(r);
    const btn = receiptLayout(pilot.meta.view, { wide: false, over: { left: 0, right: 0 } }, 1).button;
    const bx = btn.x + btn.width / 2;
    const by = btn.y + btn.height / 2;

    // Early tap before 12 ticks must not dismiss.
    game.update(1 / 60);
    game.input({ type: 'pointer', phase: 'down', x: bx, y: by });
    game.input({ type: 'pointer', phase: 'up', x: bx, y: by });
    expect(game.outcome.value).toBeNull();

    // Advance past touch guard (12 ticks), test slide-out cancel and second-pointer cancel.
    for (let i = 0; i < RECEIPT_TOUCH_GUARD; i++) game.update(1 / 60);
    game.input({ type: 'pointer', phase: 'down', x: bx, y: by, finger: 0 });
    game.input({ type: 'pointer', phase: 'move', x: 1, y: 1, finger: 0 });
    game.input({ type: 'pointer', phase: 'up', x: 1, y: 1, finger: 0 });
    expect(game.outcome.value).toBeNull();

    // Second simultaneous pointer cancels press.
    game.input({ type: 'pointer', phase: 'down', x: bx, y: by, finger: 0 });
    game.input({ type: 'pointer', phase: 'down', x: 10, y: 10, finger: 1 });
    game.input({ type: 'pointer', phase: 'up', x: bx, y: by, finger: 0 });
    game.input({ type: 'pointer', phase: 'up', x: 10, y: 10, finger: 1 });
    expect(game.outcome.value).toBeNull();

    // Clean tap inside Finish button completes the round.
    game.input({ type: 'pointer', phase: 'down', x: bx, y: by, finger: 0 });
    game.input({ type: 'pointer', phase: 'up', x: bx, y: by, finger: 0 });
    expect(game.outcome.value?.result).toBe('won');
    expect(game.outcome.value?.score).toBe(1);
    expect(game.score.value).toBeNull();

    // Re-entering with saved progress shows the persistent punch badge & punched intro ticket.
    const revisit = pilot.create({ ...createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, vue: '2d' } }), progress: committedProgress });
    const rRevisit = createRecordingRenderer(pilot.meta.view);
    revisit.render(rRevisit);
    expect(rRevisit.texts()).toContain('1.1');

    // Resuming directly at phase='e' opens the stable receipt without modifying progress or adding a second clear.
    const resumedReceipt = pilot.create({ ...createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, vue: '2d' }, prepared: receiptSave }), progress: committedProgress });
    expect(resumedReceipt.progress!.value).toBe(committedProgress);
    expect(resumedReceipt.outcome.value).toBeNull();
    resumedReceipt.input({ type: 'action', action: 'primary', phase: 'down' });
    resumedReceipt.input({ type: 'action', action: 'primary', phase: 'up' });
    expect(resumedReceipt.outcome.value?.result).toBe('won');
    expect(resumedReceipt.outcome.value?.score).toBe(1);
    expect(resumedReceipt.progress!.value).toBe(committedProgress);
  });

  it('produces identical physics, progress and outcome across 2D, 3D, wide, silent and reduced-motion runs', () => {
    const pilot = withAtelier(pilotModule);
    const trace = readWay(pilotWays.billet.lift.normal);
    const runVariant = (vue: '2d' | '3d', wide: boolean, reducedMotion: boolean) => {
      const game = pilot.create(createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, allure: 'normal', vue } }));
      if (wide) game.fit?.({ width: 960, height: 540, wide: true, over: { left: 0, right: 0 } });
      follow(game, trace);
      const r = createRecordingRenderer({ width: wide ? 960 : 360, height: 540, reducedMotion });
      game.render(r);
      if (game.render3d) createRecordingRenderer3D({ width: wide ? 960 : 360, height: 540, reducedMotion }).record(game);
      game.input({ type: 'action', action: 'primary', phase: 'down' });
      game.input({ type: 'action', action: 'primary', phase: 'up' });
      return { progress: game.progress!.value, outcome: game.outcome.value };
    };
    const baseline = runVariant('2d', false, false);
    expect(runVariant('3d', false, false)).toEqual(baseline);
    expect(runVariant('2d', true, false)).toEqual(baseline);
    expect(runVariant('3d', true, true)).toEqual(baseline);
  });
});

describe('practice strip tutorial, camera parity, 3D budget and bilingual extraction', () => {
  it('passes checkTutorial on both default (3-step) and preview (4-step with give) modules, works on boite, and emits no saves or audio', () => {
    expect(checkTutorial(withAtelier(module))).toEqual([]);
    expect(checkTutorial(withAtelier(pilotModule))).toEqual([]);

    // Works even when selected course is boite (which has no K), with zero saves, progress or audio.
    const sounds: SoundEffect[] = [];
    const did: string[] = [];
    const lessonGame = withAtelier(pilotModule).create({
      ...createTestContext({
        meta: pilotModule.meta,
        options: { niveau: 'boite', vue: '3d' },
        prepared: 'don',
        did: (action) => did.push(action),
        sound: (effect) => sounds.push(effect),
      }),
      progress: writeRecordsR2(readRecords('')),
    });
    // Flick right onto the floor socket and stand on it for 24+ ticks.
    const events: InputEvent[] = [
      { type: 'pointer', phase: 'down', x: 95, y: 425 },
      { type: 'pointer', phase: 'move', x: 140, y: 425 },
      { type: 'pointer', phase: 'move', x: 185, y: 425 },
      { type: 'pointer', phase: 'up', x: 185, y: 425 },
    ];
    for (const e of events) lessonGame.input(e);
    advance(lessonGame, 2.5);
    expect(did).toContain('give');
    expect(lessonGame.saves!.value).toBe('');
    expect(sounds).toEqual([]);
  });

  it('conceals upcoming gears and hazards outside the 10 2/3-tile reference camera window in wide 2D and 3D', () => {
    const pilot = withAtelier(pilotModule);
    const wideShape: GameShape = { width: 960, height: 540, wide: true, over: { left: 48, right: 48 } };
    const [flatGame, solidGame] = (['2d', '3d'] as const).map((vue) => {
      const g = pilot.create(createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, vue } }));
      g.fit?.(wideShape);
      g.update(1 / 60);
      return g;
    });
    // At start x=2.5, camera sits at REF_CAMERA_W/2 (~5.333), so reveal right edge is REF_CAMERA_W (~10.667).
    const [, rightEdge] = revealBounds(REF_CAMERA_W / 2, 96);
    expect(rightEdge).toBeCloseTo(REF_CAMERA_W, 5);
    // In 3D, no mark/gear halo beyond rightEdge - HINT_INSET should be emitted.
    const r3 = createRecordingRenderer3D({ width: wideShape.width, height: wideShape.height });
    r3.record(solidGame);
    const gearHalos = r3.shapes('halo').filter((s) => s.position[0] > rightEdge - HINT_INSET + 0.5);
    expect(gearHalos).toEqual([]);
    // In 2D, proscenium wings are drawn on wide screens.
    const r2 = createRecordingRenderer(wideShape);
    flatGame.render(r2);
    expect(r2.calls.some((c) => c.method === 'rect' && c.args[4] === INK.farther)).toBe(true);
  });

  it('renders course 1.1 within the 3D frame budget at start and every lamp across qualities and orientations', () => {
    const pilot = withAtelier(pilotModule);
    const billet = readLevel(createBillet());
    const lamps = [-1, ...billet.marks.flatMap(({ name }, i) => (name === 'lamp' ? [i] : []))];
    for (const lamp of lamps) {
      const taken = billet.marks.map((_, i) => i === lamp);
      const prepared = `2 1 1 1 s 1 1 normal p ${lamp} 80 120 0 0 ${taken.map(Number).join('')} 0`;
      for (const quality of ['high', 'medium', 'low', 'plain'] as const) {
        for (const wide of [false, true]) {
          const view = wide ? { width: 960, height: 540 } : pilot.meta.view;
          const game = pilot.create(createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, vue: '3d' }, prepared }));
          if (wide) game.fit?.({ ...view, wide: true, over: { left: 0, right: 0 } });
          game.update(1 / 60);
          const r3 = new RecordingRenderer3D({ ...view, level: quality });
          r3.record(game);
          const { drawCalls, triangles, still } = r3.stats();
          expect(drawCalls, `lamp=${lamp} ${quality} wide=${wide}`).toBeLessThanOrEqual(quality === 'low' || quality === 'plain' ? 32 : 40);
          expect(triangles - still, `lamp=${lamp} ${quality} wide=${wide}`).toBeLessThanOrEqual(60_000);
          expect(triangles, `lamp=${lamp} ${quality} wide=${wide}`).toBeLessThanOrEqual(quality === 'low' || quality === 'plain' ? 45_000 : 80_000);
        }
      }
    }
  });

  it('keeps receipt targets >= 44 CSS px inside all required screen sizes and meets contrast ratios', () => {
    const screens = [[320, 568], [360, 540], [568, 320], [1024, 768], [1280, 720], [1280, 800]] as const;
    for (const [w, h] of screens) {
      const wide = w > h;
      const layout = receiptLayout({ width: w, height: h }, { wide, over: { left: wide ? 44 : 0, right: wide ? 44 : 0 } }, 1);
      expect(layout.button.height, `${w}x${h}`).toBeGreaterThanOrEqual(44);
      expect(layout.button.width, `${w}x${h}`).toBeGreaterThanOrEqual(44);
      expect(layout.card.x, `${w}x${h}`).toBeGreaterThanOrEqual(0);
      expect(layout.card.y, `${w}x${h}`).toBeGreaterThanOrEqual(0);
      expect(layout.card.x + layout.card.width, `${w}x${h}`).toBeLessThanOrEqual(w + 0.01);
      expect(layout.card.y + layout.card.height, `${w}x${h}`).toBeLessThanOrEqual(h + 0.01);
    }
    // Receipt ink contrast >= 4.5:1 and meaningful edges >= 3:1.
    expect(contrast(INK.eye, INK.face)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(INK.body, INK.face)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(INK.eye, INK.brass)).toBeGreaterThanOrEqual(3);
  });

  it('extracts base and atelier part texts cleanly via languages.ts:wordsOf and satisfies French rules', async () => {
    const found = await wordsOf(new URL('../../', import.meta.url).pathname);
    expect(found.get('grand-ressort')).toEqual(['games/grand-ressort/texts.ts']);
    expect(found.get('grand-ressort/atelier')).toEqual(['games/grand-ressort/worlds/atelier/texts.ts']);
    expect(frenchFaults(atelierFr)).toEqual([]);
    expect(Object.keys(atelierEn.courses)).toEqual(Object.keys(atelierFr.courses));
    expect(atelierEn.beats).toHaveLength(3);
    expect(atelierFr.beats).toHaveLength(3);
  });
});
