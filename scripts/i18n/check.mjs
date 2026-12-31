#!/usr/bin/env node
// Deterministic checker for Simplified Chinese translation batches (JSONL).
// Pure Node, zero external dependencies.
//
// Usage:
//   node scripts/i18n/check.mjs <source-batch.jsonl> <translated.jsonl> [--glossary <path>] [--retry-out <path>] [--json]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findNonSimplified } from './t2s.mjs';

const DEFAULT_GLOSSARY_PATH = fileURLToPath(new URL('./glossary.json', import.meta.url));

/** CJK ideographs, CJK punctuation/symbols, fullwidth forms, Kana and Hangul count as 1.85 Latin units. */
const WIDE_CHAR_RE = /[\p{Script=Han}\u3000-\u303F\u3040-\u30FF\uAC00-\uD7AF\uFF00-\uFFEF]/u;
const HAN_RE = /\p{Script=Han}/u;

/** Keyboard references in French and English (mirrored from src/core/testing.ts) and Chinese (Design §5). */
export const KEYS_FR = /Entrée|Espace|[Cc]lavier|Retour arrière|(?<!\p{L})(?:Maj|X)(?!\p{L})|[Tt]ouches? (?:fléchée|Début|[A-Z](?!\p{L}))|(?<!touche les |sens des )flèches(?! opposées)|[Tt]iens (?:une|les) flèche|Flèche|une flèche ou|(?<!une )flèche (?:gauche|droite|du )|La flèche du bas/u;
export const KEYS_EN = /\b(?:Enter|Space|Backspace|Shift|[Kk]eyboard|X|[A-Z] key|(?<!amber |tap an |tap the |another |opposite )arrows?(?! point)|Arrows)\b/;
export const DEFAULT_KEYS_ZH = /回车|空格键|按(?:下)?空格|键盘|退格|方向键|箭头键|Shift|[A-Z]\s*键/u;

const PARENT_SLOTS = new Set(['parent', 'legal', 'privacy', 'account', 'settings']);
function isParentFacing(entry) {
  if (!entry) return false;
  if (entry.audience === 'parent' || entry.audience === 'adult') return true;
  if (PARENT_SLOTS.has(entry.slot)) return true;
  const id = String(entry.id ?? '');
  const file = String(entry.file ?? '');
  if (/src\/pwa\/privacy\.ts|src\/shell\/account\/|src\/opinions\/|src\/shell\/ratings\/|src\/core\/profileSpaces\.ts/.test(file || id)) return true;
  if (/src\/shell\/learning\/texts\.ts::(?:adult|settings)\.|src\/shell\/limits\/texts\.ts::(?:page|summary)\./.test(id)) return true;
  return false;
}

const VOICE_FORBIDDEN_SIGNS_RE = /[«»""…/+=()（）「」『』《》—–-]/;
const VOICE_DIGITS_RE = /[0-9０-９]/;
const VOICE_END_RE = /[。！？]$/;
const SPACE_CJK_PUNCT_RE = /[ \t]+[：；！？，。、）》」』”’]|[（《「『“‘][ \t]+/;
const NBSP_RE = /[\u00a0\u202f]/;

/** Loads and validates glossary.json. */
export function loadGlossary(path = DEFAULT_GLOSSARY_PATH) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/** Visual width of a string in Latin character units (CJK/fullwidth = 1.85, other = 1.0). */
export function visualUnits(text, weights = {}) {
  const cjk = weights.cjk ?? 1.85;
  const latin = weights.latin ?? 1.0;
  let units = 0;
  for (const ch of text) units += WIDE_CHAR_RE.test(ch) ? cjk : latin;
  return Math.round(units * 1000) / 1000;
}

/** Counts Hanzi code points in a string. */
export function countHanzi(text) {
  let count = 0;
  for (const ch of text) if (HAN_RE.test(ch)) count++;
  return count;
}

/** Fallback 2-Hanzi sample used when a placeholder has no explicit sample values. */
const DEFAULT_PLACEHOLDER_SAMPLE = '词语';

