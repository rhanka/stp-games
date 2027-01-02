// Representative sample argument providers, branch expansions, and probe-diff template synthesis
// for code-built function-valued text entries. Pure Node, zero dependencies.

/** Parses parameter names from a compiled JS function string (top-level identifiers or destructured keys). */
export function parseParamSpecs(fn) {
  const src = fn.toString().trim();
  let raw = '';
  const parenStart = src.indexOf('(');
  const arrowIdx = src.indexOf('=>');
  if (arrowIdx >= 0 && (parenStart < 0 || arrowIdx < parenStart)) {
    raw = src.slice(0, arrowIdx).trim();
  } else if (parenStart >= 0) {
    let depth = 0;
    for (let i = parenStart; i < src.length; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') {
        depth--;
        if (depth === 0) {
          raw = src.slice(parenStart + 1, i);
          break;
        }
      }
    }
  }
  if (!raw.trim()) return [];
  const params = [];
  let depth = 0;
  let cur = '';
  for (const ch of raw) {
    if (ch === '{' || ch === '[' || ch === '(') depth++;
    else if (ch === '}' || ch === ']' || ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      params.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) params.push(cur.trim());
  return params.map((p) => {
    const eq = p.indexOf('=');
    const cleaned = (eq >= 0 ? p.slice(0, eq) : p).trim().replace(/^\.\.\./, '');
    const isDestructured = cleaned.startsWith('{') || cleaned.startsWith('[');
    const names = isDestructured
      ? [...cleaned.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)].map((m) => m[0])
      : [cleaned];
    return { raw: cleaned, isDestructured, name: isDestructured ? names[0] ?? 'arg' : cleaned, names };
  });
}

/**
 * Pure formatters (durations, clocks, ordinals, byte sizes, dates, percentages, separators, equations)
 * that belong in locale formatting code, not in LLM translation batches.
 */
export const PURE_FORMATTERS = {
  'src/games/alunissage/texts.ts::padDist': 'Pure distance formatter (`<n> m`); implement in locale code.',
  'src/games/cinq-fois-cinq/texts.ts::previewPair': 'Symbolic score delta formatter (`now → best`); language-neutral.',
  'src/games/cube/texts.ts::time': 'Pure duration formatter (`s` / `min ss`); implement in locale code.',
  'src/games/degringolade/texts.ts::ordinal': 'French/English ordinal suffix (`er`/`e` vs `st`/`nd`/`rd`/`th`); Chinese uses prefix `第n` in code.',
  'src/games/degringolade/texts.ts::rank': 'Pure ordinal rank formatter (`1er`/`2e` vs `1st`/`2nd`); Chinese uses `第n` in code.',
  'src/games/degringolade/texts.ts::seconds': 'Pure stopwatch formatter (`0:01,0` vs `0:01.0`); implement in locale code.',
  'src/games/enclos-a-calcul/texts.ts::cursorTool': 'Pure punctuation wrapper around already-extracted `tools[tool]` label.',
  'src/games/grand-ressort/texts.ts::time': 'Pure duration formatter (`s` / `min s`); implement in locale code.',
  'src/games/la-suite-en-chemin/texts.ts::clock': 'Pure duration formatter (`min ss` / `m:ss`); implement in locale code.',
  'src/games/les-veilleuses/texts.ts::clock': 'Pure duration formatter (`min ss` / `m:ss`); implement in locale code.',
  'src/games/six-nombres/texts.ts::clock': 'Pure duration formatter (`min ss` / `m:ss`); implement in locale code.',
  'src/games/six-nombres/texts.ts::made': 'Pure arithmetic equation formatter (`6 + 4 = 10.`); language-neutral.',
  'src/games/taquin/texts.ts::clock': 'Pure duration formatter (`min ss` / `m:ss`); implement in locale code.',
  'src/note-highway/texts.ts::progress': 'Pure percentage formatter (`75 %` / `75%`); implement in locale code.',
  'src/shell/limits/texts.ts::clock': 'Pure clock-of-day formatter (`10 h 15` / `10:15`); implement in locale code.',
  'src/shell/limits/texts.ts::page.date': 'Locale date formatter backed by `Intl.DateTimeFormat`; switch locale to `zh-CN` in code.',
  'src/shell/loading/texts.ts::size': 'Pure byte-size formatter (`42 ko` / `2,4 Mo`); implement in locale code.',
};

/**
 * Complex compositional/algorithmic code builders whose variable multi-clause or language-specific
 * grammar cannot be safely represented as flat JSONL templates without silent runtime corruption.
 */
export const COMPOSITIONAL_BUILDERS = {
  'src/games/chacun-sa-part/texts.ts::order': 'Dynamic multi-food fraction order builder (`orderOf`); Design §3 implements denominator-first Chinese builders in code.',
  'src/games/chacun-sa-part/texts.ts::seen': 'Dynamic nested-cut fraction description builder (`seenOf`); Design §3 implements Chinese nested cuts in code.',
  'src/games/dix-par-boite/texts.ts::orderSaid': 'Algorithmic place-value number-word builder (`frenchWords`/`englishWords` + tens/ones); implement Chinese builder in code.',
  'src/games/dix-par-boite/texts.ts::next': 'Dynamic variable-length list joiner (`puis 14, puis 27`); implement in code.',
  'src/games/dix-par-boite/texts.ts::order': 'Algorithmic place-value order builder combining `orderSaid` and task wrapper; implement in code.',
  'src/games/dix-par-boite/texts.ts::exact': 'Compositional boxes+loose place-value builder with conditional clauses; implement in code.',
  'src/games/dix-par-boite/texts.ts::otherWay': 'Compositional alternative decomposition builder with conditional clauses; implement in code.',
  'src/games/dix-par-boite/texts.ts::reversed': 'Compositional tens/ones reversal explanation builder; implement in code.',
  'src/games/dix-par-boite/texts.ts::counted': 'Compositional tens/ones counter readout with optional box-open clause; implement in code.',
  'src/games/dix-par-boite/texts.ts::won': 'Multi-clause end-of-round summary combining stars, remaining marbles, and boxes/loose breakdown; implement in code.',
  'src/games/ecris-et-hop/texts.ts::helps': 'Language-coupled article+word phonics feedback (hidden alphabet game per Design §3).',
  'src/games/ecris-et-hop/texts.ts::thinks': 'Language-coupled article+word phonics prompt (hidden alphabet game per Design §3).',
  'src/games/ecris-et-hop/texts.ts::appears': 'Language-coupled article+word phonics prompt (hidden alphabet game per Design §3).',
  'src/games/ecris-et-hop/texts.ts::won': 'Dynamic word-list + optional star clause end summary (hidden alphabet game per Design §3).',
  'src/games/en-orbite/texts.ts::kept': 'Loop-assembled chapter+difficulty+score summary (`Chapitre c level score/27`); implement in code.',
  'src/games/enclos-a-calcul/texts.ts::kept': 'Loop-assembled difficulty+stars+formatted-time summary; implement in code.',
  'src/games/la-cloture-du-pre/texts.ts::kept': 'Loop-assembled difficulty+stars+formatted-time summary; implement in code.',
  'src/games/la-foire-aux-noisettes/texts.ts::kept': 'Loop-assembled difficulty+daily-stars win summary; implement in code.',
  'src/games/le-code-des-coquillages/texts.ts::row': 'Dynamic shell-list + optional ruled-out list aria readout; implement in code.',
  'src/games/le-code-des-coquillages/texts.ts::tried': 'Dynamic shell-list + conditional pearl/pebble combinator readout; implement in code.',
  'src/games/le-code-des-coquillages/texts.ts::told': 'Conditional pearl/pebble combinator omitting zero-count clauses; implement in code.',
  'src/games/le-code-des-coquillages/texts.ts::explained': 'Conditional multi-sentence pearl/pebble explanation omitting zero-count clauses; implement in code.',
  'src/games/le-code-des-coquillages/texts.ts::why.one': 'Conditional pearl/pebble combinator fragment; implement in code.',
  'src/games/les-toits-en-vue/texts.ts::cell': 'Multi-clause accessibility cell readout joining optional ruled-out heights and edge bird clues; implement in code.',
  'src/games/petit-saut/texts.ts::minuteOver': 'Dynamic array-joined summary of up to 4 optional clauses; implement in code.',
  'src/games/petit-saut/texts.ts::outcome': 'Dynamic array-joined summary of up to 6 optional clauses; implement in code.',
  'src/games/sommes-croisees/texts.ts::status.stageClear': 'FR/EN placeholder asymmetry (`fr` ignores `_name` while `en` interpolates `{name}`); handle in code.',
  'src/games/un-chat-par-jardin/texts.ts::cell': 'Multi-clause accessibility cell readout with 3 orthogonal boolean flags and garden lookup; implement in code.',
  'src/narrative/gestures/throw.ts::aim': 'Dynamic 2D direction-step joiner (`right/left` + `up/down` or `0`); implement in code.',
};

const SUDOKU_FR_SYM = (s) => ({ name: s, the: `le ${s}`, many: s });
const SUDOKU_EN_SYM = (s) => ({ name: s, the: `the ${s}`, many: s });

/**
 * Single-branch functions needing domain-specific probe tuples or explicit multi-placeholder templates
 * (e.g. destructured objects, lookup helpers, `index + 1` arithmetic, formatted numbers/clocks/sizes, or array returns).
 */
