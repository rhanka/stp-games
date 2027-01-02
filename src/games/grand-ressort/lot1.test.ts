import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { GameShape, InputEvent, SoundEffect } from '../../core/contract';
import { withParts } from '../../core/parts';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, frenchFaults } from '../../core/testing';
import { contrast } from '../../gl/color';
import { createRecordingRenderer3D, RecordingRenderer3D } from '../../gl3d/testing';
import { placeHero, readLevel, TILE, tileAt } from '../../platform';
import { explore, replay, type Run } from '../../platform/robot';
import { LIMITS, OWN_LIMITS } from '../../pwa/packs';
import { inOneLanguage, withoutTexts, wordsOf } from '../../shell/build/languages';
import module from './index';
import { piecesOf, readBest, readRound, writeBest, writeRound } from './kept';
import './later';
import { LEVELS } from './levels';
import { look } from './look';
import { CLASSIC_SLOTS, MANIFEST, PILOT_ID, PILOT_SLOT } from './manifest';
import { music } from './music';
import { pilotModule } from './pilot';
import { readAdventureRound } from './position';
import { emptyRecords, entryIndex, isSlotGold, isSlotPunched, readRecords, recordSlotWin, writeRecordsR2 } from './records';
import {
  cancelReceiptTouch, createReceipt, HINT_INSET, inputReceipt, isReceiptKeysArmed,
  isReceiptTouchArmed, RECEIPT_TOUCH_GUARD, REF_CAMERA_W, revealBounds, stepReceipt,
} from './rules';
import { boxKey, nearby, readWay, searchAll } from './testWays';
import { en as classicEn, fr as classicFr } from './texts';
import { INK } from './theme';
import { receiptLayout } from './ticket';
import { createToy, feelOf, type Pace, stepToy, windersOf } from './toy';
import { createBillet } from './worlds/atelier/courses';
import atelierPart from './worlds/atelier/part';
import { en as atelierEn, fr as atelierFr } from './worlds/atelier/texts';
import pilotWays from './worlds/atelier/ways.json';
import { en as pilotEn, fr as pilotFr } from './worlds/pilotTexts';

const DIR = dirname(fileURLToPath(import.meta.url));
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

/** Walks static relative import/export edges inside src/games/grand-ressort/ from an entry file. */
function localReach(entry: string): string[] {
  const seen = new Set<string>();
  const visit = (rel: string) => {
    const file = rel.endsWith('.ts') ? rel : `${rel}.ts`;
    if (seen.has(file)) return;
    seen.add(file);
    const full = resolve(DIR, file);
    const code = readFileSync(full, 'utf8');
    const dir = dirname(full);
    for (const match of code.matchAll(/\b(?:import|export)\s+(?:type\s+)?[\s\S]*?\s+from\s+'(\.[^']+)'/g)) {
      const target = resolve(dir, match[1].endsWith('.ts') ? match[1] : `${match[1]}.ts`);
      if (target.startsWith(`${DIR}/`)) visit(target.slice(DIR.length + 1));
    }
  };
  visit(entry);
  return [...seen].sort();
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
    expect(tileAt(billet, 29, 1) & TILE.spring).not.toBe(0);
    for (const x of [80, 81, 82]) expect(tileAt(billet, x, 1) & TILE.solid).toBe(0);
    expect(windersOf(billetData)).toEqual([{ x: 54.5, y: 2, w: 3, runs: 1 }]);
    expect(billetData.movers).toEqual([{ x: 58, y: 1.6, w: 4, h: 0.4, every: 6, path: [[0, 4]], runs: 1 }]);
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
    expect(gears).toBeGreaterThanOrEqual(8);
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

    for (const lamp of lamps) {
      const savedPos = captured.get(lamp)!;
      const parsed = readAdventureRound(savedPos, billet, 1, 1, MANIFEST[0].publishedMask)!;
      expect(parsed.lamp).toBe(lamp);
      const { x, y } = billet.marks[lamp] ?? billet.start;
      expect(tileAt(billet, Math.floor(x), Math.round(y) - 1) & TILE.solid).not.toBe(0);

      const resumed = pilot.create(createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, allure: 'vif', vue: '2d' }, prepared: savedPos }));
      expect(resumed.saves!.value).toBe(savedPos);
      expect(resumed.written!.value).toBe(true);
      advance(resumed, 1);
      expect(resumed.saves!.value).toBe(savedPos);
      expect(resumed.outcome.value).toBeNull();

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
      expect(finishRun.outcome.value).toBeNull();
      expect(readAdventureRound(finishRun.saves!.value, billet, 1, 1, MANIFEST[0].publishedMask)?.phase).toBe('e');
      expect(isSlotPunched(readRecords(finishRun.progress!.value), PILOT_SLOT)).toBe(true);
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

