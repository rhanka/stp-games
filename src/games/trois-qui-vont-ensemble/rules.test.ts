import { describe, expect, it } from 'vitest';
import {
  advance, checkTutorial, createRecordingRenderer, createTestContext, frenchFaults, freshObjects, press,
} from '../../core/testing';
import { plate } from '../../gl3d/shapes';
import type { Renderer } from '../../gl/types';
import game from './index';
import { layoutOf, slotRect, upright, VIEW } from './layout';
import {
  dailySeed, dealInitialTray, dealReplacement, decodeProgress, decodeSave, encodeSave, findTrios, firstMismatch,
  isTrio, type LevelId, LEVELS, makePendant, mulberry32, pickHintTrio, recordBest,
} from './rules';
import { en, fr, texts } from './texts';
import { buildOutline2D } from './view2d';

describe('trio generation and solver', () => {
  it('guarantees at least one trio and stays within level bounds across 300 dealt rounds per level', () => {
    for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
      const cfg = LEVELS[level];
      for (let seed = 1; seed <= 300; seed++) {
        const tray = dealInitialTray(level, seed * 31 + 7);
        expect(tray.length).toBe(cfg.traySize);
        expect(new Set(tray).size).toBe(cfg.traySize);
        const trios = findTrios(tray, cfg.features);
        expect(trios.length).toBeGreaterThanOrEqual(1);
        expect(trios.length).toBeLessThanOrEqual(cfg.maxInitTrios);
        // Check one replacement step never yields a dead tray.
        const rng = mulberry32(seed * 97 + 1);
        const repl = dealReplacement(tray, trios[0], level, rng);
        const next = tray.slice();
        for (let i = 0; i < 3; i++) next[trios[0][i]] = repl[i];
        expect(new Set(next).size).toBe(cfg.traySize);
        expect(findTrios(next, cfg.features).length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('gives a random player fewer than one trio in ten tries', () => {
    for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
      const cfg = LEVELS[level];
      const rng = mulberry32(12345 + cfg.traySize);
      let hits = 0;
      const tries = 3000;
      for (let i = 0; i < tries; i++) {
        const tray = dealInitialTray(level, i + 1);
        const a = Math.floor(rng() * cfg.traySize);
        let b = Math.floor(rng() * (cfg.traySize - 1));
        if (b >= a) b++;
        let c = Math.floor(rng() * (cfg.traySize - 2));
        const lo = Math.min(a, b), hi = Math.max(a, b);
        if (c >= lo) c++;
        if (c >= hi) c++;
        if (isTrio(tray[a], tray[b], tray[c], cfg.features)) hits++;
      }
      expect(hits / tries).toBeLessThan(0.1);
    }
  });

  it('names the daily tray deterministically from the calendar day', () => {
    expect(dailySeed('moyen', 20261225)).toBe(dailySeed('moyen', 20261225));
    expect(dealInitialTray('moyen', dailySeed('moyen', 20261225))).toEqual(dealInitialTray('moyen', dailySeed('moyen', 20261225)));
    expect(dailySeed('moyen', 20261225)).not.toBe(dailySeed('moyen', 20261226));
  });

  it('explains a wrong trio clearly in both languages', () => {
    // Two discs (1) and one shield (2) differ in shape.
    const a = makePendant(1, 0, 0), b = makePendant(1, 1, 1), c = makePendant(2, 2, 2);
    const m = firstMismatch(a, b, c, 3);
    expect(m).toEqual({ feature: 0, majority: 1, odd: 2 });
    expect(fr.mismatch(m!)).toBe('Deux disques et un bouclier : la forme ne va pas.');
    expect(en.mismatch(m!)).toBe('Two discs and one shield: the shape does not match.');
    // Difficile hanger mismatch.
    const h = firstMismatch(makePendant(0, 0, 0, 0), makePendant(0, 0, 0, 0), makePendant(0, 0, 0, 2), 4);
    expect(h).toEqual({ feature: 3, majority: 0, odd: 2 });
    expect(fr.mismatch(h!)).toBe('Deux anneaux et un maillon : l’attache ne va pas.');
    expect(en.mismatch(h!)).toBe('Two rings and one link: the hanger does not match.');
  });

  it('lasts at least 90 seconds at Moyen for a robot taking 12 seconds per trio (note: 8 x 8 = 64 s)', () => {
    expect(LEVELS.moyen.target * 12).toBeGreaterThanOrEqual(90);
    expect(LEVELS.moyen.target).toBe(8);
  });
});

describe('saves and progress', () => {
  it('round-trips saved text identically and rejects damaged strings', () => {
    const tray = dealInitialTray('moyen', 77);
    const trio = findTrios(tray, 3)[0];
    const saved = {
      level: 'moyen' as LevelId, mode: 'jour' as const, seed: 77, found: 2, score: 250, streak: 2,
      hintsLeft: 1, tray, selected: [trio[0]], hint: { trio, shown: 2 as const },
    };
    const encoded = encodeSave(saved);
    expect(decodeSave(encoded)).toEqual(saved);
    const best = recordBest(recordBest('', 'facile', 300), 'facile', 450);
    expect(decodeProgress(best).facile).toBe(450);
    expect(game.kept?.(best)).toContain('450');
    const bad = [
      '', 'tut-1', 'bad', encoded.slice(0, -1),
      encoded.replace('1|m|', '1|__proto__|'),
      encoded.replace('1|m|', '1|constructor|'),
      encoded.replace('|j|', '|x|'),
      encoded.replace('1|m|', '2|m|'),
    ];
    for (const s of bad) {
      expect(decodeSave(s)).toBeNull();
      const g = game.create(createTestContext({ seed: 3, meta: game.meta, prepared: s }));
      expect(g.outcome.value).toBeNull();
      expect(g.status.value).not.toBe('');
      g.dispose();
    }
  });

  it('writes the post-animation state into saves right after a found trio and right after a wrong answer', () => {
    const tapSlot = (g: ReturnType<typeof game.create>, slot: number) => {
      const sr = slotRect(upright, 9, slot);
      const x = sr.x + sr.width / 2, y = sr.y + sr.height / 2;
      g.input({ type: 'pointer', phase: 'down', x, y });
      g.input({ type: 'pointer', phase: 'up', x, y });
    };
    const tray = dealInitialTray('facile', 12);
    const trio = findTrios(tray, 3)[0];
    const gGood = game.create(createTestContext({
      seed: 12, meta: game.meta, options: { vue: '2d' },
      prepared: encodeSave({
        level: 'facile', mode: 'libre', seed: 12, found: 1, score: 100, streak: 1, hintsLeft: 3,
        tray, selected: [trio[0], trio[1]], hint: { trio, shown: 2 },
      }),
    }));
    tapSlot(gGood, trio[2]);
    const afterFound = decodeSave(gGood.saves!.value);
    expect(afterFound?.found).toBe(2);
    expect(afterFound?.streak).toBe(2);
    expect(afterFound?.score).toBe(250);
    expect(afterFound?.selected).toEqual([]);
    expect(afterFound?.hint).toBeNull();
    expect(afterFound?.tray).not.toEqual(tray);
    advance(gGood, 0.5);
    expect(decodeSave(gGood.saves!.value)?.tray).toEqual(afterFound?.tray);
    gGood.dispose();

    const bad = (() => {
      for (let i = 0; i < 9; i++) {
        for (let j = i + 1; j < 9; j++) {
          for (let k = j + 1; k < 9; k++) {
            if (!isTrio(tray[i], tray[j], tray[k], 3)) return [i, j, k] as const;
          }
        }
      }
      throw new Error('no non-trio');
    })();
    const gBad = game.create(createTestContext({
      seed: 12, meta: game.meta, options: { vue: '2d' },
      prepared: encodeSave({
        level: 'facile', mode: 'libre', seed: 12, found: 1, score: 100, streak: 2, hintsLeft: 3,
        tray, selected: [bad[0], bad[1]], hint: null,
      }),
    }));
    tapSlot(gBad, bad[2]);
    const afterWrong = decodeSave(gBad.saves!.value);
    expect(afterWrong?.found).toBe(1);
    expect(afterWrong?.streak).toBe(0);
    expect(afterWrong?.score).toBe(100);
    expect(afterWrong?.selected).toEqual([]);
    expect(afterWrong?.tray).toEqual(tray);
    gBad.dispose();
  });

  it('hints an unchosen pendant when the lowest-index slot of a trio is already selected', () => {
    const tray = dealInitialTray('facile', 12);
    const firstTrio = findTrios(tray, 3)[0];
    expect(pickHintTrio(tray, 3, [firstTrio[0], firstTrio[1]])[0]).toBe(firstTrio[2]);
    const g = game.create(createTestContext({
      seed: 12, meta: game.meta, options: { vue: '2d' },
      prepared: encodeSave({
        level: 'facile', mode: 'libre', seed: 12, found: 0, score: 0, streak: 0, hintsLeft: 3,
        tray, selected: [firstTrio[0]], hint: null,
      }),
    }));
    const btn = upright.buttons.hint;
    g.input({ type: 'pointer', phase: 'down', x: btn.x + btn.width / 2, y: btn.y + btn.height / 2 });
    g.input({ type: 'pointer', phase: 'up', x: btn.x + btn.width / 2, y: btn.y + btn.height / 2 });
    const after = decodeSave(g.saves!.value);
    expect(after?.hint?.shown).toBe(1);
    expect(after?.hint?.trio[0]).not.toBe(firstTrio[0]);
    expect(after?.selected).not.toContain(after?.hint?.trio[0]);
    g.dispose();
  });

  it('spends no hint when the other two pendants of the hinted trio are already chosen, and shows the unchosen one otherwise', () => {
    const tray = dealInitialTray('facile', 12);
    const tapRect = (g: ReturnType<typeof game.create>, rect: { x: number; y: number; width: number; height: number }) => {
      g.input({ type: 'pointer', phase: 'down', x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
      g.input({ type: 'pointer', phase: 'up', x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
    };
    const make = () => game.create(createTestContext({
      seed: 12, meta: game.meta, options: { vue: '2d' },
      prepared: encodeSave({
        level: 'facile', mode: 'libre', seed: 12, found: 0, score: 0, streak: 0, hintsLeft: 3,
        tray, selected: [], hint: null,
      }),
    }));
    const g = make();
    tapRect(g, upright.buttons.hint);
    const h1 = decodeSave(g.saves!.value)!;
    expect(h1.hintsLeft).toBe(2);
    expect(h1.hint?.shown).toBe(1);
    const trio = h1.hint!.trio;
    tapRect(g, slotRect(upright, 9, trio[1]));
    advance(g, 0.3);
    tapRect(g, slotRect(upright, 9, trio[2]));
    advance(g, 0.3);
    tapRect(g, upright.buttons.hint);
    const h2 = decodeSave(g.saves!.value)!;
    expect(h2.hintsLeft).toBe(2);
    expect(h2.hint).toEqual({ trio, shown: 1 });
    g.dispose();

    const g2 = make();
    tapRect(g2, upright.buttons.hint);
    const first = decodeSave(g2.saves!.value)!.hint!.trio;
    tapRect(g2, slotRect(upright, 9, first[0]));
    advance(g2, 0.3);
    tapRect(g2, slotRect(upright, 9, first[1]));
    advance(g2, 0.3);
    tapRect(g2, upright.buttons.hint);
    const next = decodeSave(g2.saves!.value)!;
    expect(next.hintsLeft).toBe(1);
    expect(next.hint?.shown).toBe(2);
    expect(next.hint?.trio[1]).toBe(first[2]);
    g2.dispose();
  });

  it('never swallows taps during un-drawn flights under reduced motion', () => {
    const rec = createRecordingRenderer(VIEW);
    const r: Renderer = { ...rec, reducedMotion: true };
    const tapRect = (g: ReturnType<typeof game.create>, rect: { x: number; y: number; width: number; height: number }) => {
      g.input({ type: 'pointer', phase: 'down', x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
      g.input({ type: 'pointer', phase: 'up', x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
    };
    const g = game.create(createTestContext({ seed: 12, meta: game.meta, options: { vue: '2d' } }));
    g.render(r);
    tapRect(g, slotRect(upright, 9, 0));
    expect(decodeSave(g.saves!.value)?.selected).toEqual([0]);
    tapRect(g, upright.nests[0]);
    expect(decodeSave(g.saves!.value)?.selected).toEqual([]);
    tapRect(g, slotRect(upright, 9, 0));
    advance(g, 0.1);
    tapRect(g, slotRect(upright, 9, 3));
    expect(decodeSave(g.saves!.value)?.selected).toEqual([0, 3]);
    g.dispose();

    const g2 = game.create(createTestContext({ seed: 12, meta: game.meta, options: { vue: '2d' } }));
    g2.render(rec);
    tapRect(g2, slotRect(upright, 9, 0));
    advance(g2, 0.05);
    g2.render(r);
    tapRect(g2, upright.nests[0]);
    expect(decodeSave(g2.saves!.value)?.selected).toEqual([]);
    g2.dispose();
  });
});

describe('layout, wording and rendering hygiene', () => {
  it('keeps upright tray >= 94%, objects >= 84 px, buttons >= 44 CSS px and wide texts >= 12 CSS px', () => {
    expect(upright.tray.width / VIEW.width).toBeGreaterThanOrEqual(0.94);
    const sr = slotRect(upright, 12, 0);
    expect(Math.min(sr.width, sr.height)).toBeGreaterThanOrEqual(84);
    const sizes = [
      { width: 336, height: 494, wide: false, pixels: 1 },
      { width: 740, height: 360, wide: true, pixels: 1 },
      { width: 639, height: 360, wide: true, pixels: 320 / 360 },
      { width: 583, height: 360, wide: true, pixels: 1256 / 583 },
    ];
    for (const s of sizes) {
      const l = layoutOf({ width: s.width, height: s.height, wide: s.wide, over: { left: 0, right: 0 } });
      expect(l.buttons.hint.height * s.pixels).toBeGreaterThanOrEqual(44);
      if (s.wide && s.width >= 620) expect(l.tray.x).toBeGreaterThanOrEqual(225);
      const g = game.create(createTestContext({ seed: 2, meta: game.meta, options: { vue: '2d' } }));
      g.fit?.({ width: s.width, height: s.height, wide: s.wide, over: { left: 0, right: 0 } });
      const rec = createRecordingRenderer({ width: s.width, height: s.height });
      const r: Renderer = { ...rec, pixels: s.pixels };
      g.render(r);
      for (const c of rec.calls) if (c.method === 'text') expect(c.args[3] * s.pixels).toBeGreaterThanOrEqual(12);
      g.dispose();
    }
  });

  it('allocates no fresh objects per frame in 2D and cancels touch on key', () => {
    const g = game.create(createTestContext({ seed: 5, meta: game.meta, options: { vue: '2d' } }));
    const r = createRecordingRenderer(VIEW);
    expect(freshObjects(r, (ren) => g.render(ren))).toEqual([]);
    const sr = slotRect(upright, 9, 0);
    g.input({ type: 'pointer', phase: 'down', x: sr.x + sr.width / 2, y: sr.y + sr.height / 2 });
    press(g, 'right');
    g.input({ type: 'pointer', phase: 'up', x: sr.x + sr.width / 2, y: sr.y + sr.height / 2 });
    advance(g, 0.3);
    expect(decodeSave(g.saves!.value)?.selected ?? []).toEqual([]);
    g.dispose();
  });

  it('passes tutorial checks and French wording rules', () => {
    expect(checkTutorial(game)).toEqual([]);
    expect(frenchFaults(texts)).toEqual([]);
  });
});

it('cuts the nine pendants for the 3D view: no outline crosses itself', () => {
  for (let shape = 0; shape < 3; shape++) {
    for (let metal = 0; metal < 3; metal++) expect(() => plate(buildOutline2D(shape, metal), 0.16, 0.032), `${shape} ${metal}`).not.toThrow();
  }
});