export const TEMPLATE_SPECS = {
  // a-sa-place
  'src/games/a-sa-place/texts.ts::alone': {
    params: { thing: ['cle', 'ballon'] },
    displaySamples: { thing: ['钥匙', '皮球'] },
  },
  'src/games/a-sa-place/texts.ts::chosen': {
    params: { thing: ['ballon', 'livre'] },
    displaySamples: { thing: ['皮球', '书本'] },
  },
  'src/games/a-sa-place/texts.ts::stays': {
    params: { thing: ['ballon', 'chat'] },
    displaySamples: { thing: ['皮球', '小猫'] },
  },
  'src/games/a-sa-place/texts.ts::yours': {
    params: { thing: ['cle', 'ballon'], spot: ['table:sur', 'lit:sous'] },
    displaySamples: { thing: ['钥匙', '皮球'], spot: ['桌子上', '床底下'] },
    kind: 'lines',
  },
  'src/games/a-sa-place/texts.ts::underlined': {
    fr: 'Mots soulignés : {words}.',
    en: 'Underlined words: {words}.',
    placeholders: [{ name: 'words', samples: ['“下雨”、“椅子”'] }],
    examples: [
      { args: [['pluie', 'siège']], fr: 'Mots soulignés : « pluie », « siège ».', en: 'Underlined words: “pluie”, “siège”.' },
    ],
  },
  'src/games/a-sa-place/texts.ts::ends': {
    params: { thing: ['cle', 'livre'] },
    displaySamples: { thing: ['钥匙', '书本'] },
  },
  'src/games/a-sa-place/texts.ts::think': {
    params: { spot: ['table:sur', 'lit:sous'] },
    displaySamples: { spot: ['桌子', '小床'] },
  },
  'src/games/a-sa-place/texts.ts::atThing': {
    params: { thing: ['cle', 'ballon'] },
    displaySamples: { thing: ['钥匙', '皮球'] },
  },

  // alunissage
  'src/games/alunissage/texts.ts::lost': {
    params: { sector: [2, 4], total: [5, 8], score: [120, 450] },
  },
  'src/games/alunissage/texts.ts::kept': {
    makeArgs: ({ items }) => [items],
    params: { items: [{ facile: 1200 }, { moyen: 2450 }] },
    displaySamples: { items: ['简单 1200，中等 2450'] },
  },

  // asteroides
  'src/games/asteroides/texts.ts::progress': {
    params: { brought: [2, 5], goal: [8, 12] },
  },

  // bond-par-bond
  'src/games/bond-par-bond/texts.ts::nextStone': {
    fr: 'Après {before}, c’est {after}.',
    en: 'After {before} comes {after}.',
    placeholders: [{ name: 'before', samples: [2, 5] }, { name: 'after', samples: [3, 6] }],
    examples: [
      { args: [2], fr: 'Après 2, c’est 3.', en: 'After 2 comes 3.' },
      { args: [5], fr: 'Après 5, c’est 6.', en: 'After 5 comes 6.' },
    ],
  },

  // bulles
  'src/games/bulles/texts.ts::freed': {
    params: { creature: [0, 1], count: [2, 4] },
    displaySamples: { creature: ['海星', '小鱼'], count: [2, 4] },
  },

  // chacun-sa-part
  'src/games/chacun-sa-part/texts.ts::gaveTo': {
    params: { guest: ['lapin', 'ours'] },
    displaySamples: { guest: ['小兔', '小熊'] },
  },
  'src/games/chacun-sa-part/texts.ts::took': {
    params: { guest: ['lapin', 'ours'] },
    displaySamples: { guest: ['小兔', '小熊'] },
  },
  'src/games/chacun-sa-part/texts.ts::full': {
    params: { guest: ['lapin', 'ours'] },
    displaySamples: { guest: ['小兔', '小熊'] },
  },
  'src/games/chacun-sa-part/texts.ts::unequal': {
    params: { most: ['ours', 'chat'], least: ['lapin', 'souris'] },
    displaySamples: { most: ['小熊', '小猫'], least: ['小兔', '老鼠'] },
  },
  'src/games/chacun-sa-part/texts.ts::told': {
    makeArgs: ({ share }) => [share],
    params: {
      share: [
        { food: 'tarte', goods: [259_200, 129_600], guests: ['lapin', 'renard'] },
        { food: 'pain', goods: [259_200], guests: ['lapin', 'renard', 'ours'] },
      ],
    },
    displaySamples: { share: ['四分之三', '三分之一'] },
  },
  'src/games/chacun-sa-part/texts.ts::short': {
    makeArgs: ({ fraction, food }) => [fraction, food],
    params: {
      fraction: [{ top: 1, bottom: 4 }, { top: 2, bottom: 5 }],
      food: ['tarte', 'pain'],
    },
    displaySamples: { fraction: ['1/4', '2/5'], food: ['一块馅饼', '一条面包'] },
  },
  'src/games/chacun-sa-part/texts.ts::long': {
    makeArgs: ({ fraction, food }) => [fraction, food],
    params: {
      fraction: [{ top: 3, bottom: 4 }, { top: 4, bottom: 5 }],
      food: ['pain', 'tarte'],
    },
    displaySamples: { fraction: ['3/4', '4/5'], food: ['一条面包', '一块馅饼'] },
  },
  'src/games/chacun-sa-part/texts.ts::count': {
    params: { food: ['tarte', 'pain'] },
    displaySamples: { food: ['一整块馅饼', '一整条面包'] },
  },
  'src/games/chacun-sa-part/texts.ts::counted': {
    makeArgs: ({ top, bottom, food }) => [{ top, bottom }, food],
    params: { top: [3, 5], bottom: [4, 8], food: ['tarte', 'pain'] },
    displaySamples: { top: [3, 5], bottom: [4, 8], food: ['一整块馅饼', '一整条面包'] },
  },
  'src/games/chacun-sa-part/texts.ts::named': {
    fr: '{share} chacun : {fraction} d’{food}.',
    en: '{share} each: {fraction} of {food}.',
    placeholders: [
      { name: 'share', samples: ['四分之三', '二分之一'] },
      { name: 'fraction', samples: ['3/4', '1/2'] },
      { name: 'food', samples: ['一块馅饼', '一条面包'] },
    ],
    examples: [
      {
        args: [{ top: 3, bottom: 4 }, { food: 'tarte', goods: [259_200, 259_200, 259_200], guests: ['lapin', 'renard', 'ours', 'chat'] }],
        fr: 'Trois quarts chacun : 3/4 d’une tarte.',
        en: 'Three quarters each: 3/4 of a tart.',
      },
    ],
  },
  'src/games/chacun-sa-part/texts.ts::other': {
    makeArgs: ({ fraction }) => [fraction],
    params: { fraction: [{ top: 1, bottom: 2 }, { top: 3, bottom: 4 }] },
    displaySamples: { fraction: ['1/2', '3/4'] },
  },
  'src/games/chacun-sa-part/texts.ts::twice': {
    makeArgs: ({ first, second }) => [first, second],
    params: {
      first: [{ top: 1, bottom: 2 }, { top: 2, bottom: 3 }],
      second: [{ top: 2, bottom: 4 }, { top: 4, bottom: 6 }],
    },
    displaySamples: { first: ['1/2', '2/3'], second: ['2/4', '4/6'] },
  },

  // cinq-fois-cinq (fixes {index}1 / {row}1 / {col}1 arithmetic corruption + left boolean)
  'src/games/cinq-fois-cinq/texts.ts::rowShort': { params: { index: [1, 3] }, displaySamples: { index: [2, 4] } },
  'src/games/cinq-fois-cinq/texts.ts::colShort': { params: { index: [1, 3] }, displaySamples: { index: [2, 4] } },
  'src/games/cinq-fois-cinq/texts.ts::rowName': { params: { index: [1, 3] }, displaySamples: { index: [2, 4] } },
  'src/games/cinq-fois-cinq/texts.ts::colName': { params: { index: [1, 3] }, displaySamples: { index: [2, 4] } },
  'src/games/cinq-fois-cinq/texts.ts::placed': {
    params: { card: ['Xalpha', 'Ybeta'], row: [1, 3], col: [2, 4] },
    displaySamples: { card: ['红桃7', '黑桃K'], row: [2, 4], col: [3, 5] },
  },
  'src/games/cinq-fois-cinq/texts.ts::squareInfo': {
    params: { row: [1, 3], col: [2, 4], rowText: ['Xalpha', 'Ybeta'], colText: ['Zgamma', 'Wdelta'] },
    displaySamples: { row: [2, 4], col: [3, 5], rowText: ['一对'], colText: ['顺子'] },
  },
  'src/games/cinq-fois-cinq/texts.ts::occupied': {
    params: { card: ['Xalpha', 'Ybeta'], row: [1, 3], col: [2, 4] },
    displaySamples: { card: ['红桃7'], row: [2, 4], col: [3, 5] },
  },
  'src/games/cinq-fois-cinq/texts.ts::hintAt': {
    params: { row: [1, 3], col: [2, 4], left: [2, 5] },
    displaySamples: { row: [2, 4], col: [3, 5], left: [2, 5] },
  },
  'src/games/cinq-fois-cinq/texts.ts::kept': {
    makeArgs: ({ items }) => items,
    params: { items: [[12, 0, 0], [0, 34, 0]] },
    displaySamples: { items: ['简单 12，中等 34'] },
  },

  // cube
  'src/games/cube/texts.ts::layer': {
    params: { turn: ['Xalpha', 'Ybeta'] },
    displaySamples: { turn: ['向右转顶层'] },
    allowKeys: true,
  },

  // echecs (Chinese has no grammatical gender)
  'src/games/echecs/texts.ts::promoted': {
    makeArgs: ({ piece, square }) => [piece, false, square],
    params: { piece: ['Xalpha', 'Ybeta'], square: ['e8', 'a8'] },
    displaySamples: { piece: ['王后', '战车'], square: ['e8', 'a8'] },
  },
  'src/games/echecs/texts.ts::taken': {
    makeArgs: ({ piece, square }) => [piece, false, square],
    params: { piece: ['Xalpha', 'Ybeta'], square: ['d5', 'f7'] },
    displaySamples: { piece: ['骑士', '象'], square: ['d5', 'f7'] },
  },
  'src/games/echecs/texts.ts::moved': {
    params: { piece: ['Xalpha', 'Ybeta'], square: ['e4', 'c6'] },
    displaySamples: { piece: ['骑士', '战车'], square: ['e4', 'c6'] },
  },

  // echecs/stories/school.ts
  'src/games/echecs/stories/school.ts::facts.exits': {
    makeArgs: ({ count }) => [Array.from({ length: count }, (_, i) => ({ kind: 'square', id: `a${i + 1}` }))],
    params: { count: [2, 5] },
  },
  'src/games/echecs/stories/school.ts::facts.forks': {
    makeArgs: ({ targets }) => [[{ kind: 'piece', id: 'Nc7' }, ...targets]],
    params: {
      targets: [
        [{ kind: 'piece', id: 'ke8' }, { kind: 'piece', id: 'ra8' }],
        [{ kind: 'piece', id: 'qd5' }, { kind: 'piece', id: 'bf8' }],
      ],
    },
    displaySamples: { targets: ['国王和车'] },
  },
  'src/games/echecs/stories/school.ts::facts.wins': {
    makeArgs: ({ points }) => [[], points],
    params: { points: [3, 5] },
  },
  'src/games/echecs/stories/school.ts::facts.left': {
    makeArgs: ({ target }) => [[target]],
    params: { target: [{ kind: 'piece', id: 'nd5' }, { kind: 'piece', id: 'bf3' }] },
    displaySamples: { target: ['d5的马', 'f3的象'] },
  },
  'src/games/echecs/stories/school.ts::facts.where': {
    makeArgs: ({ own }) => [[own]],
    params: { own: [{ kind: 'piece', id: 'Qd1' }, { kind: 'piece', id: 'Rb4' }] },
    displaySamples: { own: ['d1的后', 'b4的车'] },
  },
  'src/games/echecs/stories/school.ts::facts.move': {
    makeArgs: ({ own, from, to }) => [[{ kind: 'move', id: `${from}${to}` }, own]],
    params: {
      own: [{ kind: 'piece', id: 'Qd1' }, { kind: 'piece', id: 'Ra1' }],
      from: ['d1', 'b2'],
      to: ['h5', 'f6'],
    },
    displaySamples: { own: ['你的后', '你的车'], from: ['d1'], to: ['h5'] },
  },
  'src/games/echecs/stories/school.ts::replied': {
    params: {
      piece: [{ kind: 'piece', id: 'rd8' }, { kind: 'piece', id: 'kg3' }],
      left: [2, 4],
    },
    displaySamples: { piece: ['d8的车', 'g3的王'], left: [2, 4] },
  },
  'src/games/echecs/stories/school.ts::lit': {
    params: { squares: [['e4', 'f5'], ['a1', 'h8']] },
    displaySamples: { squares: ['e4, f5'] },
  },
  'src/games/echecs/stories/school.ts::arrow': {
    makeArgs: ({ from, to }) => [{ kind: 'move', id: `${from}${to}` }],
    params: { from: ['e2', 'b1'], to: ['e4', 'c3'] },
  },

  // ecris-et-hop
  'src/games/ecris-et-hop/texts.ts::accent': {
    params: { word: ['Xalpha', 'Ybeta'] },
    displaySamples: { word: ['étoile'] },
  },
  'src/games/ecris-et-hop/texts.ts::atButton': {
    params: { name: ['Xalpha', 'Ybeta'] },
    displaySamples: { name: ['检查', '撤销'] },
  },

  // flipper
  'src/games/flipper/texts.ts::status.ready': {
    params: { ball: [2, 4], balls: [3, 5] },
    kind: 'pair',
    slot: 'status',
  },
  'src/games/flipper/texts.ts::storyBonus': {
    params: { points: [120, 450] },
  },
  'src/games/flipper/purchase/texts.ts::buy': {
    params: { price: ['0.20 CAD', '0.50 CAD'] },
    slot: 'button',
  },

  // la-suite-en-chemin
  'src/games/la-suite-en-chemin/texts.ts::won': {
    params: { time: [45_000, 125_000], checks: [2, 5], hints: [3, 6] },
    displaySamples: { time: ['2:05'], checks: [2, 5], hints: [3, 6] },
  },

  // le-message-code
  'src/games/le-message-code/texts.ts::placed': { params: { letter: ['K', 'Q'] }, displaySamples: { letter: ['A'] } },
  'src/games/le-message-code/texts.ts::placedRight': { params: { letter: ['K', 'Q'] }, displaySamples: { letter: ['A'] } },
  'src/games/le-message-code/texts.ts::placedWrong': { params: { letter: ['K', 'Q'] }, displaySamples: { letter: ['A'] } },
  'src/games/le-message-code/texts.ts::moved': { params: { letter: ['K', 'Q'] }, displaySamples: { letter: ['A'] } },
  'src/games/le-message-code/texts.ts::movedRight': { params: { letter: ['K', 'Q'] }, displaySamples: { letter: ['A'] } },
  'src/games/le-message-code/texts.ts::movedWrong': { params: { letter: ['K', 'Q'] }, displaySamples: { letter: ['A'] } },
  'src/games/le-message-code/texts.ts::lockedLetter': { params: { letter: ['K', 'Q'] }, displaySamples: { letter: ['A'] } },
  'src/games/le-message-code/texts.ts::hintUsed': { params: { letter: ['K', 'Q'] }, displaySamples: { letter: ['A'] } },
  'src/games/le-message-code/texts.ts::kept': {
    makeArgs: ({ items }) => [items],
    params: { items: [{ facile: 140 }, { moyen: 290 }] },
    displaySamples: { items: ['简单 140，中等 290'] },
  },

  // le-palet-glissant
  'src/games/le-palet-glissant/texts.ts::kept': {
    params: { wins: [2, 5], losses: [3, 7], rally: [4, 9] },
  },

  // les-bassins
  'src/games/les-bassins/texts.ts::why.big': {
    params: { size: [4, 6], left: [2, 3] },
  },
  'src/games/les-bassins/texts.ts::why.most': {
    params: { left: [2, 4] },
  },

  // les-veilleuses
  'src/games/les-veilleuses/texts.ts::kept': {
    makeArgs: ({ items }) => [items],
    params: { items: [{ facile: 85_000 }, { moyen: 142_000 }] },
    displaySamples: { items: ['简单 1:25，中等 2:22'] },
  },

  // paires
  'src/games/paires/texts.ts::seen': {
    params: { name: ['Xalpha', 'Ybeta'] },
    displaySamples: { name: ['小猫', '星星'] },
  },
  'src/games/paires/texts.ts::seenBy': {
    params: { name: ['Xalpha', 'Ybeta'], player: [1, 2] },
    displaySamples: { name: ['小猫', '星星'], player: [1, 2] },
  },
  'src/games/paires/texts.ts::found': {
    params: { name: ['chat', 'lune'] },
    displaySamples: { name: ['小猫', '月亮'] },
  },
  'src/games/paires/texts.ts::foundBy': {
    params: { name: ['chat', 'lune'], player: [1, 2] },
    displaySamples: { name: ['小猫', '月亮'], player: [1, 2] },
  },

  // quai-sillage
  'src/games/quai-sillage/texts.ts::behindWinner': { params: { gap: [2, 5] } },
  'src/games/quai-sillage/texts.ts::aheadSecond': { params: { gap: [2, 5] } },

  // quatre-familles-de-mots
  'src/games/quatre-familles-de-mots/texts.ts::kept': {
    params: { cleared: [2, 4], total: [5, 8], stars: [3, 6] },
  },

  // rayon-de-lune
  'src/games/rayon-de-lune/texts.ts::kept': {
    makeArgs: ({ items }) => [items],
    params: { items: [{ facile: 90_000 }, { moyen: 170_000 }] },
    displaySamples: { items: ['简单 1:30，中等 2:50'] },
  },

  // reversi (fixes {player}1 corruption)
  'src/games/reversi/texts.ts::passes': { params: { player: [0, 1] }, displaySamples: { player: [1, 2] } },
  'src/games/reversi/texts.ts::wins': { params: { player: [0, 1], first: [24, 38], second: [19, 26] }, displaySamples: { player: [1, 2], first: [38], second: [26] } },
  'src/games/reversi/texts.ts::player': { params: { player: [0, 1] }, displaySamples: { player: [1, 2] } },

  // six-nombres
  'src/games/six-nombres/texts.ts::hintStep': {
    makeArgs: ({ step }) => [step],
    params: {
      step: [
        { a: 6, b: 4, op: 'mul', result: 24 },
        { a: 9, b: 3, op: 'add', result: 12 },
      ],
    },
    displaySamples: { step: ['6 × 4 = 24'] },
  },

  // sudoku
  'src/games/sudoku/texts.ts::status.toolReady': {
    makeArgs: ({ symbol }) => [SUDOKU_FR_SYM(symbol)],
    makeEnArgs: ({ symbol }) => [SUDOKU_EN_SYM(symbol)],
    params: { symbol: ['3', '7'] },
    displaySamples: { symbol: ['3', '圆形'] },
  },
  'src/games/sudoku/texts.ts::status.noteAdded': {
    makeArgs: ({ symbol }) => [SUDOKU_FR_SYM(symbol)],
    makeEnArgs: ({ symbol }) => [SUDOKU_EN_SYM(symbol)],
    params: { symbol: ['3', '7'] },
    displaySamples: { symbol: ['3', '圆形'] },
  },
  'src/games/sudoku/texts.ts::status.noteRemoved': {
    makeArgs: ({ symbol }) => [SUDOKU_FR_SYM(symbol)],
    makeEnArgs: ({ symbol }) => [SUDOKU_EN_SYM(symbol)],
    params: { symbol: ['3', '7'] },
    displaySamples: { symbol: ['3', '圆形'] },
  },
  'src/games/sudoku/texts.ts::status.placed': {
    makeArgs: ({ symbol }) => [SUDOKU_FR_SYM(symbol)],
    makeEnArgs: ({ symbol }) => [SUDOKU_EN_SYM(symbol)],
    params: { symbol: ['3', '7'] },
    displaySamples: { symbol: ['3', '圆形'] },
  },
  'src/games/sudoku/texts.ts::status.already': {
    makeArgs: ({ symbol }) => [SUDOKU_FR_SYM(symbol)],
    makeEnArgs: ({ symbol }) => [SUDOKU_EN_SYM(symbol)],
    params: { symbol: ['3', '7'] },
    displaySamples: { symbol: ['3', '圆形'] },
  },
  'src/games/sudoku/texts.ts::status.conflict': {
    makeArgs: ({ symbol, unit }) => [SUDOKU_FR_SYM(symbol), unit],
    makeEnArgs: ({ symbol, unit }) => [SUDOKU_EN_SYM(symbol), unit],
    params: { symbol: ['3', '7'], unit: ['Xalpha', 'Ybeta'] },
    displaySamples: { symbol: ['3', '圆形'], unit: ['第2行', '第3列'] },
  },
  'src/games/sudoku/texts.ts::explain.lockedCandidates': {
    makeArgs: ({ symbol, name, cleanedName }) => [SUDOKU_FR_SYM(symbol), 'box', name, 'row', cleanedName],
    makeEnArgs: ({ symbol, name, cleanedName }) => [SUDOKU_EN_SYM(symbol), 'box', name, 'row', cleanedName],
    params: { symbol: ['3', '7'], name: ['Xalpha', 'Ybeta'], cleanedName: ['Zgamma', 'Wdelta'] },
    displaySamples: { symbol: ['3', '圆形'], name: ['左上宫'], cleanedName: ['第1行'] },
  },
  'src/games/sudoku/texts.ts::explain.nakedPair': {
    makeArgs: ({ first, second, name }) => [SUDOKU_FR_SYM(first), SUDOKU_FR_SYM(second), 'row', name],
    makeEnArgs: ({ first, second, name }) => [SUDOKU_EN_SYM(first), SUDOKU_EN_SYM(second), 'row', name],
    params: { first: ['3', '7'], second: ['5', '8'], name: ['Xalpha', 'Ybeta'] },
    displaySamples: { first: ['3'], second: ['5'], name: ['第2行'] },
  },
  'src/games/sudoku/texts.ts::explain.mistake': {
    makeArgs: ({ symbol }) => [SUDOKU_FR_SYM(symbol)],
    makeEnArgs: ({ symbol }) => [SUDOKU_EN_SYM(symbol)],
    params: { symbol: ['3', '7'] },
    displaySamples: { symbol: ['3', '圆形'] },
  },

  // tableau-cache
  'src/games/tableau-cache/texts.ts::why.fits': {
    params: { clue: [[2, 4, 1], [3, 5]] },
    displaySamples: { clue: ['2、1和1'] },
  },
  'src/games/tableau-cache/texts.ts::why.pushed': {
    params: { clue: [[2, 4], [3, 5]] },
    displaySamples: { clue: ['2和1'] },
  },
  'src/games/tableau-cache/texts.ts::why.reach': {
    params: { clue: [[2, 4], [3, 5]] },
    displaySamples: { clue: ['2和1'] },
  },
  'src/games/tableau-cache/texts.ts::why.common': {
    params: { clue: [[2, 4], [3, 5]] },
    displaySamples: { clue: ['2和1'] },
  },

  // trois-qui-vont-ensemble
  'src/games/trois-qui-vont-ensemble/texts.ts::mismatch': {
    fr: '{two} et {one} : {feature}',
    en: '{two} and {one}: {feature}',
    placeholders: [
      { name: 'two', samples: ['两个水滴', '两个铜色'] },
      { name: 'one', samples: ['一个圆盘', '一个银色'] },
      { name: 'feature', samples: ['形状不对。', '金属不对。'] },
    ],
    examples: [
      { args: [{ feature: 0, majority: 0, odd: 1 }], fr: 'Deux gouttes et un disque : la forme ne va pas.', en: 'Two drops and one disc: the shape does not match.' },
      { args: [{ feature: 1, majority: 2, odd: 0 }], fr: 'Deux en acier bleui et un en laiton : le métal ne va pas.', en: 'Two blued steel and one brass: the metal does not match.' },
    ],
  },
  'src/games/trois-qui-vont-ensemble/texts.ts::kept': {
    makeArgs: ({ items }) => [items],
    params: { items: [{ facile: 90 }, { moyen: 170 }] },
    displaySamples: { items: ['简单 90，中等 170'] },
  },

  // verger
  'src/games/verger/texts.ts::gatherGoal': {
    params: { fruit: [0, 1], have: [4, 7], need: [12, 16] },
    displaySamples: { fruit: ['苹果', '梨子'], have: [4, 7], need: [12, 16] },
  },

  // vu-d-en-haut (fixes {y}1 corruption)
  'src/games/vu-d-en-haut/texts.ts::layerLabel': { params: { y: [1, 3] }, displaySamples: { y: [2, 4] } },
  'src/games/vu-d-en-haut/texts.ts::status.layerChanged': { params: { y: [1, 3] }, displaySamples: { y: [2, 4] } },

  // note-highway
  'src/note-highway/texts.ts::hits': { params: { count: [2, 15] } },
  'src/note-highway/texts.ts::misses': { params: { count: [2, 15] } },
  'src/note-highway/texts.ts::errors': { params: { count: [2, 15] } },

  // shell
  'src/shell/startTexts.ts::best': { params: { score: [120, 450] } },
  'src/shell/learning/texts.ts::timeUp.score': { params: { score: [120, 450] } },
  'src/shell/limits/texts.ts::leftEvening': { params: { time: [615, 1235] }, displaySamples: { time: ['20:30'] } },
  'src/shell/limits/texts.ts::wait.from': { params: { time: [615, 1235] }, displaySamples: { time: ['08:00'] } },
  'src/shell/limits/texts.ts::now.break': { params: { time: [615, 1235] }, displaySamples: { time: ['15:20'] } },
  'src/shell/limits/texts.ts::now.evening': { params: { time: [615, 1235] }, displaySamples: { time: ['08:00'] } },
  'src/shell/limits/texts.ts::now.night': { params: { time: [615, 1235] }, displaySamples: { time: ['08:00'] } },
  'src/shell/limits/texts.ts::closed.break': { params: { game: ['Xalpha', 'Ybeta'], time: [615, 1235] }, displaySamples: { game: ['翻牌配对'], time: ['15:20'] } },
  'src/shell/limits/texts.ts::summary.evening': { params: { from: [615, 725], to: [1105, 1235] }, displaySamples: { from: ['20:00'], to: ['08:00'] } },
  'src/shell/limits/texts.ts::summary.night': { params: { from: [615, 725], to: [1105, 1235] }, displaySamples: { from: ['21:00'], to: ['08:00'] } },
  'src/shell/loading/texts.ts::progress': { params: { done: [42_000, 1_500_000], total: [185_000, 2_400_000] }, displaySamples: { done: ['42 KB'], total: ['2.4 MB'] } },
  'src/shell/loading/texts.ts::download': { params: { total: [42_000, 2_400_000] }, displaySamples: { total: ['2.4 MB'] } },
  'src/shell/loading/texts.ts::resume': { params: { missing: [42_000, 2_400_000] }, displaySamples: { missing: ['185 KB'] } },
  'src/shell/loading/texts.ts::full': { params: { missing: [42_000, 2_400_000] }, displaySamples: { missing: ['2.4 MB'] } },
  'src/shell/loading/texts.ts::toDownload': { params: { total: [42_000, 2_400_000] }, displaySamples: { total: ['185 KB'] } },
  'src/shell/loading/texts.ts::small': { params: { count: [2, 12], total: [42_000, 2_400_000] }, displaySamples: { count: [12], total: ['420 KB'] } },
  'src/shell/loading/texts.ts::part': { params: { stored: [42_000, 1_500_000], total: [185_000, 2_400_000] }, displaySamples: { stored: ['42 KB'], total: ['120 KB'] } },
};

