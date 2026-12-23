// Makes the levels of a game of tiles, from its src/games/<id>/make.ts:
//   npm run levels -- caisses-au-quai [seconds] [workers]
//   npm run levels -- caisses-au-quai write
// It writes a pool in .h2a/levels/<id>.json; `write` then chooses the path and the days in it, for src/games/<id>/levels.ts. src/tiles/make.ts says how the levels are kept.
import { fork } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { runnerImport } from 'vite';

const root = new URL('..', import.meta.url).pathname;
const [id, seconds = '60', workers = '4', worker] = process.argv.slice(2);
const load = async (file) => (await runnerImport(`${root}${file}`, { root, configFile: false, logLevel: 'error' })).module;
const out = (name) => `${root}.h2a/levels/${name}.json`;

if (seconds === 'write') {
  const [{ choose, isGood }, { measure }, { solve }, { readBoard, turnBoard, writeBoard }, maker] = [await load('src/tiles/make.ts'), await load('src/tiles/measure.ts'), await load('src/tiles/rules.ts'), await load('src/tiles/rules.ts'), await load(`src/games/${id}/make.ts`)];
  // Held flat, a board has more width than height to lose: none is wider than high, nor much higher than wide. docs/WIDE_SCREENS.md
  const upright = (made) => {
    const board = readBoard(made.board);
    return board.width > board.height && !maker.fixed ? { ...made, board: writeBoard(turnBoard(board, 1)) } : made;
  };
  const isShaped = ({ board: text, measure: seen }) => {
    const board = readBoard(text);
    if ((board.width + 0.6) / (board.height + 0.6) <= 0.845) return false;
    // A short one may be won by chance once it is turned: a player by chance takes the tiles in their order.
    const rules = maker.makers[0].rulesOf(board);
    return seen.length > 9 || isGood(rules, measure(rules, 40_000));
  };
  const pool = JSON.parse(readFileSync(out(id), 'utf8')).sort((a, b) => a.hard - b.hard).filter((_, i, all) => i % Math.ceil(all.length / 2500) === 0 || i > all.length - 200).map(upright).filter(isShaped).filter((made) => maker.isLiked?.(made) ?? true);
  const { taught, makers, parts = [{ count: 60 - maker.taught.length, from: 0, to: 1 }], daily = [0.2, 0.7] } = maker;
  const best = (board) => solve(makers[0].rulesOf(readBoard(board))).length;
  // A part of the path has the boards that its chapter is about.
  const levels = [];
  for (const { count, from, to, has = () => true } of parts) levels.push(...choose(pool.filter(({ board }) => has(board)), count, [...taught, ...levels.map(({ board }) => board)], from, to));
  const days = choose(pool, 60, [...taught, ...levels.map(({ board }) => board)], ...daily);
  // The days do not rise: neighbours differ.
  const mixed = days.map((_, i) => days[(i * 23) % days.length]);
  const list = (name, about, texts) => `/** ${about} */\nexport const ${name}: readonly string[] = [\n${texts.map((text) => `  '${text}',\n`).join('')}];\n`;
  writeFileSync(`${root}src/games/${id}/levels.ts`, `// Written by \`npm run levels -- ${id} write\`, from boards drawn by chance and kept by src/tiles/measure.ts. A board, then the moves of its shortest answer.\n${
    list('LEVELS', 'The path: the first ones are made by hand.', [...taught.map((board) => `${board}|${best(board)}`), ...levels.map(({ board, measure }) => `${board}|${measure.length}`)])}\n${
    list('DAYS', 'The levels of the day.', mixed.map(({ board, measure }) => `${board}|${measure.length}`))}`);
  for (const { hard, measure } of levels) console.log(hard.toFixed(1), JSON.stringify(measure));
} else if (worker !== undefined) {
  const [{ climb }, { makers }] = [await load('src/tiles/make.ts'), await load(`src/games/${id}/make.ts`)];
  const end = Date.now() + Number(seconds) * 1000;
  const pool = [];
  for (let i = 0; Date.now() < end; i++) pool.push(...climb(makers[i % makers.length], (Number(worker) + 1) * 1_000_003 + i, 140, () => Date.now() > end).map((made) => ({ ...made, maker: i % makers.length })));
  writeFileSync(out(`${id}-${worker}`), JSON.stringify(pool));
} else {
  mkdirSync(`${root}.h2a/levels`, { recursive: true });
  await Promise.all(Array.from({ length: Number(workers) }, (_, i) => new Promise((done, failed) => {
    fork(new URL(import.meta.url).pathname, [id, seconds, workers, String(i)]).on('exit', (code) => (code === 0 ? done() : failed(new Error(`Worker ${i} stopped`))));
  })));
  const pool = Array.from({ length: Number(workers) }, (_, i) => JSON.parse(readFileSync(out(`${id}-${i}`), 'utf8'))).flat();
  writeFileSync(out(id), JSON.stringify(pool));
  const hard = pool.map((made) => made.hard).sort((a, b) => a - b);
  console.log(`${pool.length} levels, hardness from ${hard[0]?.toFixed(1)} to ${hard.at(-1)?.toFixed(1)}`);
}
