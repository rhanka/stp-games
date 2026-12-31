// Representative sample argument providers for function-valued text entries.
// Keeps extract.mjs clean and guarantees realistic invocation examples (fr + en) for code-built strings.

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

/** Exact per-file/key sample argument lists for domain-typed or destructured functions. */
export const DOMAIN_SAMPLES = {
  // a-sa-place
  'src/games/a-sa-place/texts.ts::alone': [['cle'], ['ballon']],
  'src/games/a-sa-place/texts.ts::chosen': [['cle'], ['ballon']],
  'src/games/a-sa-place/texts.ts::stays': [['cle'], ['chat']],
  'src/games/a-sa-place/texts.ts::yours': [['cle', 'table:sur'], ['chat', 'lit:sous']],
  'src/games/a-sa-place/texts.ts::underlined': [[['pluie', 'siège']]],
  'src/games/a-sa-place/texts.ts::ends': [['cle'], ['livre']],
  'src/games/a-sa-place/texts.ts::think': [['table:sur'], ['boite:dans']],
  'src/games/a-sa-place/texts.ts::atThing': [['cle'], ['ballon']],
  'src/games/a-sa-place/texts.ts::atSpot': [['table:sur', null], ['table:sur', 'cle']],

  // alunissage
  'src/games/alunissage/texts.ts::kept': [[{ facile: 1200, moyen: 2450 }]],
  'src/games/alunissage/texts.ts::sectorCleared': [[2, 5, 450, true], [2, 5, 320, false]],

  // bond-par-bond
  'src/games/bond-par-bond/texts.ts::chosen': [[1], [3], [-2]],
  'src/games/bond-par-bond/texts.ts::atCard': [[2, 1, 4], [-1, 3, 4]],
  'src/games/bond-par-bond/texts.ts::atStone': [[0, null], [4, 'frog'], [6, 'berry'], [9, 'flag']],
  'src/games/bond-par-bond/texts.ts::atBlank': [[-1, null, false], [1, 'berry', true]],

  // bulles
  'src/games/bulles/texts.ts::freed': [[0, 3], [1, 2]],

  // chacun-sa-part (WHOLE = 259_200 in rules.ts)
  'src/games/chacun-sa-part/texts.ts::order': [
    [{ food: 'tarte', goods: [259_200, 259_200, 129_600], guests: ['lapin', 'renard', 'ours', 'chat', 'souris'] }],
    [{ food: 'pain', goods: [259_200], guests: ['lapin', 'renard'] }],
  ],
  'src/games/chacun-sa-part/texts.ts::whole': [['tarte'], ['pain'], ['chocolat']],
  'src/games/chacun-sa-part/texts.ts::seen': [
    [{ food: 'tarte', goods: [259_200], guests: ['lapin', 'renard'] }, [{ good: 0, path: [2, 3] }, { good: 0, path: [2, 3] }]],
    [{ food: 'pain', goods: [259_200, 129_600], guests: ['lapin', 'renard', 'ours'] }, [{ good: 0, path: [] }, { good: 1, path: [] }]],
  ],
  'src/games/chacun-sa-part/texts.ts::gaveTo': [['lapin'], ['souris']],
  'src/games/chacun-sa-part/texts.ts::took': [['lapin'], ['ours']],
  'src/games/chacun-sa-part/texts.ts::full': [['lapin'], ['renard']],
  'src/games/chacun-sa-part/texts.ts::unequal': [['ours', 'lapin']],
  'src/games/chacun-sa-part/texts.ts::told': [
    [{ food: 'tarte', goods: [259_200, 129_600], guests: ['lapin', 'renard'] }],
    [{ food: 'pain', goods: [259_200, 259_200, 259_200], guests: ['lapin', 'renard', 'ours', 'chat'] }],
  ],
  'src/games/chacun-sa-part/texts.ts::ask': [['pain'], ['tarte'], ['chocolat']],
  'src/games/chacun-sa-part/texts.ts::short': [[{ top: 1, bottom: 4 }, 'tarte']],
  'src/games/chacun-sa-part/texts.ts::long': [[{ top: 3, bottom: 4 }, 'pain']],
  'src/games/chacun-sa-part/texts.ts::swapped': [[{ top: 4, bottom: 3 }, 'tarte'], [{ top: 1, bottom: 3 }, 'tarte']],
  'src/games/chacun-sa-part/texts.ts::count': [['tarte'], ['pain']],
  'src/games/chacun-sa-part/texts.ts::counted': [[{ top: 3, bottom: 4 }, 'tarte']],
  'src/games/chacun-sa-part/texts.ts::named': [[{ top: 3, bottom: 4 }, { food: 'tarte', goods: [259_200, 259_200, 259_200], guests: ['lapin', 'renard', 'ours', 'chat'] }]],
  'src/games/chacun-sa-part/texts.ts::other': [[{ top: 1, bottom: 2 }]],
  'src/games/chacun-sa-part/texts.ts::twice': [[{ top: 1, bottom: 2 }, { top: 2, bottom: 4 }]],
  'src/games/chacun-sa-part/texts.ts::atGuest': [['lapin', '1/2'], ['souris', '']],
  'src/games/chacun-sa-part/texts.ts::atRow': [['tarte', 1, '1/2'], ['pain', 2, '']],
  'src/games/chacun-sa-part/texts.ts::atSlot': [[true, 3], [false, 0]],
  'src/games/chacun-sa-part/texts.ts::won': [[4, 4], [2, 4], [0, 4]],

  // cube
  'src/games/cube/texts.ts::turns': [[1], [5], [3, 6]],
  'src/games/cube/texts.ts::key.piece': [[['vert']], [['vert', 'ambre']], [['vert', 'ambre', 'ciel']]],
  'src/games/cube/texts.ts::where': [['cross', 2], ['corners', 4]],
  'src/games/cube/texts.ts::look': [[['vert', 'ambre']], [['prune', 'corail', 'ivoire']]],
  'src/games/cube/texts.ts::first.find': [[['vert']], [['vert', 'ambre']], [['vert', 'ambre', 'ciel']]],
  'src/games/cube/texts.ts::first.is': [[['vert']], [['vert', 'ambre']]],
  'src/games/cube/texts.ts::finished': [['La première croix', 'Les premiers coins'], ['Les coins bien tournés', null]],
  'src/games/cube/texts.ts::puzzle': [[1], [3]],
  'src/games/cube/texts.ts::won': [['1 min 12', 24, true], ['1 min 12', 24, false]],

  // dames
  'src/games/dames/texts.ts::playOne': [[1], [-1]],
  'src/games/dames/texts.ts::playYours': [[1], [-1]],
  'src/games/dames/texts.ts::square': [['b4', null, 1, false], ['c5', 'man', 1, true], ['d6', 'king', -1, false]],

  // dix-par-boite
  'src/games/dix-par-boite/texts.ts::orderSaid': [[24, 1], [24, 3], [24, 4], [24, 5]],
  'src/games/dix-par-boite/texts.ts::next': [[[14, 27]]],
  'src/games/dix-par-boite/texts.ts::order': [[24, 1], [24, 3], [24, 4]],
  'src/games/dix-par-boite/texts.ts::exact': [[{ boxes: 2, loose: 4 }, 24], [{ boxes: 0, loose: 7 }, 7]],
  'src/games/dix-par-boite/texts.ts::otherWay': [[{ boxes: 0, loose: 14 }, 14], [{ boxes: 2, loose: 4 }, 24]],
  'src/games/dix-par-boite/texts.ts::reversed': [[42, 24], [7, 17]],
  'src/games/dix-par-boite/texts.ts::counted': [[24, false], [24, true]],
  'src/games/dix-par-boite/texts.ts::won': [[3, 4, { boxes: 1, loose: 5 }], [0, 4, { boxes: 0, loose: 0 }]],

  // doublons
  'src/games/doublons/texts.ts::merged': [[3, 0], [5, 2]],
  'src/games/doublons/texts.ts::hint': [['left'], ['up']],

  // echecs/stories/school.ts
  'src/games/echecs/stories/school.ts::replied': [[{ kind: 'piece', id: 'rd8' }, 1], [{ kind: 'piece', id: 'ke8' }, 2]],
  'src/games/echecs/stories/school.ts::facts.taken': [[[{ kind: 'piece', id: 'Qd4' }, { kind: 'piece', id: 'rd8' }], 1], [[{ kind: 'piece', id: 'Qd4' }, { kind: 'piece', id: 'rd8' }], 0]],
  'src/games/echecs/stories/school.ts::facts.escape': [[[{ kind: 'move', id: 'e8d8' }, { kind: 'piece', id: 'ke8' }], 1], [[{ kind: 'move', id: 'e8d8' }, { kind: 'piece', id: 'ke8' }], 0]],
  'src/games/echecs/stories/school.ts::facts.forks': [[[{ kind: 'piece', id: 'Nc7' }, { kind: 'piece', id: 'ke8' }, { kind: 'piece', id: 'ra8' }]]],
  'src/games/echecs/stories/school.ts::facts.one-target': [[[{ kind: 'piece', id: 'Nc7' }, { kind: 'piece', id: 'ra8' }]], [[{ kind: 'piece', id: 'Nc7' }]]],
  'src/games/echecs/stories/school.ts::facts.left': [[[{ kind: 'piece', id: 'qd5' }]], [[{ kind: 'piece', id: 'nd5' }]]],
  'src/games/echecs/stories/school.ts::facts.where': [[[{ kind: 'piece', id: 'Qd1' }]]],
  'src/games/echecs/stories/school.ts::facts.move': [[[{ kind: 'move', id: 'd1h5' }, { kind: 'piece', id: 'Qd1' }]]],
  'src/games/echecs/stories/school.ts::lit': [[['e4', 'f5']]],
  'src/games/echecs/stories/school.ts::arrow': [[{ kind: 'move', id: 'e2e4' }]],
  'src/games/echecs/stories/school.ts::square': [['e4', { kind: 'piece', id: 'Pe4' }, true], ['d5', null, false]],

  // ecris-et-hop
  'src/games/ecris-et-hop/texts.ts::helps': [[{ article: 'Un', word: 'bateau' }, 'fr'], [{ article: 'A', word: 'boat' }, 'en']],
  'src/games/ecris-et-hop/texts.ts::thinks': [['Comment passer ?', { article: 'Un', word: 'bateau' }, 'fr']],
  'src/games/ecris-et-hop/texts.ts::appears': [[{ article: 'Un', word: 'chat' }, 'fr']],
  'src/games/ecris-et-hop/texts.ts::won': [[['bateau', 'pont', 'lampe'], 3, 4], [['bateau', 'pont'], 0, 2]],

  // en-orbite / enclos-a-calcul / la-cloture-du-pre / le-message-code / les-veilleuses / rayon-de-lune / trois-qui-vont-ensemble
  'src/games/en-orbite/texts.ts::kept': [[{ 1: { facile: 24, moyen: 18 } }]],
  'src/games/enclos-a-calcul/texts.ts::kept': [[{ facile: { stars: 3, ms: 95000 }, moyen: { stars: 2, ms: 140000 } }]],
  'src/games/enclos-a-calcul/texts.ts::cursorTool': [['write'], ['erase']],
  'src/games/la-cloture-du-pre/texts.ts::kept': [[{ facile: { stars: 3, ms: 95000 }, moyen: { stars: 2, ms: 140000 } }]],
  'src/games/le-message-code/texts.ts::kept': [[{ facile: 140, moyen: 290 }]],
  'src/games/les-veilleuses/texts.ts::kept': [[{ facile: 85000, moyen: 142000 }]],
  'src/games/les-veilleuses/texts.ts::won': [[92000, 1, 'whale', true], [92000, 0, 'comet', false]],
  'src/games/les-veilleuses/texts.ts::reason': [
    [{ kind: 'remove-lamp' }],
    [{ kind: 'lit-cell', row: 2, col: 3 }],
    [{ kind: 'place-lamp', row: 2, col: 3 }],
    [{ kind: 'numbered', row: 2, col: 3, value: 2 }],
    [{ kind: 'dark-cell', row: 2, col: 3 }],
  ],
  'src/games/rayon-de-lune/texts.ts::kept': [[{ facile: 110, moyen: 220 }]],
  'src/games/trois-qui-vont-ensemble/texts.ts::kept': [[{ facile: 90, moyen: 170 }]],
  'src/games/trois-qui-vont-ensemble/texts.ts::mismatch': [[{ feature: 0, majority: 0, odd: 1 }], [{ feature: 1, majority: 2, odd: 0 }]],
  'src/games/trois-qui-vont-ensemble/texts.ts::featureName': [[0], [1], [2], [3]],
  'src/games/trois-qui-vont-ensemble/texts.ts::pairWords': [[0, 0], [1, 2]],

  // la-suite-en-chemin
  'src/games/la-suite-en-chemin/texts.ts::reason': [
    [{ kind: 'between', prev: 3, next: 5 }],
    [{ kind: 'single', value: 4 }],
    [{ kind: 'neighbour', value: 4 }],
    [{ kind: 'erase', value: 7 }],
  ],

  // le-code-des-coquillages
  'src/games/le-code-des-coquillages/texts.ts::row': [[[0, 1, -1, 2], 2, 4]],
  'src/games/le-code-des-coquillages/texts.ts::tried': [[2, [0, 1, 2, 3], 1, 2], [3, [0, 1, 2, 3], 0, 0]],
  'src/games/le-code-des-coquillages/texts.ts::why.left': [['Essai 2', -1], ['Essai 2', 1]],

  // les-bassins
  'src/games/les-bassins/texts.ts::cell': [[1, 2, 3, 1, 2, 'haut'], [0, 2, 3, 1, 2, 'bas'], [-1, 2, 3, 1, 2, 'milieu']],

  // les-toits-en-vue
  'src/games/les-toits-en-vue/texts.ts::cell': [[3, 1, [1, 2], 2, [2, 1], []], [0, 1, [0, 2], 2, [2, 0], [4]]],

  // un-chat-par-jardin
  'src/games/un-chat-par-jardin/texts.ts::cell': [[1, false, 2, 3, 0, true], [-1, true, 2, 3, 1, false], [0, false, 1, 1, 0, false]],

  // sommes-croisees
  'src/games/sommes-croisees/texts.ts::clueCombos': [[7, ['1+6', '2+5', '3+4'], 3], [7, [], 0]],

  // petit-saut
  'src/games/petit-saut/texts.ts::byRow': [[25, 'jardin', 1], [40, null, 2]],
  'src/games/petit-saut/texts.ts::minuteOver': [[{ record: true, opened: ['Village'], next: 'Continue' }], [{ record: false, opened: [], next: '' }]],
  'src/games/petit-saut/texts.ts::outcome': [
    [{ splash: true, moved: true, lanterns: 4, record: 32, opened: ['Village'], next: 'Prochain défi' }],
    [{ splash: false, moved: false, lanterns: 0, record: 0, opened: [], next: '' }],
  ],

  // six-nombres
  'src/games/six-nombres/texts.ts::made': [[{ a: 6, b: 4, op: 'add', result: 10 }]],
  'src/games/six-nombres/texts.ts::hintStep': [[{ a: 6, b: 4, op: 'mul', result: 24 }]],

  // sudoku
  'src/games/sudoku/texts.ts::status.toolReady': [[{ name: '3', the: 'le 3', many: '3' }]],
  'src/games/sudoku/texts.ts::status.noteAdded': [[{ name: '3', the: 'le 3', many: '3' }]],
  'src/games/sudoku/texts.ts::status.noteRemoved': [[{ name: '3', the: 'le 3', many: '3' }]],
  'src/games/sudoku/texts.ts::status.placed': [[{ name: '3', the: 'le 3', many: '3' }]],
  'src/games/sudoku/texts.ts::status.already': [[{ name: '3', the: 'le 3', many: '3' }]],
  'src/games/sudoku/texts.ts::status.conflict': [[{ name: '3', the: 'le 3', many: '3' }, 'en ligne 2']],
  'src/games/sudoku/texts.ts::explain.nakedSingle': [[{ name: '3', the: 'le 3', many: '3' }, 'digits', true], [{ name: 'cercle', the: 'le cercle', many: 'cercles' }, 'shapes', false]],
  'src/games/sudoku/texts.ts::explain.hiddenSingle': [[{ name: '3', the: 'le 3', many: '3' }, 'row', '2', true]],
  'src/games/sudoku/texts.ts::explain.lockedCandidates': [[{ name: '3', the: 'le 3', many: '3' }, 'box', 'haut gauche', 'row', '1']],
  'src/games/sudoku/texts.ts::explain.nakedPair': [[{ name: '3', the: 'le 3', many: '3' }, { name: '5', the: 'le 5', many: '5' }, 'row', '2']],
  'src/games/sudoku/texts.ts::explain.mistake': [[{ name: '3', the: 'le 3', many: '3' }]],

  // tableau-cache
  'src/games/tableau-cache/texts.ts::gap': [[[2, 3]], [[1, 2, 1]]],
  'src/games/tableau-cache/texts.ts::cell': [[1, 2, [2, 1], 3, [3]], [0, 2, [2, 1], 3, [3]], [-1, 2, [2, 1], 3, [3]]],
  'src/games/tableau-cache/texts.ts::why.fits': [[[2, 1, 1]]],
  'src/games/tableau-cache/texts.ts::why.pushed': [[[2, 1]]],
  'src/games/tableau-cache/texts.ts::why.reach': [[[2]], [[2, 1]]],
  'src/games/tableau-cache/texts.ts::why.common': [[[2, 1]]],

  // verger
  'src/games/verger/texts.ts::gatherGoal': [[0, 4, 16]],

  // shared / shell
  'src/shadows/texts.ts::empty': [['all'], ['left'], ['top']],
  'src/shadows/texts.ts::beyond': [['left'], ['bottom']],
  'src/tiles/texts.ts::shown': [[0, 2, 3], [1, 2, 3]],
  'src/shell/account/texts.ts::withdrawnBody': [['2026-06-15'], [null]],
  'src/shell/account/texts.ts::erasedBody': [['2026-06-15'], [null]],
  'src/shell/limits/texts.ts::page.date': [[Date.UTC(2026, 4, 15, 12)]],
  'src/shell/loading/texts.ts::size': [[42000], [2_400_000]],
  'src/shell/loading/texts.ts::part': [[42000, 120000]],
  'src/shell/loading/texts.ts::toDownload': [[185000]],
  'src/shell/loading/texts.ts::small': [[1, 85000], [12, 420000]],
  'src/shell/learning/texts.ts::adult.problem': [[4, 6, 3, true], [5, 7, 2, false]],
  'src/shell/learning/texts.ts::adult.wait': [[30], [120]],
  'src/shell/learning/texts.ts::adult.notYet': [[1], [15], [90]],
  'src/shell/catalogue/texts.ts::ages': [['6', '9'], ['10', undefined]],
  'src/narrative/gestures/throw.ts::aim': [[2, -1], [-1, 2], [0, 0]],
};

