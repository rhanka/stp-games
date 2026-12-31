import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkBatch,
  checkEntry,
  checkString,
  countHanzi,
  extractClueMarkers,
  extractPlaceholders,
  loadGlossary,
  measuredVisualUnits,
  parseJsonl,
  splitVoiceSentences,
  visualUnits,
} from './check.mjs';
import { findNonSimplified, T2S_CHAR_MAP, toSimplified } from './t2s.mjs';

const root = join(import.meta.dirname, '../..');
const glossary = loadGlossary();
const codes = (errors: readonly { code: string }[]) => errors.map((e) => e.code);

describe('t2s convert-and-compare table', () => {
  it('is strictly idempotent and contains only distinct Han pairs', () => {
    expect(T2S_CHAR_MAP.size).toBeGreaterThan(2000);
    for (const [trad, simp] of T2S_CHAR_MAP) {
      expect(trad).not.toBe(simp);
      expect(trad).toMatch(/\p{Script=Han}/u);
      expect(simp).toMatch(/\p{Script=Han}/u);
      expect(T2S_CHAR_MAP.has(simp), `overlap on ${trad}->${simp}`).toBe(false);
    }
  });

  it('leaves glossary and everyday Simplified Chinese untouched', () => {
    expect(findNonSimplified(JSON.stringify(glossary))).toEqual([]);
    const samples = [
      '开始游戏，翻开两张卡片找相同的一对。',
      '覆盖、著名、著作、显著、乾坤、慰藉、狼藉、瞭望、干脆、看着、拿着、重复、回复、借口、了解、伙伴。',
      '乐乐和米娅在房间里把球放在桌子下面。',
      '四分之三块馅饼分给五个朋友，每人一样多。',
    ];
    for (const s of samples) {
      expect(toSimplified(s)).toBe(s);
      expect(findNonSimplified(s)).toEqual([]);
    }
  });

  it('converts Traditional characters, context phrases, and flags non-Simplified CJK scripts', () => {
    expect(toSimplified('開始遊戲，選擇難度：簡單、中等、困難')).toBe('开始游戏，选择难度：简单、中等、困难');
    expect(toSimplified('房間乾淨整潔，看著真舒服，請勿重覆點擊')).toBe('房间干净整洁，看着真舒服，请勿重复点击');
    expect(toSimplified('麵包、麵條、頭髮、臺灣平臺、蝸牛、烏龜')).toBe('面包、面条、头发、台湾平台、蜗牛、乌龟');
    // Character-level dual-use conversion with exception list (Finding 9)
    expect(toSimplified('沉著、衣著、著、乾、覆、藉、瞭')).toBe('沉着、衣着、着、干、复、借、了');
    expect(toSimplified('顯著的覆蓋與瞭望臺')).toBe('显著的覆盖与瞭望台');
    expect(toSimplified(toSimplified('沉著、著名、顯著、覆蓋、重覆、乾坤、餅乾'))).toBe(
      toSimplified('沉著、著名、顯著、覆蓋、重覆、乾坤、餅乾'),
    );
    expect(findNonSimplified('點選這裡')).toEqual([
      { kind: 'traditional', found: '點', expected: '点' },
      { kind: 'traditional', found: '選', expected: '选' },
      { kind: 'traditional', found: '這', expected: '这' },
      { kind: 'traditional', found: '裡', expected: '里' },
    ]);
    expect(findNonSimplified('你好ㄅㄆ')).toEqual([
      { kind: 'foreign_cjk', found: 'ㄅ', expected: null },
      { kind: 'foreign_cjk', found: 'ㄆ', expected: null },
    ]);
    expect(findNonSimplified('ゲーム')).toHaveLength(3);
  });
});