/**
 * Multi-branch functions expanded into one entry per branch so EVERY distinct sentence/branch
 * reaches translation, and every parameterized branch synthesizes `{placeholder}` tokens.
 *
 * Each branch item is either:
 *   - `[branchLabel, fixedArgs]` (constant branch with no variable parameters), OR
 *   - `{ branch, makeArgs?, makeEnArgs?, params, displaySamples?, fr?, en?, placeholders?, examples?, kind?, slot?, allowKeys? }`
 */
export const BRANCH_EXPANSIONS = {
  // a-sa-place
  'src/games/a-sa-place/texts.ts::atSpot': [
    { branch: 'filled', params: { spot: ['table:sur', 'lit:sous'], thing: ['cle', 'ballon'] }, displaySamples: { spot: ['桌子上', '床底下'], thing: ['钥匙', '皮球'] } },
    { branch: 'empty', makeArgs: ({ spot }) => [spot, null], params: { spot: ['table:sur', 'lit:sous'] }, displaySamples: { spot: ['桌子上', '床底下'] } },
  ],
  'src/games/a-sa-place/texts.ts::won': [
    ['allFirstTry', [5, 5]],
    { branch: 'someFirstTry', makeArgs: ({ stars }) => [stars, 5], params: { stars: [2, 4] } },
    ['noneFirstTry', [0, 5]],
  ],

  // aligne-4
  'src/games/aligne-4/texts.ts::turn': [
    ['circles', [1]],
    ['crosses', [2]],
  ],
  'src/games/aligne-4/texts.ts::wins': [
    ['circles', [1]],
    ['crosses', [2]],
  ],

  // alunissage
  'src/games/alunissage/texts.ts::guidance': [
    { branch: 'fastLeft', makeArgs: ({ val, dist }) => ['fast', val, 'left', dist], params: { val: [2.4, 5.7], dist: [12, 35] } },
    { branch: 'fastRight', makeArgs: ({ val, dist }) => ['fast', val, 'right', dist], params: { val: [2.4, 5.7], dist: [12, 35] } },
    { branch: 'fastOver', makeArgs: ({ val, dist }) => ['fast', val, 'over', dist], params: { val: [2.4, 5.7], dist: [12, 35] } },
    { branch: 'tiltLeft', makeArgs: ({ val, dist }) => ['tilt', val, 'left', dist], params: { val: [14, 28], dist: [12, 35] } },
    { branch: 'tiltRight', makeArgs: ({ val, dist }) => ['tilt', val, 'right', dist], params: { val: [14, 28], dist: [12, 35] } },
    { branch: 'tiltOver', makeArgs: ({ val, dist }) => ['tilt', val, 'over', dist], params: { val: [14, 28], dist: [12, 35] } },
    { branch: 'driftLeft', makeArgs: ({ val, dist }) => ['drift', val, 'left', dist], params: { val: [2.4, 5.7], dist: [12, 35] } },
    { branch: 'driftRight', makeArgs: ({ val, dist }) => ['drift', val, 'right', dist], params: { val: [2.4, 5.7], dist: [12, 35] } },
    { branch: 'driftOver', makeArgs: ({ val, dist }) => ['drift', val, 'over', dist], params: { val: [2.4, 5.7], dist: [12, 35] } },
    { branch: 'safeLeft', makeArgs: ({ dist }) => ['safe', 0, 'left', dist], params: { dist: [12, 35] } },
    { branch: 'safeRight', makeArgs: ({ dist }) => ['safe', 0, 'right', dist], params: { dist: [12, 35] } },
    { branch: 'safeOver', makeArgs: ({ dist }) => ['safe', 0, 'over', dist], params: { dist: [12, 35] } },
  ],
  'src/games/alunissage/texts.ts::sectorCleared': [
    { branch: 'perfect', makeArgs: ({ n, total, pts }) => [n, total, pts, true], params: { n: [2, 4], total: [5, 8], pts: [320, 450] } },
    { branch: 'cleared', makeArgs: ({ n, total, pts }) => [n, total, pts, false], params: { n: [2, 4], total: [5, 8], pts: [320, 450] } },
  ],
  'src/games/alunissage/texts.ts::won': [
    { branch: 'best', makeArgs: ({ score, stars }) => [score, stars, true], params: { score: [120, 450], stars: [2, 3] } },
    { branch: 'normal', makeArgs: ({ score, stars }) => [score, stars, false], params: { score: [120, 450], stars: [2, 3] } },
  ],

  // balance-du-marche
  'src/games/balance-du-marche/texts.ts::stallDone': [
    ['star', [true]],
    ['allCorrect', [false]],
  ],
  'src/games/balance-du-marche/texts.ts::won': [
    ['zero', [0, 5]],
    { branch: 'some', params: { stars: [2, 4], of: [5, 8] } },
  ],

  // bocaux-de-sable
  'src/games/bocaux-de-sable/texts.ts::aim': [
    { branch: 'filled', params: { n: [2, 4], count: [1, 3], size: [5, 6], layers: ['Xalpha', 'Ybeta'] }, displaySamples: { layers: ['蓝、黄'] } },
    { branch: 'empty', makeArgs: ({ n, count, size }) => [n, count, size, ''], params: { n: [2, 4], count: [0, 1], size: [5, 6] } },
  ],
  'src/games/bocaux-de-sable/texts.ts::neck': [
    { branch: 'pattern', params: { pattern: ['Xalpha', 'Ybeta'] }, displaySamples: { pattern: ['条纹'] } },
    ['free', ['']],
  ],

  // bond-par-bond
  'src/games/bond-par-bond/texts.ts::chosen': [
    { branch: 'forward', params: { hops: [2, 4] } },
    { branch: 'back', params: { hops: [-2, -4] }, displaySamples: { hops: [2, 4] } },
  ],
  'src/games/bond-par-bond/texts.ts::atCard': [
    { branch: 'forward', params: { hops: [2, 4], place: [1, 3], total: [5, 7] } },
    { branch: 'back', params: { hops: [-2, -4], place: [1, 3], total: [5, 7] }, displaySamples: { hops: [2, 4] } },
  ],
  'src/games/bond-par-bond/texts.ts::atStone': [
    ['bankEmpty', [0, 'nothing']],
    ['bankFrog', [0, 'frog']],
    ['bankBerry', [0, 'berry']],
    ['bankFlag', [0, 'flag']],
    { branch: 'stoneEmpty', makeArgs: ({ stone }) => [stone, 'nothing'], params: { stone: [2, 5] } },
    { branch: 'stoneFrog', makeArgs: ({ stone }) => [stone, 'frog'], params: { stone: [2, 5] } },
    { branch: 'stoneBerry', makeArgs: ({ stone }) => [stone, 'berry'], params: { stone: [2, 5] } },
    { branch: 'stoneFlag', makeArgs: ({ stone }) => [stone, 'flag'], params: { stone: [2, 5] } },
  ],
  'src/games/bond-par-bond/texts.ts::atBlank': [
    ['leftNothing', [-1, 'nothing', false]],
    ['leftBerry', [-1, 'berry', false]],
    ['leftFlag', [-1, 'flag', false]],
    ['rightNothing', [1, 'nothing', false]],
    ['rightBerry', [1, 'berry', false]],
    ['rightFlag', [1, 'flag', false]],
    ['againLeftNothing', [-1, 'nothing', true]],
    ['againLeftBerry', [-1, 'berry', true]],
    ['againLeftFlag', [-1, 'flag', true]],
    ['againRightNothing', [1, 'nothing', true]],
    ['againRightBerry', [1, 'berry', true]],
    ['againRightFlag', [1, 'flag', true]],
  ],
  'src/games/bond-par-bond/texts.ts::won': [
    ['three', [3]],
    ['four', [4]],
    ['five', [5]],
  ],

  // bulles
  'src/games/bulles/texts.ts::stateTide': [
    { branch: 'lowTide', makeArgs: ({ level, left, shots }) => [level, left, true, shots], params: { level: [2, 4], left: [3, 6], shots: [2, 5] } },
    { branch: 'highTide', makeArgs: ({ level, left, shots }) => [level, left, false, shots], params: { level: [2, 4], left: [3, 6], shots: [2, 5] } },
  ],
  'src/games/bulles/texts.ts::fell': [
    { branch: 'one', makeArgs: ({ points }) => [1, points], params: { points: [120, 350] } },
    { branch: 'many', params: { count: [2, 5], points: [120, 350] } },
  ],
  'src/games/bulles/texts.ts::cleared': [
    { branch: 'withPoints', params: { points: [120, 350] } },
    ['zeroPoints', [0]],
  ],

  // chacun-sa-part
  'src/games/chacun-sa-part/texts.ts::whole': [
    ['pain', ['pain']],
    ['tarte', ['tarte']],
    ['chocolat', ['chocolat']],
  ],
  'src/games/chacun-sa-part/texts.ts::ask': [
    ['pain', ['pain']],
    ['tarte', ['tarte']],
    ['chocolat', ['chocolat']],
  ],
  'src/games/chacun-sa-part/texts.ts::swapped': [
    {
      branch: 'more',
      makeArgs: ({ fraction, food }) => [fraction, food],
      params: { fraction: [{ top: 4, bottom: 3 }, { top: 5, bottom: 2 }], food: ['tarte', 'pain'] },
      displaySamples: { fraction: ['4/3', '5/2'], food: ['一整块馅饼', '一整条面包'] },
    },
    {
      branch: 'less',
      makeArgs: ({ fraction, food }) => [fraction, food],
      params: { fraction: [{ top: 1, bottom: 3 }, { top: 2, bottom: 5 }], food: ['tarte', 'pain'] },
      displaySamples: { fraction: ['1/3', '2/5'], food: ['一整块馅饼', '一整条面包'] },
    },
  ],
  'src/games/chacun-sa-part/texts.ts::atGuest': [
    { branch: 'has', params: { guest: ['lapin', 'ours'], has: ['1/2', '3/4'] }, displaySamples: { guest: ['小兔', '小熊'], has: ['1/2', '3/4'] } },
    { branch: 'empty', makeArgs: ({ guest }) => [guest, ''], params: { guest: ['lapin', 'ours'] }, displaySamples: { guest: ['小兔', '小熊'] } },
  ],
  'src/games/chacun-sa-part/texts.ts::atRow': [
    { branch: 'has', params: { food: ['tarte', 'pain'], row: [1, 3], has: ['1/2', '3/4'] }, displaySamples: { food: ['馅饼', '面包'], row: [1, 3], has: ['1/2', '3/4'] } },
    { branch: 'empty', makeArgs: ({ food, row }) => [food, row, ''], params: { food: ['tarte', 'pain'], row: [1, 3] }, displaySamples: { food: ['馅饼', '面包'], row: [1, 3] } },
  ],
  'src/games/chacun-sa-part/texts.ts::atSlot': [
    { branch: 'topValue', makeArgs: ({ value }) => [true, value], params: { value: [2, 5] } },
    ['topEmpty', [true, 0]],
    { branch: 'bottomValue', makeArgs: ({ value }) => [false, value], params: { value: [2, 5] } },
    ['bottomEmpty', [false, 0]],
  ],
  'src/games/chacun-sa-part/texts.ts::won': [
    ['allFirstTry', [4, 4]],
    { branch: 'someFirstTry', makeArgs: ({ stars }) => [stars, 4], params: { stars: [2, 3] } },
    ['noneFirstTry', [0, 4]],
  ],

  // cube
  'src/games/cube/texts.ts::turns': [
    { branch: 'single', makeArgs: ({ count }) => [count], params: { count: [2, 5] } },
    { branch: 'of', params: { count: [2, 4], most: [6, 8] } },
  ],
  'src/games/cube/texts.ts::key.piece': [
    { branch: 'centre', makeArgs: ({ c1 }) => [[c1]], params: { c1: ['vert', 'corail'] }, displaySamples: { c1: ['绿色', '珊瑚色'] }, allowKeys: true },
    { branch: 'edge', makeArgs: ({ c1, c2 }) => [[c1, c2]], params: { c1: ['vert', 'prune'], c2: ['ambre', 'ciel'] }, displaySamples: { c1: ['绿色'], c2: ['琥珀色'] }, allowKeys: true },
    { branch: 'corner', makeArgs: ({ c1, c2, c3 }) => [[c1, c2, c3]], params: { c1: ['vert', 'prune'], c2: ['ambre', 'corail'], c3: ['ciel', 'ivoire'] }, displaySamples: { c1: ['绿色'], c2: ['琥珀色'], c3: ['天蓝色'] }, allowKeys: true },
  ],
  'src/games/cube/texts.ts::where': [
    { branch: 'zero', makeArgs: ({ step }) => [step, 0], params: { step: ['cross', 'place'] }, displaySamples: { step: ['底层十字', '顶层归位'] }, kind: 'voice' },
    { branch: 'one', makeArgs: ({ step }) => [step, 1], params: { step: ['cross', 'place'] }, displaySamples: { step: ['底层十字', '顶层归位'] }, kind: 'voice' },
    { branch: 'two', makeArgs: ({ step }) => [step, 2], params: { step: ['cross', 'place'] }, displaySamples: { step: ['底层十字', '顶层归位'] }, kind: 'voice' },
    { branch: 'three', makeArgs: ({ step }) => [step, 3], params: { step: ['cross', 'place'] }, displaySamples: { step: ['底层十字', '顶层归位'] }, kind: 'voice' },
    { branch: 'four', makeArgs: ({ step }) => [step, 4], params: { step: ['cross', 'place'] }, displaySamples: { step: ['底层十字', '顶层归位'] }, kind: 'voice' },
  ],
  'src/games/cube/texts.ts::look': [
    { branch: 'centre', makeArgs: ({ c1 }) => [[c1]], params: { c1: ['vert', 'corail'] }, displaySamples: { c1: ['绿色', '珊瑚色'] } },
    { branch: 'edge', makeArgs: ({ c1, c2 }) => [[c1, c2]], params: { c1: ['vert', 'prune'], c2: ['ambre', 'ciel'] }, displaySamples: { c1: ['绿色'], c2: ['琥珀色'] } },
    { branch: 'corner', makeArgs: ({ c1, c2, c3 }) => [[c1, c2, c3]], params: { c1: ['vert', 'prune'], c2: ['ambre', 'corail'], c3: ['ciel', 'ivoire'] }, displaySamples: { c1: ['绿色'], c2: ['琥珀色'], c3: ['天蓝色'] } },
  ],
  'src/games/cube/texts.ts::first.find': [
    { branch: 'centre', makeArgs: ({ c1 }) => [[c1]], params: { c1: ['vert', 'corail'] }, displaySamples: { c1: ['绿色', '珊瑚色'] }, kind: 'voice' },
    { branch: 'edge', makeArgs: ({ c1, c2 }) => [[c1, c2]], params: { c1: ['vert', 'prune'], c2: ['ambre', 'ciel'] }, displaySamples: { c1: ['绿色'], c2: ['琥珀色'] }, kind: 'voice' },
    { branch: 'corner', makeArgs: ({ c1, c2, c3 }) => [[c1, c2, c3]], params: { c1: ['vert', 'prune'], c2: ['ambre', 'corail'], c3: ['ciel', 'ivoire'] }, displaySamples: { c1: ['绿色'], c2: ['琥珀色'], c3: ['天蓝色'] }, kind: 'voice' },
  ],
  'src/games/cube/texts.ts::first.is': [
    { branch: 'centre', makeArgs: ({ c1 }) => [[c1]], params: { c1: ['vert', 'corail'] }, displaySamples: { c1: ['绿色', '珊瑚色'] }, kind: 'voice' },
    { branch: 'edge', makeArgs: ({ c1, c2 }) => [[c1, c2]], params: { c1: ['vert', 'prune'], c2: ['ambre', 'ciel'] }, displaySamples: { c1: ['绿色'], c2: ['琥珀色'] }, kind: 'voice' },
    { branch: 'corner', makeArgs: ({ c1, c2, c3 }) => [[c1, c2, c3]], params: { c1: ['vert', 'prune'], c2: ['ambre', 'corail'], c3: ['ciel', 'ivoire'] }, displaySamples: { c1: ['绿色'], c2: ['琥珀色'], c3: ['天蓝色'] }, kind: 'voice' },
  ],
  'src/games/cube/texts.ts::finished': [
    { branch: 'withNext', params: { lesson: ['Xalpha', 'Ybeta'], next: ['Zgamma', 'Wdelta'] }, displaySamples: { lesson: ['底层十字'], next: ['底层角块'] } },
    { branch: 'allDone', makeArgs: ({ lesson }) => [lesson, null], params: { lesson: ['Xalpha', 'Ybeta'] }, displaySamples: { lesson: ['顶层角块'] } },
  ],
  'src/games/cube/texts.ts::puzzle': [
    ['one', [1]],
    ['two', [2]],
    ['three', [3]],
    ['four', [4]],
  ],
  'src/games/cube/texts.ts::won': [
    { branch: 'best', makeArgs: ({ time, turns }) => [time, turns, true], params: { time: ['1:12', '2:35'], turns: [18, 24] } },
    { branch: 'normal', makeArgs: ({ time, turns }) => [time, turns, false], params: { time: ['1:12', '2:35'], turns: [18, 24] } },
  ],

  // dames
  'src/games/dames/texts.ts::playOne': [['white', [1]], ['black', [-1]]],
  'src/games/dames/texts.ts::playYours': [['white', [1]], ['black', [-1]]],
  'src/games/dames/texts.ts::choose': [
    ['any', [null]],
    { branch: 'only', params: { only: [12, 34] } },
  ],
  'src/games/dames/texts.ts::capture': [
    { branch: 'any', makeArgs: ({ at, of }) => [at, of, null], params: { at: [1, 2], of: [3, 4] } },
    { branch: 'only', params: { at: [1, 2], of: [3, 4], only: [12, 34] } },
  ],
  'src/games/dames/texts.ts::answer': [
    { branch: 'take', params: { move: ['32-28', '18-23'], count: [2, 4] } },
    { branch: 'yourTurn', makeArgs: ({ move }) => [move, 0], params: { move: ['32-28', '18-23'] } },
  ],
  'src/games/dames/texts.ts::yourTurn': [
    { branch: 'take', params: { count: [2, 4] } },
    ['play', [0]],
  ],
  'src/games/dames/texts.ts::sideTurn': [
    { branch: 'whiteTake', makeArgs: ({ count }) => [1, count], params: { count: [2, 4] } },
    ['whitePlay', [1, 0]],
    { branch: 'blackTake', makeArgs: ({ count }) => [-1, count], params: { count: [2, 4] } },
    ['blackPlay', [-1, 0]],
  ],
  'src/games/dames/texts.ts::square': [
    { branch: 'empty', makeArgs: ({ square }) => [square, null, 1, false], params: { square: [12, 34] } },
    { branch: 'whiteMan', makeArgs: ({ square }) => [square, 'man', 1, false], params: { square: [12, 34] } },
    { branch: 'whiteManPlayable', makeArgs: ({ square }) => [square, 'man', 1, true], params: { square: [12, 34] } },
    { branch: 'blackMan', makeArgs: ({ square }) => [square, 'man', -1, false], params: { square: [12, 34] } },
    { branch: 'blackManPlayable', makeArgs: ({ square }) => [square, 'man', -1, true], params: { square: [12, 34] } },
    { branch: 'whiteKing', makeArgs: ({ square }) => [square, 'king', 1, false], params: { square: [12, 34] } },
    { branch: 'whiteKingPlayable', makeArgs: ({ square }) => [square, 'king', 1, true], params: { square: [12, 34] } },
    { branch: 'blackKing', makeArgs: ({ square }) => [square, 'king', -1, false], params: { square: [12, 34] } },
    { branch: 'blackKingPlayable', makeArgs: ({ square }) => [square, 'king', -1, true], params: { square: [12, 34] } },
  ],
  'src/games/dames/texts.ts::sideWins': [['white', [1]], ['black', [-1]]],
  'src/games/dames/texts.ts::sideLost': [
    ['whiteCaptured', [1, true]],
    ['whiteBlocked', [1, false]],
    ['blackCaptured', [-1, true]],
    ['blackBlocked', [-1, false]],
  ],
  'src/games/dames/texts.ts::computerLost': [['captured', [true]], ['blocked', [false]]],
  'src/games/dames/texts.ts::youLost': [['captured', [true]], ['blocked', [false]]],

  // degringolade
  'src/games/degringolade/texts.ts::record': [['withHelp', [true]], ['withoutHelp', [false]]],
  'src/games/degringolade/texts.ts::best': [
    { branch: 'withHelp', makeArgs: ({ time }) => [time, true], params: { time: ['1:12', '2:35'] } },
    { branch: 'withoutHelp', makeArgs: ({ time }) => [time, false], params: { time: ['1:12', '2:35'] } },
  ],
  'src/games/degringolade/texts.ts::outcome': [
    { branch: 'plain', makeArgs: ({ rank, time }) => [rank, time, 0], params: { rank: ['1er', '2e'], time: ['1:12', '2:35'] }, displaySamples: { rank: ['第1名'], time: ['1:12'] } },
    { branch: 'withOvertakes', params: { rank: ['1er', '2e'], time: ['1:12', '2:35'], passed: [2, 5] }, displaySamples: { rank: ['第1名'], time: ['1:12'], passed: [2, 5] } },
  ],

  // doublons
  'src/games/doublons/texts.ts::merged': [
    { branch: 'plain', makeArgs: ({ rank }) => [rank, 0], fr: 'Deux {from} font {made}.', en: 'Two {from} make {made}.', placeholders: [{ name: 'from', samples: ['翡翠', '蓝宝石'] }, { name: 'made', samples: ['黄玉', '红宝石'] }], examples: [{ args: [3, 0], fr: 'Deux émeraudes font une topaze.', en: 'Two emeralds make a topaz.' }] },
    { branch: 'withExtra', fr: 'Deux {from} font {made} (+{extra}).', en: 'Two {from} make {made} (+{extra}).', placeholders: [{ name: 'from', samples: ['翡翠', '蓝宝石'] }, { name: 'made', samples: ['黄玉', '红宝石'] }, { name: 'extra', samples: [2, 5] }], examples: [{ args: [5, 2], fr: 'Deux saphirs font une améthyste (+2).', en: 'Two sapphires make an amethyst (+2).' }] },
  ],
  'src/games/doublons/texts.ts::hint': [
    ['left', ['left']],
    ['right', ['right']],
    ['up', ['up']],
    ['down', ['down']],
  ],

  // echecs
  'src/games/echecs/texts.ts::next': [['white', [1]], ['black', [-1]]],
  'src/games/echecs/texts.ts::turn': [['white', [1]], ['black', [-1]]],
  'src/games/echecs/texts.ts::yourTurn': [['white', [1]], ['black', [-1]]],
  'src/games/echecs/texts.ts::castling': [['one', [1]], ['two', [2]]],
  'src/games/echecs/texts.ts::choose': [['white', [1]], ['black', [-1]]],
  'src/games/echecs/texts.ts::chooseYours': [['white', [1]], ['black', [-1]]],
  'src/games/echecs/texts.ts::mate': [['white', [1]], ['black', [-1]]],

  // echecs/stories/school.ts
  'src/games/echecs/stories/school.ts::facts.taken': [
    {
      branch: 'alone',
      makeArgs: ({ own, by }) => [[own, by], true],
      params: { own: [{ kind: 'piece', id: 'Qd4' }, { kind: 'piece', id: 'Be3' }], by: [{ kind: 'piece', id: 'rd8' }, { kind: 'piece', id: 'nc6' }] },
      displaySamples: { own: ['你的后'], by: ['d8的车'] },
    },
    {
      branch: 'recapture',
      makeArgs: ({ own, by }) => [[own, by], false],
      params: { own: [{ kind: 'piece', id: 'Qd4' }, { kind: 'piece', id: 'Be3' }], by: [{ kind: 'piece', id: 'rd8' }, { kind: 'piece', id: 'nc6' }] },
      displaySamples: { own: ['你的后'], by: ['d8的车'] },
    },
  ],
  'src/games/echecs/stories/school.ts::facts.escape': [
    {
      branch: 'mateGone',
      makeArgs: ({ by, to }) => [[{ kind: 'move', id: `e8${to}` }, by], 1],
      params: { by: [{ kind: 'piece', id: 'ke8' }, { kind: 'piece', id: 'ra8' }], to: ['d8', 'f7'] },
      displaySamples: { by: ['黑王'], to: ['d8'] },
    },
    {
      branch: 'plain',
      makeArgs: ({ by, to }) => [[{ kind: 'move', id: `e8${to}` }, by], 0],
      params: { by: [{ kind: 'piece', id: 'ke8' }, { kind: 'piece', id: 'ra8' }], to: ['d8', 'f7'] },
      displaySamples: { by: ['黑王'], to: ['d8'] },
    },
  ],
  'src/games/echecs/stories/school.ts::facts.one-target': [
    {
      branch: 'one',
      makeArgs: ({ own, target }) => [[own, target]],
      params: { own: [{ kind: 'piece', id: 'Nc7' }, { kind: 'piece', id: 'Qd4' }], target: [{ kind: 'piece', id: 'ra8' }, { kind: 'piece', id: 'kf5' }] },
      displaySamples: { own: ['你的马'], target: ['a8的车'] },
    },
    ['none', [[{ kind: 'piece', id: 'Nc7' }]]],
  ],
  'src/games/echecs/stories/school.ts::square': [
    { branch: 'empty', makeArgs: ({ name }) => [name, null, false], params: { name: ['d5', 'e4'] } },
    { branch: 'emptyLit', makeArgs: ({ name }) => [name, null, true], params: { name: ['d5', 'e4'] } },
    { branch: 'piece', makeArgs: ({ name, piece }) => [name, piece, false], params: { name: ['d5', 'e4'], piece: [{ kind: 'piece', id: 'Pe4' }, { kind: 'piece', id: 'Nd5' }] }, displaySamples: { piece: ['你的兵'] } },
    { branch: 'pieceLit', makeArgs: ({ name, piece }) => [name, piece, true], params: { name: ['d5', 'e4'], piece: [{ kind: 'piece', id: 'Pe4' }, { kind: 'piece', id: 'Nd5' }] }, displaySamples: { piece: ['你的兵'] } },
  ],

  // ecris-et-hop
  'src/games/ecris-et-hop/texts.ts::boxes': [['two', [2]], ['three', [3]]],
  'src/games/ecris-et-hop/texts.ts::atPiece': [
    { branch: 'placed', makeArgs: ({ piece }) => [piece, true], params: { piece: ['Xalpha', 'Ybeta'] }, displaySamples: { piece: ['ba'] } },
    { branch: 'unplaced', makeArgs: ({ piece }) => [piece, false], params: { piece: ['Xalpha', 'Ybeta'] }, displaySamples: { piece: ['ba'] } },
  ],

  // en-orbite
  'src/games/en-orbite/texts.ts::won': [
    { branch: 'best', makeArgs: ({ chapter, stars, maxStars, tries }) => [chapter, stars, maxStars, tries, true], params: { chapter: [1, 3], stars: [2, 5], maxStars: [9, 12], tries: [4, 7] } },
    { branch: 'normal', makeArgs: ({ chapter, stars, maxStars, tries }) => [chapter, stars, maxStars, tries, false], params: { chapter: [1, 3], stars: [2, 5], maxStars: [9, 12], tries: [4, 7] } },
  ],

  // enclos-a-calcul
  'src/games/enclos-a-calcul/texts.ts::won': [
    { branch: 'best', makeArgs: ({ total, stars, time }) => [total, stars, time, true], params: { total: [3, 5], stars: [2, 4], time: [45_000, 125_000] }, displaySamples: { time: ['2:05'] } },
    { branch: 'normal', makeArgs: ({ total, stars, time }) => [total, stars, time, false], params: { total: [3, 5], stars: [2, 4], time: [45_000, 125_000] }, displaySamples: { time: ['2:05'] } },
  ],
  'src/games/enclos-a-calcul/texts.ts::fault': [
    ['row', ['row']],
    ['column', ['column']],
    ['penFull', ['penFull']],
    ['penImpossible', ['penImpossible']],
    ['cellImpossible', ['cellImpossible']],
  ],
  'src/games/enclos-a-calcul/texts.ts::reason': [
    { branch: 'errorDigit', makeArgs: ({ digit }) => ['error-digit', digit, false, 'row'], params: { digit: [2, 5] } },
    ['errorNote', ['error-note', 2, false, 'row']],
    { branch: 'single', makeArgs: ({ digit }) => ['single', digit, false, 'row'], params: { digit: [2, 5] } },
    { branch: 'nakedSingle', makeArgs: ({ digit }) => ['naked-single', digit, false, 'row'], params: { digit: [2, 5] } },
    { branch: 'penLast', makeArgs: ({ digit }) => ['pen-last', digit, false, 'row'], params: { digit: [2, 5] } },
    { branch: 'hiddenSingle', makeArgs: ({ digit }) => ['hidden-single', digit, false, 'row'], params: { digit: [2, 5] } },
    { branch: 'penDomainElim', makeArgs: ({ digit }) => ['pen-domain', digit, true, 'row'], params: { digit: [2, 5] } },
    { branch: 'penDomainPlace', makeArgs: ({ digit }) => ['pen-domain', digit, false, 'row'], params: { digit: [2, 5] } },
    { branch: 'lockedLineElim', makeArgs: ({ digit }) => ['locked-line', digit, true, 'row'], params: { digit: [2, 5] } },
    { branch: 'lockedLinePlace', makeArgs: ({ digit }) => ['locked-line', digit, false, 'row'], params: { digit: [2, 5] } },
    { branch: 'nakedPairElim', makeArgs: ({ digit }) => ['naked-pair', digit, true, 'row'], params: { digit: [2, 5] } },
    { branch: 'nakedPairPlace', makeArgs: ({ digit }) => ['naked-pair', digit, false, 'row'], params: { digit: [2, 5] } },
    { branch: 'primeFactorElim', makeArgs: ({ digit }) => ['prime-factor', digit, true, 'row'], params: { digit: [2, 5] } },
    { branch: 'primeFactorPlace', makeArgs: ({ digit }) => ['prime-factor', digit, false, 'row'], params: { digit: [2, 5] } },
    { branch: 'lineSum', makeArgs: ({ digit }) => ['line-sum', digit, false, 'row'], params: { digit: [2, 5] } },
    { branch: 'lineConflictColElim', makeArgs: ({ digit }) => ['line-conflict', digit, true, 'column'], params: { digit: [2, 5] } },
    { branch: 'lineConflictColPlace', makeArgs: ({ digit }) => ['line-conflict', digit, false, 'column'], params: { digit: [2, 5] } },
    { branch: 'lineConflictRowElim', makeArgs: ({ digit }) => ['line-conflict', digit, true, 'row'], params: { digit: [2, 5] } },
    { branch: 'lineConflictRowPlace', makeArgs: ({ digit }) => ['line-conflict', digit, false, 'row'], params: { digit: [2, 5] } },
    { branch: 'penConflictElim', makeArgs: ({ digit }) => ['pen-conflict', digit, true, 'row'], params: { digit: [2, 5] } },
    { branch: 'penConflictPlace', makeArgs: ({ digit }) => ['pen-conflict', digit, false, 'row'], params: { digit: [2, 5] } },
  ],
  'src/games/enclos-a-calcul/texts.ts::cursorCell': [
    { branch: 'filled', params: { row: [1, 3], col: [2, 4], digit: [5, 7], clue: ['6+', '12×'] } },
    { branch: 'empty', makeArgs: ({ row, col, clue }) => [row, col, 0, clue], params: { row: [1, 3], col: [2, 4], clue: ['6+', '12×'] } },
  ],

  // envahisseurs
  'src/games/envahisseurs/texts.ts::announce': [
    { branch: 'endless', makeArgs: ({ wave, name }) => [wave, null, name], params: { wave: [2, 4], name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['灯笼队'] } },
    { branch: 'counted', params: { wave: [2, 4], count: [5, 8], name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['灯笼队'] } },
  ],
  'src/games/envahisseurs/texts.ts::wave': [
    { branch: 'endless', makeArgs: ({ wave }) => [wave, null], params: { wave: [2, 4] } },
    { branch: 'counted', params: { wave: [2, 4], count: [5, 8] } },
  ],
  'src/games/envahisseurs/texts.ts::lostRound': [
    ['zero', [0]],
    { branch: 'some', params: { waves: [2, 5] } },
  ],

  // flipper
  'src/games/flipper/texts.ts::status.lost': [
    ['last', [1]],
    { branch: 'many', params: { left: [2, 3] } },
  ],

  // jardin-des-nombres
  'src/games/jardin-des-nombres/texts.ts::target': [
    { branch: 'multiply', makeArgs: ({ target }) => [target, true], params: { target: [12, 24] } },
    { branch: 'add', makeArgs: ({ target }) => [target, false], params: { target: [12, 24] } },
  ],

  // la-cloture-du-pre
  'src/games/la-cloture-du-pre/texts.ts::won': [
    { branch: 'best', makeArgs: ({ total, stars, time }) => [total, stars, time, true], params: { total: [3, 5], stars: [2, 4], time: [45_000, 125_000] }, displaySamples: { time: ['2:05'] } },
    { branch: 'normal', makeArgs: ({ total, stars, time }) => [total, stars, time, false], params: { total: [3, 5], stars: [2, 4], time: [45_000, 125_000] }, displaySamples: { time: ['2:05'] } },
  ],
  'src/games/la-cloture-du-pre/texts.ts::reason': [
    ['errorFence', ['error-fence']],
    ['errorCross', ['error-cross']],
    { branch: 'clueFullNumber', makeArgs: ({ clue }) => ['clue-full', clue], params: { clue: [2, 3] } },
    ['clueFullGeneric', ['clue-full', undefined]],
    { branch: 'clueNeedNumber', makeArgs: ({ clue }) => ['clue-need', clue], params: { clue: [2, 3] } },
    ['clueNeedGeneric', ['clue-need', undefined]],
    ['postFull', ['post-full']],
    ['postContinue', ['post-continue']],
    ['postDeadend', ['post-deadend']],
    ['corner3', ['corner-3']],
    ['corner1', ['corner-1']],
    ['noLoop', ['no-loop']],
    ['supposeOn', ['suppose-on']],
    ['supposeOff', ['suppose-off']],
  ],

  // la-corde-a-sauter
  'src/games/la-corde-a-sauter/texts.ts::sung': [
    ['stars3', [3]],
    ['stars2', [2]],
    ['stars1', [1]],
  ],

  // la-suite-en-chemin
  'src/games/la-suite-en-chemin/texts.ts::wrote': [
    { branch: 'withNext', params: { v: [2, 5], next: [3, 6] } },
    { branch: 'last', makeArgs: ({ v }) => [v, null], params: { v: [2, 5] } },
  ],
  'src/games/la-suite-en-chemin/texts.ts::anchor': [
    { branch: 'withNext', params: { v: [2, 5], next: [3, 6] } },
    { branch: 'only', makeArgs: ({ v }) => [v, null], params: { v: [2, 5] } },
  ],
  'src/games/la-suite-en-chemin/texts.ts::reason': [
    { branch: 'between', makeArgs: ({ prev, next }) => [{ kind: 'between', prev, next }], params: { prev: [2, 6], next: [4, 8] } },
    { branch: 'onlyNeighbour', makeArgs: ({ from, value }) => [{ kind: 'only-neighbour', from, value }], params: { from: [2, 6], value: [3, 7] } },
    { branch: 'onlySpot', makeArgs: ({ value }) => [{ kind: 'only-spot', value }], params: { value: [3, 7] } },
    { branch: 'onlyValue', makeArgs: ({ value }) => [{ kind: 'only-value', value }], params: { value: [3, 7] } },
    { branch: 'fix', makeArgs: ({ value }) => [{ kind: 'fix', value }], params: { value: [3, 7] } },
    { branch: 'continue', makeArgs: ({ value }) => [{ kind: 'continue', value }], params: { value: [3, 7] } },
  ],

  // le-code-des-coquillages
  'src/games/le-code-des-coquillages/texts.ts::why.left': [
    { branch: 'many', makeArgs: ({ from }) => [from, -1], params: { from: ['Xalpha', 'Ybeta'] }, displaySamples: { from: ['第2次尝试'] } },
    { branch: 'one', params: { from: ['Xalpha', 'Ybeta'], kind: [0, 1] }, displaySamples: { from: ['第2次尝试'], kind: ['贝壳', '海螺'] } },
  ],

  // le-creneau
  'src/games/le-creneau/texts.ts::status.ready': [
    { branch: 'reverse', makeArgs: ({ vehicle }) => [vehicle, true], params: { vehicle: ['Xalpha', 'Ybeta'] }, displaySamples: { vehicle: ['小卡车'] } },
    { branch: 'normal', makeArgs: ({ vehicle }) => [vehicle, false], params: { vehicle: ['Xalpha', 'Ybeta'] }, displaySamples: { vehicle: ['小汽车'] } },
  ],
  'src/games/le-creneau/texts.ts::hintMsg.guide': [['reverse', [true]], ['normal', [false]]],

  // le-labyrinthe-de-memoire
  'src/games/le-labyrinthe-de-memoire/texts.ts::status.switchHit': [
    ['open', [3, 3]],
    {
      branch: 'next',
      fr: 'Dalle {num} ! Cherche la {next}.',
      en: 'Plate {num}! Find plate {next}.',
      placeholders: [{ name: 'num', samples: [1, 2] }, { name: 'next', samples: [2, 3] }],
      examples: [
        { args: [1, 3], fr: 'Dalle 1 ! Cherche la 2.', en: 'Plate 1! Find plate 2.' },
        { args: [2, 3], fr: 'Dalle 2 ! Cherche la 3.', en: 'Plate 2! Find plate 3.' },
      ],
    },
  ],

  // le-message-code
  'src/games/le-message-code/texts.ts::won': [
    { branch: 'best', makeArgs: ({ score, lastSentence, comment }) => [score, lastSentence, comment, true], params: { score: [120, 450], lastSentence: ['Xalpha', 'Ybeta'], comment: ['Zgamma', 'Wdelta'] }, displaySamples: { lastSentence: ['秘密句子'], comment: ['干得好！'] } },
    { branch: 'normal', makeArgs: ({ score, lastSentence, comment }) => [score, lastSentence, comment, false], params: { score: [120, 450], lastSentence: ['Xalpha', 'Ybeta'], comment: ['Zgamma', 'Wdelta'] }, displaySamples: { lastSentence: ['秘密句子'], comment: ['干得好！'] } },
  ],

  // les-bassins
  'src/games/les-bassins/texts.ts::cell': [
    { branch: 'water', makeArgs: ({ basin, size, rowHave, rowNeed, colHave, colNeed, r, c }) => [1, basin, size, [rowHave, rowNeed], [colHave, colNeed], [r, c]], params: { basin: [1, 4], size: [2, 5], rowHave: [3, 6], rowNeed: [7, 8], colHave: [2, 4], colNeed: [5, 9], r: [2, 6], c: [3, 7] } },
    { branch: 'dry', makeArgs: ({ basin, size, rowHave, rowNeed, colHave, colNeed, r, c }) => [0, basin, size, [rowHave, rowNeed], [colHave, colNeed], [r, c]], params: { basin: [1, 4], size: [2, 5], rowHave: [3, 6], rowNeed: [7, 8], colHave: [2, 4], colNeed: [5, 9], r: [2, 6], c: [3, 7] } },
    { branch: 'empty', makeArgs: ({ basin, size, rowHave, rowNeed, colHave, colNeed, r, c }) => [-1, basin, size, [rowHave, rowNeed], [colHave, colNeed], [r, c]], params: { basin: [1, 4], size: [2, 5], rowHave: [3, 6], rowNeed: [7, 8], colHave: [2, 4], colNeed: [5, 9], r: [2, 6], c: [3, 7] } },
  ],

  // les-veilleuses
  'src/games/les-veilleuses/texts.ts::won': [
    { branch: 'best', makeArgs: ({ time, hints, motif }) => [time, hints, motif, true], params: { time: [45_000, 125_000], hints: [2, 4], motif: ['whale', 'comet'] }, displaySamples: { time: ['1:32'], motif: ['鲸鱼', '彗星'] } },
    { branch: 'normal', makeArgs: ({ time, hints, motif }) => [time, hints, motif, false], params: { time: [45_000, 125_000], hints: [2, 4], motif: ['whale', 'comet'] }, displaySamples: { time: ['1:32'], motif: ['鲸鱼', '彗星'] } },
  ],
  'src/games/les-veilleuses/texts.ts::reason': [
    ['removeLamp', [{ kind: 'remove-lamp' }]],
    ['needLamp', [{ kind: 'need-lamp' }]],
    ['wallZero', [{ kind: 'wall-zero' }]],
    ['wallFull', [{ kind: 'wall-full' }]],
    { branch: 'wallExact', makeArgs: ({ clue, open }) => [{ kind: 'wall-exact', clue, open }], params: { clue: [2, 4], open: [3, 5] } },
    ['onlySelf', [{ kind: 'only-self' }]],
    ['onlyLight', [{ kind: 'only-light' }]],
    ['wallConflict', [{ kind: 'wall-conflict' }]],
    ['alreadyLit', [{ kind: 'already-lit' }]],
    ['sure', [{ kind: 'sure' }]],
  ],

  // mahjong
  'src/games/mahjong/texts.ts::outcome': [
    { branch: 'noHelp', makeArgs: ({ pairs }) => [pairs, 0, 0], params: { pairs: [12, 24] } },
    { branch: 'hintsOnly', makeArgs: ({ pairs, hints }) => [pairs, hints, 0], params: { pairs: [12, 24], hints: [2, 4] } },
    { branch: 'shufflesOnly', makeArgs: ({ pairs, shuffles }) => [pairs, 0, shuffles], params: { pairs: [12, 24], shuffles: [2, 4] } },
    { branch: 'both', params: { pairs: [12, 24], hints: [2, 4], shuffles: [3, 5] } },
  ],

  // nuit-des-huit-bras
  'src/games/nuit-des-huit-bras/texts.ts::news.lit': [
    { branch: 'remaining', params: { left: [2, 5] } },
    ['allLit', [0]],
  ],
  'src/games/nuit-des-huit-bras/texts.ts::news.life': [
    { branch: 'many', params: { left: [2, 5] } },
    ['last', [1]],
    ['lost', [0]],
  ],
  'src/games/nuit-des-huit-bras/texts.ts::finished': [
    ['firstNight', [1]],
    { branch: 'manyNights', params: { nights: [2, 5] } },
  ],
  'src/games/nuit-des-huit-bras/texts.ts::lost': [
    { branch: 'lit', params: { lamps: [2, 5] } },
    ['none', [0]],
  ],

  // petit-saut
  'src/games/petit-saut/texts.ts::chapter': [
    { branch: 'plain', makeArgs: ({ number, name }) => [number, name, ''], params: { number: [1, 3], name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['金色花园'] } },
    { branch: 'withAlso', params: { number: [1, 3], name: ['Xalpha', 'Ybeta'], also: ['Zgamma', 'Wdelta'] }, displaySamples: { name: ['金色花园'], also: ['小灯笼'] } },
  ],
  'src/games/petit-saut/texts.ts::byRow': [
    { branch: 'withWorld', params: { goal: [25, 40], world: ['jardin', 'village'], step: [2, 4] }, displaySamples: { world: ['花园', '村庄'] } },
    { branch: 'plain', makeArgs: ({ goal, step }) => [goal, null, step], params: { goal: [25, 40], step: [2, 4] } },
  ],
  'src/games/petit-saut/texts.ts::wearing': [
    { branch: 'open', makeArgs: ({ name }) => [name, true], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['草帽'] } },
    { branch: 'closed', makeArgs: ({ name }) => [name, false], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['草帽'] } },
  ],
  'src/games/petit-saut/texts.ts::showing': [
    { branch: 'open', makeArgs: ({ name }) => [name, true], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['青蛙'] } },
    { branch: 'closed', makeArgs: ({ name }) => [name, false], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['青蛙'] } },
  ],

  // quai-sillage
  'src/games/quai-sillage/texts.ts::finish': [
    { branch: 'first', makeArgs: ({ time }) => [1, time], params: { time: ['1:12', '2:35'] } },
    { branch: 'second', makeArgs: ({ time }) => [2, time], params: { time: ['1:12', '2:35'] } },
    { branch: 'third', makeArgs: ({ time }) => [3, time], params: { time: ['1:12', '2:35'] } },
    { branch: 'fourth', makeArgs: ({ time }) => [4, time], params: { time: ['1:12', '2:35'] } },
  ],

  // rayon-de-lune
  'src/games/rayon-de-lune/texts.ts::won': [
    { branch: 'best', makeArgs: ({ boards, hints, time }) => [boards, hints, time, true], params: { boards: [3, 5], hints: [2, 4], time: [45_000, 125_000] }, displaySamples: { time: ['2:05'] } },
    { branch: 'normal', makeArgs: ({ boards, hints, time }) => [boards, hints, time, false], params: { boards: [3, 5], hints: [2, 4], time: [45_000, 125_000] }, displaySamples: { time: ['2:05'] } },
  ],
  'src/games/rayon-de-lune/texts.ts::reason': [
    ['remove', ['remove']],
    ['turn', ['turn']],
    ['placeBlue', ['place-blue']],
    ['placePrism', ['place-prism']],
    ['placeFlower', ['place-flower']],
  ],

  // reversi
  'src/games/reversi/texts.ts::turn': [
    ['player1', [0]],
    ['player2', [1]],
  ],

  // serpent
  'src/games/serpent/texts.ts::stopped': [['self', ['self']], ['wall', ['wall']]],
  'src/games/serpent/texts.ts::fruits': [
    ['zero', [0]],
    { branch: 'some', params: { count: [2, 5] } },
  ],
  'src/games/serpent/texts.ts::lost': [
    { branch: 'self', makeArgs: ({ fruits }) => ['self', fruits], params: { fruits: ['Xalpha', 'Ybeta'] }, displaySamples: { fruits: ['吃了5个水果'] } },
    { branch: 'wall', makeArgs: ({ fruits }) => ['wall', fruits], params: { fruits: ['Xalpha', 'Ybeta'] }, displaySamples: { fruits: ['吃了5个水果'] } },
  ],
  'src/games/serpent/texts.ts::endLostDetail': [
    { branch: 'self', makeArgs: ({ fruits }) => ['self', fruits], params: { fruits: ['Xalpha', 'Ybeta'] }, displaySamples: { fruits: ['吃了5个水果'] } },
    { branch: 'wall', makeArgs: ({ fruits }) => ['wall', fruits], params: { fruits: ['Xalpha', 'Ybeta'] }, displaySamples: { fruits: ['吃了5个水果'] } },
  ],

  // solitaire
  'src/games/solitaire/texts.ts::column': [
    { branch: 'single', makeArgs: ({ column, card }) => [column, 1, card], params: { column: [2, 5], card: ['Xalpha', 'Ybeta'] }, displaySamples: { card: ['红桃7'] } },
    { branch: 'many', params: { column: [2, 5], count: [3, 6], card: ['Xalpha', 'Ybeta'] }, displaySamples: { card: ['红桃7'] } },
  ],
  'src/games/solitaire/texts.ts::stock': [
    ['empty', [0]],
    { branch: 'some', params: { count: [2, 5] } },
  ],
  'src/games/solitaire/texts.ts::waste': [
    ['empty', [null]],
    { branch: 'card', params: { card: ['Xalpha', 'Ybeta'] }, displaySamples: { card: ['红桃7'] } },
  ],

  // sommes-croisees
  'src/games/sommes-croisees/texts.ts::clueCombos': [
    { branch: 'empty', makeArgs: ({ sum }) => [sum, [], 0], params: { sum: [7, 14] } },
    { branch: 'list', makeArgs: ({ sum, combos }) => [sum, combos, combos.length], params: { sum: [7, 14], combos: [['1+6', '2+5'], ['3+8', '4+7']] }, displaySamples: { combos: ['1+6, 2+5'] } },
  ],
  'src/games/sommes-croisees/texts.ts::status.placed': [
    { branch: 'done', makeArgs: ({ digit }) => [digit, 0], params: { digit: [2, 7] } },
    { branch: 'remaining', params: { digit: [2, 7], left: [3, 5] } },
  ],
  'src/games/sommes-croisees/texts.ts::status.pencilMode': [['on', [true]], ['off', [false]]],
  'src/games/sommes-croisees/texts.ts::status.hintLeft': [
    ['last', [0]],
    { branch: 'remaining', params: { left: [2, 5] } },
  ],

  // sudoku
  'src/games/sudoku/texts.ts::symbol': [
    ['shape1', ['shapes', 1]],
    ['shape2', ['shapes', 2]],
    ['shape3', ['shapes', 3]],
    ['shape4', ['shapes', 4]],
  ],
  'src/games/sudoku/texts.ts::unit': [
    { branch: 'row', makeArgs: ({ index }) => ['row', index, null], params: { index: [1, 4] }, displaySamples: { index: [2, 5] } },
    { branch: 'col', makeArgs: ({ index }) => ['col', index, null], params: { index: [1, 4] }, displaySamples: { index: [2, 5] } },
    ['boxTopLeft', ['box', 0, { vertical: 'top', horizontal: 'left' }]],
    ['boxTopCentre', ['box', 1, { vertical: 'top', horizontal: 'centre' }]],
    ['boxTopRight', ['box', 2, { vertical: 'top', horizontal: 'right' }]],
    ['boxMiddleLeft', ['box', 3, { vertical: 'middle', horizontal: 'left' }]],
    ['boxCenter', ['box', 4, { vertical: 'middle', horizontal: 'centre' }]],
    ['boxMiddleRight', ['box', 5, { vertical: 'middle', horizontal: 'right' }]],
    ['boxBottomLeft', ['box', 6, { vertical: 'bottom', horizontal: 'left' }]],
    ['boxBottomCentre', ['box', 7, { vertical: 'bottom', horizontal: 'centre' }]],
    ['boxBottomRight', ['box', 8, { vertical: 'bottom', horizontal: 'right' }]],
  ],
  'src/games/sudoku/texts.ts::explain.nakedSingle': [
    { branch: 'digitsDirect', makeArgs: ({ symbol }) => [SUDOKU_FR_SYM(symbol), 'digits', true], makeEnArgs: ({ symbol }) => [SUDOKU_EN_SYM(symbol), 'digits', true], params: { symbol: ['3', '7'] }, displaySamples: { symbol: ['3'] } },
    { branch: 'digitsIndirect', makeArgs: ({ symbol }) => [SUDOKU_FR_SYM(symbol), 'digits', false], makeEnArgs: ({ symbol }) => [SUDOKU_EN_SYM(symbol), 'digits', false], params: { symbol: ['3', '7'] }, displaySamples: { symbol: ['3'] } },
    { branch: 'shapesDirect', makeArgs: ({ symbol }) => [SUDOKU_FR_SYM(symbol), 'shapes', true], makeEnArgs: ({ symbol }) => [SUDOKU_EN_SYM(symbol), 'shapes', true], params: { symbol: ['Xalpha', 'Ybeta'] }, displaySamples: { symbol: ['圆形'] } },
    { branch: 'shapesIndirect', makeArgs: ({ symbol }) => [SUDOKU_FR_SYM(symbol), 'shapes', false], makeEnArgs: ({ symbol }) => [SUDOKU_EN_SYM(symbol), 'shapes', false], params: { symbol: ['Xalpha', 'Ybeta'] }, displaySamples: { symbol: ['圆形'] } },
  ],
  'src/games/sudoku/texts.ts::explain.hiddenSingle': [
    { branch: 'direct', makeArgs: ({ symbol, name }) => [SUDOKU_FR_SYM(symbol), 'row', name, true], makeEnArgs: ({ symbol, name }) => [SUDOKU_EN_SYM(symbol), 'row', name, true], params: { symbol: ['3', '7'], name: ['Xalpha', 'Ybeta'] }, displaySamples: { symbol: ['3'], name: ['第2行'] } },
    { branch: 'indirect', makeArgs: ({ symbol, name }) => [SUDOKU_FR_SYM(symbol), 'row', name, false], makeEnArgs: ({ symbol, name }) => [SUDOKU_EN_SYM(symbol), 'row', name, false], params: { symbol: ['3', '7'], name: ['Xalpha', 'Ybeta'] }, displaySamples: { symbol: ['3'], name: ['第2行'] } },
  ],

  // tableau-cache
  'src/games/tableau-cache/texts.ts::gap': [
    { branch: 'two', makeArgs: ({ first, second }) => [[first, second]], params: { first: [2, 5], second: [3, 6] } },
    ['general', [[1, 2, 1]]],
  ],
  'src/games/tableau-cache/texts.ts::cell': [
    { branch: 'toFind', makeArgs: ({ row, across, column, down }) => [-1, row, across, column, down], params: { row: [2, 5], across: [[1, 4], [3, 6]], column: [3, 7], down: [[2, 5], [1, 3]] }, displaySamples: { across: ['2和1'], down: ['3'] } },
    { branch: 'tile', makeArgs: ({ row, across, column, down }) => [1, row, across, column, down], params: { row: [2, 5], across: [[1, 4], [3, 6]], column: [3, 7], down: [[2, 5], [1, 3]] }, displaySamples: { across: ['2和1'], down: ['3'] } },
    { branch: 'empty', makeArgs: ({ row, across, column, down }) => [0, row, across, column, down], params: { row: [2, 5], across: [[1, 4], [3, 6]], column: [3, 7], down: [[2, 5], [1, 3]] }, displaySamples: { across: ['2和1'], down: ['3'] } },
  ],

  // taquin
  'src/games/taquin/texts.ts::undone': [
    ['unlimited', [null]],
    { branch: 'limited', params: { left: [2, 5] } },
  ],

  // trois-qui-vont-ensemble
  'src/games/trois-qui-vont-ensemble/texts.ts::progress': [
    { branch: 'plain', makeArgs: ({ found, target }) => [found, target, 1], params: { found: [2, 4], target: [6, 9] } },
    { branch: 'streak', params: { found: [2, 4], target: [6, 9], streak: [3, 5] } },
  ],
  'src/games/trois-qui-vont-ensemble/texts.ts::goodTrio': [
    { branch: 'plain', makeArgs: ({ found, target, pts }) => [found, target, pts, 1], params: { found: [2, 4], target: [6, 9], pts: [120, 250] } },
    { branch: 'streak', params: { found: [2, 4], target: [6, 9], pts: [120, 250], streak: [3, 5] } },
  ],
  'src/games/trois-qui-vont-ensemble/texts.ts::hintStep': [
    { branch: 'first', makeArgs: ({ left }) => [1, left], params: { left: [2, 4] } },
    { branch: 'second', makeArgs: ({ left }) => [2, left], params: { left: [2, 4] } },
    ['third', [3, 0]],
  ],
  'src/games/trois-qui-vont-ensemble/texts.ts::won': [
    { branch: 'best', makeArgs: ({ score, hintsUsed }) => [score, hintsUsed, true], params: { score: [120, 450], hintsUsed: [2, 4] } },
    { branch: 'normal', makeArgs: ({ score, hintsUsed }) => [score, hintsUsed, false], params: { score: [120, 450], hintsUsed: [2, 4] } },
  ],
  'src/games/trois-qui-vont-ensemble/texts.ts::featureName': [
    ['shape', [0]],
    ['metal', [1]],
    ['enamel', [2]],
    ['hanger', [3]],
  ],
  'src/games/trois-qui-vont-ensemble/texts.ts::pairWords': [
    ['shape0', [0, 0]], ['shape1', [0, 1]], ['shape2', [0, 2]],
    ['metal0', [1, 0]], ['metal1', [1, 1]], ['metal2', [1, 2]],
    ['enamel0', [2, 0]], ['enamel1', [2, 1]], ['enamel2', [2, 2]],
    ['hanger0', [3, 0]], ['hanger1', [3, 1]], ['hanger2', [3, 2]],
  ],

  // un-chat-par-jardin
  'src/games/un-chat-par-jardin/texts.ts::why.share.gardens': [
    { branch: 'columns', makeArgs: ({ count }) => [count, true], params: { count: [2, 4] } },
    { branch: 'rows', makeArgs: ({ count }) => [count, false], params: { count: [2, 4] } },
  ],

  // une-cabane-par-arbre
  'src/games/une-cabane-par-arbre/texts.ts::cell': [
    { branch: 'tree', makeArgs: ({ row, a, b, col, c, d }) => [true, -1, row, a, b, col, c, d], params: { row: [1, 4], a: [2, 5], b: [6, 8], col: [3, 7], c: [2, 4], d: [5, 9] } },
    { branch: 'hut', makeArgs: ({ row, a, b, col, c, d }) => [false, 1, row, a, b, col, c, d], params: { row: [1, 4], a: [2, 5], b: [6, 8], col: [3, 7], c: [2, 4], d: [5, 9] } },
    { branch: 'cross', makeArgs: ({ row, a, b, col, c, d }) => [false, 0, row, a, b, col, c, d], params: { row: [1, 4], a: [2, 5], b: [6, 8], col: [3, 7], c: [2, 4], d: [5, 9] } },
    { branch: 'empty', makeArgs: ({ row, a, b, col, c, d }) => [false, -1, row, a, b, col, c, d], params: { row: [1, 4], a: [2, 5], b: [6, 8], col: [3, 7], c: [2, 4], d: [5, 9] } },
  ],

  // shared engines
  'src/grids/texts.ts::stone': [
    { branch: 'doneNoHint', makeArgs: ({ name }) => [name, true, 2, false], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['1'] } },
    { branch: 'doneNoHintHere', makeArgs: ({ name }) => [name, true, 2, true], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['1'] } },
    { branch: 'done', makeArgs: ({ name }) => [name, true, 1, false], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['1'] } },
    { branch: 'doneHere', makeArgs: ({ name }) => [name, true, 1, true], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['1'] } },
    { branch: 'open', makeArgs: ({ name }) => [name, true, 0, false], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['1'] } },
    { branch: 'openHere', makeArgs: ({ name }) => [name, true, 0, true], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['1'] } },
    { branch: 'closed', makeArgs: ({ name }) => [name, false, 0, false], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['1'] } },
    { branch: 'closedHere', makeArgs: ({ name }) => [name, false, 0, true], params: { name: ['Xalpha', 'Ybeta'] }, displaySamples: { name: ['1'] } },
  ],
  'src/grids/texts.ts::cross': [['on', [true]], ['off', [false]]],
  'src/note-highway/texts.ts::result': [
    { branch: 'noWrongs', makeArgs: ({ hits, total }) => [hits, total, 0, 120], params: { hits: [12, 24], total: [30, 45] } },
    { branch: 'withWrongs', params: { hits: [12, 24], total: [30, 45], wrongs: [2, 5], score: [120, 450] } },
  ],
  'src/opinions/texts.ts::textStateLabel': [
    ['received', ['received']],
    ['approved', ['approved']],
    ['refused', ['refused']],
  ],
  'src/opinions/texts.ts::errorMessage': [
    ['denied', ['denied']],
    ['adult_required', ['adult_required']],
    ['unauthenticated', ['unauthenticated']],
    ['rate_limited', ['rate_limited']],
    ['invalid_rating', ['invalid_rating']],
    ['invalid_text', ['invalid_text']],
    ['invalid_version', ['invalid_version']],
    ['invalid_target', ['invalid_target']],
    ['invalid_cursor', ['invalid_cursor']],
    ['text_not_allowed', ['text_not_allowed']],
    ['forbidden', ['forbidden']],
    ['origin_mismatch', ['origin_mismatch']],
    ['not_found', ['not_found']],
    ['invalid_content_type', ['invalid_content_type']],
    ['internal', ['internal']],
  ],
  'src/opinions/texts.ts::backupsLater': [
    { branch: 'withDate', params: { until: ['2026-06-15', '2027-08-22'] }, displaySamples: { until: ['2026-06-15'] } },
    ['noDate', [null]],
  ],
  'src/opinions/texts.ts::withdrawnBody': [
    { branch: 'withDate', params: { until: ['2026-06-15', '2027-08-22'] }, displaySamples: { until: ['2026-06-15'] } },
    ['noDate', [null]],
  ],
  'src/opinions/texts.ts::erasedBody': [
    { branch: 'withDate', params: { until: ['2026-06-15', '2027-08-22'] }, displaySamples: { until: ['2026-06-15'] } },
    ['noDate', [null]],
  ],
  'src/patience/texts.ts::stock': [
    { branch: 'some', makeArgs: ({ count }) => [count, false], params: { count: [2, 5] } },
    ['emptyCanRestart', [0, true]],
    ['empty', [0, false]],
  ],
  'src/shadows/texts.ts::empty': [
    ['all', ['all']],
    ['left', ['left']],
    ['right', ['right']],
    ['top', ['top']],
    ['bottom', ['bottom']],
  ],
  'src/shadows/texts.ts::beyond': [
    ['left', ['left']],
    ['right', ['right']],
    ['top', ['top']],
    ['bottom', ['bottom']],
  ],
  'src/tiles/texts.ts::shown': [
    { branch: 'up', makeArgs: ({ row, column }) => [0, row, column], params: { row: [2, 5], column: [3, 6] } },
    { branch: 'right', makeArgs: ({ row, column }) => [1, row, column], params: { row: [2, 5], column: [3, 6] } },
    { branch: 'down', makeArgs: ({ row, column }) => [2, row, column], params: { row: [2, 5], column: [3, 6] } },
    { branch: 'left', makeArgs: ({ row, column }) => [3, row, column], params: { row: [2, 5], column: [3, 6] } },
  ],
  'src/tiles/texts.ts::mapLevel': [
    { branch: 'notDone', makeArgs: ({ number }) => [number, 0], params: { number: [2, 5] } },
    { branch: 'done', params: { number: [2, 5], stars: [2, 3] } },
  ],
  'src/narrative/gestures/throw.ts::tooFar': [['high', [true]], ['low', [false]]],

  // shell
  'src/shell/account/texts.ts::withdrawnBody': [
    { branch: 'withDate', params: { backupsUntil: ['2026-06-15', '2027-08-22'] } },
    ['noDate', [null]],
  ],
  'src/shell/account/texts.ts::erasedBody': [
    { branch: 'withDate', params: { backupsUntil: ['2026-06-15', '2027-08-22'] } },
    ['noDate', [null]],
  ],
  'src/shell/catalogue/texts.ts::ages': [
    { branch: 'range', params: { from: ['6', '8'], to: ['9', '12'] } },
    { branch: 'fromOnly', makeArgs: ({ from }) => [from, undefined], params: { from: ['6', '10'] } },
  ],
  'src/shell/catalogue/texts.ts::count': [
    ['zero', [0]],
    { branch: 'some', params: { count: [2, 5] } },
  ],
  'src/shell/learning/texts.ts::left': [
    { branch: 'remaining', params: { minutes: [5, 15] } },
    ['zero', [0]],
  ],
  'src/shell/learning/texts.ts::adult.problem': [
    { branch: 'add', makeArgs: ({ first, second, third }) => [first, second, third, true], params: { first: [4, 7], second: [6, 9], third: [3, 5] } },
    { branch: 'subtract', makeArgs: ({ first, second, third }) => [first, second, third, false], params: { first: [4, 7], second: [6, 9], third: [3, 5] } },
  ],
  'src/shell/learning/texts.ts::adult.wait': [
    { branch: 'seconds', params: { seconds: [15, 45] } },
    { branch: 'minutes', makeArgs: ({ minutes }) => [minutes * 60], params: { minutes: [2, 5] } },
  ],
  'src/shell/learning/texts.ts::adult.notYet': [
    { branch: 'seconds', params: { seconds: [15, 45] } },
    { branch: 'minutes', makeArgs: ({ minutes }) => [minutes * 60], params: { minutes: [2, 5] } },
  ],
  'src/shell/limits/texts.ts::closed.evening': [
    { branch: 'today', makeArgs: ({ game, time }) => [game, time, false], params: { game: ['Xalpha', 'Ybeta'], time: [615, 1235] }, displaySamples: { game: ['翻牌配对'], time: ['20:30'] } },
    { branch: 'tomorrow', makeArgs: ({ game, time }) => [game, time, true], params: { game: ['Xalpha', 'Ybeta'], time: [615, 1235] }, displaySamples: { game: ['翻牌配对'], time: ['08:00'] } },
  ],
  'src/shell/limits/texts.ts::page.byLevel': [
    ['noLimit', [null]],
    { branch: 'limited', params: { minutes: [15, 30] } },
  ],
};

