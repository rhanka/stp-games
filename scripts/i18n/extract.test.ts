import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkBatch, extractClueMarkers, KEYS_EN, KEYS_FR, loadGlossary, parseJsonl } from './check.mjs';
import { extractAll } from './extract.mjs';

const root = join(import.meta.dirname, '../..');
const testOut = join(root, 'tmp/chinese/test-extract-out');

let result: Awaited<ReturnType<typeof extractAll>>;
let byId: Map<string, Record<string, unknown>>;

beforeAll(async () => {
  if (existsSync(testOut)) rmSync(testOut, { recursive: true, force: true });
  mkdirSync(testOut, { recursive: true });
  result = await extractAll({ root, outDir: testOut, write: true });
  byId = new Map();
  for (const b of result.batches) {
    for (const e of b.entries) byId.set(e.id, e);
  }
}, 20_000);

afterAll(() => {
  if (existsSync(testOut)) rmSync(testOut, { recursive: true, force: true });
});

describe('extract.mjs', () => {
  it('covers all 90 games plus shell, shared, and app with zero duplicates, empties, or failed functions', () => {
    expect(result.report.gamesCount).toBe(90);
    expect(result.report.perGroup.shell).toBeGreaterThan(400);
    expect(result.report.perGroup.shared).toBeGreaterThan(350);
    expect(result.report.perGroup.app).toBeGreaterThanOrEqual(7);
    expect(byId.size).toBe(result.report.totalEntries);

    const unexpected = result.report.unreachable.filter(
      (u) => u.category === 'function-invocation-failed' || u.category === 'unscanned-file',
    );
    expect(unexpected).toEqual([]);

    for (const b of result.batches) {
      expect(b.meta.type).toBe('meta');
      expect(b.entries.length).toBeLessThanOrEqual(70);
      expect(Array.isArray(b.meta.neverTranslate)).toBe(true);
      expect(b.meta.glossary).toBeDefined();
      expect(b.meta.register?.pronoun).toBe('你');
      for (const e of b.entries) {
        expect(JSON.stringify([e.fr, e.en, e.examples ?? []])).not.toMatch(/\b(?:undefined|NaN)\b|\[object /);
        const frEmpty = Array.isArray(e.fr) ? e.fr.every((s) => !s) : !e.fr;
        const enEmpty = Array.isArray(e.en) ? e.en.every((s) => !s) : !e.en;
        expect(frEmpty, e.id).toBe(false);
        expect(enEmpty, e.id).toBe(false);
        expect(typeof e.maxUnits, e.id).toBe('number');
      }
    }
  });

  it('extracts every C3 code-built string with invocation examples', () => {
    // 1. spoken(both) in src/shell/account/texts.ts
    expect(byId.get('src/shell/account/texts.ts::sectionTitle')).toMatchObject({ fr: 'Avis en ligne', en: 'Online feedback' });
    expect(byId.get('src/shell/account/texts.ts::withdrawnBody#withDate')).toBeDefined();
    expect(byId.get('src/shell/account/texts.ts::withdrawnBody#noDate')).toBeDefined();

    // 2. spoken(data.texts) in petit-saut worlds
    expect(byId.get('src/games/petit-saut/worlds/jardin.ts::jardin.texts.ahead.meadow')).toBeDefined();
    expect(byId.get('src/games/petit-saut/worlds/beffroi.ts::beffroi.texts.giant')).toBeDefined();
    expect(byId.get('src/games/petit-saut/worlds/names.ts::NAMES.jardin.name')).toMatchObject({ fr: 'Jardin doré', en: 'Golden garden' });

    // 3. spoken(SEP) in flipper/show.ts
    expect(byId.get('src/games/flipper/show.ts::SEP')).toMatchObject({ fr: ' ', en: ',', slot: 'format', codeBuilt: true });

    // 4. spokenOf builders in cube/voice.ts
    expect(byId.get('src/games/cube/voice.ts::START')).toMatchObject({ kind: 'voice' });
    expect(byId.get('src/games/cube/voice.ts::spokenOf.first.find')).toMatchObject({ kind: 'voice', codeBuilt: true });

    // 5. say() and CLUES in a-sa-place/words.ts
    const clue0 = byId.get('src/games/a-sa-place/words.ts::CLUES[0][0]');
    expect(clue0).toMatchObject({ kind: 'clue' });
    expect(extractClueMarkers(clue0!.fr as string).clues).toHaveLength(1);
    expect(byId.get('src/games/a-sa-place/words.ts::say.is.est')).toMatchObject({
      fr: 'La clé est sur la table.',
      en: 'The key is on the table.',
      codeBuilt: true,
    });

    // 6. partOf / orderOf / orderAloud in chacun-sa-part/texts.ts
    expect(byId.get('src/games/chacun-sa-part/texts.ts::order')).toMatchObject({ codeBuilt: true });
    expect(byId.get('src/games/chacun-sa-part/texts.ts::partOf.threeQuarters')).toMatchObject({
      fr: 'trois quarts',
      en: 'three quarters',
      codeBuilt: true,
    });
    expect(byId.get('src/games/chacun-sa-part/texts.ts::orderAloud.twoAndHalf')).toMatchObject({
      kind: 'voice',
      codeBuilt: true,
    });

    // 7. Inline { fr, en } records and shade() in theatre-des-ombres/walls.ts & stages.ts
    expect(byId.get('src/games/theatre-des-ombres/walls.ts::boat.shape')).toMatchObject({ fr: 'un bateau', en: 'a boat' });
    expect(byId.get('src/games/theatre-des-ombres/walls.ts::boat.shade.c0.v1')).toMatchObject({ codeBuilt: true });
    expect(byId.get('src/games/theatre-des-ombres/stages.ts::elephant.shape')).toMatchObject({ fr: 'un éléphant', en: 'an elephant' });
  });

  it('keeps touch side free of keyboard references on all extracted pairs and preserves clue marker parity', () => {
    for (const e of byId.values()) {
      if (e.kind === 'pair') {
        const fr = e.fr as [string, string];
        const en = e.en as [string, string];
        expect(KEYS_FR.test(fr[0]), e.id as string).toBe(false);
        expect(KEYS_EN.test(en[0]), e.id as string).toBe(false);
      }
      if (e.kind === 'clue') {
        const frM = extractClueMarkers(e.fr as string);
        const enM = extractClueMarkers(e.en as string);
        expect(frM.unbalanced, e.id as string).toBe(false);
        expect(enM.unbalanced, e.id as string).toBe(false);
        expect(frM.clues.length, e.id as string).toBe(enM.clues.length);
        expect(frM.spots.length, e.id as string).toBe(enM.spots.length);
      }
    }
  });

  it('writes valid JSONL batches that round-trip cleanly with check.mjs', () => {
    const appPath = join(testOut, 'app.jsonl');
    const sourceRecords = parseJsonl(readFileSync(appPath, 'utf8'), 'app.jsonl');
    const glossary = loadGlossary();
    const okTranslated = [
      { id: 'public/manifest.webmanifest::name', zh: '家庭小游戏' },
      { id: 'public/manifest.webmanifest::description', zh: '免费无广告的家庭小游戏，离线也能玩。' },
      { id: 'index.html::notice.message', zh: '页面暂时打不开。' },
      { id: 'index.html::notice.retry', zh: '重试' },
      { id: 'android/games.json::flipper.title', zh: '故事弹珠台' },
      { id: 'android/games.json::degringolade.title', zh: '极速卡丁车' },
      { id: 'android/games.json::la-barque-coincee.title', zh: '被困的小船' },
    ];
    expect(checkBatch(sourceRecords, okTranslated, glossary).ok).toBe(true);

    const badTranslated = okTranslated.map((item) =>
      item.id === 'index.html::notice.retry' ? { ...item, zh: '請重試' } : item,
    );
    const badRes = checkBatch(sourceRecords, badTranslated, glossary);
    expect(badRes.ok).toBe(false);
    expect(badRes.errors[0].id).toBe('index.html::notice.retry');
  });
});