describe('visualUnits and helpers', () => {
  it('is exact identity on Latin FR/EN text and weights CJK/fullwidth at 1.85', () => {
    expect(visualUnits('Turn over a card.')).toBe(17);
    expect(visualUnits('Été')).toBe(3);
    expect(visualUnits('开始')).toBe(3.7);
    expect(visualUnits('家庭小游戏')).toBe(9.25);
    expect(visualUnits('第1关')).toBe(4.7);
    expect(visualUnits('你好！')).toBe(5.55);
    expect(countHanzi('第 12 关！')).toBe(2);
  });

  it('substitutes longest placeholder samples before measuring maxUnits (with 2-Hanzi fallback)', () => {
    const placeholders = [{ name: 'count', samples: [1, 12] }, { name: 'game', samples: ['跳跳蛙'] }, { name: 'word', samples: [] }];
    expect(measuredVisualUnits('共{count}关', placeholders)).toBe(visualUnits('共12关'));
    expect(measuredVisualUnits('{game}：玩法', placeholders)).toBe(visualUnits('跳跳蛙：玩法'));
    expect(measuredVisualUnits('提示：{word}', placeholders)).toBe(visualUnits('提示：词语'));
    expect(measuredVisualUnits('提示：{unknown}', [])).toBe(visualUnits('提示：词语'));
  });

  it('extracts placeholders, clue markers, and voice sentences cleanly', () => {
    expect(extractPlaceholders('{a} 和 {b}，再加 {a}')).toEqual(['a', 'b']);
    expect(extractClueMarkers('{下雨了}，米娅要出门。[在椅子上]。')).toEqual({
      clues: ['下雨了'],
      spots: ['在椅子上'],
      unbalanced: false,
    });
    expect(extractClueMarkers('{未闭合')).toMatchObject({ unbalanced: true });
    expect(splitVoiceSentences('每个朋友都要一样多。先切开吧！')).toEqual(['每个朋友都要一样多。', '先切开吧！']);
  });
});