/** Exact per-file/key sample overrides for functions whose parameter names are ambiguous. */
export const DOMAIN_SAMPLES = {
  'src/core/gamepads.ts::padTexts.missingOne': [['J1'], ['J2']],
  'src/core/gamepads.ts::padTexts.missingMany': [['J1, J2', 'J1'], ['J3, J4', 'J3']],
  'src/core/gamepads.ts::padTexts.needReady': [['J1'], ['J2, J3']],
  'src/games/quatre-familles-de-mots/texts.ts::hintLinked': [['苹果', '梨子'], ['小猫', '小狗']],
  'src/games/quatre-familles-de-mots/texts.ts::won': [[3, 1, '水果名称'], [2, 3, '交通工具']],
  'src/games/quatre-familles-de-mots/texts.ts::lost': [['水果名称'], ['交通工具']],
  'src/games/paires/texts.ts::different': [['小猫', '星星'], ['月亮', '太阳']],
  'src/games/six-nombres/texts.ts::pairSign': [[6, '+'], [8, '×']],
  'src/games/bond-par-bond/texts.ts::exact': [[4], [12]],
  'src/games/bond-par-bond/texts.ts::startCounted': [[4], [12]],
  'src/games/bond-par-bond/texts.ts::off': [[4], [12]],
  'src/games/bond-par-bond/texts.ts::undone': [[4], [12]],
  'src/games/la-foire-aux-noisettes/texts.ts::won': [[18, 12, '+6'], [22, 19, '+3']],
  'src/games/le-palet-glissant/texts.ts::goalSide': [['蓝队', 3, 2], ['红队', 4, 3]],
  'src/games/le-palet-glissant/texts.ts::hot': [['快速'], ['极速']],
};