/** Multi-branch switch/lookup functions expanded into one entry per branch so every distinct message is translated. */
export const BRANCH_EXPANSIONS = {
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
  'src/games/sudoku/texts.ts::symbol': [
    ['shape1', ['shapes', 1]],
    ['shape2', ['shapes', 2]],
    ['shape3', ['shapes', 3]],
    ['shape4', ['shapes', 4]],
    ['shape5', ['shapes', 5]],
    ['shape6', ['shapes', 6]],
    ['shape7', ['shapes', 7]],
    ['shape8', ['shapes', 8]],
    ['shape9', ['shapes', 9]],
  ],
  'src/games/sudoku/texts.ts::unit': [
    ['row', ['row', 2, null]],
    ['col', ['col', 3, null]],
    ['boxCenter', ['box', 4, { vertical: 'middle', horizontal: 'centre' }]],
    ['boxTopLeft', ['box', 0, { vertical: 'top', horizontal: 'left' }]],
    ['boxBottomRight', ['box', 8, { vertical: 'bottom', horizontal: 'right' }]],
  ],
  'src/games/la-suite-en-chemin/texts.ts::reason': [
    ['between', [{ kind: 'between', prev: 3, next: 5 }]],
    ['single', [{ kind: 'single', value: 4 }]],
    ['neighbour', [{ kind: 'neighbour', value: 4 }]],
    ['erase', [{ kind: 'erase', value: 7 }]],
  ],
  'src/games/les-veilleuses/texts.ts::reason': [
    ['removeLamp', [{ kind: 'remove-lamp' }]],
    ['litCell', [{ kind: 'lit-cell', row: 2, col: 3 }]],
    ['placeLamp', [{ kind: 'place-lamp', row: 2, col: 3 }]],
    ['numbered', [{ kind: 'numbered', row: 2, col: 3, value: 2 }]],
    ['darkCell', [{ kind: 'dark-cell', row: 2, col: 3 }]],
  ],
  'src/shell/account/texts.ts::withdrawnBody': [
    ['withDate', ['2026-06-15']],
    ['noDate', [null]],
  ],
  'src/shell/account/texts.ts::erasedBody': [
    ['withDate', ['2026-06-15']],
    ['noDate', [null]],
  ],
  'src/opinions/texts.ts::backupsLater': [
    ['withDate', ['2026-06-15']],
    ['noDate', [null]],
  ],
  'src/opinions/texts.ts::withdrawnBody': [
    ['withDate', ['2026-06-15']],
    ['noDate', [null]],
  ],
  'src/opinions/texts.ts::erasedBody': [
    ['withDate', ['2026-06-15']],
    ['noDate', [null]],
  ],
};