describe('checkString & checkEntry deterministic checks', () => {
  const plain = (overrides: Record<string, unknown> = {}) => ({
    id: 'test::key',
    kind: 'plain',
    slot: 'status',
    fr: 'Retourne une carte pour commencer.',
    en: 'Turn over a card to start.',
    maxUnits: 33.3,
    placeholders: [],
    neverTranslate: [],
    ...overrides,
  });

  it('accepts clean Simplified Chinese child-register translations', () => {
    expect(checkEntry(plain(), { id: 'test::key', zh: '翻开一张牌开始吧。' }, glossary)).toEqual([]);
  });

  it('rejects missing, extra, or malformed placeholders', () => {
    const entry = plain({
      fr: 'Il reste {count} cartes sur {total}.',
      en: '{count} of {total} cards left.',
      placeholders: [{ name: 'count', samples: [3] }, { name: 'total', samples: [12] }],
    });
    expect(checkEntry(entry, { id: entry.id, zh: '还剩{count}/{total}张牌。' }, glossary)).toEqual([]);
    expect(codes(checkEntry(entry, { id: entry.id, zh: '还剩{count}张牌。' }, glossary))).toContain('placeholder_missing');
    expect(codes(checkEntry(entry, { id: entry.id, zh: '还剩{count}/{数量}张牌。' }, glossary))).toEqual(
      expect.arrayContaining(['placeholder_malformed', 'placeholder_missing']),
    );
    expect(codes(checkEntry(entry, { id: entry.id, zh: '还剩{count}/{total}/{extra}张牌。' }, glossary))).toContain('placeholder_extra');

    // Placeholder multiplicity check: dropping a repeated {count} must fail
    const repeated = plain({
      fr: 'Ces {count} colonnes se partagent {count} jardins.',
      en: 'These {count} columns share {count} gardens.',
      placeholders: [{ name: 'count', samples: [2, 4] }],
    });
    expect(checkEntry(repeated, { id: repeated.id, zh: '这{count}列共享{count}个花园。' }, glossary)).toEqual([]);
    expect(codes(checkEntry(repeated, { id: repeated.id, zh: '这{count}列共享这些花园。' }, glossary))).toContain('placeholder_count');
    expect(codes(checkEntry(repeated, { id: repeated.id, zh: '这{count}列{count}共享{count}个花园。' }, glossary))).toContain('placeholder_count');
  });

  it('checks {clue} and [spot] parity for clue entries', () => {
    const entry = plain({
      kind: 'clue',
      fr: '{Il pleut} et Mia va sortir. Ce qu’il lui faut est [sur le siège].',
      en: '{It is raining} and Mia is going out. What she needs is [on the seat].',
      maxUnits: 62.9,
    });
    expect(checkEntry(entry, { id: entry.id, zh: '{下雨了}，米娅要出门。她需要的东西[在椅子上]。' }, glossary)).toEqual([]);
    expect(codes(checkEntry(entry, { id: entry.id, zh: '下雨了，米娅要出门。她需要的东西[在椅子上]。' }, glossary))).toContain('clue_marker_parity');
    expect(codes(checkEntry(entry, { id: entry.id, zh: '{下雨了}，米娅要出门。她需要的东西在椅子上。' }, glossary))).toContain('clue_marker_parity');
    expect(codes(checkEntry(entry, { id: entry.id, zh: '{下雨了}，米娅要出门。[在椅子上' }, glossary))).toContain('clue_marker_malformed');
  });

  it('enforces touch vs keyboard separation on pairs and preserves empty sides', () => {
    const pairEntry = {
      id: 'game::rule[0]',
      kind: 'pair',
      slot: 'rule',
      fr: ['Glisse le doigt pour partir.', 'Une flèche pour partir.'],
      en: ['Swipe to start.', 'Press an arrow key to start.'],
      maxUnits: 62.9,
    };
    expect(checkEntry(pairEntry, { id: pairEntry.id, zh: ['滑动屏幕出发。', '按方向键出发。'] }, glossary)).toEqual([]);
    const leak = checkEntry(pairEntry, { id: pairEntry.id, zh: ['按方向键出发。', '按方向键出发。'] }, glossary);
    expect(codes(leak)).toContain('keys_on_touch');
    expect(leak[0]).toMatchObject({ side: 'touch' });

    const keysOnlyPair = {
      id: 'game::rule[5]',
      kind: 'pair',
      slot: 'rule',
      fr: ['', 'Au clavier : flèches et Entrée pour jouer.'],
      en: ['', 'Keyboard: arrows and Enter to play.'],
      maxUnits: 62.9,
    };
    expect(checkEntry(keysOnlyPair, { id: keysOnlyPair.id, zh: ['', '用键盘时：按方向键和回车键操作。'] }, glossary)).toEqual([]);
    expect(codes(checkEntry(keysOnlyPair, { id: keysOnlyPair.id, zh: ['触摸屏幕。', '按方向键和回车键。'] }, glossary))).toContain('expected_empty');
  });

  it('enforces voice rules: 1-2 sentences, no digits, ending 。！？, no forbidden signs, length <= 28 Hanzi', () => {
    const voiceEntry = {
      id: 'cube::START',
      kind: 'voice',
      slot: 'voice',
      fr: ['Donne une seule couleur à chaque face.', 'Glisse sur le cube pour tourner une rangée.'],
      en: ['Give each face a single colour.', 'Slide on the cube to turn a row.'],
      maxUnits: 51.8,
    };
    expect(checkEntry(voiceEntry, { id: voiceEntry.id, zh: ['让每一面都变成同一种颜色。', '在方块上滑动就能转动一行。'] }, glossary)).toEqual([]);
    expect(codes(checkEntry(voiceEntry, { id: voiceEntry.id, zh: ['让每1面都变成同一种颜色。', '滑动方块。'] }, glossary))).toContain('voice_digits');
    expect(codes(checkEntry(voiceEntry, { id: voiceEntry.id, zh: ['让每一面都变成同一种颜色', '滑动方块。'] }, glossary))).toContain('voice_ending');
    expect(codes(checkEntry(voiceEntry, { id: voiceEntry.id, zh: ['请点击「开始」按钮。', '滑动方块。'] }, glossary))).toContain('voice_forbidden_sign');
    expect(codes(checkEntry(voiceEntry, { id: voiceEntry.id, zh: ['让每一面都变成同一种颜色。'] }, glossary))).toContain('voice_length_parity');
    const tooLong = '一二三四五六七八九十一二三四五六七八九十一二三四五六七八九。';
    expect(codes(checkEntry(voiceEntry, { id: voiceEntry.id, zh: [tooLong, '滑动方块。'] }, glossary))).toEqual(
      expect.arrayContaining(['voice_length', 'voice_max_units']),
    );
    expect(codes(checkEntry(voiceEntry, { id: voiceEntry.id, zh: ['第一句。第二句。', '第三句。'] }, glossary))).toContain('voice_sentence_count');

    const singleVoice = {
      id: 'avant-la-pluie::UNDER',
      kind: 'voice',
      slot: 'voice',
      fr: 'Un nuage tremble. Regarde ce qui est dessous.',
      en: 'A cloud shakes. Look at what is under it.',
      maxUnits: 51.8,
    };
    expect(checkEntry(singleVoice, { id: singleVoice.id, zh: '有一朵云在晃动。看看它下面有什么。' }, glossary)).toEqual([]);
    expect(codes(checkEntry(singleVoice, { id: singleVoice.id, zh: '第一句。第二句。第三句。' }, glossary))).toContain('voice_sentence_count');
  });

  it('rejects Traditional script, formal 您, stiff software terms, commercial brands, NBSP, spaces, halfwidth punct, stray Latin, and maxUnits overflow', () => {
    expect(codes(checkEntry(plain(), { id: 'test::key', zh: '請翻開一張牌開始吧。' }, glossary))).toContain('traditional_script');
    expect(codes(checkEntry(plain(), { id: 'test::key', zh: '请您翻开一张牌。' }, glossary))).toContain('formal_pronoun');
    expect(codes(checkEntry(plain(), { id: 'test::key', zh: '当前执行翻牌。' }, glossary))).toContain('stiff_term');
    expect(codes(checkEntry(plain(), { id: 'test::key', zh: '像俄罗斯方块一样摆放。' }, glossary))).toContain('forbidden_brand');
    expect(codes(checkEntry(plain(), { id: 'test::key', zh: '翻开\u00a0一张牌。' }, glossary))).toContain('nbsp');
    expect(codes(checkEntry(plain(), { id: 'test::key', zh: '翻开一张牌 ：开始。' }, glossary))).toContain('space_around_cjk_punct');
    expect(codes(checkEntry(plain(), { id: 'test::key', zh: '翻开一张牌,开始!' }, glossary))).toContain('halfwidth_punct');
    expect(codes(checkEntry(plain(), { id: 'test::key', zh: '翻开一张 card 开始。' }, glossary))).toContain('stray_latin');
    expect(codes(checkEntry(plain(), { id: 'test::key', zh: 'Turn over a card.' }, glossary))).toEqual(
      expect.arrayContaining(['missing_hanzi', 'stray_latin']),
    );
    const btn = plain({ slot: 'button', fr: 'Annuler', en: 'Undo', maxUnits: 9.25 });
    expect(codes(checkEntry(btn, { id: btn.id, zh: '撤销上一步操作' }, glossary))).toContain('max_units');
  });

  it('enforces locked glossary terms, character names, and never-translate tokens', () => {
    const undo = plain({ slot: 'button', fr: 'Annuler', en: 'Undo', maxUnits: 9.25 });
    expect(checkEntry(undo, { id: undo.id, zh: '撤销' }, glossary)).toEqual([]);
    expect(codes(checkEntry(undo, { id: undo.id, zh: '取消' }, glossary))).toContain('glossary_mismatch');

    const defaire = plain({ slot: 'button', fr: 'Défaire', en: 'Undo', maxUnits: 9.25 });
    expect(checkEntry(defaire, { id: defaire.id, zh: '撤销' }, glossary)).toEqual([]);

    const cancel = plain({ slot: 'button', fr: 'Annuler', en: 'Cancel', maxUnits: 9.25 });
    expect(checkEntry(cancel, { id: cancel.id, zh: '取消' }, glossary)).toEqual([]);
    expect(codes(checkEntry(cancel, { id: cancel.id, zh: '撤销' }, glossary))).toContain('glossary_mismatch');

    const help = plain({ slot: 'option', fr: 'Aide', en: 'Help', maxUnits: 9.25 });
    expect(checkEntry(help, { id: help.id, zh: '帮助' }, glossary)).toEqual([]);
    expect(codes(checkEntry(help, { id: help.id, zh: '提示' }, glossary))).toContain('glossary_mismatch');

    const hint = plain({ slot: 'button', fr: 'Indice', en: 'Hint', maxUnits: 9.25 });
    expect(checkEntry(hint, { id: hint.id, zh: '提示' }, glossary)).toEqual([]);
    expect(codes(checkEntry(hint, { id: hint.id, zh: '帮助' }, glossary))).toContain('glossary_mismatch');

    const replay = plain({ slot: 'button', fr: 'Rejouer', en: 'Play again', maxUnits: 9.25 });
    expect(checkEntry(replay, { id: replay.id, zh: '再玩一次' }, glossary)).toEqual([]);
    expect(codes(checkEntry(replay, { id: replay.id, zh: '重玩' }, glossary))).toContain('glossary_mismatch');

    const restart = plain({ slot: 'button', fr: 'Recommencer', en: 'Start again', maxUnits: 9.25 });
    expect(checkEntry(restart, { id: restart.id, zh: '重新开始' }, glossary)).toEqual([]);

    const leo = plain({ fr: 'Léo pose le livre sur la table.', en: 'Léo puts the book on the table.' });
    expect(checkEntry(leo, { id: leo.id, zh: '乐乐把书放在桌子上。' }, glossary)).toEqual([]);
    expect(codes(checkEntry(leo, { id: leo.id, zh: '小明把书放在桌子上。' }, glossary))).toContain('character_name_mismatch');

    const view3d = plain({
      fr: 'La vue 3D utilise WebGL2.',
      en: 'The 3D view uses WebGL2.',
      neverTranslate: ['3D', 'WebGL2'],
    });
    expect(checkEntry(view3d, { id: view3d.id, zh: '3D视角需要WebGL2。' }, glossary)).toEqual([]);
    expect(codes(checkEntry(view3d, { id: view3d.id, zh: '三维视角需要图形支持。' }, glossary))).toContain('never_translate_lost');
  });

  it('avoids false positives on empty-cell 空格 and scopes stiff terms to child-facing slots', () => {
    const emptyCellRule = plain({
      slot: 'rule',
      fr: 'Avec au moins une case vide entre deux groupes.',
      en: 'With at least one empty cell between two groups.',
      maxUnits: 62.9,
    });
    expect(checkEntry(emptyCellRule, { id: emptyCellRule.id, zh: '两组之间至少留一个空格。' }, glossary)).toEqual([]);
    expect(codes(checkEntry(emptyCellRule, { id: emptyCellRule.id, zh: '按空格键跳过。' }, glossary))).toContain('keys_on_touch');
    expect(codes(checkEntry(emptyCellRule, { id: emptyCellRule.id, zh: '按空格开始。' }, glossary))).toContain('keys_on_touch');

    const parentSetting = plain({
      id: 'src/shell/learning/texts.ts::settings.modeIntro',
      audience: 'parent',
      fr: 'Les réglages actuels restent sur cet appareil.',
      en: 'Current settings stay on this device.',
      maxUnits: 62.9,
    });
    expect(checkEntry(parentSetting, { id: parentSetting.id, zh: '当前设置仅保存在本设备上，供用户查看。' }, glossary)).toEqual([]);

    const privacyEntry = plain({
      id: 'src/pwa/privacy.ts::privacyPages.title',
      fr: 'Confidentialité',
      en: 'Privacy policy',
      maxUnits: 33.3,
    });
    expect(checkEntry(privacyEntry, { id: privacyEntry.id, zh: '当前用户隐私说明' }, glossary)).toEqual([]);
  });

  it('allows purely symbolic or numeric separator entries without requiring Hanzi', () => {
    const sep = {
      id: 'src/games/flipper/show.ts::SEP',
      kind: 'plain',
      slot: 'format',
      fr: ' ',
      en: ',',
      maxUnits: 4,
      neverTranslate: [],
    };
    expect(checkString(',', { sourceFr: sep.fr, sourceEn: sep.en, entry: sep }, glossary)).toEqual([]);
  });

  it('validates line-array entries element-wise, handles per-line placeholders, and rejects unshaped arrays or empty translations', () => {
    const linesEntry = {
      id: 'src/games/a-sa-place/texts.ts::yours',
      kind: 'lines',
      slot: 'status',
      fr: ['Dans ta chambre,', '{thing} est {spot}.'],
      en: ['In your room,', 'the {thing} is {spot}.'],
      placeholders: [{ name: 'thing', samples: ['钥匙', '皮球'] }, { name: 'spot', samples: ['桌子上', '床底下'] }],
      maxUnits: 33.3,
    };
    expect(checkEntry(linesEntry, { id: linesEntry.id, zh: ['在你的房间里，', '{thing}在{spot}。'] }, glossary)).toEqual([]);
    expect(codes(checkEntry(linesEntry, { id: linesEntry.id, zh: ['', '{thing}在{spot}。'] }, glossary))).toContain('empty');
    expect(codes(checkEntry(linesEntry, { id: linesEntry.id, zh: ['在你的房间里，', '{thing}在这里。'] }, glossary))).toContain('placeholder_missing');
    expect(codes(checkEntry(linesEntry, { id: linesEntry.id, zh: '在你的房间里，{thing}在{spot}。' }, glossary))).toContain('lines_shape');
    expect(codes(checkEntry(linesEntry, { id: linesEntry.id, zh: ['只有一行。'] }, glossary))).toContain('lines_length_parity');

    // Unshaped plain array source must NEVER pass an empty string or invert checks
    const unshaped = {
      id: 'legacy::array',
      kind: 'plain',
      slot: 'status',
      fr: ['Ligne 1', 'Ligne 2'],
      en: ['Line 1', 'Line 2'],
      maxUnits: 33.3,
    };
    expect(codes(checkEntry(unshaped, { id: unshaped.id, zh: '' }, glossary))).toContain('invalid_source_shape');
    expect(codes(checkEntry(unshaped, { id: unshaped.id, zh: ['第一行', '第二行'] }, glossary))).toContain('invalid_source_shape');

    // Empty zh must fail even when only one source language is non-empty
    expect(codes(checkString('', { sourceFr: 'Bonjour', sourceEn: '', entry: plain() }, glossary))).toContain('empty');

    // Flipper status.ready pair with placeholders on both touch and keys sides
    const flipperReady = {
      id: 'src/games/flipper/texts.ts::status.ready',
      kind: 'pair',
      slot: 'status',
      fr: ['Balle {ball} sur {balls}. Tire, puis lâche !', 'Balle {ball} sur {balls}. Tiens la flèche du bas.'],
      en: ['Ball {ball} of {balls}. Pull, then let go!', 'Ball {ball} of {balls}. Hold the down arrow.'],
      placeholders: [{ name: 'ball', samples: [2, 4] }, { name: 'balls', samples: [3, 5] }],
      maxUnits: 33.3,
    };
    expect(checkEntry(flipperReady, {
      id: flipperReady.id,
      zh: ['第{ball}/{balls}球。下拉后松手！', '第{ball}/{balls}球。按住方向键下。'],
    }, glossary)).toEqual([]);
    expect(codes(checkEntry(flipperReady, {
      id: flipperReady.id,
      zh: ['第{ball}/{balls}球。按住方向键下。', '第{ball}/{balls}球。按住方向键下。'],
    }, glossary))).toContain('keys_on_touch');
  });
});