/** Domain-typed sample values for a single parameter name when no file/key override exists. */
export function samplesForParam(name) {
  const n = name.toLowerCase();
  if (/^(is|has|add|over|on|top|direct|alone|lit|opens|helped|perfect|again|playable|feminine|plural|splash|moved|record)$/.test(n)) {
    return [true, false];
  }
  if (/^(backupsuntil|until|date)$/.test(n)) return ['2026-06-15'];
  if (/^(currentyear|maxyear|year)$/.test(n)) return [2026];
  if (/^(bytes)$/.test(n)) return [42_000, 1_500_000];
  if (/^(ms|offsetms)$/.test(n)) return [45_000, 125_000];
  if (/^(seconds|sec)$/.test(n)) return [12, 95];
  if (/^(minutes|min)$/.test(n)) return [5, 15];
  if (/^(time|t)$/.test(n)) return ['1:24'];
  if (/^(average|avg)$/.test(n)) return ['4.5'];
  if (/^(version)$/.test(n)) return ['0.2.203'];
  if (/^(sym)$/.test(n)) return ['+'];
  if (/^(letter)$/.test(n)) return ['A'];
  if (/^(square|only)$/.test(n)) return ['e4'];
  if (/^(move)$/.test(n)) return ['e2-e4'];
  if (/^(game)$/.test(n)) return ['翻牌配对'];
  if (/^(games)$/.test(n)) return ['贪吃蛇、瀑布'];
  if (/^(lasttitle|title)$/.test(n)) return ['水果名称'];
  if (/^(track|tune)$/.test(n)) return ['小星星'];
  if (/^(garden)$/.test(n)) return ['玫瑰花园'];
  if (/^(vehicle)$/.test(n)) return ['小卡车'];
  if (/^(fruit)$/.test(n)) return ['苹果'];
  if (/^(thing)$/.test(n)) return ['皮球'];
  if (/^(stone)$/.test(n)) return ['4'];
  if (/^(card)$/.test(n)) return ['红桃7'];
  if (/^(suit)$/.test(n)) return ['红桃'];
  if (/^(piece)$/.test(n)) return ['战车'];
  if (/^(brush|tool)$/.test(n)) return ['方格'];
  if (/^(shape|pattern|figure)$/.test(n)) return ['星形'];
  if (/^(layers|names|list)$/.test(n)) return ['蓝、黄'];
  if (/^(word|query)$/.test(n)) return ['小船'];
  if (/^(label|name|what|also|rowtext|coltext)$/.test(n)) return ['提示'];
  if (/^(verdict)$/.test(n)) return ['你赢了'];
  if (/^(reason|why|tip|comment|lastsentence|told)$/.test(n)) return ['没有可走的步'];
  if (/^(lesson|next)$/.test(n)) return ['底层十字'];
  if (/^(color)$/.test(n)) return ['绿色'];
  if (/^(side)$/.test(n)) return ['左侧', '右侧'];
  if (/^(player)$/.test(n)) return [1, 2];
  if (/^(turn)$/.test(n)) return [1, 2];
  if (/^(dir)$/.test(n)) return [0, 1];
  if (/^(level|age|rung|tier|chapter|sector|wave)$/.test(n)) return [3];
  if (/^(stars|maxstars|totalstars)$/.test(n)) return [2, 3];
  if (/^(percent|accuracy)$/.test(n)) return [75];
  if (/^(score|bestscore|points|pts|best)$/.test(n)) return [120];
  if (/^(rank)$/.test(n)) return [1, 2];
  if (/^(most|pages|of|total|need|hi|orders|obstacles|goal|target|budget|max|all)$/.test(n)) return [5];
  if (/^(lo)$/.test(n)) return [1];
  if (/^(count|n|left|have|hits|wrongs|errors|found|placed|collected|hops|parts|chain|length|len|run|floors|size|pearls|pebbles|hints|hintsused|cost|attempts|cards|pairs|steps|step|turns|moves|movestext|starstext|row|column|col|index|digit|val|value|number|num|v|a|b|c|d|i|k|r|m|x|y|gap|first|second|third|you|opp|s0|s1|c0|c1|given|asked|extra|right|down|brought|crystals|waves|lap|laps|tries|actions|acted|active|cells|exact|flowers|freed|gears|got|want|height|last|mine|theirs|mistakes|page|par|perday|perround|prints|rally|ready|remaining|rows|scrapes|shots|things|tiles|before|now|margin|at)$/.test(n)) {
    return [2, 4];
  }
  return ['词语'];
}