/** Measures visual width with `{placeholder}` tokens replaced by their longest sample value (or a 2-Hanzi fallback). */
export function measuredVisualUnits(text, placeholders = [], weights = {}) {
  const sampleMap = new Map();
  for (const p of placeholders ?? []) {
    const samples = (p.samples ?? []).map((v) => String(v ?? '')).filter((s) => s.length > 0);
    const longest = samples.reduce((best, cur) => (visualUnits(cur, weights) > visualUnits(best, weights) ? cur : best), '');
    sampleMap.set(p.name, longest || DEFAULT_PLACEHOLDER_SAMPLE);
  }
  const expanded = text.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_full, name) => sampleMap.get(name) ?? DEFAULT_PLACEHOLDER_SAMPLE);
  return visualUnits(expanded, weights);
}

/** Counts occurrences of each `{placeholder}` name in a template string (non-clue entries). */
export function countPlaceholders(text) {
  const counts = new Map();
  for (const match of text.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)) {
    counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
  }
  return counts;
}

/** Extracts unique `{placeholder}` names from a template string (non-clue entries). */
export function extractPlaceholders(text) {
  return [...countPlaceholders(text).keys()].sort();
}

/** Checks for malformed or unbalanced `{` / `}` braces in non-clue strings. */
function findMalformedBraces(text) {
  const issues = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      if (depth > 0) issues.push('nested "{"');
      depth++;
      start = i;
    } else if (ch === '}') {
      if (depth === 0) issues.push('unmatched "}"');
      else {
        const inner = text.slice(start + 1, i);
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(inner)) issues.push(`invalid placeholder "{${inner}}"`);
        depth--;
      }
    }
  }
  if (depth > 0) issues.push('unclosed "{"');
  return issues;
}

/** Extracts `{clue}` and `[spot]` spans for `kind === 'clue'` entries and validates balance. */
export function extractClueMarkers(text) {
  const clues = [];
  const spots = [];
  let unbalanced = false;
  let open = null;
  let start = -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{' || ch === '[') {
      if (open !== null) { unbalanced = true; break; }
      open = ch;
      start = i + 1;
    } else if (ch === '}' || ch === ']') {
      if ((ch === '}' && open !== '{') || (ch === ']' && open !== '[')) { unbalanced = true; break; }
      const content = text.slice(start, i);
      if (open === '{') clues.push(content);
      else spots.push(content);
      open = null;
    }
  }
  if (open !== null) unbalanced = true;
  return { clues, spots, unbalanced };
}