describe('preview-off published parity, zero preview downloads, and R2/newer save safety', () => {
  it('matches origin/main byte-for-byte in metadata, choices, default, tutorial, restoreRound, parts, texts, camera and concealment', async () => {
    expect(look.effects).toBe(true);
    expect(look.music).toBeUndefined();
    const niveau = module.meta.options!.find((o) => o.id === 'niveau')!;
    expect(niveau.default).toBe('tout');
    expect(niveau.choices.map((c) => c.value)).toEqual(['tout', 'etabli', 'horloge', 'train', 'boite']);
    expect(niveau.choices[0].label).toBe('Tous à la suite');
    expect(module.meta.options!.some((o) => o.id === 'monde')).toBe(false);
    expect(module.meta.parts).toBeUndefined();
    expect(module.meta.weight).toBeUndefined();
    expect(module.restoreRound).toBeUndefined();
    expect(module.meta.tutorial).toHaveLength(3);
    expect(module.meta.tutorial!.map((t) => t.action)).toEqual(['run', 'jump', 'key']);
    expect(module.cover?.options).toEqual({ vue: '2d' });

    // No atelier part exists under parts/, and published game starts cleanly with no part provider.
    expect(existsSync(resolve(DIR, 'parts'))).toBe(false);
    const noParts = withParts(module, () => undefined);
    const classicLesson = noParts.create(createTestContext({ meta: module.meta, options: { niveau: 'etabli', vue: '2d' }, prepared: 'debut' }));
    // Classic lesson runs on the classic level (etabli: 30 gears), not the 48-col practice strip.
    expect(classicLesson.chapter!.value).toEqual({ name: 'L’établi', count: '' });
    advance(classicLesson, 2.6);
    expect(classicLesson.chapter!.value).toEqual({ name: 'Engrenages', count: '0/30' });

    // Wide camera on published game draws no proscenium wings (INK.farther) and does not conceal wide 2D/3D views.
    const wideShape: GameShape = { width: 960, height: 540, wide: true, over: { left: 48, right: 48 } };
    const flatClassic = module.create(createTestContext({ meta: module.meta, options: { niveau: 'etabli', vue: '2d' } }));
    flatClassic.fit?.(wideShape);
    flatClassic.update(1 / 60);
    const r2 = createRecordingRenderer(wideShape);
    flatClassic.render(r2);
    expect(r2.calls.some((c) => c.method === 'rect' && c.args[4] === INK.farther)).toBe(false);

    const solidClassic = module.create(createTestContext({ meta: module.meta, options: { niveau: 'etabli', vue: '3d' } }));
    solidClassic.fit?.(wideShape);
    solidClassic.update(1 / 60);
    const r3 = createRecordingRenderer3D({ width: wideShape.width, height: wideShape.height });
    r3.record(solidClassic);
    // Wide classic 3D view renders gears well beyond the 10 2/3-tile portrait window without concealment.
    expect(r3.shapes('halo').some((s) => s.position[0] > REF_CAMERA_W + 2)).toBe(true);

    // Classic kept() preserves exact v1 wording and carries no preview summary strings.
    expect(module.kept!(writeBest({ 'etabli/normal': [1500, 12], 'etabli/vif': [1200, 9] }))).toBe('Tes records : L’établi en 20 s et 12 engrenages.');
    const r2Sample = emptyRecords();
    recordSlotWin(r2Sample, PILOT_SLOT, 'normal', 585, 10);
    expect(module.kept!(writeRecordsR2(r2Sample))).toBe('');

    // Published texts.ts has no preview-only strings, and languages.ts:wordsOf emits no split chunks for grand-ressort.
    for (const key of ['originalFour', 'pilot', 'finish', 'punched', 'gold', 'receiptLine', 'keptSummary']) {
      expect(Object.hasOwn(classicFr, key), key).toBe(false);
      expect(Object.hasOwn(classicEn, key), key).toBe(false);
    }
    expect(Object.keys(classicFr.lesson)).toEqual(['run', 'jump', 'key']);
    const foundWords = await wordsOf(new URL('../../', import.meta.url).pathname);
    expect(foundWords.get('grand-ressort')).toBeUndefined();
    expect(foundWords.get('grand-ressort/atelier')).toBeUndefined();
  });

  it('downloads zero preview code or strings in the published module graph and raises no pack size limit', () => {
    const publishedFiles = localReach('index.ts');
    expect(publishedFiles).toEqual([
      'box.ts', 'chunks.ts', 'flat.ts', 'hero3d.ts', 'index.ts', 'kept.ts', 'levels.ts',
      'part.ts', 'sounds.ts', 'texts.ts', 'theme.ts', 'thumbs.ts', 'toy.ts', 'train.ts', 'view3d.ts', 'workshop.ts',
    ]);
    const laterFiles = localReach('later.ts');
    for (const forbidden of ['pilot.ts', 'pilotFlat.ts', 'pilotView3d.ts', 'position.ts', 'preview.ts', 'manifest.ts', 'records.ts', 'rules.ts', 'ticket.ts', 'practice.ts', 'worldPart.ts']) {
      expect(publishedFiles).not.toContain(forbidden);
      expect(laterFiles).not.toContain(forbidden);
    }
    expect(publishedFiles.some((f) => f.startsWith('worlds/') || f.startsWith('parts/'))).toBe(false);
    expect(laterFiles.some((f) => f.startsWith('worlds/') || f.startsWith('parts/'))).toBe(false);

    // No query-param preview activation in index.ts.
    const indexSrc = readFileSync(resolve(DIR, 'index.ts'), 'utf8');
    expect(indexSrc).not.toMatch(/preview|URLSearchParams|location\.search|pilotModule|restoreRound|PRACTICE_STRIP|billet|atelier/);

    // No size limit raised in packs.ts.
    expect(LIMITS.light).toBe(40_000);
    expect(LIMITS.part).toBe(15_000);
    expect(OWN_LIMITS['grand-ressort']).toBeUndefined();
  });

  it('never overwrites R2 or newer progress with v1 JSON when finishing a classic course (preview off or on)', () => {
    // Prepare a quick finish from the last lamp of horloge.
    const clock = LEVELS[1];
    const level = readLevel(clock);
    const pace: Pace = 'calme';
    const feel = feelOf(pace);
    const lamp = level.marks.reduce((last, { name, x }, i) => (name === 'lamp' && (last < 0 || x > level.marks[last].x) ? i : last), -1);
    const taken = level.marks.map((_, i) => i === lamp);
    const prepared = writeRound(clock.id, { pace, lamp, wound: 0.5, steps: 600, before: 0, got: 0, taken });
    const from = createToy(level, pace, 1, 0.5);
    placeHero(from, level.marks[lamp].x, level.marks[lamp].y);
    Object.assign(from, { lamp, steps: 600, taken: [...taken] });
    const { run, won } = explore(level, { feel, from, step: nearby(level, (w, s, inp) => stepToy(w, s, inp, pace, feel)), key: boxKey(level), first: true });
    expect(won).toBe(true);

    const existing = emptyRecords();
    recordSlotWin(existing, PILOT_SLOT, 'normal', 585, 10);
    const r2Before = writeRecordsR2(existing);
    const r3Before = 'R3.futurepayload';

    // Preview OFF (published default module): R2 and R3+ are preserved intact, never overwritten with v1 JSON.
    for (const initial of [r2Before, r3Before]) {
      const game = module.create({
        ...createTestContext({ meta: module.meta, options: { niveau: clock.id, allure: pace, vue: '2d' }, prepared }),
        progress: initial,
      });
      follow(game, run);
      advance(game, 2);
      expect(game.outcome.value?.result).toBe('won');
      expect(game.progress!.value).toBe(initial);
    }

    // Preview OFF with empty/v1 progress still writes v1 JSON identically to origin/main.
    const v1Game = module.create({
      ...createTestContext({ meta: module.meta, options: { niveau: clock.id, allure: pace, vue: '2d' }, prepared }),
      progress: '',
    });
    follow(v1Game, run);
    advance(v1Game, 2);
    expect(v1Game.outcome.value?.result).toBe('won');
    expect(Object.keys(readBest(v1Game.progress!.value))).toEqual(['horloge/calme']);

    // Preview ON (pilotModule): merges classic win into existing R2 without losing pilot 1.1, and keeps R3+ read-only.
    const pilotR2Game = withAtelier(pilotModule).create({
      ...createTestContext({ meta: pilotModule.meta, options: { niveau: clock.id, allure: pace, vue: '2d' }, prepared }),
      progress: r2Before,
    });
    follow(pilotR2Game, run);
    advance(pilotR2Game, 2);
    expect(pilotR2Game.outcome.value?.result).toBe('won');
    expect(pilotR2Game.progress!.value.startsWith('R2.')).toBe(true);
    const merged = readRecords(pilotR2Game.progress!.value);
    expect(merged.entries[entryIndex(PILOT_SLOT, 'normal')]).toEqual({ steps: 585, gears: 10 });
    expect(merged.entries[entryIndex(CLASSIC_SLOTS.horloge, pace)]).toBeDefined();

    const pilotR3Game = withAtelier(pilotModule).create({
      ...createTestContext({ meta: pilotModule.meta, options: { niveau: clock.id, allure: pace, vue: '2d' }, prepared }),
      progress: r3Before,
    });
    follow(pilotR3Game, run);
    advance(pilotR3Game, 2);
    expect(pilotR3Game.outcome.value?.result).toBe('won');
    expect(pilotR3Game.progress!.value).toBe(r3Before);
  });
});