/** Heuristic sample values for a single parameter name when no domain override exists. */
function samplesForParam(name) {
  const n = name.toLowerCase();
  if (/^(is|has|add|over|on|top|direct|alone|lit|opens|helped|perfect|again|playable|feminine|plural|left|splash|moved|record)$/.test(n)) {
    return [true, false];
  }
  if (/^(backupsuntil|until)$/.test(n)) return ['2026-06-15', null];
  if (/^(date)$/.test(n)) return ['2026-06-15'];
  if (/^(currentyear|year)$/.test(n)) return [2026];
  if (/^(bytes|total|stored)$/.test(n) && n === 'bytes') return [42000, 1_500_000];
  if (/^(ms)$/.test(n)) return [45_000, 125_000];
  if (/^(seconds|sec)$/.test(n)) return [12, 95];
  if (/^(minutes|min)$/.test(n)) return [1, 15];
  if (/^(time)$/.test(n)) return ['1:24'];
  if (/^(average)$/.test(n)) return ['4,5'];
  if (/^(game)$/.test(n)) return ['Paires'];
  if (/^(name|label|title|brush|tool|suit|card|move|what|verdict|reason|word|query|from|to|names|has|goal|moves|told|next|lesson|piece|thing|stone|fruit|color)$/.test(n)) {
    return ['Paires'];
  }
  if (/^(letter)$/.test(n)) return ['A'];
  if (/^(player)$/.test(n)) return [1, 2];
  if (/^(turn)$/.test(n)) return [1, -1];
  if (/^(side)$/.test(n)) return ['left', 'right'];
  if (/^(dir)$/.test(n)) return [0, 1];
  if (/^(level|age|rung)$/.test(n)) return [3];
  if (/^(stars)$/.test(n)) return [1, 3];
  if (/^(percent)$/.test(n)) return [75];
  if (/^(score|points|pts|best)$/.test(n)) return [120];
  if (/^(rank)$/.test(n)) return [1, 2];
  if (/^(most|pages|of|total|need|hi|orders|obstacles)$/.test(n)) return [5];
  if (/^(lo)$/.test(n)) return [1];
  if (/^(count|n|left|have|hits|wrongs|errors|found|placed|collected|hops|parts|chain|length|run|floors|size|pearls|pebbles|hints|cost|attempts|cards|pairs|steps|turns|row|column|col|index|digit|val|value|number|v|a|b|d|r|m|gap|first|second|third|you|opp|s0|s1|given|asked|extra|right|down)$/.test(n)) {
    return [1, 3];
  }
  return [1, 3];
}