describe('checkBatch and CLI retry output', () => {
  const workDir = join(root, 'tmp/chinese/test-check-cli');

  afterEach(() => {
    if (existsSync(workDir)) rmSync(workDir, { recursive: true, force: true });
  });

  it('detects missing, duplicate, and extra IDs and builds retry entries', () => {
    const source = [
      { type: 'meta', batch: 'game-demo.jsonl', group: 'game', game: 'demo' },
      { type: 'entry', id: 'demo::a', kind: 'plain', fr: 'Pause', en: 'Pause', maxUnits: 9.25 },
      { type: 'entry', id: 'demo::b', kind: 'plain', fr: 'Fermer', en: 'Close', maxUnits: 9.25 },
    ];
    const translated = [
      { id: 'demo::a', zh: '暂停' },
      { id: 'demo::a', zh: '暂停' },
      { id: 'demo::extra', zh: '多余' },
    ];
    const res = checkBatch(source, translated, glossary);
    expect(res.ok).toBe(false);
    expect(res.passed).toBe(1);
    expect(res.failed).toBe(1);
    expect(res.missingIds).toEqual(['demo::b']);
    expect(res.duplicateIds).toEqual(['demo::a']);
    expect(res.extraIds).toEqual(['demo::extra']);
    expect(res.retryEntries).toHaveLength(1);
    expect(res.retryEntries[0].id).toBe('demo::b');
  });

  it('runs via CLI, exits 0 on pass and 1 on fail with --retry-out', () => {
    mkdirSync(workDir, { recursive: true });
    const srcPath = join(workDir, 'src.jsonl');
    const okPath = join(workDir, 'ok.jsonl');
    const badPath = join(workDir, 'bad.jsonl');
    const retryPath = join(workDir, 'retry.jsonl');

    const srcLines = [
      JSON.stringify({ type: 'meta', batch: 'demo.jsonl' }),
      JSON.stringify({ type: 'entry', id: 'demo::pause', kind: 'plain', fr: 'Pause', en: 'Pause', maxUnits: 9.25 }),
      JSON.stringify({ type: 'entry', id: 'demo::close', kind: 'plain', fr: 'Fermer', en: 'Close', maxUnits: 9.25 }),
    ];
    writeFileSync(srcPath, `${srcLines.join('\n')}\n`);
    writeFileSync(okPath, `${[JSON.stringify({ id: 'demo::pause', zh: '暂停' }), JSON.stringify({ id: 'demo::close', zh: '关闭' })].join('\n')}\n`);
    writeFileSync(badPath, `${[JSON.stringify({ id: 'demo::pause', zh: '暫停' }), JSON.stringify({ id: 'demo::close', zh: '关闭' })].join('\n')}\n`);

    const passOut = execFileSync('node', [join(root, 'scripts/i18n/check.mjs'), srcPath, okPath, '--json'], { encoding: 'utf8' });
    expect(JSON.parse(passOut).ok).toBe(true);

    let failedCode = 0;
    try {
      execFileSync('node', [join(root, 'scripts/i18n/check.mjs'), srcPath, badPath, '--retry-out', retryPath, '--json'], { encoding: 'utf8', stdio: 'pipe' });
    } catch (err) {
      failedCode = (err as { status?: number }).status ?? 0;
    }
    expect(failedCode).toBe(1);
    const retry = parseJsonl(readFileSync(retryPath, 'utf8'));
    expect(retry).toHaveLength(2);
    expect(retry[0]).toMatchObject({ type: 'meta', retry: true });
    expect(retry[1]).toMatchObject({ id: 'demo::pause' });
  });
});