/** Splits a voice string into sentences by Chinese sentence-ending punctuation. */
export function splitVoiceSentences(text) {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const parts = [];
  let current = '';
  for (const ch of trimmed) {
    current += ch;
    if (ch === '。' || ch === '！' || ch === '？') {
      parts.push(current.trim());
      current = '';
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/** Escapes a string for use in a RegExp. */
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Checks whether a string contains a word-bounded Latin/ASCII name or token. */
function containsName(text, name) {
  return new RegExp(`(?<!\\p{L})${escapeRe(name)}(?!\\p{L})`, 'u').test(text);
}

/** Builds the set of Latin tokens allowed to survive verbatim in a Chinese string for this entry. */
function allowedTokensFor(sourceFr, sourceEn, entry, glossary, allowKeys) {
  const tokens = new Set(glossary?.neverTranslate?.tokens ?? []);
  for (const token of entry.neverTranslate ?? []) tokens.add(token);
  const both = `${sourceFr} ${sourceEn}`;

  // Preserve uppercase codes/abbreviations appearing verbatim in both FR and EN (e.g. K2-E4, LOU, 2D, 3D).
  const frCodes = new Set([...sourceFr.matchAll(/\b[A-Z0-9][A-Z0-9-]{1,}\b/g)].map((m) => m[0]).filter((t) => /[A-Z]/.test(t)));
  for (const code of frCodes) {
    if (new RegExp(`\\b${escapeRe(code)}\\b`).test(sourceEn)) tokens.add(code);
  }
  // Preserve URLs and email addresses present in source.
  for (const m of both.matchAll(/https?:\/\/\S+|\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g)) tokens.add(m[0]);
  // Preserve chess coordinates (a1..h8) if present in source.
  for (const m of both.matchAll(/\b[a-h][1-8]\b/g)) tokens.add(m[0]);
  // Preserve single-letter card ranks / pitch names / symbols when present in both FR and EN.
  for (const m of sourceFr.matchAll(/(?<!\p{L})([A-G][♯♭]|[AJQK])(?!\p{L})/gu)) {
    if (new RegExp(`(?<!\\p{L})${escapeRe(m[1])}(?!\\p{L})`, 'u').test(sourceEn)) tokens.add(m[1]);
  }
  if (allowKeys) {
    for (const k of ['Shift', 'Home', 'Esc', 'Tab']) tokens.add(k);
  }
  return tokens;
}

/** Strips placeholders, URLs, emails, numeric units, and allowed tokens for punctuation/Latin checks. */
function stripAllowedLatin(text, { kind, allowedTokens, allowKeys }) {
  let cleaned = text;
  if (kind === 'clue') cleaned = cleaned.replace(/[{}[\]]/g, '');
  else cleaned = cleaned.replace(/\{[A-Za-z_][A-Za-z0-9_]*\}/g, ' ');
  cleaned = cleaned.replace(/https?:\/\/\S+|\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, ' ');
  // Longest tokens first so "WebGL2" masks before shorter substrings.
  const sorted = [...allowedTokens].filter(Boolean).sort((a, b) => b.length - a.length);
  for (const token of sorted) {
    if (/^[A-Za-z0-9_-]+$/.test(token)) {
      cleaned = cleaned.replace(new RegExp(`(?<![A-Za-z0-9_])${escapeRe(token)}(?![A-Za-z0-9_])`, 'g'), ' ');
    } else {
      cleaned = cleaned.replaceAll(token, ' ');
    }
  }
  // Standard numbers + SI/time units (e.g. "15 s", "300 ms", "200 m", "5 min", "3x").
  cleaned = cleaned.replace(/\d+(?:[.,]\d+)?\s*(?:ms|min|px|kB|MB|GB|cm|mm|km|[smx×%])(?![A-Za-z])/g, ' ');
  // Keyboard single-letter keycap before 键 (e.g. "V键", "X 键") only when keyboard wording is allowed.
  if (allowKeys) cleaned = cleaned.replace(/(?<![A-Za-z])[A-Z]\s*(?=键)/g, ' ');
  return cleaned;
}

/** Determines whether a non-empty entry requires at least one Hanzi character. */
function requiresHanzi(sourceFr, sourceEn, entry, allowedTokens) {
  const frClean = stripAllowedLatin(sourceFr, { kind: entry.kind, allowedTokens, allowKeys: false });
  const enClean = stripAllowedLatin(sourceEn, { kind: entry.kind, allowedTokens, allowKeys: false });
  return /\p{L}{2,}/u.test(frClean) || /\p{L}{2,}/u.test(enClean);
}

/** Checks whether `text` contains `token` (word-bounded for ASCII alphanumeric tokens). */
function containsToken(text, token) {
  if (/^[A-Za-z0-9_-]+$/.test(token)) {
    return new RegExp(`(?<![A-Za-z0-9_])${escapeRe(token)}(?![A-Za-z0-9_])`).test(text);
  }
  return text.includes(token);
}

/** Checks ASCII halfwidth punctuation touching Hanzi or ending a Hanzi clause. */
function findHalfwidthPunct(text, { kind, allowedTokens }) {
  let s = text;
  if (kind === 'clue') s = s.replace(/[{}[\]]/g, '');
  else s = s.replace(/\{[A-Za-z_][A-Za-z0-9_]*\}/g, '0');
  s = s.replace(/https?:\/\/\S+|\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '0');
  for (const token of [...allowedTokens].filter(Boolean).sort((a, b) => b.length - a.length)) {
    s = s.replaceAll(token, '0');
  }
  // Mask numeric ratios/times/decimals like 3:2, 12:30, 1.5, 1/2.
  s = s.replace(/\d+[:./]\d+/g, '0');

  const hits = new Set();
  for (const m of s.matchAll(/\p{Script=Han}\s*([,;!?():"]|\.\.\.|\.(?=\s|$))|([,;!?():"])\s*\p{Script=Han}/gu)) {
    hits.add(m[1] ?? m[2]);
  }
  return [...hits];
}

/**
 * Validates one translated Simplified Chinese string against its source entry and glossary.
 * `side`: 'touch' | 'keys' | 'single' | 'voice'.
 */
export function checkString(zh, { sourceFr = '', sourceEn = '', entry, side = 'single', scopedElement = false }, glossary = loadGlossary()) {
  const errors = [];
  const add = (code, message, detail) => errors.push(detail === undefined ? { code, message } : { code, message, detail });

  if (typeof zh !== 'string') {
    add('invalid_type', `Expected string, got ${typeof zh}`);
    return errors;
  }

  const sourceEmpty = sourceFr.trim() === '' && sourceEn.trim() === '';
  if (sourceEmpty) {
    if (zh !== '') add('expected_empty', 'Source side is empty; translation must also be empty');
    return errors;
  }
  if (zh.trim() === '') {
    add('empty', 'Translation is empty');
    return errors;
  }

  const weights = { cjk: glossary?.limits?.cjkWeight ?? 1.85, latin: glossary?.limits?.latinWeight ?? 1.0 };
  const keysZhRe = glossary?.keysPattern ? new RegExp(glossary.keysPattern, 'u') : DEFAULT_KEYS_ZH;
  const sourceMentionsKeys = KEYS_FR.test(sourceFr) || KEYS_EN.test(sourceEn);
  const allowKeys = side === 'keys' || (side !== 'touch' && (sourceMentionsKeys || entry.slot === 'keys' || entry.allowKeys === true));

  // 1. No NBSP / NNBSP
  if (NBSP_RE.test(zh)) add('nbsp', 'Must not contain non-breaking space (\\u00a0 or \\u202f)');

  // 2. Simplified-only script check (convert-and-compare, not a small blocklist)
  const scriptIssues = findNonSimplified(zh);
  if (scriptIssues.length > 0) {
    const desc = scriptIssues
      .map((item) => (item.kind === 'traditional' ? `${item.found}->${item.expected}` : `${item.found} (non-Simplified CJK)`))
      .join(', ');
    add('traditional_script', `Non-Simplified characters detected: ${desc}`, scriptIssues);
  }

  // 3. Child register: no formal pronoun 您; stiff software verbs scoped to child-facing slots
  for (const pronoun of glossary?.register?.forbiddenPronouns ?? ['您']) {
    if (zh.includes(pronoun)) add('formal_pronoun', `Formal pronoun "${pronoun}" is forbidden; use "${glossary?.register?.pronoun ?? '你'}"`, pronoun);
  }
  if (!isParentFacing(entry)) {
    for (const stiff of glossary?.register?.forbiddenStiffTerms ?? []) {
      if (zh.includes(stiff)) add('stiff_term', `Stiff software wording "${stiff}" is forbidden in child register`, stiff);
    }
  }

  // 4. Zero commercial trademarks / brands
  for (const brand of glossary?.forbiddenBrands ?? []) {
    const isLatin = /^[A-Za-z0-9 .'-]+$/.test(brand);
    const matched = isLatin
      ? new RegExp(`(?<!\\p{L})${escapeRe(brand)}(?!\\p{L})`, 'iu').test(zh)
      : zh.includes(brand);
    if (matched) add('forbidden_brand', `Commercial trademark "${brand}" is forbidden`, brand);
  }

  // 5. Spacing around Chinese punctuation
  if (SPACE_CJK_PUNCT_RE.test(zh)) add('space_around_cjk_punct', 'No space allowed before fullwidth punctuation or after opening CJK quotes/brackets');

  // 6. Placeholders vs {clue}/[spot] markers
  const kind = entry.kind ?? 'plain';
  if (kind === 'clue') {
    const srcFrMarkers = extractClueMarkers(sourceFr);
    const srcEnMarkers = extractClueMarkers(sourceEn);
    const zhMarkers = extractClueMarkers(zh);
    if (zhMarkers.unbalanced) {
      add('clue_marker_malformed', 'Unbalanced or nested {clue} / [spot] markers');
    } else {
      const expectedClues = srcFrMarkers.clues.length;
      const expectedSpots = srcFrMarkers.spots.length;
      if (zhMarkers.clues.length !== expectedClues) {
        add('clue_marker_parity', `Expected ${expectedClues} {clue} marker(s) (fr=${expectedClues}, en=${srcEnMarkers.clues.length}), got ${zhMarkers.clues.length}`);
      }
      if (zhMarkers.spots.length !== expectedSpots) {
        add('clue_marker_parity', `Expected ${expectedSpots} [spot] marker(s) (fr=${expectedSpots}, en=${srcEnMarkers.spots.length}), got ${zhMarkers.spots.length}`);
      }
      if (zhMarkers.clues.some((s) => !s.trim()) || zhMarkers.spots.some((s) => !s.trim())) {
        add('clue_marker_empty', 'Empty {clue} or [spot] marker');
      }
    }
  } else {
    const malformed = findMalformedBraces(zh);
    if (malformed.length > 0) add('placeholder_malformed', `Malformed placeholder syntax: ${malformed.join('; ')}`, malformed);
    const frCounts = countPlaceholders(sourceFr);
    const enCounts = countPlaceholders(sourceEn);
    const zhCounts = countPlaceholders(zh);
    const frPh = [...frCounts.keys()];
    const enPh = [...enCounts.keys()];
    const expected = new Set();
    if (!scopedElement) {
      for (const p of entry.placeholders ?? []) expected.add(p.name);
    } else {
      for (const p of entry.placeholders ?? []) {
        if (frPh.includes(p.name) || enPh.includes(p.name)) expected.add(p.name);
      }
    }
    for (const name of frPh) if (enPh.includes(name)) expected.add(name);
    const actual = new Set(zhCounts.keys());
    const missing = [...expected].filter((name) => !actual.has(name));
    const extra = [...actual].filter((name) => !expected.has(name));
    if (missing.length > 0) add('placeholder_missing', `Missing placeholder(s): ${missing.map((n) => `{${n}}`).join(', ')}`, missing);
    if (extra.length > 0) add('placeholder_extra', `Unexpected placeholder(s): ${extra.map((n) => `{${n}}`).join(', ')}`, extra);
    for (const name of expected) {
      const actualCount = zhCounts.get(name) ?? 0;
      if (actualCount === 0) continue;
      const frC = frCounts.get(name) ?? 0;
      const enC = enCounts.get(name) ?? 0;
      if (frC > 0 && enC > 0) {
        const minExpected = Math.min(frC, enC);
        const maxExpected = Math.max(frC, enC);
        if (actualCount < minExpected || actualCount > maxExpected) {
          const range = minExpected === maxExpected ? String(minExpected) : `${minExpected}-${maxExpected}`;
          add('placeholder_count', `Placeholder {${name}} expected ${range} time(s), got ${actualCount}`, {
            name,
            expected: minExpected === maxExpected ? minExpected : [minExpected, maxExpected],
            got: actualCount,
          });
        }
      }
    }
  }

  // 7. Touch vs keyboard separation
  if (!allowKeys && keysZhRe.test(zh)) {
    const match = keysZhRe.exec(zh)?.[0];
    add('keys_on_touch', `Keyboard wording "${match}" is forbidden on touch/non-keyboard strings`, match);
  }

  // 8. Halfwidth punctuation & stray Latin & required Hanzi
  const allowedTokens = allowedTokensFor(sourceFr, sourceEn, entry, glossary, allowKeys);
  const halfwidth = findHalfwidthPunct(zh, { kind, allowedTokens });
  if (halfwidth.length > 0) add('halfwidth_punct', `Halfwidth ASCII punctuation touching Hanzi: ${halfwidth.join(' ')}`, halfwidth);

  if (requiresHanzi(sourceFr, sourceEn, entry, allowedTokens) && !HAN_RE.test(zh)) {
    add('missing_hanzi', 'Expected Simplified Chinese Hanzi characters (possible untranslated string)');
  }

  const strippedForLatin = stripAllowedLatin(zh, { kind, allowedTokens, allowKeys });
  const strayLatin = [...new Set([...strippedForLatin.matchAll(/[A-Za-zÀ-ÿ]+/g)].map((m) => m[0]))];
  if (strayLatin.length > 0) {
    add('stray_latin', `Stray Latin text outside never-translate allowlist: ${strayLatin.join(', ')}`, strayLatin);
  }

  // 9. Explicit entry neverTranslate tokens present in both FR and EN must survive in ZH
  for (const token of entry.neverTranslate ?? []) {
    if (!token || token.startsWith('{')) continue;
    if (containsToken(sourceFr, token) && containsToken(sourceEn, token) && !containsToken(zh, token)) {
      add('never_translate_lost', `Never-translate token "${token}" was altered or dropped`, token);
    }
  }

  // 10. Voice-specific checks
  if (kind === 'voice' || side === 'voice') {
    const sentences = splitVoiceSentences(zh);
    if (sentences.length < 1 || sentences.length > 2) {
      add('voice_sentence_count', `Voice line must have 1-2 sentences, got ${sentences.length}`);
    }
    if (VOICE_DIGITS_RE.test(zh)) add('voice_digits', 'Voice line must not contain digits (spell numbers in Hanzi)');
    if (VOICE_FORBIDDEN_SIGNS_RE.test(zh)) add('voice_forbidden_sign', 'Voice line contains non-spoken punctuation/symbols');
    if (!VOICE_END_RE.test(zh.trim())) add('voice_ending', 'Voice line must end with 。, ！, or ？');
    const maxVoiceHanzi = glossary?.limits?.slots?.voice?.maxHanzi ?? 28;
    const maxVoiceUnits = glossary?.limits?.slots?.voice?.maxUnits ?? 51.8;
    for (const sentence of sentences) {
      if (!VOICE_END_RE.test(sentence)) add('voice_ending', `Voice sentence missing ending 。！？: "${sentence}"`);
      const hanziCount = countHanzi(sentence);
      if (hanziCount > maxVoiceHanzi) {
        add('voice_length', `Voice sentence has ${hanziCount} Hanzi (max ${maxVoiceHanzi}): "${sentence}"`);
      }
      const units = measuredVisualUnits(sentence, entry.placeholders, weights);
      if (units > maxVoiceUnits + 1e-9) {
        add('voice_max_units', `Voice sentence measures ${units} visual units (max ${maxVoiceUnits}): "${sentence}"`);
      }
    }
  }

  // 11. Visual width budget (maxUnits)
  if (typeof entry.maxUnits === 'number' && Number.isFinite(entry.maxUnits)) {
    const textForMeasure = kind === 'clue' ? zh.replace(/[{}[\]]/g, '') : zh;
    const units = measuredVisualUnits(textForMeasure, entry.placeholders, weights);
    if (units > entry.maxUnits + 1e-9) {
      add('max_units', `Visual width ${units} exceeds maxUnits ${entry.maxUnits}`, { units, maxUnits: entry.maxUnits });
    }
  }

  // 12. Locked glossary terms & character names
  const frTrim = sourceFr.trim();
  const enTrim = sourceEn.trim();
  for (const term of glossary?.terms ?? []) {
    if (!term.locked) continue;
    if (term.fr.includes(frTrim) && term.en.includes(enTrim) && zh.trim() !== term.zh) {
      add('glossary_mismatch', `Locked glossary term "${frTrim}" / "${enTrim}" must be "${term.zh}", got "${zh}"`, { expected: term.zh, got: zh });
    }
  }
  for (const person of glossary?.characterNames ?? []) {
    if (!person.locked) continue;
    if ((containsName(sourceFr, person.fr) || containsName(sourceEn, person.en)) && !zh.includes(person.zh)) {
      add('character_name_mismatch', `Character "${person.fr}" must be translated as "${person.zh}"`, person);
    }
  }

  return errors;
}

/** Validates a translated JSONL entry against its source JSONL entry. */
export function checkEntry(sourceEntry, translatedEntry, glossary = loadGlossary()) {
  const errors = [];
  const add = (code, message, detail) => errors.push(detail === undefined ? { code, message } : { code, message, detail });

  if (!translatedEntry || typeof translatedEntry !== 'object') {
    add('missing_translation', 'Translated record is missing or not an object');
    return errors;
  }
  const { zh } = translatedEntry;
  if (zh === undefined || zh === null) {
    add('missing_zh', 'Translated record has no "zh" field');
    return errors;
  }

  const kind = sourceEntry.kind ?? 'plain';
  if (kind === 'pair') {
    if (!Array.isArray(zh) || zh.length !== 2) {
      add('pair_shape', 'Pair entry must translate to a 2-element array [touch, keys]');
      return errors;
    }
    const [frTouch = '', frKeys = ''] = Array.isArray(sourceEntry.fr) ? sourceEntry.fr : [sourceEntry.fr ?? '', ''];
    const [enTouch = '', enKeys = ''] = Array.isArray(sourceEntry.en) ? sourceEntry.en : [sourceEntry.en ?? '', ''];
    for (const err of checkString(zh[0], { sourceFr: frTouch, sourceEn: enTouch, entry: sourceEntry, side: 'touch', scopedElement: true }, glossary)) {
      errors.push({ ...err, side: 'touch' });
    }
    for (const err of checkString(zh[1], { sourceFr: frKeys, sourceEn: enKeys, entry: sourceEntry, side: 'keys', scopedElement: true }, glossary)) {
      errors.push({ ...err, side: 'keys' });
    }
    return errors;
  }

  if (kind === 'lines') {
    if (!Array.isArray(sourceEntry.fr) || !Array.isArray(sourceEntry.en) || sourceEntry.fr.length !== sourceEntry.en.length) {
      add('invalid_source_shape', 'Line-array entry must have equal-length fr and en arrays');
      return errors;
    }
    if (!Array.isArray(zh)) {
      add('lines_shape', `Line-array entry must translate to an array of ${sourceEntry.fr.length} line(s)`);
      return errors;
    }
    if (zh.length !== sourceEntry.fr.length) {
      add('lines_length_parity', `Expected ${sourceEntry.fr.length} line(s), got ${zh.length}`);
    }
    const count = Math.min(zh.length, sourceEntry.fr.length);
    for (let i = 0; i < count; i++) {
      const frLine = typeof sourceEntry.fr[i] === 'string' ? sourceEntry.fr[i] : '';
      const enLine = typeof sourceEntry.en[i] === 'string' ? sourceEntry.en[i] : '';
      for (const err of checkString(zh[i], { sourceFr: frLine, sourceEn: enLine, entry: sourceEntry, side: 'single', scopedElement: true }, glossary)) {
        errors.push({ ...err, index: i });
      }
    }
    const allZhPh = new Set(zh.flatMap((item) => (typeof item === 'string' ? extractPlaceholders(item) : [])));
    for (const p of sourceEntry.placeholders ?? []) {
      if (!allZhPh.has(p.name) && !errors.some((e) => e.code === 'placeholder_missing')) {
        add('placeholder_missing', `Missing placeholder {${p.name}} across lines`, [p.name]);
      }
    }
    return errors;
  }

  if (kind === 'voice' && Array.isArray(sourceEntry.fr)) {
    if (!Array.isArray(zh)) {
      add('voice_shape', `Voice array entry must translate to an array of ${sourceEntry.fr.length} sentence(s)`);
      return errors;
    }
    const maxSentences = glossary?.limits?.slots?.voice?.maxSentences ?? 2;
    if (zh.length < 1 || zh.length > maxSentences) {
      add('voice_sentence_count', `Voice entry must have 1-${maxSentences} sentences, got ${zh.length}`);
    }
    if (zh.length !== sourceEntry.fr.length) {
      add('voice_length_parity', `Expected ${sourceEntry.fr.length} voice sentence(s), got ${zh.length}`);
    }
    const totalSentences = zh.reduce((sum, item) => sum + (typeof item === 'string' ? splitVoiceSentences(item).length : 0), 0);
    if (totalSentences > maxSentences) {
      add('voice_sentence_count', `Voice utterance has ${totalSentences} total sentences (max ${maxSentences})`);
    }
    const count = Math.min(zh.length, sourceEntry.fr.length);
    for (let i = 0; i < count; i++) {
      const frSent = sourceEntry.fr[i] ?? '';
      const enSent = Array.isArray(sourceEntry.en) ? (sourceEntry.en[i] ?? '') : '';
      for (const err of checkString(zh[i], { sourceFr: frSent, sourceEn: enSent, entry: sourceEntry, side: 'voice', scopedElement: true }, glossary)) {
        errors.push({ ...err, index: i });
      }
    }
    const allZhPh = new Set(zh.flatMap((item) => (typeof item === 'string' ? extractPlaceholders(item) : [])));
    for (const p of sourceEntry.placeholders ?? []) {
      if (!allZhPh.has(p.name) && !errors.some((e) => e.code === 'placeholder_missing')) {
        add('placeholder_missing', `Missing placeholder {${p.name}} across voice sentences`, [p.name]);
      }
    }
    return errors;
  }

  if (Array.isArray(sourceEntry.fr) || Array.isArray(sourceEntry.en)) {
    add('invalid_source_shape', `Array-valued source for kind "${kind}" must have explicit kind "pair", "voice", or "lines"`);
    return errors;
  }

  if (Array.isArray(zh)) {
    add('unexpected_array', `Expected string for kind "${kind}", got array`);
    return errors;
  }

  return checkString(zh, {
    sourceFr: typeof sourceEntry.fr === 'string' ? sourceEntry.fr : '',
    sourceEn: typeof sourceEntry.en === 'string' ? sourceEntry.en : '',
    entry: sourceEntry,
    side: kind === 'voice' ? 'voice' : 'single',
  }, glossary);
}

/** Parses a JSONL text into records, throwing with exact line number on syntax errors. */
export function parseJsonl(text, label = 'jsonl') {
  const records = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      records.push(JSON.parse(line));
    } catch (error) {
      throw new Error(`${label}:${i + 1}: invalid JSON (${error.message})`);
    }
  }
  return records;
}

/** Validates an entire translated batch against its extracted source batch. */
export function checkBatch(sourceRecords, translatedRecords, glossary = loadGlossary()) {
  const meta = sourceRecords.find((r) => r.type === 'meta') ?? null;
  const sourceEntries = sourceRecords.filter((r) => r.type !== 'meta');
  const translatedEntries = translatedRecords.filter((r) => r.type !== 'meta');

  const sourceById = new Map();
  for (const entry of sourceEntries) sourceById.set(entry.id, entry);

  const translatedById = new Map();
  const duplicateIds = [];
  const extraIds = [];
  for (const rec of translatedEntries) {
    if (!rec || typeof rec.id !== 'string') continue;
    if (translatedById.has(rec.id)) duplicateIds.push(rec.id);
    translatedById.set(rec.id, rec);
    if (!sourceById.has(rec.id)) extraIds.push(rec.id);
  }

  const missingIds = [];
  const errors = [];
  const retryEntries = [];
  let passed = 0;

  for (const source of sourceEntries) {
    const translated = translatedById.get(source.id);
    if (!translated) {
      missingIds.push(source.id);
      const err = [{ code: 'missing_id', message: `Missing translation for "${source.id}"` }];
      errors.push({ id: source.id, errors: err });
      retryEntries.push({ ...source, previousErrors: err });
      continue;
    }
    const entryErrors = checkEntry(source, translated, glossary);
    if (entryErrors.length === 0) {
      passed++;
    } else {
      errors.push({ id: source.id, zh: translated.zh, errors: entryErrors });
      retryEntries.push({ ...source, previousZh: translated.zh, previousErrors: entryErrors });
    }
  }

  const failed = sourceEntries.length - passed;
  const ok = failed === 0 && duplicateIds.length === 0 && extraIds.length === 0;
  return {
    ok,
    batch: meta?.batch ?? null,
    total: sourceEntries.length,
    passed,
    failed,
    missingIds,
    extraIds,
    duplicateIds,
    errors,
    retryEntries,
  };
}

function main(argv) {
  const args = [];
  let glossaryPath = DEFAULT_GLOSSARY_PATH;
  let retryOut = null;
  let asJson = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--glossary') glossaryPath = argv[++i];
    else if (a === '--retry-out') retryOut = argv[++i];
    else if (a === '--json') asJson = true;
    else args.push(a);
  }
  const [sourcePath, translatedPath] = args;
  if (!sourcePath || !translatedPath) {
    console.error('Usage: node scripts/i18n/check.mjs <source-batch.jsonl> <translated.jsonl> [--glossary <path>] [--retry-out <path>] [--json]');
    process.exit(2);
  }
  const glossary = loadGlossary(glossaryPath);
  const sourceRecords = parseJsonl(readFileSync(sourcePath, 'utf8'), sourcePath);
  const translatedRecords = parseJsonl(readFileSync(translatedPath, 'utf8'), translatedPath);
  const result = checkBatch(sourceRecords, translatedRecords, glossary);

  if (retryOut && result.retryEntries.length > 0) {
    const meta = sourceRecords.find((r) => r.type === 'meta');
    const lines = [...(meta ? [JSON.stringify({ ...meta, retry: true })] : []), ...result.retryEntries.map((e) => JSON.stringify(e))];
    mkdirSync(dirname(retryOut), { recursive: true });
    writeFileSync(retryOut, `${lines.join('\n')}\n`, 'utf8');
  }

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`${result.ok ? 'PASS' : 'FAIL'} ${result.batch ?? sourcePath}: ${result.passed}/${result.total} passed, ${result.failed} failed`);
    if (result.duplicateIds.length) console.log(`  Duplicate IDs: ${result.duplicateIds.join(', ')}`);
    if (result.extraIds.length) console.log(`  Extra IDs: ${result.extraIds.join(', ')}`);
    for (const item of result.errors) {
      for (const err of item.errors) {
        const prefix = err.side ? `[${err.side}] ` : err.index !== undefined ? `[${err.index}] ` : '';
        console.log(`  - ${item.id} ${prefix}${err.code}: ${err.message}`);
      }
    }
  }
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