/** Distinct safe probe pair `[probeA, probeB]` for automatic differing-span template synthesis. */
function probePairForParam(name, sampleList) {
  const first = sampleList[0];
  if (typeof first === 'number') {
    const n = name.toLowerCase();
    if (/^(most|pages|of|total|need|hi|orders|obstacles|goal|target|budget|max|all|maxstars|totalstars)$/.test(n)) {
      return [53, 67];
    }
    if (/^(year|currentyear|maxyear)$/.test(n)) return [2026, 2034];
    if (/^(bytes)$/.test(n)) return [42_000, 2_400_000];
    if (/^(ms|offsetms)$/.test(n)) return [45_000, 125_000];
    if (/^(percent|accuracy)$/.test(n)) return [47, 83];
    if (/^(score|bestscore|points|pts|best)$/.test(n)) return [230, 570];
    if (/^(lo)$/.test(n)) return [2, 4];
    return [13, 29];
  }
  if (typeof first === 'boolean') return [true, false];
  return ['Xalpha', 'Ybeta'];
}

/** Builds 2 representative argument tuples for realistic human-readable examples. */
export function buildSampleArgSets(file, key, fn) {
  const fullKey = `${file}::${key}`;
  if (DOMAIN_SAMPLES[fullKey]) return DOMAIN_SAMPLES[fullKey];

  const specs = parseParamSpecs(fn);
  if (specs.length === 0) return [[]];

  const perParam = specs.map((spec) => samplesForParam(spec.name));
  const maxLen = Math.max(...perParam.map((list) => list.length));
  const sets = [];
  for (let i = 0; i < Math.min(maxLen, 2); i++) {
    sets.push(perParam.map((list) => list[Math.min(i, list.length - 1)]));
  }
  return sets;
}

