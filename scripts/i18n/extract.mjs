#!/usr/bin/env node
// Extracts all translatable FR+EN strings across games, shell, shared modules, and app metadata
// into game-grouped JSONL batches ready for Simplified Chinese translation and check.mjs validation.
// Node only (uses Node built-ins + existing vite SSR runner), zero new dependencies, no site build.
//
// Usage:
//   node scripts/i18n/extract.mjs [--out tmp/chinese/batches] [--json]

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer, createServerModuleRunner } from 'vite';
import { extractPlaceholders, KEYS_EN, KEYS_FR, loadGlossary, visualUnits } from './check.mjs';
import { BRANCH_EXPANSIONS, COMPOSITIONAL_BUILDERS, expandBranches, PURE_FORMATTERS, sampleFunction } from './samples.mjs';

const DEFAULT_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const DEFAULT_OUT = 'tmp/chinese/batches';
const MAX_BATCH_SIZE = 70;

/** Games hidden on Chinese shelves per Design §3 (chrome-only translation for direct links). */
const HIDDEN_GAMES = new Set(['le-message-code', 'mot-mystere', 'ecris-et-hop']);
/** Games requiring code/board/drawing adaptation alongside translation per Design §3. */
const ADAPTED_GAMES = new Set([
  'quatre-familles-de-mots',
  'a-sa-place',
  'chacun-sa-part',
  'paires',
  'theatre-des-ombres',
  'gare-en-retard',
]);
/** Keys in cube/texts.ts whose values are spoken aloud via cube/voice.ts (`Say` arrays/builders). */
const CUBE_VOICE_KEYS = new Set([
  'back', 'looking', 'looked', 'where', 'solved', 'done', 'puzzle', 'puzzleDone', 'puzzleOver', 'puzzleFar', 'daily',
  'first.centres', 'first.edges', 'first.corners', 'first.find', 'first.is',
]);

const isVoiceKeyInCube = (key) =>
  CUBE_VOICE_KEYS.has(key) || /^lesson\.[^.]+\.(?:watch|alone)$/.test(key);

/** Returns true if a 2-element string array represents a `[touch, keys]` Words pair. */
function isWordsPair(frVal, enVal, keyPath) {
  if (!Array.isArray(frVal) || !Array.isArray(enVal) || frVal.length !== 2 || enVal.length !== 2) return false;
  if (!frVal.every((s) => typeof s === 'string') || !enVal.every((s) => typeof s === 'string')) return false;
  if (frVal[0] === '' && enVal[0] === '' && (frVal[1] !== '' || enVal[1] !== '')) return true;
  if (frVal[1] === '' && enVal[1] === '' && (frVal[0] !== '' || enVal[0] !== '')) return true;
  if (KEYS_FR.test(frVal[1]) || KEYS_EN.test(enVal[1])) return true;
  if (/^tutorial\[\d+\]$/.test(keyPath)) return true;
  return false;
}

