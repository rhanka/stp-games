/**
 * Fingerprints of the physics and of the rules: `node trace.mjs` plays the rounds of `trace.json` again and compares, `node trace.mjs write`
 * makes the file again after a change, and `node trace.mjs rehash` replays existing gestures and rewrites the file without `score`.
 *
 * A round is a seed and the gestures of a robot, written down once: "340L 352l" is the left finger down at update 340 and up at 352, "31:0.52" a
 * launch, "900>" a push of the table to the right. After every update the bits of each ball and of the flippers go into a 32-bit number; it is
 * kept every 10 s. A port to TypeScript that finds the same numbers is the same physics, to the last bit: copy `replay` into its test and read
 * the same file. The first mark that differs tells in which ten seconds a wrong port leaves the way.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { compile } from './physics.mjs';
import { createRound } from './rules.mjs';
import { createRobot, PLAYERS } from './robot.mjs';
import { load, TABLES } from './check.mjs';

/** FNV-1a on the eight bytes of a number. */
const view = new DataView(new ArrayBuffer(8));
function mix(hash, value) {
  view.setFloat64(0, value);
  for (let i = 0; i < 8; i++) hash = Math.imul(hash ^ view.getUint8(i), 16777619);
  return hash >>> 0;
}
const hex = (hash) => hash.toString(16).padStart(8, '0');

/** Does one gesture. */
function gesture(sim, what) {
  if (what[0] === ':') sim.launch(Number(what.slice(1)));
  else if (what === '<') sim.nudge(-1, 0);
  else if (what === '>') sim.nudge(1, 0);
  else if (what === '^') sim.nudge(0, -1);
  else sim.hold(what.toUpperCase() === 'L' ? -1 : 1, what < 'a');
}

/** Plays a round. `next(t)` gives the gestures to do before the update `t`. Stops when the story is told or the balls are gone. */
function run(table, level, seed, next, before) {
  const round = createRound(compile(table, level), seed);
  const { sim } = round;
  const marks = [];
  let hash = 2166136261;
  let t = 0;
  before?.(round);
  while (!round.told && !round.over && t < 60 * 600) {
    t++;
    for (const what of next(t, round)) gesture(sim, what);
    round.update();
    for (const b of sim.balls) for (const v of [b.x, b.y, b.z, b.vx, b.vz, b.r]) hash = mix(hash, v);
    for (const f of sim.flippers) hash = mix(hash, f.a);
    if (t % 600 === 0) marks.push(hex(hash));
  }
  marks.push(hex(hash));
  return { marks, updates: t, told: round.told, balls: round.balls };
}

export function replay(table, { level, seed, gestures }) {
  const at = new Map();
  for (const word of gestures.split(' ')) {
    const [, t, what] = word.match(/^(\d+)(.+)$/);
    at.set(Number(t), [...(at.get(Number(t)) ?? []), what]);
  }
  return run(table, level, seed, (t) => at.get(t) ?? []);
}

/** Lets a robot play and writes down what it does. */
export function record(table, level, seed, who) {
  const gestures = [];
  let act;
  let done = [];
  const played = run(table, level, seed, (t, round) => {
    done = [];
    act();
    if (t % 700 === 0) done.push(['<', '^', '>'][(t / 700) % 3]);
    gestures.push(...done.map((what) => `${t}${what}`));
    return done;
  }, (round) => {
    // The robot asks, `gesture` does: what is written down is what is played.
    const asked = { '-1': false, 1: false };
    const player = Object.create(round.sim, {
      hold: { value(side, down) {
        for (const s of side === 0 ? [-1, 1] : [side]) if (asked[s] !== down) {
          asked[s] = down;
          done.push(down ? (s < 0 ? 'L' : 'R') : s < 0 ? 'l' : 'r');
        }
      } },
      launch: { value: (pull) => void done.push(`:${pull.toFixed(3)}`) },
    });
    act = createRobot(player, PLAYERS[who], { seed, wants: round.wants });
  });
  return { level, seed, gestures: gestures.join(' '), ...played };
}

if (process.argv[1]?.endsWith('trace.mjs')) {
  const file = new URL('./trace.json', import.meta.url);
  if (process.argv[2] === 'write') {
    const rounds = {};
    for (const name of TABLES) rounds[name] = record(await load(name), 'classic', 5, 'fan');
    rounds['treasure-island, calm'] = record(await load('treasure-island'), 'calm', 4, 'child');
    rounds['treasure-island, quick'] = record(await load('treasure-island'), 'quick', 3, 'adult');
    writeFileSync(file, `{\n${Object.entries(rounds).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
  } else if (process.argv[2] === 'rehash') {
    const known = JSON.parse(readFileSync(file, 'utf8'));
    const rounds = {};
    for (const [name, { level, seed, gestures }] of Object.entries(known)) {
      rounds[name] = { level, seed, gestures, ...replay(await load(name.split(',')[0]), { level, seed, gestures }) };
    }
    writeFileSync(file, `{\n${Object.entries(rounds).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
  }
  const known = JSON.parse(readFileSync(file, 'utf8'));
  let wrong = 0;
  for (const [name, round] of Object.entries(known)) {
    const found = replay(await load(name.split(',')[0]), round);
    const n = round.marks.findIndex((m, i) => m !== found.marks[i]);
    if (n >= 0 || found.updates !== round.updates) wrong++;
    const state = n >= 0 ? `leaves the way between ${n * 10} and ${n * 10 + 10} s` : 'the same';
    console.log(name.padEnd(26), state, `${round.updates} updates, ${round.told ? 'told' : 'lost'}`);
  }
  if (wrong) process.exitCode = 1;
}