/** Validates that a function output contains no broken stringifications or empty outputs. */
export function isCleanResult(value) {
  const checkStr = (s) => typeof s === 'string' && s.trim().length > 0 && !/\b(?:undefined|NaN)\b|\[object /.test(s);
  if (typeof value === 'string') return checkStr(value);
  if (Array.isArray(value)) return value.length > 0 && value.every(checkStr);
  if (value && typeof value === 'object') {
    const vals = Object.values(value);
    return vals.length > 0 && vals.every((v) => isCleanResult(v));
  }
  return false;
}

/** Formats an output value cleanly for comparison / serialization. */
export function normalizeResult(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((v) => String(v));
  if (value && typeof value === 'object') {
    if (typeof value.keys === 'string' && Object.keys(value).length === 1) return value.keys;
    if (typeof value.name === 'string') return value.name;
  }
  return null;
}

const isDigitCh = (ch) => ch !== undefined && ch >= '0' && ch <= '9';
const isLetterCh = (ch) => ch !== undefined && /\p{L}/u.test(ch);

/**
 * Finds the exact differing span(s) between `baseLine` and `varLine` when one parameter changes
 * from `probeA` to `probeB`. Returns an array of `{ start, end, name }` spans, or `null` if unsafe.
 */
function findParamSpans(baseLine, varLine, name, probeA, probeB) {
  if (baseLine === varLine) return [];

  // 1. Exact multi-occurrence match (e.g. `count` appearing twice in the same sentence).
  if (typeof probeA !== 'object' && typeof probeB !== 'object') {
    const sA = String(probeA);
    const sB = String(probeB);
    if (sA.length > 0 && sA !== sB && baseLine.includes(sA) && baseLine.replaceAll(sA, sB) === varLine) {
      const spans = [];
      let idx = 0;
      while ((idx = baseLine.indexOf(sA, idx)) !== -1) {
        spans.push({ start: idx, end: idx + sA.length, name });
        idx += sA.length;
      }
      return spans;
    }
  }

  // 2. Single-span longest common prefix + longest common suffix, snapped to token boundaries.
  let prefix = 0;
  const minLen = Math.min(baseLine.length, varLine.length);
  while (prefix < minLen && baseLine[prefix] === varLine[prefix]) prefix++;

  let suffix = 0;
  while (
    suffix < minLen - prefix
    && baseLine[baseLine.length - 1 - suffix] === varLine[varLine.length - 1 - suffix]
  ) {
    suffix++;
  }

  let start = prefix;
  let end = baseLine.length - suffix;
  let varEnd = varLine.length - suffix;

  // Snap mid-number or mid-word prefix/suffix cuts to full token boundaries without eating adjacent class chars.
  if (start > 0 && ((isDigitCh(baseLine[start - 1]) && isDigitCh(baseLine[start])) || (isDigitCh(baseLine[start - 1]) && isDigitCh(varLine[start])))) {
    while (start > 0 && isDigitCh(baseLine[start - 1])) start--;
  } else if (start > 0 && ((isLetterCh(baseLine[start - 1]) && isLetterCh(baseLine[start])) || (isLetterCh(baseLine[start - 1]) && isLetterCh(varLine[start])))) {
    while (start > 0 && isLetterCh(baseLine[start - 1])) start--;
  }
  if (end < baseLine.length && ((isDigitCh(baseLine[end - 1]) && isDigitCh(baseLine[end])) || (isDigitCh(varLine[varEnd - 1]) && isDigitCh(baseLine[end])))) {
    while (end < baseLine.length && isDigitCh(baseLine[end])) { end++; varEnd++; }
  } else if (end < baseLine.length && ((isLetterCh(baseLine[end - 1]) && isLetterCh(baseLine[end])) || (isLetterCh(varLine[varEnd - 1]) && isLetterCh(baseLine[end])))) {
    while (end < baseLine.length && isLetterCh(baseLine[end])) { end++; varEnd++; }
  }

  if (end <= start) return null;
  const baseSpan = baseLine.slice(start, end);
  const varSpan = varLine.slice(start, varEnd);

  // Guard against one parameter spanning across fixed interior text (e.g. `n` and `n+1` in one sentence).
  if (baseSpan.length >= 10 && varSpan.length >= 10) {
    for (let i = 0; i <= baseSpan.length - 6; i++) {
      const chunk = baseSpan.slice(i, i + 6);
      if (/[!?:]/.test(chunk) && varSpan.includes(chunk)) return null;
    }
  }
  return [{ start, end, name }];
}

/** Applies non-overlapping `{name}` span replacements to a base line. Returns `null` on overlap. */
function applySpans(baseLine, spans) {
  if (spans.length === 0) return baseLine;
  const sorted = [...spans].sort((a, b) => a.start - b.start || a.end - b.end);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].start < sorted[i - 1].end) return null;
  }
  let out = baseLine;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const { start, end, name } = sorted[i];
    out = `${out.slice(0, start)}{${name}}${out.slice(end)}`;
  }
  return out;
}