/** Detects entry-specific tokens that must survive verbatim in Chinese. */
function detectNeverTranslate(frText, enText, glossary) {
  const tokens = new Set();
  const frStr = Array.isArray(frText) ? frText.join(' ') : String(frText ?? '');
  const enStr = Array.isArray(enText) ? enText.join(' ') : String(enText ?? '');
  const both = `${frStr} ${enStr}`;

  for (const token of glossary?.neverTranslate?.tokens ?? []) {
    if (frStr.includes(token) && enStr.includes(token)) tokens.add(token);
  }
  for (const m of frStr.matchAll(/\b([A-Z0-9][A-Z0-9-]{1,})\b/g)) {
    const code = m[1];
    if (/[A-Z]/.test(code) && new RegExp(`\\b${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(enStr)) {
      tokens.add(code);
    }
  }
  for (const m of both.matchAll(/https?:\/\/\S+|\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g)) {
    tokens.add(m[0]);
  }
  return [...tokens].sort();
}

/** Computes semantic slot, visual-unit budget (`maxUnits`), and over-long source flag matching Design §6 limits. */
export function classifySlotAndBudget({ file, key, fr, en, kind, slot: forcedSlot, examples, glossary }) {
  const limits = glossary?.limits?.slots ?? {};
  const measureVal = (v) => (Array.isArray(v) ? Math.max(...v.map((s) => visualUnits(String(s ?? '')))) : visualUnits(String(v ?? '')));
  const frMax = measureVal(fr);
  const enMax = measureVal(en);
  const exMax = (examples ?? []).reduce((m, ex) => Math.max(m, measureVal(ex.fr), measureVal(ex.en)), 0);
  const srcMax = Math.max(frMax, enMax, exMax);
  const firstFr = (Array.isArray(fr) ? fr[0] : String(fr ?? '')).trim();
  const baseKey = key.replace(/#[^.]+$/, '');
  const last = baseKey.split('.').at(-1)?.replace(/\[\d+\]$/, '') ?? baseKey;
  const hasPlaceholder = /\{[A-Za-z_][A-Za-z0-9_]*\}/.test(firstFr);
  const looksLikeSentence = /[.!?。！？]$/.test(firstFr);

  const capped = (slot, cap, sourceFlagThreshold) => ({
    slot,
    maxUnits: cap,
    overLongSource: srcMax > sourceFlagThreshold,
  });

  if (forcedSlot === 'storeTitle') return capped('storeTitle', limits.storeTitle?.maxUnits ?? 25.9, 30);
  if (forcedSlot === 'storeShort') return capped('storeShort', limits.storeShort?.maxUnits ?? 70.3, 80);
  if (kind === 'voice' || forcedSlot === 'voice') return capped('voice', limits.voice?.maxUnits ?? 51.8, 64);
  if (kind === 'clue' || forcedSlot === 'clue') {
    const cleanLen = Math.max(
      visualUnits(String(fr ?? '').replace(/[{}[\]]/g, '')),
      visualUnits(String(en ?? '').replace(/[{}[\]]/g, '')),
    );
    return { slot: 'clue', maxUnits: Math.max(limits.message?.maxUnits ?? 62.9, Math.ceil(cleanLen * 1.15 * 10) / 10), overLongSource: false };
  }
  if (forcedSlot === 'format') return { slot: 'format', maxUnits: Math.max(4, Math.ceil(srcMax * 1.5)), overLongSource: false };
  if (forcedSlot === 'title') return capped('title', limits.title?.maxUnits ?? 12.95, 20);
  if (forcedSlot === 'button') return capped('button', limits.button?.maxUnits ?? 9.25, 18);
  if (forcedSlot === 'option') return capped('option', limits.option?.maxUnits ?? 9.25, 18);
  if (forcedSlot === 'tutorial') return capped('tutorial', limits.tutorial?.maxUnits ?? 55.5, 60);
  if (forcedSlot === 'status') return capped('status', limits.status?.maxUnits ?? 33.3, 36);
  if (forcedSlot === 'message') return capped('message', limits.message?.maxUnits ?? 62.9, 66);
  if (forcedSlot === 'summary' || forcedSlot === 'learning') {
    return { slot: forcedSlot, maxUnits: Math.max(limits.message?.maxUnits ?? 62.9, Math.ceil(srcMax * 1.15 * 10) / 10), overLongSource: false };
  }

  // Narrative scenario.json files: classify strictly by scenario schema (never brand `play.*` or `scenes.*` as buttons/options).
  if (file.endsWith('/scenario.json')) {
    if (baseKey === 'title') return capped('title', limits.title?.maxUnits ?? 12.95, 20);
    if (baseKey === 'goal') {
      return { slot: 'summary', maxUnits: Math.max(limits.message?.maxUnits ?? 62.9, Math.ceil(srcMax * 1.15 * 10) / 10), overLongSource: false };
    }
    if (/\.hints\./.test(baseKey)) return capped('hint', limits.hint?.maxUnits ?? 55.5, 60);
    if (srcMax <= 36) return { slot: 'status', maxUnits: limits.status?.maxUnits ?? 33.3, overLongSource: false };
    if (srcMax <= 66) return { slot: 'message', maxUnits: limits.message?.maxUnits ?? 62.9, overLongSource: false };
    return { slot: 'story', maxUnits: Math.ceil(srcMax * 1.15 * 10) / 10, overLongSource: false };
  }

  if (file.endsWith('/texts.ts') && baseKey === 'title') {
    return capped('title', limits.title?.maxUnits ?? 12.95, 20);
  }
  if (file === 'src/games/flipper/texts.ts' && /^tables\./.test(baseKey)) {
    return capped('title', limits.title?.maxUnits ?? 12.95, 20);
  }
  if (baseKey === 'summary' || baseKey === 'goal' || baseKey === 'description') {
    return { slot: 'summary', maxUnits: Math.max(limits.message?.maxUnits ?? 62.9, Math.ceil(srcMax * 1.15 * 10) / 10), overLongSource: false };
  }
  if (baseKey === 'learning') {
    return { slot: 'learning', maxUnits: Math.max(limits.message?.maxUnits ?? 62.9, Math.ceil(srcMax * 1.15 * 10) / 10), overLongSource: false };
  }
  if (/^rules\b/.test(baseKey)) {
    return { slot: 'rule', maxUnits: Math.max(limits.message?.maxUnits ?? 62.9, Math.ceil(srcMax * 1.15 * 10) / 10), overLongSource: false };
  }

  // 1. UI role FIRST: explicit button containers & button suffixes take precedence over hint/help keywords.
  const isButtonContainer = /(?:^|\.)(?:buttons?|btn|tools)(?:\.|\[)/i.test(baseKey)
    || (file === 'src/games/sudoku/texts.ts' && /^keys\./.test(baseKey))
    || (file === 'src/games/echecs/stories/school.ts' && /^hints\[\d+\]$/.test(baseKey))
    || (!/^msg/i.test(last) && /(?:Button|Btn)$/.test(last));
  if (isButtonContainer) {
    return capped('button', limits.button?.maxUnits ?? 9.25, 18);
  }

  // Non-control containers (status messages, hint explanations, parent settings, narrative feedback) are never buttons or options.
  const isNonControlContainer = /^(?:status|why|facts|ideas|refusals|news|reasons|bad|explain|trapNow|retry|to|timeUp|adult|settings|summary|now|closed|left|wait|page|reward|lesson|first|see|todo|turn|crash|draws|drawReasons|gifts|hintLine|hintShort|hintMsg|msg|hud|loose|final)\b/i.test(baseKey);

  // 2. UI role FIRST: explicit option containers & option labels (e.g. `options.help`, `levels.facile`, `helps.oui`).
  const isOptionContainer = !isNonControlContainer && (
    /(?:^|\.)(?:options?|levels?|modes?|views?|paces?|speeds?|sizes?|depth|grid|players?|categories|sorts|filters|brushes|creatures|motifs|stones|karts|pilots|circuits|machines|worlds|opponent|board|side|set|camera|party|lang|symbolModes|gauges)(?:\.|\[)/i.test(baseKey)
    || (file === 'src/games/degringolade/texts.ts' && /^helps\./.test(baseKey))
    || /^option[A-Z]/.test(baseKey)
    || (!baseKey.includes('.') && !baseKey.includes('[')
      && /^(?:view|mode|level|levels|speed|pace|size|difficulty|allAges|allShort|teens|adults|firstLevel|levelLabel|viewLabel|freeLabel|freeMoves|clock|age)$/i.test(baseKey)
      && !looksLikeSentence && !hasPlaceholder)
  );
  if (isOptionContainer) {
    return capped('option', limits.option?.maxUnits ?? 9.25, 18);
  }

  // 3. Tutorial & hint prose (short bare button labels like `hint: "Indice"` or `help: "Comment jouer"` stay `button`).
  if (/(?:^|\.)tutorial(?:\[|\.|$)/i.test(baseKey)) {
    return capped('tutorial', limits.tutorial?.maxUnits ?? 55.5, 60);
  }
  if (!baseKey.includes('.') && !baseKey.includes('[') && /^(?:hint|help|idea|hintsLabel)$/i.test(baseKey) && !looksLikeSentence && !hasPlaceholder && srcMax <= 18) {
    return capped('button', limits.button?.maxUnits ?? 9.25, 18);
  }
  if (/(?:^|\.)(?:helps?|hint(?:s|Msg|Line|Short)?|guide)(?:\[|\.|$)/i.test(baseKey)) {
    return capped('hint', limits.hint?.maxUnits ?? 55.5, 60);
  }

  // 4. Bare top-level button labels (never nested prose, never full sentences).
  const isStandaloneButton = !baseKey.includes('.') && !baseKey.includes('[')
    && /^(?:undo|serve|check|close|cancel|back|retry|pause|resume|restart|replay|play|playAgain|next|previous|finish|erase|confirm|submit|pass|skip|listen|pin|search|home|settings|all|one|five|pack|open|give|go|quit|install|update|showAll|backToGame|endSession|ruleList|nextLevel|rules|score|again)$/i.test(baseKey)
    && !looksLikeSentence && !hasPlaceholder && !/^(?:On|Tu|Il|Elle|Nous|Vous)\s/u.test(firstFr) && srcMax <= 26;
  if (isStandaloneButton) {
    return capped('button', limits.button?.maxUnits ?? 9.25, 18);
  }

  // 5. Default length-based prose budgets.
  if (srcMax <= 36) {
    return { slot: forcedSlot ?? 'status', maxUnits: limits.status?.maxUnits ?? 33.3, overLongSource: false };
  }
  if (srcMax <= 66) {
    return { slot: forcedSlot ?? 'message', maxUnits: limits.message?.maxUnits ?? 62.9, overLongSource: false };
  }
  return { slot: forcedSlot ?? 'story', maxUnits: Math.ceil(srcMax * 1.15 * 10) / 10, overLongSource: false };
}

/** Extracts option `id` and `value` strings from a game's `index.ts` so they join neverTranslate. */
function extractGameOptionValues(root, gameId) {
  const indexPath = join(root, 'src/games', gameId, 'index.ts');
  if (!existsSync(indexPath)) return [];
  const src = readFileSync(indexPath, 'utf8');
  const values = new Set();
  for (const m of src.matchAll(/\b(?:value|default):\s*'([a-z0-9_-]+)'/g)) values.add(m[1]);
  return [...values].sort();
}

/** Creates an isolated Vite SSR module runner that intercepts `spoken(both)` calls. */
async function createExtractorRunner(root) {
  const spokenLog = [];
  let activeFile = null;
  globalThis.__I18N_RECORD_SPOKEN = (both) => {
    spokenLog.push({ file: activeFile, both });
  };

  const i18nPath = join(root, 'src/core/i18n.ts').replaceAll('\\', '/');
  const i18nRaw = readFileSync(i18nPath, 'utf8');
  const i18nInstrumented = i18nRaw.replace(
    'export const spoken = <T>(both: Translated<T>): T => both[language];',
    'export const spoken = <T>(both: Translated<T>): T => { (globalThis as { __I18N_RECORD_SPOKEN?: (v: unknown) => void }).__I18N_RECORD_SPOKEN?.(both); return both[language]; };',
  );

  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, watch: null },
    optimizeDeps: { noDiscovery: true },
    oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
    plugins: [
      {
        name: 'i18n-extract-hooks',
        enforce: 'pre',
        resolveId(id) {
          if (/\.(?:css|webp|png|svg|woff2|jpg|jpeg)$/.test(id)) return '\0i18n-stub';
          return null;
        },
        load(id) {
          if (id === '\0i18n-stub') return 'export default "";';
          if (id.replaceAll('\\', '/') === i18nPath) return i18nInstrumented;
          return null;
        },
        transform(code, id) {
          if (id === join(root, 'src/core/gamepads.ts')) return `${code}\nexport { padTexts };`;
          if (id === join(root, 'src/pwa/licencesBuild.ts')) return `${code}\nexport { RUNTIME_PACKAGES };`;
          return null;
        },
      },
    ],
  });

  const runner = createServerModuleRunner(server.environments.ssr);
  return {
    async load(relPath) {
      const prev = activeFile;
      activeFile = relPath;
      const before = spokenLog.length;
      try {
        const mod = await runner.import(`/${relPath}`);
        const captured = spokenLog.slice(before).filter((item) => item.file === relPath).map((item) => item.both);
        return { mod, captured };
      } finally {
        activeFile = prev;
      }
    },
    async close() {
      delete globalThis.__I18N_RECORD_SPOKEN;
      await server.close();
    },
  };
}

/** Returns true when an entry is parent/adult/account/legal-facing rather than child-facing gameplay UI. */
function isParentFacingEntry(file, key) {
  if (/^src\/(?:pwa\/privacy\.ts|shell\/account\/|opinions\/|shell\/ratings\/|core\/profileSpaces\.ts)/.test(file)) return true;
  if (file === 'src/shell/learning/texts.ts' && /^(?:adult|settings)\./.test(key)) return true;
  if (file === 'src/shell/limits/texts.ts' && /^(?:page|summary)\./.test(key)) return true;
  return false;
}

/** Creates one normalized JSONL entry record. */
function makeEntry({ group, file, key, fr, en, kind = 'plain', slot, placeholders = [], examples, codeBuilt = false, inlineCode = false, branch, allowKeys = false, note, glossary }) {
  const frText = Array.isArray(fr) ? fr.join(' ') : String(fr ?? '');
  const enText = Array.isArray(en) ? en.join(' ') : String(en ?? '');

  // Merge literal `{name}` placeholders present in BOTH fr and en (for non-clue strings, e.g. `{n}` in echecs/school.ts).
  const phMap = new Map(placeholders.map((p) => [p.name, p]));
  if (kind !== 'clue') {
    const frPh = extractPlaceholders(frText);
    const enPh = extractPlaceholders(enText);
    for (const name of frPh) {
      if (enPh.includes(name) && !phMap.has(name)) {
        phMap.set(name, { name, samples: name === 'n' ? [3, 6] : ['词语'] });
      }
    }
  }
  const mergedPlaceholders = [...phMap.values()];
  const { slot: finalSlot, maxUnits, overLongSource } = classifySlotAndBudget({ file, key, fr, en, kind, slot, examples, glossary });
  const neverTranslate = detectNeverTranslate(fr, en, glossary);
  for (const p of mergedPlaceholders) {
    const token = `{${p.name}}`;
    if (!neverTranslate.includes(token)) neverTranslate.push(token);
  }

  const record = {
    type: 'entry',
    id: `${file}::${key}`,
    group,
    file,
    key,
    kind,
    slot: finalSlot,
    fr,
    en,
    maxUnits,
  };
  if (overLongSource) record.overLongSource = true;
  if (isParentFacingEntry(file, key)) record.audience = 'parent';
  if (mergedPlaceholders.length > 0) record.placeholders = mergedPlaceholders;
  if (examples && examples.length > 0) record.examples = examples;
  if (neverTranslate.length > 0) record.neverTranslate = neverTranslate;
  if (codeBuilt) record.codeBuilt = true;
  if (inlineCode) record.inlineCode = true;
  if (branch) record.branch = branch;
  if (allowKeys) record.allowKeys = true;
  if (note) record.note = note;
  return record;
}

/** Walks parallel `fr` and `en` values from a text module and emits JSONL entries (recording any FR/EN asymmetry). */
export function walkPairedTree({ group, file, fr, en, frParent = undefined, enParent = undefined, prefix = '', entries, unreachable, glossary, isCube = false, forceKind = undefined }) {
  const typeOfVal = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
  if (typeOfVal(fr) !== typeOfVal(en)) {
    unreachable.push({
      group,
      file,
      symbol: prefix || '(root)',
      category: 'fr-en-mismatch',
      reason: `Type mismatch between fr (${typeOfVal(fr)}) and en (${typeOfVal(en)}).`,
    });
    return;
  }

  if (typeof fr === 'string' && typeof en === 'string') {
    // Skip technical metadata fields like `lang: 'fr' | 'en'`, or file paths like `privacyPages.fr.file`.
    if (keyIsNonTranslatable(prefix, fr, en)) return;
    const kind = forceKind ?? (isCube && isVoiceKeyInCube(prefix) ? 'voice' : 'plain');
    entries.push(makeEntry({ group, file, key: prefix, fr, en, kind, glossary }));
    return;
  }

  if (typeof fr === 'function' && typeof en === 'function') {
    const fullKey = `${file}::${prefix}`;
    if (PURE_FORMATTERS[fullKey]) {
      unreachable.push({
        group,
        file,
        symbol: prefix,
        category: 'pure-formatter-in-code',
        reason: PURE_FORMATTERS[fullKey],
      });
      return;
    }
    if (COMPOSITIONAL_BUILDERS[fullKey]) {
      unreachable.push({
        group,
        file,
        symbol: prefix,
        category: 'compositional-code-builder',
        reason: COMPOSITIONAL_BUILDERS[fullKey],
      });
      return;
    }
    const inferFnKind = (frVal, enVal, explicitKind) => {
      if (explicitKind) return explicitKind;
      if (forceKind) return forceKind;
      if (isWordsPair(frVal, enVal, prefix)) return 'pair';
      if (isCube && isVoiceKeyInCube(prefix)) return 'voice';
      if (Array.isArray(frVal) && Array.isArray(enVal)) return 'lines';
      return 'plain';
    };
    if (BRANCH_EXPANSIONS[fullKey]) {
      const expanded = expandBranches(file, prefix, fr, en, { frParent, enParent });
      if (!expanded || !expanded.ok) {
        unreachable.push({
          group,
          file,
          symbol: prefix,
          category: 'uncovered-code-built',
          reason: expanded?.reason ?? 'branch expansion failed',
        });
        return;
      }
      for (const b of expanded.branches) {
        const kind = inferFnKind(b.fr, b.en, b.kind);
        entries.push(makeEntry({
          group,
          file,
          key: `${prefix}#${b.branch}`,
          fr: b.fr,
          en: b.en,
          kind,
          slot: b.slot,
          placeholders: b.placeholders,
          examples: b.examples,
          codeBuilt: true,
          branch: b.branch,
          allowKeys: b.allowKeys,
          note: 'Expanded branch of multi-case code-built function.',
          glossary,
        }));
      }
      return;
    }
    const sampled = sampleFunction(file, prefix, fr, en, { frParent, enParent });
    if (!sampled.ok) {
      unreachable.push({
        group,
        file,
        symbol: prefix,
        category: 'uncovered-code-built',
        reason: sampled.reason,
      });
      return;
    }
    const kind = inferFnKind(sampled.fr, sampled.en, sampled.kind);
    if (sampled.isConstant) {
      entries.push(makeEntry({
        group,
        file,
        key: prefix,
        fr: sampled.fr,
        en: sampled.en,
        kind,
        inlineCode: true,
        glossary,
      }));
      return;
    }
    if (!sampled.placeholders || sampled.placeholders.length === 0) {
      unreachable.push({
        group,
        file,
        symbol: prefix,
        category: 'uncovered-code-built',
        reason: 'Refused code-built function: produced no placeholders and no branch coverage.',
      });
      return;
    }
    entries.push(makeEntry({
      group,
      file,
      key: prefix,
      fr: sampled.fr,
      en: sampled.en,
      kind,
      slot: sampled.slot,
      placeholders: sampled.placeholders,
      examples: sampled.examples,
      codeBuilt: true,
      allowKeys: sampled.allowKeys,
      glossary,
    }));
    return;
  }

  if (Array.isArray(fr) && Array.isArray(en)) {
    if (fr.length !== en.length) {
      unreachable.push({
        group,
        file,
        symbol: prefix || '(root)',
        category: 'fr-en-mismatch',
        reason: `Array length mismatch between fr (${fr.length}) and en (${en.length}).`,
      });
    }
    if (isWordsPair(fr, en, prefix)) {
      entries.push(makeEntry({ group, file, key: prefix, fr, en, kind: 'pair', glossary }));
      return;
    }
    if (isCube && isVoiceKeyInCube(prefix) && fr.length === en.length && fr.every((s) => typeof s === 'string') && en.every((s) => typeof s === 'string')) {
      entries.push(makeEntry({ group, file, key: prefix, fr, en, kind: 'voice', slot: 'voice', glossary }));
      return;
    }
    const len = Math.min(fr.length, en.length);
    for (let i = 0; i < len; i++) {
      const itemKey = prefix ? `${prefix}[${i}]` : `[${i}]`;
      // Tutorial step object `{ text, keys, ... }` -> pair when `keys` is present.
      if (
        fr[i] && en[i] && typeof fr[i] === 'object' && !Array.isArray(fr[i])
        && typeof fr[i].text === 'string' && typeof en[i].text === 'string'
      ) {
        const frHasKeys = typeof fr[i].keys === 'string';
        const enHasKeys = typeof en[i].keys === 'string';
        if (frHasKeys !== enHasKeys) {
          unreachable.push({
            group,
            file,
            symbol: `${itemKey}.keys`,
            category: 'fr-en-mismatch',
            reason: `Tutorial step "keys" present on only one side (fr=${frHasKeys}, en=${enHasKeys}).`,
          });
        }
        if (frHasKeys && enHasKeys) {
          entries.push(makeEntry({
            group,
            file,
            key: itemKey,
            fr: [fr[i].text, fr[i].keys],
            en: [en[i].text, en[i].keys],
            kind: 'pair',
            slot: 'tutorial',
            glossary,
          }));
        } else {
          entries.push(makeEntry({
            group,
            file,
            key: `${itemKey}.text`,
            fr: fr[i].text,
            en: en[i].text,
            kind: 'plain',
            slot: 'tutorial',
            glossary,
          }));
        }
        continue;
      }
      walkPairedTree({ group, file, fr: fr[i], en: en[i], frParent: fr, enParent: en, prefix: itemKey, entries, unreachable, glossary, isCube, forceKind });
    }
    return;
  }

  if (fr && en && typeof fr === 'object' && typeof en === 'object') {
    for (const k of Object.keys(fr)) {
      const childKey = prefix ? `${prefix}.${k}` : k;
      if (!(k in en)) {
        unreachable.push({
          group,
          file,
          symbol: childKey,
          category: 'fr-en-mismatch',
          reason: 'Key present in fr but missing in en.',
        });
        continue;
      }
      walkPairedTree({ group, file, fr: fr[k], en: en[k], frParent: fr, enParent: en, prefix: childKey, entries, unreachable, glossary, isCube, forceKind });
    }
    for (const k of Object.keys(en)) {
      if (!(k in fr)) {
        const childKey = prefix ? `${prefix}.${k}` : k;
        unreachable.push({
          group,
          file,
          symbol: childKey,
          category: 'fr-en-mismatch',
          reason: 'Key present in en but missing in fr.',
        });
      }
    }
  }
}