/** Builds 2–3 representative argument tuples for a function when no exact override exists. */
export function buildSampleArgSets(file, key, fn) {
  const fullKey = `${file}::${key}`;
  if (DOMAIN_SAMPLES[fullKey]) return DOMAIN_SAMPLES[fullKey];

  const specs = parseParamSpecs(fn);
  if (specs.length === 0) return [[]];

  const perParam = specs.map((spec) => samplesForParam(spec.name));
  const maxLen = Math.max(...perParam.map((list) => list.length));
  const sets = [];
  for (let i = 0; i < Math.min(maxLen, 3); i++) {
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

/**
 * Invokes `frFn` and `enFn` on representative sample argument tuples and attempts to derive a
 * `{placeholder}` template + structured `placeholders` + `examples`.
 */
export function sampleFunction(file, key, frFn, enFn, { frParent, enParent } = {}) {
  const specs = parseParamSpecs(frFn);
  const enSpecs = parseParamSpecs(enFn);
  const paramNames = specs.map((s, i) => (s.isDestructured ? s.names : [s.name || enSpecs[i]?.name || `arg${i}`])).flat();
  const argSets = buildSampleArgSets(file, key, frFn);

  const examples = [];
  const seen = new Set();

  const tryArgs = (args) => {
    try {
      const frRaw = frFn.apply(frParent, args);
      const enRaw = enFn.apply(enParent, args);
      if (!isCleanResult(frRaw) || !isCleanResult(enRaw)) return;
      const frVal = normalizeResult(frRaw);
      const enVal = normalizeResult(enRaw);
      if (frVal === null || enVal === null) return;
      const sig = JSON.stringify([frVal, enVal]);
      if (seen.has(sig)) return;
      seen.add(sig);
      examples.push({ args, fr: frVal, en: enVal });
    } catch {
      // Try next sample set.
    }
  };

  for (const args of argSets) tryArgs(args);

  // Fallback probes if heuristic types missed (e.g. a string param named `time` vs numeric `time`).
  if (examples.length === 0) {
    const arity = Math.max(specs.length, frFn.length);
    const fallbacks = [
      Array(arity).fill(2),
      Array(arity).fill(1),
      Array(arity).fill('test'),
      Array(arity).fill(true),
      [1, 'test', 2, false].slice(0, arity),
      ['test', 2, 1, true].slice(0, arity),
      [0, 1, 2, 3].slice(0, arity),
    ];
    for (const args of fallbacks) {
      tryArgs(args);
      if (examples.length >= 2) break;
    }
  }

  if (examples.length === 0) {
    return { ok: false, reason: `could not invoke cleanly (${frFn.toString().slice(0, 100)})` };
  }

  // Try building a clean `{placeholder}` template when all params are simple identifiers.
  let templateFr = null;
  let templateEn = null;
  const usedPlaceholders = [];
  const allSimple = specs.length > 0 && specs.every((s) => !s.isDestructured && /^[A-Za-z_][A-Za-z0-9_]*$/.test(s.name));

  if (allSimple && typeof examples[0].fr === 'string' && typeof examples[0].en === 'string') {
    const sentinels = specs.map((s) => `{${s.name}}`);
    try {
      const sFr = frFn.apply(frParent, sentinels);
      const sEn = enFn.apply(enParent, sentinels);
      if (typeof sFr === 'string' && typeof sEn === 'string' && isCleanResult(sFr) && isCleanResult(sEn)) {
        const frHas = specs.filter((s) => sFr.includes(`{${s.name}}`)).map((s) => s.name);
        const enHas = specs.filter((s) => sEn.includes(`{${s.name}}`)).map((s) => s.name);
        if (frHas.length > 0 && JSON.stringify(frHas) === JSON.stringify(enHas)) {
          templateFr = sFr;
          templateEn = sEn;
          for (const name of frHas) {
            const idx = specs.findIndex((s) => s.name === name);
            const samples = [...new Set(examples.map((ex) => ex.args[idx]).filter((v) => v !== undefined))];
            usedPlaceholders.push({ name, samples });
          }
        }
      }
    } catch {
      // Sentinel invocation failed (e.g. numeric arithmetic); fall back to representative example.
    }
  }

  // If sentinel failed (e.g. `Math.round(n)` or `formatNumber(count)`), keep representative example
  // and still attach parameter sample metadata for translator context.
  const primary = examples[examples.length - 1];
  const placeholders = usedPlaceholders.length > 0
    ? usedPlaceholders
    : specs.map((s, idx) => ({
        name: s.name,
        samples: [...new Set(examples.map((ex) => ex.args[idx]).filter((v) => v !== undefined && (typeof v !== 'object' || v === null)))],
      })).filter((p) => p.samples.length > 0 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(p.name) && typeof primary.fr === 'string' && primary.fr.includes(`{${p.name}}`));

  return {
    ok: true,
    fr: templateFr ?? primary.fr,
    en: templateEn ?? primary.en,
    placeholders,
    examples,
    paramNames,
    isTemplate: templateFr !== null,
  };
}
