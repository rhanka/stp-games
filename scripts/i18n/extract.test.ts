import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkBatch, extractClueMarkers, KEYS_EN, KEYS_FR, loadGlossary, parseJsonl } from './check.mjs';
import { extractAll, walkPairedTree } from './extract.mjs';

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
  it('covers all 91 games plus shell, shared, and app with zero duplicates, empties, or failed functions', () => {
    expect(result.report.gamesCount).toBe(91);
    expect(result.report.perGroup.shell).toBeGreaterThan(400);
    expect(result.report.perGroup.shared).toBeGreaterThan(350);
    expect(result.report.perGroup.app).toBeGreaterThanOrEqual(9);
    expect(byId.size).toBe(result.report.totalEntries);

    const unexpected = result.report.unreachable.filter(
      (u) => u.category === 'function-invocation-failed' || u.category === 'uncovered-code-built' || u.category === 'unscanned-file',
    );
    expect(unexpected).toEqual([]);
    expect(result.report.audit.codeBuiltUncovered).toBe(0);
    expect(result.report.audit.unshapedArrayEntries).toBe(0);
    expect(result.report.audit.frEnMismatches).toBe(0);

    for (const b of result.batches) {
      expect(b.meta.type).toBe('meta');
      expect(b.entries.length).toBeLessThanOrEqual(70);
      expect(Array.isArray(b.meta.neverTranslate)).toBe(true);
      expect(b.meta.glossary).toBeDefined();
      expect(b.meta.register?.pronoun).toBe('你');
      for (const e of b.entries) {
        expect(JSON.stringify([e.fr, e.en, e.examples ?? []])).not.toMatch(/\b(?:undefined|NaN)\b|\[object /);
        const frEmpty = Array.isArray(e.fr) ? e.fr.every((s: unknown) => !s) : !e.fr;
        const enEmpty = Array.isArray(e.en) ? e.en.every((s: unknown) => !s) : !e.en;
        expect(frEmpty, e.id).toBe(false);
        expect(enEmpty, e.id).toBe(false);
        expect(typeof e.maxUnits, e.id).toBe('number');
      }
    }
  });

  it('extracts code-built functions with placeholders or full branch coverage and routes formatters/builders to unreachable', () => {
    // 1. spoken(both) in src/shell/account/texts.ts (with {backupsUntil} placeholder on withDate branch)
    expect(byId.get('src/shell/account/texts.ts::sectionTitle')).toMatchObject({ fr: 'Avis en ligne', en: 'Online feedback' });
    expect(byId.get('src/shell/account/texts.ts::withdrawnBody#withDate')).toMatchObject({
      branch: 'withDate',
      placeholders: [{ name: 'backupsUntil', samples: ['2026-06-15', '2027-08-22'] }],
    });
    expect(byId.get('src/shell/account/texts.ts::withdrawnBody#noDate')).toMatchObject({ branch: 'noDate' });

    // 2. spoken(data.texts) in petit-saut worlds
    expect(byId.get('src/games/petit-saut/worlds/jardin.ts::jardin.texts.ahead.meadow')).toBeDefined();
    expect(byId.get('src/games/petit-saut/worlds/beffroi.ts::beffroi.texts.giant')).toBeDefined();
    expect(byId.get('src/games/petit-saut/worlds/names.ts::NAMES.jardin.name')).toMatchObject({ fr: 'Jardin doré', en: 'Golden garden' });

    // 3. Pure formatters (flipper SEP, cube time, etc.) routed to unreachable
    expect(result.report.unreachable).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ file: 'src/games/flipper/show.ts', symbol: 'SEP', category: 'pure-formatter-in-code' }),
        expect.objectContaining({ file: 'src/games/cube/texts.ts', symbol: 'time', category: 'pure-formatter-in-code' }),
      ]),
    );

    // 4. cube voice & branches (no frozen single-colour or single-step collapses)
    expect(byId.get('src/games/cube/voice.ts::START')).toMatchObject({ kind: 'voice' });
    expect(byId.get('src/games/cube/texts.ts::key.piece#centre')).toMatchObject({ codeBuilt: true, branch: 'centre' });
    expect(byId.get('src/games/cube/texts.ts::key.piece#edge')).toMatchObject({ codeBuilt: true, branch: 'edge' });
    expect(byId.get('src/games/cube/texts.ts::key.piece#corner')).toMatchObject({ codeBuilt: true, branch: 'corner' });
    expect(byId.get('src/games/cube/texts.ts::where#two')).toMatchObject({ kind: 'voice', codeBuilt: true, branch: 'two' });
    expect(byId.get('src/games/cube/texts.ts::first.find#edge')).toMatchObject({ kind: 'voice', codeBuilt: true, branch: 'edge' });

    // 5. a-sa-place CLUES, yours (line-array), and say() routed to compositional-code-builder
    const clue0 = byId.get('src/games/a-sa-place/words.ts::CLUES[0][0]');
    expect(clue0).toMatchObject({ kind: 'clue' });
    expect(extractClueMarkers(clue0!.fr as string).clues).toHaveLength(1);
    expect(byId.get('src/games/a-sa-place/texts.ts::yours')).toMatchObject({
      kind: 'lines',
      codeBuilt: true,
    });
    expect(result.report.unreachable).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ file: 'src/games/a-sa-place/words.ts', symbol: 'say()', category: 'compositional-code-builder' }),
      ]),
    );

    // 6. chacun-sa-part atSlot/atGuest/won branches & missing template; order/partOf/orderAloud in unreachable
    expect(byId.get('src/games/chacun-sa-part/texts.ts::atSlot#topValue')).toMatchObject({
      fr: 'Nombre du haut : {value}.',
      branch: 'topValue',
    });
    expect(byId.get('src/games/chacun-sa-part/texts.ts::atSlot#bottomEmpty')).toMatchObject({
      fr: 'Nombre du bas : vide.',
      branch: 'bottomEmpty',
    });
    expect(byId.get('src/games/chacun-sa-part/texts.ts::atGuest#has')).toMatchObject({ branch: 'has' });
    expect(byId.get('src/games/chacun-sa-part/texts.ts::atGuest#empty')).toMatchObject({ branch: 'empty' });
    expect(byId.get('src/games/chacun-sa-part/texts.ts::won#allFirstTry')).toMatchObject({ branch: 'allFirstTry' });
    expect(byId.get('src/games/chacun-sa-part/texts.ts::won#someFirstTry')).toMatchObject({ branch: 'someFirstTry' });
    expect(byId.get('src/games/chacun-sa-part/texts.ts::won#noneFirstTry')).toMatchObject({ branch: 'noneFirstTry' });
    expect(byId.get('src/games/chacun-sa-part/texts.ts::missing')).toMatchObject({
      fr: 'Il manque {count} morceaux de cette taille.',
      codeBuilt: true,
    });
    expect(result.report.unreachable).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ file: 'src/games/chacun-sa-part/texts.ts', symbol: 'order', category: 'compositional-code-builder' }),
        expect.objectContaining({ file: 'src/games/chacun-sa-part/texts.ts', symbol: 'partOf()', category: 'compositional-code-builder' }),
        expect.objectContaining({ file: 'src/games/chacun-sa-part/texts.ts', symbol: 'orderAloud()', category: 'compositional-code-builder' }),
      ]),
    );

    // 7. Inline { fr, en } records and shade() in theatre-des-ombres/walls.ts & stages.ts
    expect(byId.get('src/games/theatre-des-ombres/walls.ts::boat.shape')).toMatchObject({ fr: 'un bateau', en: 'a boat' });
    expect(byId.get('src/games/theatre-des-ombres/walls.ts::boat.shade.c0.v1')).toMatchObject({ codeBuilt: true, branch: 'c0.v1' });
    expect(byId.get('src/games/theatre-des-ombres/stages.ts::elephant.shape')).toMatchObject({ fr: 'un éléphant', en: 'an elephant' });

    // 8. flipper status.ready is a pair with {ball}/{balls} placeholders and status slot
    expect(byId.get('src/games/flipper/texts.ts::status.ready')).toMatchObject({
      kind: 'pair',
      slot: 'status',
      codeBuilt: true,
      placeholders: [
        { name: 'ball', samples: [2, 4] },
        { name: 'balls', samples: [3, 5] },
      ],
    });
  });

  it('pairs the English chooser arrows with the shared French defaults', () => {
    for (const [key, fr, en] of [['previous', 'Précédent', 'Previous'], ['next', 'Suivant', 'Next']]) {
      expect(byId.get(`src/carousel/Carousel.tsx::labels.${key}`)).toMatchObject({ fr, en });
      expect(byId.get(`src/games/degringolade/texts.ts::chooser.${key}`)).toMatchObject({ fr, en });
    }
  });

  it('extracts the Flipper lock and keeps the checkout price as a placeholder', () => {
    expect(byId.get('src/games/flipper/selection/texts.ts::playLock.locked')).toMatchObject({
      fr: 'Cette table est verrouillée dans l’application.', en: 'This table is locked in the app.',
    });
    expect(byId.get('src/games/flipper/purchase/texts.ts::buy')).toMatchObject({
      fr: 'Ouvrir les huit autres tables pour {price}', en: 'Unlock eight more tables for {price}',
      slot: 'button', placeholders: [{ name: 'price', samples: ['0.20 CAD', '0.50 CAD'] }],
    });
  });

  it('extracts gamepad prompts and licence page copy, with samples for dynamic text', () => {
    expect(byId.get('src/core/gamepads.ts::padTexts.missingOne')).toMatchObject({
      codeBuilt: true,
      placeholders: [{ name: 'slot', samples: ['J1', 'J2'] }],
    });
    expect(byId.get('src/core/gamepads.ts::padTexts.allReady')).toMatchObject({ en: 'All controllers are ready.' });
    expect(byId.get('src/pwa/licences.ts::licencePages.gamesLabel')).toMatchObject({ en: 'Games licence' });
    expect(byId.get('src/pwa/licencesBuild.ts::packages.preact.role')).toMatchObject({ en: 'Web UI library (imported by the app shell and game screens).' });
    expect(byId.get('src/pwa/licencesBuild.ts::packages.exactHeading')).toMatchObject({ en: 'Exact licence text ({package} {version} · {file})' });
    const page = [...byId.values()].filter((entry) => entry.file === 'src/pwa/licencesBuild.ts');
    expect(page).toEqual(expect.arrayContaining([
      expect.objectContaining({ en: 'Licences and third-party notices · Family games' }),
      expect.objectContaining({ en: 'Read complete NOTICE (NOTICE.txt)' }),
    ]));
    expect([...byId.keys()].filter((id) => /licences\.ts::licencePages\.(?:file|\w+Anchor)$/.test(id))).toEqual([]);
  });

  it('classifies UI roles first, excludes narrative play.* from buttons, and never inflates button/option caps', () => {
    expect(byId.get('src/games/quatre-familles-de-mots/texts.ts::buttons.hint')).toMatchObject({ slot: 'button', maxUnits: 9.25 });
    expect(byId.get('src/games/cube/texts.ts::buttons.help')).toMatchObject({ slot: 'button', maxUnits: 9.25 });
    expect(byId.get('src/games/degringolade/texts.ts::options.help')).toMatchObject({ slot: 'option', maxUnits: 9.25 });
    expect(byId.get('src/games/cube/texts.ts::options.follow')).toMatchObject({ slot: 'option', maxUnits: 9.25, overLongSource: true });
    expect(byId.get('src/games/chacun-sa-part/texts.ts::levels.facile')).toMatchObject({ slot: 'option', maxUnits: 9.25, overLongSource: true });
    expect(byId.get('src/games/chacun-sa-part/texts.ts::levels.difficile')).toMatchObject({ slot: 'option', maxUnits: 9.25, overLongSource: true });
    expect(byId.get('src/games/bac-endormi/scenario.json::play.moves.canards.text')?.slot).not.toBe('button');

    for (const e of byId.values()) {
      if (/(?:^|\.)(?:buttons?|btn|tools)(?:\.|\[)/i.test(e.key as string)) {
        expect(e.slot, e.id as string).toBe('button');
      }
      if ((e.file as string).endsWith('scenario.json')) {
        expect(e.slot, e.id as string).not.toBe('button');
        expect(e.slot, e.id as string).not.toBe('option');
      }
      if (e.slot === 'button' || e.slot === 'option') {
        expect(e.maxUnits, e.id as string).toBeLessThanOrEqual(9.25);
      }
      if (e.slot === 'title') {
        expect(e.maxUnits, e.id as string).toBeLessThanOrEqual(12.95);
      }
    }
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

  it('records fr-en-mismatch unreachable entries for array length, missing keys, and type asymmetries', () => {
    const entries: unknown[] = [];
    const unreachable: Array<{ symbol: string; category: string; reason: string }> = [];
    const glossary = loadGlossary();
    walkPairedTree({
      group: 'demo',
      file: 'src/games/demo/texts.ts',
      fr: {
        shared: 'Bonjour',
        onlyFr: 'Seulement FR',
        list: ['Un', 'Deux', 'Trois'],
        shape: 'Chaîne',
        tutorial: [{ text: 'Étape 1', keys: 'Entrée' }],
      },
      en: {
        shared: 'Hello',
        onlyEn: 'Only EN',
        list: ['One', 'Two'],
        shape: ['String'],
        tutorial: [{ text: 'Step 1' }],
      },
      entries,
      unreachable,
      glossary,
    });
    const bySymbol = new Map(unreachable.map((u) => [u.symbol, u]));
    expect(bySymbol.get('onlyFr')).toMatchObject({ category: 'fr-en-mismatch' });
    expect(bySymbol.get('onlyEn')).toMatchObject({ category: 'fr-en-mismatch' });
    expect(bySymbol.get('list')).toMatchObject({ category: 'fr-en-mismatch' });
    expect(bySymbol.get('shape')).toMatchObject({ category: 'fr-en-mismatch' });
    expect(bySymbol.get('tutorial[0].keys')).toMatchObject({ category: 'fr-en-mismatch' });
    expect(unreachable).toHaveLength(5);
  });

  it('provides domain-typed placeholder samples without probe leaks, booleans, or generic Paires fallbacks', () => {
    const hintLinked = byId.get('src/games/quatre-familles-de-mots/texts.ts::hintLinked') as { placeholders?: Array<{ name: string; samples: unknown[] }> };
    expect(hintLinked?.placeholders?.find((p) => p.name === 'a')?.samples.every((s) => typeof s === 'string')).toBe(true);
    expect(hintLinked?.placeholders?.find((p) => p.name === 'b')?.samples.every((s) => typeof s === 'string')).toBe(true);
    const won = byId.get('src/games/quatre-familles-de-mots/texts.ts::won') as { placeholders?: Array<{ name: string; samples: unknown[] }> };
    expect(won?.placeholders?.find((p) => p.name === 'lastTitle')?.samples.every((s) => typeof s === 'string')).toBe(true);

    for (const e of byId.values()) {
      const phs = (e.placeholders as Array<{ name: string; samples: unknown[] }> | undefined) ?? [];
      for (const p of phs) {
        expect(p.samples.some((s) => typeof s === 'boolean'), `${e.id}:${p.name}`).toBe(false);
        expect(p.samples.includes('Paires'), `${e.id}:${p.name}`).toBe(false);
        expect(p.samples.includes('sample'), `${e.id}:${p.name}`).toBe(false);
      }
      expect(JSON.stringify(e.examples ?? []), e.id as string).not.toMatch(/\b(?:Xalpha|Ybeta|Zgamma|Wdelta)\b/i);
    }
  });

  it('writes valid JSONL batches that round-trip cleanly with check.mjs', () => {
    const appPath = join(testOut, 'app.jsonl');
    const sourceRecords = parseJsonl(readFileSync(appPath, 'utf8'), 'app.jsonl');
    const glossary = loadGlossary();
    const okTranslated = [
      { id: 'public/manifest.webmanifest::name', zh: '家庭小游戏' },
      { id: 'public/manifest.webmanifest::description', zh: '免费无广告的家庭小游戏，离线也能玩。' },
      { id: 'index.html::title', zh: '家庭小游戏' },
      { id: 'index.html::description', zh: '免费无广告的家庭小游戏。' },
      { id: 'index.html::notice.message', zh: '页面暂时打不开。' },
      { id: 'index.html::notice.retry', zh: '重试' },
      { id: 'android/games.json::flipper.title', zh: '故事弹珠台' },
      { id: 'android/games.json::degringolade.title', zh: '极速卡丁车' },
      { id: 'android/games.json::la-barque-coincee.title', zh: '被困的小船' },
    ];
    expect(checkBatch(sourceRecords, okTranslated, glossary).ok).toBe(true);

    // index.html::title is locked to 家庭小游戏
    const wrongTitle = okTranslated.map((item) =>
      item.id === 'index.html::title' ? { ...item, zh: '家庭游戏' } : item,
    );
    const wrongTitleRes = checkBatch(sourceRecords, wrongTitle, glossary);
    expect(wrongTitleRes.ok).toBe(false);
    expect(wrongTitleRes.errors[0].errors[0].code).toBe('glossary_mismatch');

    const badTranslated = okTranslated.map((item) =>
      item.id === 'index.html::notice.retry' ? { ...item, zh: '請重試' } : item,
    );
    const badRes = checkBatch(sourceRecords, badTranslated, glossary);
    expect(badRes.ok).toBe(false);
    expect(badRes.errors[0].id).toBe('index.html::notice.retry');
  });
});