/** Checks that a synthesized template string has clean braces and no arithmetic suffix artifacts like `{row}1`. */
export function hasCleanPlaceholders(val) {
  const lines = Array.isArray(val) ? val : [val];
  for (const line of lines) {
    if (typeof line !== 'string') return false;
    let depth = 0;
    let start = -1;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '{') {
        if (depth > 0) return false;
        depth++;
        start = i;
      } else if (ch === '}') {
        if (depth === 0) return false;
        const inner = line.slice(start + 1, i);
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(inner)) return false;
        depth--;
      }
    }
    if (depth !== 0) return false;
  }
  return true;
}

/**
 * Synthesizes a `{placeholder}` template (string or string array) by varying each parameter across
 * two distinct probe values and computing exact differing spans on both FR and EN outputs.
 */
export function synthesizeFromProbes(frFn, enFn, spec, { frParent, enParent } = {}) {
  if (spec.fr !== undefined && spec.en !== undefined) {
    return {
      ok: true,
      fr: spec.fr,
      en: spec.en,
      placeholders: spec.placeholders ?? [],
      examples: spec.examples ?? [],
      isTemplate: true,
      kind: spec.kind,
      slot: spec.slot,
      allowKeys: spec.allowKeys,
    };
  }

  const paramNames = Object.keys(spec.params);
  const makeFrArgs = spec.makeArgs ?? ((vals) => paramNames.map((n) => vals[n]));
  const makeEnArgs = spec.makeEnArgs ?? makeFrArgs;

  const baseVals = Object.fromEntries(paramNames.map((n) => [n, spec.params[n][0]]));
  let baseFr;
  let baseEn;
  try {
    const rawFr = frFn.apply(frParent, makeFrArgs(baseVals));
    const rawEn = enFn.apply(enParent, makeEnArgs(baseVals));
    if (!isCleanResult(rawFr) || !isCleanResult(rawEn)) return { ok: false, reason: 'base probe produced non-clean result' };
    baseFr = normalizeResult(rawFr);
    baseEn = normalizeResult(rawEn);
  } catch (err) {
    return { ok: false, reason: `base probe threw: ${err.message}` };
  }
  if (baseFr === null || baseEn === null) return { ok: false, reason: 'base probe output unsupported' };
  if (Array.isArray(baseFr) !== Array.isArray(baseEn)) return { ok: false, reason: 'base probe FR/EN array shape mismatch' };
  if (Array.isArray(baseFr) && baseFr.length !== baseEn.length) return { ok: false, reason: 'base probe FR/EN array length mismatch' };

  const isArr = Array.isArray(baseFr);
  const baseFrLines = isArr ? baseFr : [baseFr];
  const baseEnLines = isArr ? baseEn : [baseEn];
  const frSpansPerLine = baseFrLines.map(() => []);
  const enSpansPerLine = baseEnLines.map(() => []);
  const placeholders = [];

  const altVals = Object.fromEntries(paramNames.map((n) => [n, spec.params[n][1]]));

  for (const name of paramNames) {
    const [probeA, probeB] = spec.params[name];
    const variedVals = { ...baseVals, [name]: probeB };
    let varFr;
    let varEn;
    try {
      const rawFr = frFn.apply(frParent, makeFrArgs(variedVals));
      const rawEn = enFn.apply(enParent, makeEnArgs(variedVals));
      if (!isCleanResult(rawFr) || !isCleanResult(rawEn)) return { ok: false, reason: `varied probe for "${name}" produced non-clean result` };
      varFr = normalizeResult(rawFr);
      varEn = normalizeResult(rawEn);
    } catch (err) {
      return { ok: false, reason: `varied probe for "${name}" threw: ${err.message}` };
    }
    const varFrLines = isArr ? varFr : [varFr];
    const varEnLines = isArr ? varEn : [varEn];
    if (!Array.isArray(varFrLines) || !Array.isArray(varEnLines) || varFrLines.length !== baseFrLines.length || varEnLines.length !== baseEnLines.length) {
      return { ok: false, reason: `varied probe for "${name}" changed array length` };
    }

    let usedFr = false;
    let usedEn = false;
    for (let li = 0; li < baseFrLines.length; li++) {
      const sFr = findParamSpans(baseFrLines[li], varFrLines[li], name, probeA, probeB);
      const sEn = findParamSpans(baseEnLines[li], varEnLines[li], name, probeA, probeB);
      if (sFr === null || sEn === null) return { ok: false, reason: `could not isolate span for "${name}" on line ${li}` };
      if (sFr.length > 0) { usedFr = true; frSpansPerLine[li].push(...sFr); }
      if (sEn.length > 0) { usedEn = true; enSpansPerLine[li].push(...sEn); }
    }
    if (usedFr !== usedEn) return { ok: false, reason: `param "${name}" appeared on only one language side` };
    if (usedFr) {
      const display = spec.displaySamples?.[name]
        ?? ([probeA, probeB].every((v) => typeof v !== 'object' && v !== null) ? [probeA, probeB] : samplesForParam(name));
      placeholders.push({ name, samples: display });
    }
  }

  if (placeholders.length === 0) return { ok: false, reason: 'probe synthesis found zero varying placeholders' };

  const tplFrLines = baseFrLines.map((line, li) => applySpans(line, frSpansPerLine[li]));
  const tplEnLines = baseEnLines.map((line, li) => applySpans(line, enSpansPerLine[li]));
  if (tplFrLines.some((l) => l === null) || tplEnLines.some((l) => l === null)) {
    return { ok: false, reason: 'overlapping parameter spans' };
  }

  const tplFr = isArr ? tplFrLines : tplFrLines[0];
  const tplEn = isArr ? tplEnLines : tplEnLines[0];
  if (!hasCleanPlaceholders(tplFr) || !hasCleanPlaceholders(tplEn)) {
    return { ok: false, reason: 'synthesized template has malformed braces' };
  }

  // Build realistic invocation examples using display samples (never leaking internal Xalpha/Ybeta probes).
  const isProbeToken = (v) => typeof v === 'string' && /^(?:Xalpha|Ybeta|Zgamma|Wdelta)$/.test(v);
  const displayValsFor = (fallbackVals, idx) => Object.fromEntries(
    paramNames.map((n) => {
      const probeVal = fallbackVals[n];
      if (isProbeToken(probeVal) && spec.displaySamples?.[n]?.length) {
        return [n, spec.displaySamples[n][Math.min(idx, spec.displaySamples[n].length - 1)]];
      }
      return [n, probeVal];
    }),
  );
  const examples = [];
  const seenEx = new Set();
  const addExample = (vals) => {
    try {
      const rFr = normalizeResult(frFn.apply(frParent, makeFrArgs(vals)));
      const rEn = normalizeResult(enFn.apply(enParent, makeEnArgs(vals)));
      if (rFr !== null && rEn !== null && isCleanResult(rFr) && isCleanResult(rEn)) {
        const sig = JSON.stringify([rFr, rEn]);
        if (!seenEx.has(sig)) {
          seenEx.add(sig);
          examples.push({ args: makeFrArgs(vals), fr: rFr, en: rEn });
        }
      }
    } catch {
      // Ignore optional example failure.
    }
  };
  if (spec.examples) {
    examples.push(...spec.examples);
  } else {
    addExample(displayValsFor(baseVals, 0));
    addExample(displayValsFor(altVals, 1));
  }

  return {
    ok: true,
    fr: tplFr,
    en: tplEn,
    placeholders,
    examples,
    isTemplate: true,
    kind: spec.kind,
    slot: spec.slot,
    allowKeys: spec.allowKeys,
  };
}

/**
 * Expands a `BRANCH_EXPANSIONS` entry into concrete/templated branch records.
 * Every branch either has fixed constant args (no variables) OR synthesizes `{placeholder}` tokens.
 */
export function expandBranches(file, key, frFn, enFn, { frParent, enParent } = {}) {
  const fullKey = `${file}::${key}`;
  const specs = BRANCH_EXPANSIONS[fullKey];
  if (!specs) return null;

  const branches = [];
  for (const item of specs) {
    if (Array.isArray(item)) {
      const [branchLabel, args] = item;
      const frRaw = frFn.apply(frParent, args);
      const enRaw = enFn.apply(enParent, args);
      if (!isCleanResult(frRaw) || !isCleanResult(enRaw)) {
        return { ok: false, reason: `branch "${branchLabel}" produced non-clean output` };
      }
      const frVal = normalizeResult(frRaw);
      const enVal = normalizeResult(enRaw);
      if (frVal === null || enVal === null) {
        return { ok: false, reason: `branch "${branchLabel}" output unsupported` };
      }
      branches.push({
        branch: branchLabel,
        fr: frVal,
        en: enVal,
        placeholders: [],
        examples: [{ args, fr: frVal, en: enVal }],
      });
    } else {
      const res = synthesizeFromProbes(frFn, enFn, item, { frParent, enParent });
      if (!res.ok) {
        return { ok: false, reason: `branch "${item.branch}" synthesis failed: ${res.reason}` };
      }
      branches.push({
        branch: item.branch,
        fr: res.fr,
        en: res.en,
        placeholders: res.placeholders,
        examples: res.examples,
        kind: res.kind,
        slot: res.slot,
        allowKeys: res.allowKeys,
      });
    }
  }
  return { ok: true, branches };
}

/**
 * Resolves a function-valued text entry into either:
 *   - `{ ok: true, isConstant: true, fr, en }` (zero-arg constant thunk), OR
 *   - `{ ok: true, isTemplate: true, fr, en, placeholders, examples }` (verified `{placeholder}` template), OR
 *   - `{ ok: false, reason }` (refused — caller routes to `unreachable`).
 */
export function sampleFunction(file, key, frFn, enFn, { frParent, enParent } = {}) {
  const fullKey = `${file}::${key}`;
  const specs = parseParamSpecs(frFn);

  // 1. Zero-argument constant thunks (`() => "constant string"`).
  if (specs.length === 0) {
    try {
      const frRaw = frFn.apply(frParent, []);
      const enRaw = enFn.apply(enParent, []);
      if (isCleanResult(frRaw) && isCleanResult(enRaw)) {
        const frVal = normalizeResult(frRaw);
        const enVal = normalizeResult(enRaw);
        if (frVal !== null && enVal !== null) {
          return { ok: true, isConstant: true, isTemplate: false, fr: frVal, en: enVal, placeholders: [], examples: [] };
        }
      }
    } catch {
      // Fall through to error.
    }
    return { ok: false, reason: `zero-arg function could not be invoked cleanly (${frFn.toString().slice(0, 80)})` };
  }

  // 2. Explicit template spec (destructured params, arithmetic +1, lookup tables, formatted numbers/clocks/sizes).
  if (TEMPLATE_SPECS[fullKey]) {
    return synthesizeFromProbes(frFn, enFn, TEMPLATE_SPECS[fullKey], { frParent, enParent });
  }

  // 3. Automatic differing-span probe synthesis for simple-parameter functions.
  const allSimple = specs.every((s) => !s.isDestructured && /^[A-Za-z_][A-Za-z0-9_]*$/.test(s.name));
  if (!allSimple) {
    return { ok: false, reason: `destructured/complex signature requires explicit TEMPLATE_SPECS or BRANCH_EXPANSIONS (${frFn.toString().slice(0, 90)})` };
  }

  const argSets = buildSampleArgSets(file, key, frFn);
  const samplePerParam = specs.map((s, idx) => {
    const fromOverride = DOMAIN_SAMPLES[fullKey]
      ? [...new Set(DOMAIN_SAMPLES[fullKey].map((tuple) => tuple[idx]).filter((v) => v !== undefined))]
      : null;
    return fromOverride && fromOverride.length > 0 ? fromOverride : samplesForParam(s.name);
  });

  const params = {};
  const displaySamples = {};
  for (let i = 0; i < specs.length; i++) {
    const name = specs[i].name;
    params[name] = probePairForParam(name, samplePerParam[i]);
    displaySamples[name] = samplePerParam[i];
  }

  // Gather realistic human-readable examples from domain samples first.
  const realisticExamples = [];
  const seenEx = new Set();
  for (const args of argSets) {
    try {
      const frRaw = frFn.apply(frParent, args);
      const enRaw = enFn.apply(enParent, args);
      if (!isCleanResult(frRaw) || !isCleanResult(enRaw)) continue;
      const frVal = normalizeResult(frRaw);
      const enVal = normalizeResult(enRaw);
      if (frVal === null || enVal === null) continue;
      const sig = JSON.stringify([frVal, enVal]);
      if (seenEx.has(sig)) continue;
      seenEx.add(sig);
      realisticExamples.push({ args, fr: frVal, en: enVal });
    } catch {
      // Ignore sample error; probe synthesis below decides validity.
    }
  }

  const synth = synthesizeFromProbes(
    frFn,
    enFn,
    { params, displaySamples, examples: realisticExamples.length > 0 ? realisticExamples : undefined },
    { frParent, enParent },
  );
  if (synth.ok) return synth;

  // Retry with alternate probe types if a parameter name's heuristic type missed (e.g. string named `margin` or `t`).
  const altTypes = [
    Object.fromEntries(specs.map((s) => [s.name, ['Xalpha', 'Ybeta']])),
    Object.fromEntries(specs.map((s) => [s.name, [13, 29]])),
  ];
  for (const altParams of altTypes) {
    const retry = synthesizeFromProbes(
      frFn,
      enFn,
      { params: altParams, displaySamples, examples: realisticExamples.length > 0 ? realisticExamples : undefined },
      { frParent, enParent },
    );
    if (retry.ok) return retry;
  }

  return {
    ok: false,
    reason: `could not synthesize placeholder template (${synth.reason}) — ${frFn.toString().slice(0, 90)}`,
  };
}