function keyIsNonTranslatable(key, fr, en) {
  if ((key === 'lang' || key.endsWith('.lang')) && fr === 'fr' && en === 'en') return true;
  if (key.endsWith('.tray') && fr.includes('|')) return true;
  if (key.endsWith('.file') && /\.html$/i.test(fr) && /\.html$/i.test(en)) return true;
  return false;
}

/** Extracts all `{ fr, en }` leaves from an escape game `scenario.json` (matching narrative/texts.ts + complete audit). */
function extractScenarioJson({ root, gameId, entries, unreachable, glossary }) {
  const rel = `src/games/${gameId}/scenario.json`;
  const data = JSON.parse(readFileSync(join(root, rel), 'utf8'));
  const found = [];
  const walk = (node, path) => {
    if (!node || typeof node !== 'object') return;
    const hasFr = typeof node.fr === 'string';
    const hasEn = typeof node.en === 'string';
    if (hasFr && hasEn) {
      found.push({ key: path, fr: node.fr, en: node.en });
      return;
    }
    if (hasFr !== hasEn) {
      unreachable.push({
        group: gameId,
        file: rel,
        symbol: path || '(root)',
        category: 'fr-en-mismatch',
        reason: `Scenario leaf has only ${hasFr ? 'fr' : 'en'} string.`,
      });
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item, idx) => {
        const label = item && typeof item === 'object' && typeof item.id === 'string' ? item.id : String(idx);
        walk(item, path ? `${path}.${label}` : label);
      });
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      walk(v, path ? `${path}.${k}` : k);
    }
  };
  walk(data, '');
  const seenKeys = new Map();
  for (const item of found) {
    const n = seenKeys.get(item.key) ?? 0;
    seenKeys.set(item.key, n + 1);
    const uniqueKey = n === 0 ? item.key : `${item.key}#${n}`;
    entries.push(makeEntry({ group: gameId, file: rel, key: uniqueKey, fr: item.fr, en: item.en, kind: 'plain', glossary }));
  }
  return {
    title: data.title,
    summary: data.goal,
  };
}

