// Node 24. A seed places a fleet, then reverse distances from every reachable
// exit pick its most tangled starting position. Only the final boards ship.
import { createRandom } from '../../core/random.ts';
import { readBoard, writeBoard, solve, turnBoard } from '../../tiles/rules.ts';
import { harbour } from './rules.ts';

function sketch(seed, rocks) {
  const random = createRandom(seed);
  const pick = n => Math.floor(random() * n);
  const water = Array(36).fill('.');
  const row = 2 + pick(2);
  const x = row * 6 + pick(2);
  water[x] = water[x + 1] = 'a';
  if (rocks) {
    const at = pick(36);
    if (Math.floor(at / 6) !== row) water[at] = '#';
    else return;
  }
  let count = 1;
  const goal = 9 + pick(4);
  for (let k = 0; k < 65 && count < goal; k++) {
    const step = pick(2) ? 1 : 6;
    const start = pick(36);
    const length = pick(3) ? 2 : 3;
    if (step === 1 && (start % 6 + length > 6 || Math.floor(start / 6) === row)) continue;
    const cells = Array.from({ length }, (_, j) => start + step * j);
    if (cells.some(i => water[i] !== '.')) continue;
    const letter = String.fromCharCode(97 + count++);
    for (const cell of cells) water[cell] = letter;
  }
  if (count < 8 || !water.slice(x + 2, (row + 1) * 6).some(c => c !== '.')) return;
  const board = { width: 6, height: 6, tiles: water.join('') };
  const h = harbour(board);
  const states = [h.start], edges = [[]], queue = [], depth = [0];
  const ids = new Map([[h.key(h.start), 0]]);
  for (let i = 0; i < states.length; i++) {
    if (states.length > 1800) return;
    for (const next of h.next(states[i])) {
      const key = h.key(next);
      if (!ids.has(key)) {
        if (h.isDone(next)) queue.push(states.length);
        ids.set(key, states.length);
        states.push(next);
        edges.push([]);
        depth.push(0);
      }
      edges[ids.get(key)].push(i);
    }
  }
  if (!queue.length) return;
  for (const i of queue) for (const j of edges[i]) if (!depth[j]) {
    depth[j] = depth[i] + 1;
    queue.push(j);
  }
  const end = queue.at(-1);
  const text = water.map(c => c === '#' ? '#' : '.');
  h.boats.forEach(({ cells, length, letter }, i) => {
    const start = +states[end][i];
    for (const j of cells.slice(start, start + length)) text[j] = letter;
  });
  return [writeBoard({ ...board, tiles: text.join('') }), depth[end]];
}

if (process.argv[2] === 'find') {
  const from = +process.argv[3];
  for (let i = from; i < from + +process.argv[4]; i++) {
    const result = sketch(i, !!+process.argv[5]);
    if (result && result[1] >= +process.argv[6]) console.log(i, ...result);
  }
}

// Hand-set teaching patterns. The gate is implicit in the row of a.
const taught = [
  '...../...b./aa.b./...../.....',
  '..b../aab../...../...../.....',
  '...../...../.aa.b/....b/.....',
  '...../..b../aab.c/....c/.....',
  '...b./aa.b./..cc./...../.....',
  '...../..bc./aabc./...../.....',
  '..b../aab../..cc./...../.....',
  '..bc./aabc./..dd./...../.....',
  '..b.c/aab.c/..dd./...../.....',
  '..bcd/aabcd/...../...../.....',
  '..bcd/aabcd/..ee./...../.....',
  '..bc.d/aabc.d/..ee../....../....../......',
  '..bcd./aabcd./..eee./....../....../......',
  '..bcd./aabcd./..eeef/.....f/....../......',
  '...ff./..b.../aab.../..bd../cccd../..ee..',
];
const barges = [40,355,632,840,897,985,1081,211,726,1044,1203,1447,1454,1755,324];
const chains = [57,702,1027,1107,1301,1633,1253,510,1156,62,1890,456,743,284,796];
const rocks = [1421,2506,3226,1927,2357,2736,4230,1312,2510,239,4477,3222,3882,957,3521];
const daily = [1,15,27,40,57,62,108,117,157,167,182,211,222,255,259,277,282,284,293,296,324,325,336,355,362,370,390,394,400,420,424,427,430,456,489,510,535,632,654,675,702,706,726,729,743,789,796,819,840,860,884,897,900,932,963,985,988,990,1013,1027,1041,1044,1050,1081,1094,1107,1117,1156,1157,1194,1203,1225,1253,1301,1319,1344,1350,1365,1371,1423,1424,1447,1454,1461,1478,1498,1543,1558,1570,1580,1581,1629,1633,1672,1691,1693,1697,1712,1728,1730,1755,1779,1798,1824,1841,1878,1885,1888,1890,1892].filter(i => !barges.includes(i) && !chains.includes(i)).slice(0, 60);

const seen = new Set();
function grade(text, teaching) {
  const board = readBoard(text);
  // Ignore even the identity of the boats, under all eight symmetries.
  for (const q of [0,1,2,3]) for (const mirror of [false,true]) {
    if (seen.has(turnBoard(board,q,mirror).tiles.replace(/[a-z]/g,'x'))) throw Error(text);
  }
  seen.add(board.tiles.replace(/[a-z]/g,'x'));
  const h = harbour(board);
  const answer = solve(h, h.start, 7000);
  if (!answer) throw Error(text);
  if (teaching) for (const {letter} of h.boats) {
    if (solve({...h, next: s => h.next(s).filter(t => !t.endsWith(letter))})) throw Error('Spare boat '+text);
  }
  return { text, par: answer.length };
}

if (process.argv[2] === 'write' || process.argv[2] === 'daily') {
  const fleet = (seeds, fixed = false) => seeds.map(i => grade(sketch(i, fixed)[0], false));
  const path = [...taught.map(t => grade(t,true)), ...fleet(barges), ...fleet(chains), ...fleet(rocks,true)];
  path.sort((a,b) => a.par-b.par);
  const days = fleet(daily);
  console.log('// Generated with Node 24 from this directory by node make.mjs write > path.ts and node make.mjs daily > parts/jour.ts');
  for (const [name, list] of [['LEVELS',path],['DAYS',days]]) {
    if ((name === 'DAYS') !== (process.argv[2] === 'daily')) continue;
    if (list.length !== 60) throw Error(name);
    console.log('export const '+name+': readonly string[] = [');
    for (const {text,par} of list) console.log("  '"+text+'|'+par+"',");
    console.log('];');
    if (name === 'DAYS') console.log('export default DAYS;');
  }
}