describe('Lot 1 preview pilot lifecycle and receipt touch guard', () => {
  it('narrows ctx.part strictly on pilot rounds and never falls back on missing or mismatched revision', () => {
    const missing = () => pilotModule.create(createTestContext({ meta: pilotModule.meta, options: { niveau: PILOT_ID, vue: '2d' } }));
    expect(missing).toThrow(/atelier/);
    const wrongWorld = withParts(pilotModule, () => ({ ...atelierPart, id: 'sechoir' }));
    expect(() => wrongWorld.create(createTestContext({ meta: pilotModule.meta, options: { niveau: PILOT_ID, vue: '2d' } }))).toThrow(/atelier/);
    const wrongRev = withParts(pilotModule, () => ({ ...atelierPart, revision: 2 }));
    expect(() => wrongRev.create(createTestContext({ meta: pilotModule.meta, options: { niveau: PILOT_ID, vue: '2d' } }))).toThrow(/revision 1/);
  });

  it('starts the 12-tick touch guard when all inputs lift (hold-long-then-tap) and never fabricates allReleased on cancel', () => {
    const button = { x: 80, y: 400, width: 200, height: 48 };
    const cx = button.x + button.width / 2;
    const cy = button.y + button.height / 2;

    // 1. Hold a pointer across exit for 30 ticks (> 12), lift, then tap immediately and at tick 11: must NOT dismiss.
    const rPtr = createReceipt({
      steps: 585, gears: 10, totalGears: 16, newPunch: true, gold: true, newGold: true,
      newBest: false, bestSteps: 585, worldClears: 1, heldKeys: 0, heldPointers: [0],
    });
    for (let i = 0; i < 30; i++) stepReceipt(rPtr);
    expect(rPtr.tick).toBe(30);
    expect(rPtr.allReleased).toBe(false);
    expect(rPtr.releasedTicks).toBe(0);
    expect(isReceiptTouchArmed(rPtr)).toBe(false);
    expect(isReceiptKeysArmed(rPtr)).toBe(false);

    // Pause/rotation cancel while input is still held must NOT fabricate allReleased.
    cancelReceiptTouch(rPtr);
    for (let i = 0; i < 20; i++) stepReceipt(rPtr);
    expect(rPtr.allReleased).toBe(false);
    expect(isReceiptKeysArmed(rPtr)).toBe(false);
    expect(isReceiptTouchArmed(rPtr)).toBe(false);

    // Lift pointer 0 -> allReleased flips true and 12-tick guard starts at 0.
    expect(inputReceipt(rPtr, { type: 'pointer', phase: 'up', x: 10, y: 10, finger: 0 }, button)).toBe(false);
    expect(rPtr.allReleased).toBe(true);
    expect(rPtr.releasedTicks).toBe(0);
    expect(isReceiptKeysArmed(rPtr)).toBe(true);
    expect(isReceiptTouchArmed(rPtr)).toBe(false);

    // Immediate tap at 0 ticks after lift must NOT dismiss.
    expect(inputReceipt(rPtr, { type: 'pointer', phase: 'down', x: cx, y: cy, finger: 0 }, button)).toBe(false);
    expect(inputReceipt(rPtr, { type: 'pointer', phase: 'up', x: cx, y: cy, finger: 0 }, button)).toBe(false);
    expect(rPtr.finished).toBe(false);

    // 11 ticks after lift: still NOT armed, tap must NOT dismiss.
    for (let i = 0; i < RECEIPT_TOUCH_GUARD - 1; i++) stepReceipt(rPtr);
    expect(rPtr.releasedTicks).toBe(RECEIPT_TOUCH_GUARD - 1);
    expect(isReceiptTouchArmed(rPtr)).toBe(false);
    expect(inputReceipt(rPtr, { type: 'pointer', phase: 'down', x: cx, y: cy, finger: 0 }, button)).toBe(false);
    expect(inputReceipt(rPtr, { type: 'pointer', phase: 'up', x: cx, y: cy, finger: 0 }, button)).toBe(false);
    expect(rPtr.finished).toBe(false);

    // 12 clean ticks after lift: armed!
    for (let i = 0; i < RECEIPT_TOUCH_GUARD; i++) stepReceipt(rPtr);
    expect(isReceiptTouchArmed(rPtr)).toBe(true);

    // Cancel active press on rotation/pause restarts the 12-tick guard cleanly.
    expect(inputReceipt(rPtr, { type: 'pointer', phase: 'down', x: cx, y: cy, finger: 0 }, button)).toBe(false);
    expect(rPtr.pressed).toBe(true);
    cancelReceiptTouch(rPtr);
    expect(rPtr.pressed).toBe(false);
    expect(rPtr.releasedTicks).toBe(0);
    expect(isReceiptTouchArmed(rPtr)).toBe(false);
    for (let i = 0; i < RECEIPT_TOUCH_GUARD - 1; i++) stepReceipt(rPtr);
    expect(isReceiptTouchArmed(rPtr)).toBe(false);
    stepReceipt(rPtr);
    expect(isReceiptTouchArmed(rPtr)).toBe(true);

    // Clean tap after guard elapses activates Finish.
    expect(inputReceipt(rPtr, { type: 'pointer', phase: 'down', x: cx, y: cy, finger: 0 }, button)).toBe(false);
    expect(inputReceipt(rPtr, { type: 'pointer', phase: 'up', x: cx, y: cy, finger: 0 }, button)).toBe(true);
    expect(rPtr.finished).toBe(true);
  });

  it('commits R2 progress atomically at Z, enforces hold-long-then-tap guard in full game, persists punch on re-entry, and prevents double clears', () => {
    const pilot = withAtelier(pilotModule);
    const game = pilot.create(createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, allure: 'normal', vue: '2d' } }));
    expect(game.score.value).toBeNull();
    expect(game.stars).toBeUndefined();
    expect(game.status.value).toBe(atelierFr.beats[0]);

    // Hold right across the exit line so an input stays held when entering the receipt.
    const trace = readWay(pilotWays.billet.straight.normal);
    const held = { right: false, left: false, up: false, down: false };
    for (const [input, count] of trace) {
      for (const [action, down] of [['right', input.x > 0], ['left', input.x < 0], ['up', !!input.jump], ['down', !!input.down]] as const) {
        if (held[action] !== down) { held[action] = down; game.input({ type: 'action', action, phase: down ? 'down' : 'up' }); }
      }
      for (let i = 0; i < count; i++) game.update(1 / 60);
    }
    const committedProgress = game.progress!.value;
    const receiptSave = game.saves!.value;
    expect(committedProgress.startsWith('R2.')).toBe(true);
    expect(committedProgress.length).toBe(1031);
    expect(isSlotPunched(readRecords(committedProgress), PILOT_SLOT)).toBe(true);
    expect(isSlotGold(readRecords(committedProgress), PILOT_SLOT)).toBe(true);
    expect(game.outcome.value).toBeNull();
    expect(pilot.kept!(committedProgress)).toBe('1 parcours.');

    // Hold input for 30 ticks (> 12) while receipt is open!
    for (let i = 0; i < 30; i++) game.update(1 / 60);

    // Held key across exit prevents premature primary dismissal; pause must not fabricate lift.
    game.pause?.();
    game.input({ type: 'action', action: 'primary', phase: 'down' });
    game.input({ type: 'action', action: 'primary', phase: 'up' });
    expect(game.outcome.value).toBeNull();

    // Release right key now (at receipt tick 30): the 12-tick touch guard must start NOW, not at tick 0!
    if (held.right) game.input({ type: 'action', action: 'right', phase: 'up' });
    const r = createRecordingRenderer(pilot.meta.view);
    game.render(r);
    const btn = receiptLayout(pilot.meta.view, { wide: false, over: { left: 0, right: 0 } }, 1).button;
    const bx = btn.x + btn.width / 2;
    const by = btn.y + btn.height / 2;

    // Immediate tap right after releasing long-held input MUST NOT dismiss!
    game.input({ type: 'pointer', phase: 'down', x: bx, y: by });
    game.input({ type: 'pointer', phase: 'up', x: bx, y: by });
    expect(game.outcome.value).toBeNull();

    // Tap after 11 ticks (< 12) MUST STILL NOT dismiss!
    for (let i = 0; i < RECEIPT_TOUCH_GUARD - 1; i++) game.update(1 / 60);
    game.input({ type: 'pointer', phase: 'down', x: bx, y: by });
    game.input({ type: 'pointer', phase: 'up', x: bx, y: by });
    expect(game.outcome.value).toBeNull();

    // Advance 12 clean ticks after lift -> now armed; test slide-out cancel and second-pointer cancel.
    for (let i = 0; i < RECEIPT_TOUCH_GUARD; i++) game.update(1 / 60);
    game.input({ type: 'pointer', phase: 'down', x: bx, y: by, finger: 0 });
    game.input({ type: 'pointer', phase: 'move', x: 1, y: 1, finger: 0 });
    game.input({ type: 'pointer', phase: 'up', x: 1, y: 1, finger: 0 });
    expect(game.outcome.value).toBeNull();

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

describe('practice strip tutorial, camera parity, 3D budget and bilingual readiness', () => {
  it('passes checkTutorial on both published classic (3-step, no part) and preview (4-step with give), works on boite, and emits no saves or audio', () => {
    expect(checkTutorial(module)).toEqual([]);
    expect(checkTutorial(withAtelier(pilotModule))).toEqual([]);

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

  it('conceals upcoming gears and hazards outside the 10 2/3-tile reference camera window in wide 2D and 3D preview', () => {
    const pilot = withAtelier(pilotModule);
    const wideShape: GameShape = { width: 960, height: 540, wide: true, over: { left: 48, right: 48 } };
    const [flatGame, solidGame] = (['2d', '3d'] as const).map((vue) => {
      const g = pilot.create(createTestContext({ meta: pilot.meta, options: { niveau: PILOT_ID, vue } }));
      g.fit?.(wideShape);
      g.update(1 / 60);
      return g;
    });
    const [, rightEdge] = revealBounds(REF_CAMERA_W / 2, 96);
    expect(rightEdge).toBeCloseTo(REF_CAMERA_W, 5);
    const r3 = createRecordingRenderer3D({ width: wideShape.width, height: wideShape.height });
    r3.record(solidGame);
    const gearHalos = r3.shapes('halo').filter((s) => s.position[0] > rightEdge - HINT_INSET + 0.5);
    expect(gearHalos).toEqual([]);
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
    expect(contrast(INK.eye, INK.face)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(INK.body, INK.face)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(INK.eye, INK.brass)).toBeGreaterThanOrEqual(3);
  });

  it('keeps atelier and preview texts bilingual, French-clean, and extraction-ready for languages.ts', () => {
    expect(frenchFaults(atelierFr)).toEqual([]);
    expect(frenchFaults(pilotFr)).toEqual([]);
    expect(Object.keys(atelierEn.courses)).toEqual(Object.keys(atelierFr.courses));
    expect(Object.keys(pilotEn).sort()).toEqual(Object.keys(pilotFr).sort());
    expect(atelierEn.beats).toHaveLength(3);
    expect(atelierFr.beats).toHaveLength(3);
    for (const line of [...pilotFr.giveLesson, ...pilotEn.giveLesson]) expect(line.length, line).toBeLessThanOrEqual(60);
    // Verify atelier texts still satisfy languages.ts transforms when later promoted to parts/.
    const atelierTextsSrc = readFileSync(resolve(DIR, 'worlds/atelier/texts.ts'), 'utf8');
    expect(withoutTexts(atelierTextsSrc, 'games/grand-ressort/worlds/atelier/texts.ts')).toContain('toldOf("games/grand-ressort/worlds/atelier/texts.ts")');
    expect(inOneLanguage(atelierTextsSrc, 'fr')).toContain('export default fr;');
    expect(inOneLanguage(atelierTextsSrc, 'en')).toContain('export default en;');
  });
});