/** Extracts inline `{ fr: '...', en: '...' }` object literals or string arrays from source code. */
function extractInlineFrEnFromSource(code) {
  const results = [];
  // 1. Named const `const NAME = { fr: [...], en: [...] }` or `const NAME = { fr: '...', en: '...' }`
  const namedPairRe = /(?:export\s+)?const\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s*:\s*[^=]+)?\s*=\s*\{\s*fr\s*:\s*(\[[\s\S]*?\]|'[^'\\]*(?:\\.[^'\\]*)*'|"[^"\\]*(?:\\.[^"\\]*)*")\s*,\s*en\s*:\s*(\[[\s\S]*?\]|'[^'\\]*(?:\\.[^'\\]*)*'|"[^"\\]*(?:\\.[^"\\]*)*")\s*,?\s*\}/g;
  for (const m of code.matchAll(namedPairRe)) {
    const [, name, frLit, enLit] = m;
    const fr = parseLiteral(frLit);
    const en = parseLiteral(enLit);
    if (fr !== null && en !== null) results.push({ key: name, fr, en });
  }
  // 2. Keyed object entries `key: { fr: '...', en: '...' }`
  const keyedPairRe = /\b([A-Za-z_][A-Za-z0-9_]*)\s*:\s*\{\s*fr\s*:\s*('[^'\\]*(?:\\.[^'\\]*)*'|"[^"\\]*(?:\\.[^"\\]*)*")\s*,\s*en\s*:\s*('[^'\\]*(?:\\.[^'\\]*)*'|"[^"\\]*(?:\\.[^"\\]*)*")\s*,?\s*\}/g;
  const seenKeys = new Set(results.map((r) => r.key));
  for (const m of code.matchAll(keyedPairRe)) {
    const [, name, frLit, enLit] = m;
    if (seenKeys.has(name)) continue;
    const fr = parseLiteral(frLit);
    const en = parseLiteral(enLit);
    if (fr !== null && en !== null) {
      seenKeys.add(name);
      results.push({ key: name, fr, en });
    }
  }
  return results;
}

function parseLiteral(lit) {
  const trimmed = lit.trim();
  if (trimmed.startsWith('[')) {
    const items = [];
    for (const m of trimmed.matchAll(/'([^'\\]*(?:\\.[^'\\]*)*)'|"([^"\\]*(?:\\.[^"\\]*)*)"/g)) {
      items.push(unescapeJsString(m[1] ?? m[2]));
    }
    return items.length > 0 ? items : null;
  }
  if ((trimmed.startsWith("'") && trimmed.endsWith("'")) || (trimmed.startsWith('"') && trimmed.endsWith('"'))) {
    return unescapeJsString(trimmed.slice(1, -1));
  }
  return null;
}

function unescapeJsString(s) {
  return s.replace(/\\(['"\\nrt])/g, (_, ch) => ({ n: '\n', r: '\r', t: '\t' }[ch] ?? ch));
}

/** Extracts special code-built strings named in C3 and audited non-standard files. */
async function extractSpecialGameFiles({ root, runner, gameId, entries, unreachable, glossary, visitedFiles }) {
  // 1. Escape game index.ts `learning`
  const indexRel = `src/games/${gameId}/index.ts`;
  if (existsSync(join(root, indexRel))) {
    const src = readFileSync(join(root, indexRel), 'utf8');
    if (src.includes('narrativeGame(')) {
      const pairs = extractInlineFrEnFromSource(src);
      const learning = pairs.find((p) => p.key === 'learning');
      if (learning) {
        visitedFiles.add(indexRel);
        entries.push(makeEntry({ group: gameId, file: indexRel, key: 'learning', fr: learning.fr, en: learning.en, slot: 'learning', glossary }));
      }
    }
  }

  // 2. a-sa-place/words.ts (C3: CLUES, ASIDES, PLAIN/PAIRED, PLACES/WAYS/NEARBY, and say() builders)
  if (gameId === 'a-sa-place') {
    const rel = 'src/games/a-sa-place/words.ts';
    visitedFiles.add(rel);
    const { mod } = await runner.load(rel);
    const src = readFileSync(join(root, rel), 'utf8');

    // Things (PLAIN + PAIRED)
    for (const thing of mod.THINGS) {
      const fr = mod.the(thing, 'fr').replace(/^(?:le |la |l’)/, '');
      const en = mod.the(thing, 'en').replace(/^the /, '');
      entries.push(makeEntry({ group: gameId, file: rel, key: `things.${thing}`, fr, en, slot: 'option', codeBuilt: true, branch: thing, glossary }));
    }
    // Places & spatial relations via placeWords
    for (const spot of mod.SPOTS) {
      entries.push(makeEntry({
        group: gameId,
        file: rel,
        key: `placeWords.${spot}`,
        fr: mod.placeWords(spot, 'fr'),
        en: mod.placeWords(spot, 'en'),
        slot: 'status',
        codeBuilt: true,
        branch: spot,
        glossary,
      }));
    }
    // NEARBY phrases from source
    const nearbyMatch = src.match(/const NEARBY[\s\S]*?fr:\s*\{([^}]+)\}[\s\S]*?en:\s*\{([^}]+)\}/);
    if (nearbyMatch) {
      const parseMap = (body) => Object.fromEntries([...body.matchAll(/(\w+)\s*:\s*'([^']+)'/g)].map(([, k, v]) => [k, v]));
      const frN = parseMap(nearbyMatch[1]);
      const enN = parseMap(nearbyMatch[2]);
      for (const k of Object.keys(frN)) {
        entries.push(makeEntry({ group: gameId, file: rel, key: `NEARBY.${k}`, fr: frN[k], en: enN[k], slot: 'option', codeBuilt: true, branch: k, glossary }));
      }
    }
    // ASIDES
    mod.ASIDES.fr.forEach((fr, i) => {
      entries.push(makeEntry({ group: gameId, file: rel, key: `ASIDES[${i}]`, fr, en: mod.ASIDES.en[i], glossary }));
    });
    // CLUES (preserving {clue} and [spot] markers with kind: 'clue')
    mod.CLUES.forEach((clue, i) => {
      clue.fr.forEach((frLine, p) => {
        entries.push(makeEntry({
          group: gameId,
          file: rel,
          key: `CLUES[${i}][${p}]`,
          fr: frLine,
          en: clue.en[p],
          kind: 'clue',
          note: `Riddle for spot=${clue.spot}, fits=${clue.fits.join('/')}. Keep exact count of {clue} and [spot] markers.`,
          glossary,
        }));
      });
    });
    // say() dynamically combines classifiers, verbs, pronouns, and postpositions -> code adaptation per Design §3.
    unreachable.push({
      group: gameId,
      file: rel,
      symbol: 'say()',
      category: 'compositional-code-builder',
      count: '13 sentence patterns',
      reason: 'Dynamic spatial sentence builder requiring Chinese classifiers and postpositions in code per Design §3 (nouns, places, NEARBY, ASIDES, and CLUES are extracted).',
    });
  }

  // 3. chacun-sa-part/texts.ts extra builders (GUEST_NAMES extracted; partOf/orderAloud routed to code per Design §3)
  if (gameId === 'chacun-sa-part') {
    const rel = 'src/games/chacun-sa-part/texts.ts';
    const { mod } = await runner.load(rel);
    const guests = ['lapin', 'renard', 'ours', 'chat', 'souris', 'herisson', 'chouette', 'grenouille'];
    for (const g of guests) {
      entries.push(makeEntry({
        group: gameId,
        file: rel,
        key: `GUEST_NAMES.${g}`,
        fr: mod.the(g, 'fr'),
        en: mod.the(g, 'en'),
        slot: 'option',
        codeBuilt: true,
        branch: g,
        glossary,
      }));
    }
    unreachable.push(
      {
        group: gameId,
        file: rel,
        symbol: 'partOf()',
        category: 'compositional-code-builder',
        reason: 'Denominator-first fraction phrase builder (e.g. 四分之三, 一半, 一个半); implemented in Chinese code per Design §3.',
      },
      {
        group: gameId,
        file: rel,
        symbol: 'orderAloud()',
        category: 'compositional-code-builder',
        reason: 'Spoken multi-food fraction order builder (no digits, Chinese classifiers & denominator-first fractions); implemented in code per Design §3.',
      },
    );
  }

  // 4. voice.ts across the 5 voice games
  const voiceRel = `src/games/${gameId}/voice.ts`;
  if (existsSync(join(root, voiceRel))) {
    visitedFiles.add(voiceRel);
    const src = readFileSync(join(root, voiceRel), 'utf8');
    const inlinePairs = extractInlineFrEnFromSource(src);
    for (const p of inlinePairs) {
      if (p.key === 'NAMES' && gameId === 'avant-la-pluie') {
        // Emit all 4 complete spoken turn-intro sentences from taskOf() (one branch per helper).
        if (Array.isArray(p.fr) && Array.isArray(p.en)) {
          const helperIds = ['lapin', 'ours', 'chat', 'canard'];
          p.fr.forEach((frName, i) => {
            const branch = helperIds[i] ?? `helper${i}`;
            entries.push(makeEntry({
              group: gameId,
              file: voiceRel,
              key: `taskOf.turn#${branch}`,
              fr: `C’est ${frName} de jouer.`,
              en: `It is the turn of ${p.en[i]}.`,
              kind: 'voice',
              slot: 'voice',
              codeBuilt: true,
              branch,
              note: 'Complete spoken turn-announcement sentence for each helper in taskOf().',
              glossary,
            }));
          });
        }
        continue;
      }
      if (p.key === 'NAMES' || p.key === 'THEN') {
        if (Array.isArray(p.fr) && Array.isArray(p.en)) {
          p.fr.forEach((frItem, i) => {
            entries.push(makeEntry({
              group: gameId,
              file: voiceRel,
              key: `${p.key}[${i}]`,
              fr: frItem,
              en: p.en[i],
              kind: 'plain',
              slot: 'status',
              inlineCode: true,
              note: 'Voice sentence fragment composed in voice.ts (no digits).',
              glossary,
            }));
          });
        }
        continue;
      }
      entries.push(makeEntry({
        group: gameId,
        file: voiceRel,
        key: p.key,
        fr: p.fr,
        en: p.en,
        kind: 'voice',
        slot: 'voice',
        glossary,
      }));
    }
  }

  // 5. petit-saut/worlds/* (C3: spoken(data.texts) + worlds/names.ts)
  if (gameId === 'petit-saut') {
    const namesRel = 'src/games/petit-saut/worlds/names.ts';
    visitedFiles.add(namesRel);
    const { mod: namesMod } = await runner.load(namesRel);
    for (const [worldId, pair] of Object.entries(namesMod.NAMES)) {
      walkPairedTree({ group: gameId, file: namesRel, fr: pair.fr, en: pair.en, prefix: `NAMES.${worldId}`, entries, unreachable, glossary });
    }
    const worldFiles = ['jardin', 'village', 'port', 'vallee', 'marche', 'toits', 'midi', 'beffroi'];
    for (const w of worldFiles) {
      const rel = `src/games/petit-saut/worlds/${w}.ts`;
      if (!existsSync(join(root, rel))) continue;
      visitedFiles.add(rel);
      const { mod } = await runner.load(rel);
      const worldObj = mod[w];
      if (worldObj?.texts?.fr && worldObj?.texts?.en) {
        walkPairedTree({
          group: gameId,
          file: rel,
          fr: worldObj.texts.fr,
          en: worldObj.texts.en,
          prefix: `${w}.texts`,
          entries,
          unreachable,
          glossary,
        });
      }
    }
  }

  // 6. flipper: selection/texts.ts, stories/*.ts, show.ts SEP (C3!)
  if (gameId === 'flipper') {
    const selRel = 'src/games/flipper/selection/texts.ts';
    visitedFiles.add(selRel);
    const { mod: selMod, captured: selCap } = await runner.load(selRel);
    const selPair = selMod.fr && selMod.en ? { fr: selMod.fr, en: selMod.en } : selCap[0];
    if (selPair) walkPairedTree({ group: gameId, file: selRel, fr: selPair.fr, en: selPair.en, entries, unreachable, glossary });

    const storiesDir = join(root, 'src/games/flipper/stories');
    for (const name of readdirSync(storiesDir).filter((f) => f.endsWith('.ts') && f !== 'index.ts').sort()) {
      const rel = `src/games/flipper/stories/${name}`;
      visitedFiles.add(rel);
      const { mod } = await runner.load(rel);
      if (mod.fr && mod.en) {
        walkPairedTree({ group: gameId, file: rel, fr: mod.fr, en: mod.en, entries, unreachable, glossary });
      }
    }
    visitedFiles.add('src/games/flipper/stories/index.ts');

    const showRel = 'src/games/flipper/show.ts';
    visitedFiles.add(showRel);
    unreachable.push({
      group: gameId,
      file: showRel,
      symbol: 'SEP',
      category: 'pure-formatter-in-code',
      reason: 'Thousands separator (` ` vs `,`) in floating score gain; locale formatting in code.',
    });
  }

  // 7. theatre-des-ombres/walls.ts & stages.ts (C3: inline { fr, en } records + shade() functions)
  if (gameId === 'theatre-des-ombres') {
    for (const fileName of ['stages.ts', 'walls.ts']) {
      const rel = `src/games/theatre-des-ombres/${fileName}`;
      visitedFiles.add(rel);
      const { mod } = await runner.load(rel);
      const stages = fileName === 'stages.ts' ? { elephant: mod.elephant } : mod.walls;
      for (const [stageName, stage] of Object.entries(stages)) {
        entries.push(makeEntry({ group: gameId, file: rel, key: `${stageName}.shape`, fr: stage.shape.fr, en: stage.shape.en, slot: 'option', glossary }));
        entries.push(makeEntry({ group: gameId, file: rel, key: `${stageName}.outline`, fr: stage.outline.fr, en: stage.outline.en, glossary }));
        stage.controls.forEach((ctrl, ci) => {
          entries.push(makeEntry({ group: gameId, file: rel, key: `${stageName}.controls[${ci}].name`, fr: ctrl.name.fr, en: ctrl.name.en, slot: 'status', glossary }));
          ctrl.ends?.forEach((end, ei) => {
            entries.push(makeEntry({ group: gameId, file: rel, key: `${stageName}.controls[${ci}].ends[${ei}]`, fr: end.fr, en: end.en, slot: 'status', glossary }));
          });
          ctrl.says.forEach((say, si) => {
            entries.push(makeEntry({ group: gameId, file: rel, key: `${stageName}.controls[${ci}].says[${si}]`, fr: say.fr, en: say.en, glossary }));
          });
        });
        // Exhaustively sample every distinct shade(pose, control) output for each control!
        const seenShades = new Set();
        stage.controls.forEach((ctrl, ci) => {
          for (let v = 0; v < ctrl.says.length; v++) {
            const pose = [...stage.start];
            pose[ci] = v;
            const out = stage.shade(pose, ci);
            if (!out?.fr || !out?.en) continue;
            const sig = `${out.fr}\0${out.en}`;
            if (seenShades.has(sig)) continue;
            seenShades.add(sig);
            entries.push(makeEntry({
              group: gameId,
              file: rel,
              key: `${stageName}.shade.c${ci}.v${v}`,
              fr: out.fr,
              en: out.en,
              examples: [{ args: [pose, ci], fr: out.fr, en: out.en }],
              codeBuilt: true,
              branch: `c${ci}.v${v}`,
              glossary,
            }));
          }
          // Also check binary toggle combinations (e.g. sun open=0/1 x side=0/1)
          if (stage.controls.length === 2 && stage.controls[0].says.length <= 2 && stage.controls[1].says.length <= 2) {
            for (let a = 0; a < stage.controls[0].says.length; a++) {
              for (let b = 0; b < stage.controls[1].says.length; b++) {
                const out = stage.shade([a, b], ci);
                if (!out?.fr || !out?.en) continue;
                const sig = `${out.fr}\0${out.en}`;
                if (seenShades.has(sig)) continue;
                seenShades.add(sig);
                entries.push(makeEntry({
                  group: gameId,
                  file: rel,
                  key: `${stageName}.shade.c${ci}.p${a}_${b}`,
                  fr: out.fr,
                  en: out.en,
                  examples: [{ args: [[a, b], ci], fr: out.fr, en: out.en }],
                  codeBuilt: true,
                  branch: `c${ci}.p${a}_${b}`,
                  glossary,
                }));
              }
            }
          }
        });
      }
    }
  }

  // 8. avis-de-beau-temps/Overlay.tsx
  if (gameId === 'avis-de-beau-temps') {
    const rel = 'src/games/avis-de-beau-temps/Overlay.tsx';
    visitedFiles.add(rel);
    const { captured } = await runner.load(rel);
    for (const pair of captured) {
      if (pair?.fr && pair?.en) walkPairedTree({ group: gameId, file: rel, fr: pair.fr, en: pair.en, entries, unreachable, glossary });
    }
  }

  // 9. echecs/stories/school.ts
  if (gameId === 'echecs') {
    const rel = 'src/games/echecs/stories/school.ts';
    visitedFiles.add(rel);
    const { mod } = await runner.load(rel);
    if (mod.fr && mod.en) walkPairedTree({ group: gameId, file: rel, fr: mod.fr, en: mod.en, entries, unreachable, glossary });
  }

  // 10. labyrinthe/words.ts
  if (gameId === 'labyrinthe') {
    const rel = 'src/games/labyrinthe/words.ts';
    visitedFiles.add(rel);
    const { captured } = await runner.load(rel);
    for (const pair of captured) {
      if (pair?.fr && pair?.en) walkPairedTree({ group: gameId, file: rel, fr: pair.fr, en: pair.en, entries, unreachable, glossary });
    }
  }

  // 11. verger/levels.ts (44 level names via spoken spy)
  if (gameId === 'verger') {
    const rel = 'src/games/verger/levels.ts';
    visitedFiles.add(rel);
    const { captured } = await runner.load(rel);
    captured.forEach((pair, idx) => {
      if (typeof pair?.fr === 'string' && typeof pair?.en === 'string') {
        entries.push(makeEntry({ group: gameId, file: rel, key: `SPECS[${idx}].name`, fr: pair.fr, en: pair.en, slot: 'title', glossary }));
      }
    });
  }

  // 12. degringolade: kartMachines.ts, selection.ts, Selection.tsx
  if (gameId === 'degringolade') {
    const kmRel = 'src/games/degringolade/kartMachines.ts';
    visitedFiles.add(kmRel);
    const { mod: kmMod } = await runner.load(kmRel);
    for (const [id, item] of Object.entries(kmMod.MACHINES)) {
      entries.push(makeEntry({ group: gameId, file: kmRel, key: `MACHINES.${id}`, fr: item.fr, en: item.en, slot: 'option', glossary }));
    }

    const selTsRel = 'src/games/degringolade/selection.ts';
    visitedFiles.add(selTsRel);
    const selTsSrc = readFileSync(join(root, selTsRel), 'utf8');
    let actIdx = 0;
    for (const m of selTsSrc.matchAll(/label:\s*french\s*\?\s*'([^']+)'\s*:\s*'([^']+)'/g)) {
      entries.push(makeEntry({ group: gameId, file: selTsRel, key: `endActions[${actIdx++}]`, fr: m[1], en: m[2], slot: 'button', inlineCode: true, glossary }));
    }

    const selTsxRel = 'src/games/degringolade/Selection.tsx';
    visitedFiles.add(selTsxRel);
    const selTsxSrc = readFileSync(join(root, selTsxRel), 'utf8');
    const wordsMatch = selTsxSrc.match(/const words = fr \? \{([\s\S]*?)\} : \{([\s\S]*?)\};/);
    if (wordsMatch) {
      const parseObj = (body) => Object.fromEntries([...body.matchAll(/(\w+)\s*:\s*'([^']+)'/g)].map(([, k, v]) => [k, v]));
      const frW = parseObj(wordsMatch[1]);
      const enW = parseObj(wordsMatch[2]);
      for (const k of Object.keys(frW)) {
        if (k in enW) {
          const slot = ['choose', 'go', 'change', 'back', 'lap'].includes(k) ? 'button' : 'status';
          entries.push(makeEntry({ group: gameId, file: selTsxRel, key: `words.${k}`, fr: frW[k], en: enW[k], slot, inlineCode: true, glossary }));
        }
      }
    }
  }
}

/** Extracts the licence page copy. Linked texts are reproduced verbatim by the build. */
async function extractLicences({ root, runner, entries, glossary, visitedFiles }) {
  const pages = 'src/pwa/licences.ts';
  visitedFiles.add(pages);
  const { mod: { licencePages } } = await runner.load(pages);
  const add = (file, key, fr, en, extra = {}) => entries.push(makeEntry({ group: 'shell', file, key, fr, en, glossary, ...extra }));
  for (const key of ['label', 'gamesLabel', 'noticesLabel']) {
    add(pages, `licencePages.${key}`, licencePages.fr[key], licencePages.en[key]);
  }

  const file = 'src/pwa/licencesBuild.ts';
  visitedFiles.add(file);
  const { mod: { RUNTIME_PACKAGES } } = await runner.load(file);
  const headings = new Set();
  for (const pkg of RUNTIME_PACKAGES) {
    add(file, `packages.${pkg.name}.role`, pkg.role.fr, pkg.role.en);
    for (const extra of [...(pkg.extras ?? []), ...(pkg.firstPart ? [pkg.firstPart] : [])]) {
      if (headings.has(extra.heading.fr)) continue;
      headings.add(extra.heading.fr);
      add(file, `packages.${pkg.name}.${extra.file}.heading`, extra.heading.fr, extra.heading.en);
    }
  }
  const source = readFileSync(join(root, file), 'utf8');
  const page = source.slice(source.indexOf('function renderHtml('), source.indexOf('export async function buildLicenceAssets('));
  // Paths, anchors and the other language's name are outside these pairs of string literals.
  const literal = String.raw`'((?:\\.|[^'\\])*)'`;
  const pairs = [...page.matchAll(new RegExp(String.raw`\bfr\s*\?\s*${literal}\s*:\s*${literal}`, 'g'))];
  for (const [index, [, fr, en]] of pairs.entries()) {
    add(file, `renderHtml.text[${index}]`, unescapeJsString(fr), unescapeJsString(en), { inlineCode: true });
  }
  const exact = /fr: `(Texte exact [^`]+)`,\s*en: `(Exact licence text [^`]+)`/.exec(source);
  if (!exact) throw new Error(`${file}: missing the exact licence heading`);
  const template = (text) => text.replaceAll('${manifest.name}', '{package}').replaceAll('${manifest.version}', '{version}').replaceAll('${licenseName}', '{file}');
  add(file, 'packages.exactHeading', template(exact[1]), template(exact[2]), {
    codeBuilt: true,
    placeholders: [
      { name: 'package', samples: ['preact'] },
      { name: 'version', samples: ['11.3.0'] },
      { name: 'file', samples: ['LICENSE'] },
    ],
  });
}

/** Extracts shell, shared, and app-level texts. */
async function extractNonGameGroups({ root, runner, groups, unreachable, glossary, visitedFiles }) {
  // --- SHELL ---
  const shellEntries = [];
  const shellModules = [
    'src/shell/pageTexts.ts',
    'src/shell/startTexts.ts',
    'src/shell/roundTexts.ts',
    'src/shell/imageTexts.ts',
    'src/shell/account/texts.ts', // C3: spoken(both)
    'src/shell/catalogue/texts.ts',
    'src/shell/learning/texts.ts',
    'src/shell/limits/texts.ts',
    'src/shell/loading/texts.ts',
    'src/shell/ratings/texts.ts',
    'src/shell/sound/texts.ts',
    'src/shell/LevelMap.tsx',
  ];
  for (const rel of shellModules) {
    visitedFiles.add(rel);
    const { mod, captured } = await runner.load(rel);
    const fr = mod.fr ?? mod.texts?.fr ?? captured[0]?.fr;
    const en = mod.en ?? mod.texts?.en ?? captured[0]?.en;
    if (fr && en) {
      walkPairedTree({ group: 'shell', file: rel, fr, en, entries: shellEntries, unreachable, glossary });
    }
  }

  await extractLicences({ root, runner, entries: shellEntries, glossary, visitedFiles });
  {
    const file = 'src/core/gamepads.ts';
    visitedFiles.add(file);
    const { mod: { padTexts: { fr, en } } } = await runner.load(file);
    walkPairedTree({ group: 'shell', file, fr, en, prefix: 'padTexts', entries: shellEntries, unreachable, glossary });
  }

  // Inline ternaries / records in shell/pwa/core/ergo
  {
    const rel = 'src/shell/voice/RecordingChoices.tsx';
    visitedFiles.add(rel);
    const src = readFileSync(join(root, rel), 'utf8');
    const m = src.match(/label=\{french \? '([^']+)' : '([^']+)'\}/);
    if (m) shellEntries.push(makeEntry({ group: 'shell', file: rel, key: 'readingSpeed', fr: m[1], en: m[2], slot: 'option', inlineCode: true, glossary }));
  }
  {
    const rel = 'src/pwa/privacy.ts';
    visitedFiles.add(rel);
    const { mod } = await runner.load(rel);
    walkPairedTree({ group: 'shell', file: rel, fr: mod.privacyPages.fr, en: mod.privacyPages.en, prefix: 'privacyPages', entries: shellEntries, unreachable, glossary });
  }
  {
    const rel = 'src/pwa/version.ts';
    visitedFiles.add(rel);
    const src = readFileSync(join(root, rel), 'utf8');
    const m = src.match(/language === 'en' \? '([^']+)' : '([^']+)'/);
    if (m) shellEntries.push(makeEntry({ group: 'shell', file: rel, key: 'devVersion', fr: m[2], en: m[1], slot: 'status', inlineCode: true, glossary }));
  }
  {
    const rel = 'src/core/profileSpaces.ts';
    visitedFiles.add(rel);
    const src = readFileSync(join(root, rel), 'utf8');
    let idx = 0;
    for (const m of src.matchAll(/language === 'fr'\s*\?\s*'([^']+)'\s*:\s*'([^']+)'/g)) {
      shellEntries.push(makeEntry({ group: 'shell', file: rel, key: `alert[${idx++}]`, fr: m[1], en: m[2], slot: 'message', inlineCode: true, glossary }));
    }
  }
  {
    const rel = 'src/ergo/count.ts';
    visitedFiles.add(rel);
    const src = readFileSync(join(root, rel), 'utf8');
    const wordsPair = extractInlineFrEnFromSource(src).find((p) => p.key === 'WORDS');
    if (wordsPair && Array.isArray(wordsPair.fr) && Array.isArray(wordsPair.en)) {
      wordsPair.fr.forEach((fr, i) => {
        shellEntries.push(makeEntry({ group: 'shell', file: rel, key: `WORDS[${i}]`, fr, en: wordsPair.en[i], slot: 'option', inlineCode: true, glossary }));
      });
    }
  }
  groups.set('shell', {
    group: 'shell',
    game: null,
    status: 'translate',
    summary: { fr: 'Interface principale du site Jeux en famille (catalogue, réglages, parents, compte, hors-ligne).', en: 'Main Family Games site shell UI (catalogue, settings, parental controls, account, offline).' },
    rules: { fr: [], en: [] },
    optionValues: [],
    entries: shellEntries,
  });

  // --- SHARED ---
  const sharedEntries = [];
  const sharedModules = [
    'src/boards/texts.ts',
    'src/grids/texts.ts',
    'src/narrative/texts.ts',
    'src/note-highway/texts.ts',
    'src/opinions/texts.ts',
    'src/patience/texts.ts',
    'src/shadows/texts.ts',
    'src/tiles/texts.ts',
    'src/voice/texts.ts',
    'src/gl/ivory.ts',
    'src/narrative/gestures/Airs.tsx',
    'src/narrative/gestures/Beats.tsx',
    'src/narrative/gestures/Dials.tsx',
    'src/narrative/gestures/Listen.tsx',
    'src/narrative/gestures/Order.tsx',
    'src/narrative/gestures/Trace.tsx',
    'src/narrative/gestures/Turn.tsx',
    'src/narrative/gestures/light.ts',
    'src/narrative/gestures/reach.ts',
    'src/narrative/gestures/throw.ts',
    'src/narrative/gestures/wipe.ts',
  ];
  for (const rel of sharedModules) {
    visitedFiles.add(rel);
    const { mod, captured } = await runner.load(rel);
    const fr = mod.fr ?? mod.engineTexts?.fr ?? mod.texts?.fr ?? captured[0]?.fr;
    const en = mod.en ?? mod.engineTexts?.en ?? mod.texts?.en ?? captured[0]?.en;
    if (typeof fr === 'string' && typeof en === 'string') {
      sharedEntries.push(makeEntry({ group: 'shared', file: rel, key: 'UNDO', fr, en, slot: 'button', glossary }));
    } else if (fr && en) {
      walkPairedTree({ group: 'shared', file: rel, fr, en, entries: sharedEntries, unreachable, glossary });
    }
  }
  // Bench.tsx has inline `words` with `{ fr, en }` leaves
  {
    const rel = 'src/narrative/gestures/Bench.tsx';
    visitedFiles.add(rel);
    const src = readFileSync(join(root, rel), 'utf8');
    const facesMatch = src.match(/faces:\s*\[([\s\S]*?)\]/);
    if (facesMatch) {
      let fi = 0;
      for (const m of facesMatch[1].matchAll(/\{\s*fr:\s*'([^']+)',\s*en:\s*'([^']+)'\s*\}/g)) {
        sharedEntries.push(makeEntry({ group: 'shared', file: rel, key: `words.faces[${fi++}]`, fr: m[1], en: m[2], slot: 'button', glossary }));
      }
    }
    for (const p of extractInlineFrEnFromSource(src)) {
      sharedEntries.push(makeEntry({ group: 'shared', file: rel, key: `words.${p.key}`, fr: p.fr, en: p.en, glossary }));
    }
  }
  // Carousel.tsx default French labels paired with Selection.tsx English carousel labels
  {
    const rel = 'src/carousel/Carousel.tsx';
    visitedFiles.add(rel);
    const frSrc = readFileSync(join(root, rel), 'utf8');
    const enSrc = readFileSync(join(root, 'src/games/degringolade/Selection.tsx'), 'utf8');
    const frObj = Object.fromEntries([...(frSrc.match(/const french = \{([\s\S]*?)\};/)?.[1] ?? '').matchAll(/(\w+):\s*'([^']+)'/g)].map(([, k, v]) => [k, v]));
    const enObj = Object.fromEntries([...(enSrc.match(/const english = \{([\s\S]*?)\};/)?.[1] ?? '').matchAll(/(\w+):\s*'([^']+)'/g)].map(([, k, v]) => [k, v]));
    for (const k of Object.keys(frObj)) {
      if (k in enObj) {
        sharedEntries.push(makeEntry({ group: 'shared', file: rel, key: `labels.${k}`, fr: frObj[k], en: enObj[k], slot: 'button', inlineCode: true, glossary }));
      }
    }
    sharedEntries.push(makeEntry({
      group: 'shared',
      file: rel,
      key: 'labels.position',
      fr: '{number} sur {total}',
      en: '{number} of {total}',
      placeholders: [{ name: 'number', samples: [1, 3] }, { name: 'total', samples: [5] }],
      examples: [{ args: [1, 5], fr: '1 sur 5', en: '1 of 5' }, { args: [3, 5], fr: '3 sur 5', en: '3 of 5' }],
      slot: 'status',
      codeBuilt: true,
      glossary,
    }));
  }
  groups.set('shared', {
    group: 'shared',
    game: null,
    status: 'translate',
    summary: { fr: 'Textes partagés par les moteurs de jeux (plateaux, grilles, escape games, cartes, musique, voix, tuiles).', en: 'Shared strings across game engines (boards, grids, escape games, cards, music, voice, tiles).' },
    rules: { fr: [], en: [] },
    optionValues: [],
    entries: sharedEntries,
  });

  // --- APP METADATA (manifests, index.html, android/games.json) ---
  const appEntries = [];
  const frMan = JSON.parse(readFileSync(join(root, 'public/manifest.webmanifest'), 'utf8'));
  const enMan = JSON.parse(readFileSync(join(root, 'public/manifest.en.webmanifest'), 'utf8'));
  {
    appEntries.push(makeEntry({ group: 'app', file: 'public/manifest.webmanifest', key: 'name', fr: frMan.name, en: enMan.name, slot: 'title', glossary }));
    appEntries.push(makeEntry({ group: 'app', file: 'public/manifest.webmanifest', key: 'description', fr: frMan.description, en: enMan.description, slot: 'summary', glossary }));
  }
  {
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    const titleMatch = html.match(/<title>([^<]+)<\/title>/);
    if (titleMatch) {
      appEntries.push(makeEntry({
        group: 'app',
        file: 'index.html',
        key: 'title',
        fr: titleMatch[1].trim(),
        en: enMan.name,
        slot: 'title',
        note: 'HTML <title>; locked to 家庭小游戏.',
        glossary,
      }));
    }
    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/);
    if (descMatch) {
      const pageDesc = shellEntries.find((e) => e.id === 'src/shell/pageTexts.ts::description');
      const enDesc = typeof pageDesc?.en === 'string' ? pageDesc.en : enMan.description;
      appEntries.push(makeEntry({
        group: 'app',
        file: 'index.html',
        key: 'description',
        fr: descMatch[1].trim(),
        en: enDesc,
        slot: 'summary',
        note: 'HTML <meta name="description">.',
        glossary,
      }));
    }
    const noticeBlocks = [...html.matchAll(/<g(?:\s+systemLanguage="[^"]+")?>([\s\S]*?)<\/g>/g)].map((m) =>
      [...m[1].matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map((t) => t[1]),
    );
    if (noticeBlocks.length >= 2 && noticeBlocks[0].length === noticeBlocks[1].length) {
      noticeBlocks[0].forEach((fr, i) => {
        appEntries.push(makeEntry({
          group: 'app',
          file: 'index.html',
          key: i === 0 ? 'notice.message' : 'notice.retry',
          fr,
          en: noticeBlocks[1][i],
          slot: i === 0 ? 'status' : 'button',
          glossary,
        }));
      });
    }
  }
  {
    const android = JSON.parse(readFileSync(join(root, 'android/games.json'), 'utf8'));
    for (const g of android.games) {
      appEntries.push(makeEntry({
        group: 'app',
        file: 'android/games.json',
        key: `${g.id}.title`,
        fr: g.titles.fr,
        en: g.titles.en,
        slot: 'storeTitle',
        glossary,
      }));
    }
  }
  groups.set('app', {
    group: 'app',
    game: null,
    status: 'translate',
    summary: { fr: 'Métadonnées d’application (manifestes PWA, avis de chargement index.html, titres Android).', en: 'App metadata (PWA manifests, index.html load notice, Android wrapper titles).' },
    rules: { fr: [], en: [] },
    optionValues: [],
    entries: appEntries,
  });
}

/** Collects known non-paired / intentionally excluded / non-string sources + dynamically audits src/. */
function collectUnreachable({ root, visitedFiles, unreachable }) {
  const countMatches = (rel, re) => {
    const p = join(root, rel);
    return existsSync(p) ? [...readFileSync(p, 'utf8').matchAll(re)].length : 0;
  };

  // 1. Unpaired language-specific word/board banks (design §3)
  unreachable.push(
    {
      group: 'quatre-familles-de-mots',
      file: 'src/games/quatre-familles-de-mots/words.ts',
      symbol: 'BOARDS_FR / BOARDS_EN',
      category: 'unpaired-authored-content',
      count: `${countMatches('src/games/quatre-familles-de-mots/words.ts', /\bid:\s*'fr-/g)} FR boards / ${countMatches('src/games/quatre-familles-de-mots/words.ts', /\bid:\s*'en-/g)} EN boards`,
      reason: 'Independently authored cultural/semantic 4x4 word boards (not 1-to-1 translations); requires authoring 30 original Chinese BOARDS_ZH.',
    },
    {
      group: 'le-message-code',
      file: 'src/games/le-message-code/words.ts',
      symbol: 'SENTENCES_FR / SENTENCES_EN',
      category: 'hidden-alphabet-game-bank',
      count: `${countMatches('src/games/le-message-code/words.ts', /\{\s*text:/g)} sentences`,
      reason: '26-letter monoalphabetic cipher bank; game hidden on Chinese shelves per Design §3 (chrome extracted).',
    },
    {
      group: 'mot-mystere',
      file: 'src/games/mot-mystere/words.ts',
      symbol: 'FR / EN word banks',
      category: 'hidden-alphabet-game-bank',
      count: `${countMatches('src/games/mot-mystere/words.ts', /\[\s*'[^']+',\s*'(?:b57|b810|b11|adulte)'/g)} word rows (320 FR / 320 EN)`,
      reason: 'A-Z single-letter guessing word bank; game hidden on Chinese shelves per Design §3 (chrome extracted).',
    },
    {
      group: 'ecris-et-hop',
      file: 'src/games/ecris-et-hop/words.ts + stories/{start,first,second,third}.ts',
      symbol: 'trays, phonics words & story prompts',
      category: 'hidden-alphabet-game-bank',
      count: `${countMatches('src/games/ecris-et-hop/stories/first.ts', /\btold:\s*\{/g) + countMatches('src/games/ecris-et-hop/stories/second.ts', /\btold:\s*\{/g) + countMatches('src/games/ecris-et-hop/stories/third.ts', /\btold:\s*\{/g) + countMatches('src/games/ecris-et-hop/stories/start.ts', /\btold:\s*\{/g)} phonics stories + syllable trays`,
      reason: 'French syllable / English onset-rime phonics game; hidden on Chinese shelves per Design §3 (chrome & voice extracted).',
    },
    {
      group: 'dix-par-boite',
      file: 'src/games/dix-par-boite/numbers.ts',
      symbol: 'frenchWords / englishWords',
      category: 'algorithmic-code-generator',
      count: '0..100 number-to-word generator',
      reason: 'Algorithmic number speller in code (needs a dedicated chineseWords(n) implementation in code).',
    },
    {
      group: 'shared',
      file: 'src/cities/themes/{belleEpoque,cartoon,cyberpunk,seaside,today}.ts',
      symbol: 'signs.words',
      category: 'kept-in-latin-by-design',
      count: '5 city themes (29 FR / 29 EN shop & neon signs)',
      reason: 'Paris shopfronts and Latin neon signs (CAFE, HOTEL, etc.) intentionally kept in Latin per Design §3.',
    },
    {
      group: 'theatre-des-ombres',
      file: 'src/games/theatre-des-ombres/pictures.ts',
      symbol: 'letters()',
      category: 'procedural-vector-drawing',
      count: '1 drawing (TOI / YOU)',
      reason: 'Letters drawn as canvas vector paths, not strings (Design §3 adapts to symmetric Hanzi 山 中 人 in code).',
    },
    {
      group: 'gare-en-retard',
      file: 'src/games/gare-en-retard/later.ts',
      symbol: 'cake inscription drawing',
      category: 'procedural-vector-drawing',
      count: '1 drawing (LOU 16 ans / LOU 16)',
      reason: 'Birthday cake text drawn as canvas vector strokes, not strings (Design §3 adapts to LOU 1[6] 岁 in code).',
    },
    {
      group: 'paires',
      file: 'src/games/paires/letters.ts',
      symbol: '3D glyph outlines',
      category: 'procedural-vector-drawing',
      count: 'Latin vector font contours',
      reason: '3D card letter outlines generated from font contours, not translatable text (word list in paires/texts.ts IS extracted).',
    },
    {
      group: 'shell',
      file: 'src/shell/LanguageChoice.tsx',
      symbol: 'NAMES & label',
      category: 'structural-language-switcher',
      count: '3 language labels (Langue · Language, Français, English)',
      reason: 'Multilingual self-naming language selector edited directly when wiring zh into the shell.',
    },
    {
      group: 'shell',
      file: 'src/shell/voice/RecordingChoices.tsx',
      symbol: 'French-only recorded voice labels',
      category: 'french-only-feature',
      count: '3 strings (Voix française, Voix de l’appareil, helper note)',
      reason: 'Gated behind `language === "fr"` (recorded French voices Julien/Léa only; bilingual Reading speed label IS extracted).',
    },
    {
      group: 'app',
      file: 'src/pwa/privacy/{confidentialite,privacy}.html',
      symbol: 'Full HTML privacy pages',
      category: 'long-form-document',
      count: '2 standalone HTML documents',
      reason: 'Full legal HTML documents translated as a dedicated privacy.zh.html page (Step 5), not JSONL key-value pairs.',
    },
    {
      group: 'app',
      file: 'docs/play-store/{STORE,FORMS,PRIVACY.fr,PRIVACY.en}.md',
      symbol: 'Play Store listings & privacy markdown',
      category: 'long-form-document',
      count: '4 markdown documents',
      reason: 'Long-form Play Store copy and legal markdown authored separately (Android app titles from android/games.json ARE extracted).',
    },
  );

  // Dynamic audit: scan all non-test TS/TSX files under src/ for any spoken/fr+en/language-check file neither visited nor listed above.
  const knownExcluded = new Set([
    'src/core/i18n.ts',
    'src/shell/language.ts',
    'src/shell/LanguageChoice.tsx',
    'src/shell/firstLoad.ts',
    'src/shell/build/plugin.ts',
    'src/shell/build/languages.ts',
    'src/shell/build/stories.ts',
    'src/shell/build/code.ts',
    'src/shell/build/catalogue.ts',
    'src/shell/build/catalogue.en.ts',
    'src/shell/catalogue/pictures.ts',
    'src/shell/catalogue/allCards.ts',
    'src/shell/theme/pictures.ts',
    'src/shell/voice/recorded.ts',
    'src/start.ts',
    'src/voice/voice.ts',
    'src/voice/check.ts',
    'src/games/cube/index.ts',
    'src/games/echecs/school.ts',
    'src/games/petit-saut/index.ts',
    'src/games/petit-saut/worlds/world.ts',
    'src/games/flipper/show.texts.ts',
    'src/games/gare-en-retard/later.ts',
    'src/games/theatre-des-ombres/pictures.ts',
    'src/games/le-message-code/rules.ts',
    'src/games/le-message-code/words.ts',
    'src/games/mot-mystere/rules.ts',
    'src/games/mot-mystere/words.ts',
    'src/games/quatre-familles-de-mots/rules.ts',
    'src/games/quatre-familles-de-mots/words.ts',
    'src/games/ecris-et-hop/rules.ts',
    'src/games/ecris-et-hop/words.ts',
    'src/games/ecris-et-hop/parts/histoires.ts',
    'src/games/ecris-et-hop/stories/start.ts',
    'src/games/ecris-et-hop/stories/first.ts',
    'src/games/ecris-et-hop/stories/second.ts',
    'src/games/ecris-et-hop/stories/third.ts',
    'src/cities/themes/belleEpoque.ts',
    'src/cities/themes/cartoon.ts',
    'src/cities/themes/cyberpunk.ts',
    'src/cities/themes/seaside.ts',
    'src/cities/themes/today.ts',
    'src/shadows/Shadows.tsx',
  ]);
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.(?:ts|tsx)$/.test(e.name) && !/\.(?:test|e2e|unit)\.ts$/.test(e.name) && !full.includes('/testing/')) {
        const rel = relative(root, full).replaceAll('\\', '/');
        if (visitedFiles.has(rel) || knownExcluded.has(rel)) continue;
        const code = readFileSync(full, 'utf8');
        if (/\bspoken\s*\(/.test(code) || (/\bfr\s*:\s*['"`[{]/.test(code) && /\ben\s*:\s*['"`[{]/.test(code))) {
          unreachable.push({
            group: rel.startsWith('src/games/') ? rel.split('/')[2] : 'other',
            file: rel,
            symbol: '(unclassified i18n site)',
            category: 'unscanned-file',
            reason: 'Contains spoken() or inline fr/en literals not covered by extractor rules.',
          });
        }
      }
    }
  };
  walk(join(root, 'src'));
}

/** Picks locked glossary terms relevant to a batch for compact framing in the batch meta header. */
function batchGlossarySummary(entries, glossary) {
  const blob = entries.map((e) => `${Array.isArray(e.fr) ? e.fr.join(' ') : e.fr}\n${Array.isArray(e.en) ? e.en.join(' ') : e.en}`).join('\n');
  const relevant = [];
  for (const term of glossary.terms ?? []) {
    if (term.locked || term.fr.some((f) => blob.includes(f)) || term.en.some((e) => blob.includes(e))) {
      const item = { fr: term.fr, en: term.en, zh: term.zh, locked: term.locked };
      if (term.note) item.note = term.note;
      relevant.push(item);
    }
  }
  return {
    characterNames: glossary.characterNames,
    terms: relevant,
  };
}

/** Runs the full extraction, optionally writing JSONL batches under `outDir`. */
export async function extractAll({ root = DEFAULT_ROOT, outDir = DEFAULT_OUT, write = true } = {}) {
  const glossary = loadGlossary();
  const runner = await createExtractorRunner(root);
  const visitedFiles = new Set();
  const unreachable = [];
  const groups = new Map();

  try {
    const gameIds = readdirSync(join(root, 'src/games'), { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();

    for (const gameId of gameIds) {
      const entries = [];
      let title = { fr: gameId, en: gameId };
      let summary = { fr: '', en: '' };
      let rules = { fr: [], en: [] };

      const textsRel = `src/games/${gameId}/texts.ts`;
      const scenarioRel = `src/games/${gameId}/scenario.json`;

      if (existsSync(join(root, textsRel))) {
        visitedFiles.add(textsRel);
        const { mod, captured } = await runner.load(textsRel);
        const fr = mod.fr ?? mod.FR ?? captured[0]?.fr;
        const en = mod.en ?? mod.EN ?? captured[0]?.en;
        if (fr && en) {
          if (typeof fr.title === 'string' && typeof en.title === 'string') title = { fr: fr.title, en: en.title };
          if (typeof fr.summary === 'string' && typeof en.summary === 'string') summary = { fr: fr.summary, en: en.summary };
          if (Array.isArray(fr.rules) && Array.isArray(en.rules)) {
            rules = {
              fr: fr.rules.flat().filter((s) => typeof s === 'string' && s.trim()),
              en: en.rules.flat().filter((s) => typeof s === 'string' && s.trim()),
            };
          }
          walkPairedTree({
            group: gameId,
            file: textsRel,
            fr,
            en,
            entries,
            unreachable,
            glossary,
            isCube: gameId === 'cube',
          });
        }
      }

      if (existsSync(join(root, scenarioRel))) {
        visitedFiles.add(scenarioRel);
        const scMeta = extractScenarioJson({ root, gameId, entries, unreachable, glossary });
        if (scMeta.title) title = scMeta.title;
        if (scMeta.summary) summary = scMeta.summary;
      }

      await extractSpecialGameFiles({ root, runner, gameId, entries, unreachable, glossary, visitedFiles });

      const status = HIDDEN_GAMES.has(gameId) ? 'hide-chrome-only' : ADAPTED_GAMES.has(gameId) ? 'adapt' : 'translate';
      groups.set(`game:${gameId}`, {
        group: 'game',
        game: gameId,
        status,
        title,
        summary,
        rules,
        optionValues: extractGameOptionValues(root, gameId),
        entries,
      });
    }

    await extractNonGameGroups({ root, runner, groups, unreachable, glossary, visitedFiles });
  } finally {
    await runner.close();
  }

  collectUnreachable({ root, visitedFiles, unreachable });

  // Build game-grouped JSONL batches (splitting large groups into <= MAX_BATCH_SIZE records per file).
  const batches = [];
  for (const [, data] of groups) {
    const baseName = data.group === 'game' ? `game-${data.game}` : data.group;
    const totalParts = Math.max(1, Math.ceil(data.entries.length / MAX_BATCH_SIZE));
    for (let part = 0; part < totalParts; part++) {
      const slice = data.entries.slice(part * MAX_BATCH_SIZE, (part + 1) * MAX_BATCH_SIZE);
      const batchFile = totalParts === 1 ? `${baseName}.jsonl` : `${baseName}-${String(part + 1).padStart(2, '0')}.jsonl`;
      const batchNever = new Set([...(glossary.neverTranslate?.tokens ?? []), ...(data.optionValues ?? [])]);
      for (const e of slice) for (const t of e.neverTranslate ?? []) batchNever.add(t);

      const meta = {
        type: 'meta',
        batch: batchFile,
        group: data.group,
        game: data.game,
        status: data.status,
        part: part + 1,
        totalParts,
        count: slice.length,
        title: data.title ?? null,
        summary: data.summary,
        rules: data.rules,
        register: glossary.register,
        glossary: batchGlossarySummary(slice, glossary),
        neverTranslate: [...batchNever].sort(),
        limits: glossary.limits,
      };
      batches.push({ batchFile, meta, entries: slice });
    }
  }

  const perGame = {};
  /** @type {Record<string, number>} */
  const perGroup = {};
  let totalEntries = 0;
  for (const [, data] of groups) {
    totalEntries += data.entries.length;
    if (data.group === 'game') perGame[data.game] = { count: data.entries.length, status: data.status };
    else perGroup[data.group] = data.entries.length;
  }

  const allEntries = batches.flatMap((b) => b.entries);
  const codeBuiltEntries = allEntries.filter((e) => e.codeBuilt);
  const codeBuiltTemplated = codeBuiltEntries.filter((e) => (e.placeholders?.length ?? 0) > 0).length;
  const codeBuiltBranchCovered = codeBuiltEntries.filter((e) => (e.placeholders?.length ?? 0) === 0 && Boolean(e.branch)).length;
  const codeBuiltUncovered = codeBuiltEntries.filter((e) => (e.placeholders?.length ?? 0) === 0 && !e.branch).length;
  const arrayEntries = allEntries.filter((e) => Array.isArray(e.fr) || Array.isArray(e.en));
  const arrayEntriesByKind = {};
  for (const e of arrayEntries) arrayEntriesByKind[e.kind] = (arrayEntriesByKind[e.kind] ?? 0) + 1;
  const unshapedArrayEntries = arrayEntries.filter(
    (e) => !['pair', 'voice', 'lines'].includes(e.kind) || !Array.isArray(e.fr) || !Array.isArray(e.en) || e.fr.length !== e.en.length,
  ).length;
  const overLongSources = allEntries.filter((e) => e.overLongSource).length;
  const frEnMismatches = unreachable.filter((u) => u.category === 'fr-en-mismatch').length;

  const report = {
    totalEntries,
    totalBatches: batches.length,
    gamesCount: Object.keys(perGame).length,
    audit: {
      codeBuiltTotal: codeBuiltEntries.length,
      codeBuiltTemplated,
      codeBuiltBranchCovered,
      codeBuiltUncovered,
      arrayEntriesTotal: arrayEntries.length,
      arrayEntriesByKind,
      unshapedArrayEntries,
      overLongSources,
      frEnMismatches,
    },
    perGroup,
    perGame,
    unreachable,
  };

  if (frEnMismatches > 0) {
    const details = unreachable.filter((u) => u.category === 'fr-en-mismatch').map((u) => `${u.file}::${u.symbol} (${u.reason})`).join('; ');
    throw new Error(`Extraction refused: ${frEnMismatches} FR/EN mismatch(es): ${details}`);
  }
  if (codeBuiltUncovered > 0) {
    throw new Error(`Extraction refused: ${codeBuiltUncovered} codeBuilt entries lack placeholders or branch coverage.`);
  }
  if (unshapedArrayEntries > 0) {
    throw new Error(`Extraction refused: ${unshapedArrayEntries} array-shaped entries lack an explicit pair/voice/lines kind or equal FR/EN length.`);
  }

  if (write) {
    const absOut = outDir.startsWith('/') ? outDir : join(root, outDir);
    if (existsSync(absOut)) rmSync(absOut, { recursive: true, force: true });
    mkdirSync(absOut, { recursive: true });
    for (const b of batches) {
      const lines = [JSON.stringify(b.meta), ...b.entries.map((e) => JSON.stringify(e))];
      writeFileSync(join(absOut, b.batchFile), `${lines.join('\n')}\n`, 'utf8');
    }
    writeFileSync(join(absOut, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }

  return { batches, report };
}

async function main(argv) {
  let outDir = DEFAULT_OUT;
  let asJson = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') outDir = argv[++i];
    else if (argv[i] === '--json') asJson = true;
  }
  const { report } = await extractAll({ outDir, write: true });
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  console.log(`Extracted ${report.totalEntries} strings into ${report.totalBatches} JSONL batches under ${outDir}`);
  console.log(`Non-game groups: shell=${report.perGroup.shell}, shared=${report.perGroup.shared}, app=${report.perGroup.app}`);
  console.log(`Games (${report.gamesCount}):`);
  for (const [id, info] of Object.entries(report.perGame)) {
    console.log(`  ${id.padEnd(28)} ${String(info.count).padStart(4)}  (${info.status})`);
  }
  console.log(`Unreachable / excluded items (${report.unreachable.length}):`);
  for (const item of report.unreachable) {
    console.log(`  [${item.category}] ${item.file} :: ${item.symbol} — ${item.reason}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2));
}
