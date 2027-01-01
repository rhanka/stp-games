/**
 * Validator of the tables: `node check.mjs [table | all] [data] [launch] [rain] [reach] [rounds] [level] [rounds per player]`.
 *
 * data     every name exists, every goal has a shape that can count
 * launch   whatever the pull, the ball leaves the lane of the launcher, then comes to the flippers
 * rain     a ball put down at every place of the table, for every step of the story, comes back to the flippers by itself
 * reach    every goal can be reached from a flipper: how long the moment lasts during which a press sends the ball there
 * rounds   players of three strengths tell the story; no ball ever stops
 *
 * Ends with the list of what is outside LIMITS, and exit code 1 when there is something.
 */
import { readdirSync } from 'node:fs';
import { AXIS, compile, createSim, distance, LANE, LEVELS, PIVOT } from './physics.mjs';
import { createRound, middle } from './rules.mjs';
import { createRobot, PLAYERS, reach } from './robot.mjs';

export const TABLES = readdirSync(new URL('./tables', import.meta.url)).map((file) => file.replace('.mjs', ''));
export const load = async (name) => (await import(`./tables/${name}.mjs`)).default;
/** `reach`: milliseconds, not asked at quick, where the rounds prove it. `told`: least share of the stories told. `seconds`: median of a round. */
export const LIMITS = {
  reach: { calm: 100, classic: 33 },
  told: { 'calm child': 0.9, 'calm adult': 0.9, 'classic child': 0.5, 'classic adult': 0.75, 'quick adult': 0.3, 'quick fan': 0.45 },
  seconds: [45, 300],
};
const GOALS = ['target', 'drop', 'door', 'spot', 'lane', 'spinner', 'hole', 'rail', 'bumper'];

export function checkData(table) {
  const wrong = [];
  const world = compile(table);
  const known = (id, where) => world.byId[id] ? world.byId[id] : void wrong.push(`${where}: unknown ${id}`);
  for (const [id, d] of Object.entries(table.parts)) {
    for (const key of ['to', 'swap', 'opens']) if (d[key]) known(d[key], `${id}.${key}`);
    for (const to of d.fork ?? []) known(to, `${id}.fork`);
  }
  for (const g of table.groups ?? []) for (const id of g.ids) known(id, `group ${g.id}`);
  for (const s of table.story) {
    for (const id of [...(s.on ?? []), ...(s.off ?? []), ...(s.gust?.ids ?? [])]) known(id, `step ${s.id}`);
    for (const g of s.goals) {
      const part = known(g.id, `step ${s.id}`);
      if (g.by) known(g.by, `step ${s.id}`);
      if (part && !GOALS.includes(part.kind)) wrong.push(`step ${s.id}: ${g.id} is a ${part.kind}`);
      if (part && !g.by && !part.def.at && !part.def.p && !part.def.mouth) wrong.push(`step ${s.id}: ${g.id} needs a \`by\``);
    }
  }
  return wrong;
}

/** The parts as they are at each step: first with its doors closed, then with its doors open. */
export function statesOf(world) {
  const states = [];
  const on = {};
  const state = (step, name, s) => {
    const now = { ...on };
    states.push({ step, name, prepare(sim) {
      for (const [id, value] of Object.entries(now)) sim.set(id, value);
      sim.feel = { pull: 1, drag: 0, ...s.feel };
      if (s.size) sim.size = s.size;
    } });
  };
  world.table.story.forEach((s, step) => {
    for (const id of s.on ?? []) on[id] = true;
    for (const id of s.off ?? []) on[id] = false;
    state(step, s.id, s);
    const doors = Object.entries(world.table.parts).filter(([id, d]) => d.kind === 'door' && s.goals.some((g) => g.id === id));
    for (const [id, d] of doors) {
      on[id] = false;
      on[d.opens] = true;
    }
    if (doors.length) state(step, `${s.id}, door open`, s);
    const next = world.table.story[step + 1];
    for (const { id } of s.goals) { // what was knocked down stays down, unless its group stands up again
      const group = world.table.groups?.find((g) => g.ids.includes(id));
      if (world.byId[id].kind === 'drop' && !(group && !next?.keep?.includes(group.id))) on[id] = false;
    }
  });
  return states;
}

const MESH = 0.125;
/** Places of a floor where the centre of a ball can be: from the flippers and the ends of the rails, through every gap wide enough. */
function room(world, state, floor) {
  const sim = createSim(world);
  state.prepare(sim);
  const way = floor ? world.lines.find((l) => l.rail && l.floor === floor) : { x0: -5, x1: LANE, z0: PIVOT.z }; // a second floor ends at its way out
  const solids = world.solids.filter((s) => s.k !== 3 && s.floor === floor && (!s.part || sim.on[s.part.index]) && sim.size >= s.lets);
  const fits = (x, z) => z > 0 && z < way.z0 && x > way.x0 && x < way.x1 && solids.every((s) => distance(s, x, z) > sim.size);
  const ends = world.rails.filter((r) => !r.to && !r.fork && r.lands === floor).map((r) => r.pts.at(-1)).map(([x, , z]) => [x, z]);
  const todo = [...(floor ? [] : [[-0.4, 15], [0, 0.7]]), ...ends].map(([x, z]) => [Math.round(x / MESH), Math.round(z / MESH)]);
  const seen = new Set();
  while (todo.length) {
    const [i, j] = todo.pop();
    const key = i + j * 1000;
    if (seen.has(key) || !fits(i * MESH, j * MESH)) continue;
    seen.add(key);
    todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return [...seen].map((key) => {
    const i = ((key + 500) % 1000) - 500;
    return [i * MESH, ((key - i) / 1000) * MESH];
  });
}
/** Puts a ball down at rest wherever there is room, without touching a flipper. `kept`: places where one stays, or comes back to for ever. */
export function rain(world, state) {
  const kept = {};
  let drops = 0;
  for (const floor of world.floors.keys()) {
    for (const [x, z] of room(world, state, floor)) {
      if (z > 16) continue;
      const sim = createSim(world, Math.round(x * 100 + z * 7919));
      state.prepare(sim);
      const b = sim.add({ x: x + 0.031, z, floor }); // never exactly above the middle of something round
      drops++;
      for (let t = 0; t < 60 * 60 && b.live && (b.z < 16.6 || b.rail || b.hole) && !sim.stuck; t++) sim.step();
      if (!b.live || (b.z >= 16.6 && !sim.stuck) || b.x > LANE) continue;
      const at = `${b.x.toFixed(1)},${b.z.toFixed(1)}`;
      kept[at] = (kept[at] ?? 0) + 1;
    }
  }
  return { drops, kept };
}

/** Launches a ball with 21 pulls at every step. The pulls that leave it in the lane of the launcher, or somewhere on the table. */
export function launch(world) {
  const kept = [];
  for (const state of statesOf(world)) {
    for (let n = 0; n <= 20; n++) {
      const sim = createSim(world, n + 1);
      state.prepare(sim);
      const b = sim.add();
      for (let i = 0; i < 60; i++) sim.step(); // it settles
      sim.launch(n / 20);
      let out = 0;
      for (let t = 1; t < 60 * 60 && b.live && (b.z < 16.6 || b.rail || b.hole || b.x > LANE) && !sim.stuck; t++) {
        sim.step();
        if (!out && b.x < LANE) out = t;
      }
      if (!out || out > 180) kept.push(`${state.name}: pull ${n / 20} stays in the lane`);
      else if (b.live && b.z < 16.6) kept.push(`${state.name}: pull ${n / 20} ends at ${b.x.toFixed(1)},${b.z.toFixed(1)}`);
    }
  }
  return kept;
}

/**
 * Counts the balls lost by the sides, called after each update: those that did not come down between the pins of the two flippers. Where a ball
 * crosses the line of the drain says nothing: the tip of a rising flipper can throw a ball that is already between them into a corner below.
 */
export function sideWatch(sim) {
  const seen = new Map();
  return () => {
    let lost = 0;
    for (const b of sim.balls) {
      const last = seen.get(b) ?? { z: b.z, between: false };
      if (last.z < PIVOT.z && b.z >= PIVOT.z) last.between = Math.abs(b.x - AXIS) < PIVOT.x;
      last.z = b.z;
      seen.set(b, last);
    }
    for (const [b, last] of seen) if (!b.live) {
      if (!last.between) lost++;
      seen.delete(b);
    }
    return lost;
  };
}

export function play(world, who, count, first = 1000) {
  const out = { told: 0, steps: world.table.story.map(() => 0), seconds: [], score: 0, lost: 0, saved: 0, sides: 0, stuck: {} };
  for (let k = 0; k < count; k++) {
    const round = createRound(world, first + k);
    const act = createRobot(round.sim, PLAYERS[who], { seed: k, wants: round.wants });
    const sides = sideWatch(round.sim);
    let t = 0;
    for (; t < 60 * 600 && !round.over && !round.told; t++) {
      act();
      round.update();
      out.sides += sides();
      for (const e of round.events) if (e.type in out) out[e.type] += e.type === 'told' ? 0 : 1;
      for (const e of round.sim.events) {
        if (e.type === 'stuck') out.stuck[`${e.x.toFixed(1)},${e.z.toFixed(1)}`] = round.step + 1;
      }
    }
    out.seconds.push(t / 60);
    out.score += round.score / count;
    out.told += round.told ? 1 : 0;
    for (let i = 0; i < round.step + (round.told ? 1 : 0); i++) out.steps[i]++;
  }
  out.seconds.sort((a, b) => a - b);
  return out;
}

const NATURAL = { calm: ['child', 'adult'], classic: ['child', 'adult'], quick: ['adult', 'fan'] };

async function main(args) {
  const asked = (names) => args.filter((a) => names.includes(a));
  const names = asked(TABLES).length ? asked(TABLES) : TABLES;
  const all = ['data', 'launch', 'rain', 'reach', 'rounds'];
  const parts = asked(all).length ? asked(all) : all;
  const levels = asked(Object.keys(LEVELS)).length ? asked(Object.keys(LEVELS)) : Object.keys(LEVELS);
  const count = Number(args.find((a) => /^\d+$/.test(a)) ?? 24);
  const wrong = [];
  for (const name of names) {
    const table = await load(name);
    console.log(`== ${name}`);
    if (parts.includes('data')) {
      const found = checkData(table);
      console.log('  data   ', found.join('; ') || 'right');
      wrong.push(...found.map((f) => `${name}: ${f}`));
    }
    const world = compile(table, 'classic');
    if (parts.includes('launch')) {
      const kept = levels.flatMap((level) => launch(compile(table, level)).map((k) => `${level}, ${k}`));
      console.log('  launch ', kept.join('; ') || 'every pull sends the ball to the table');
      wrong.push(...kept.map((k) => `${name}: ${k}`));
    }
    if (parts.includes('rain')) {
      for (const state of statesOf(world)) {
        const { drops, kept } = rain(world, state);
        console.log('  rain   ', state.name.padEnd(20), `${drops} drops,`, Object.keys(kept).length ? JSON.stringify(kept) : 'all come back');
        if (Object.keys(kept).length) wrong.push(`${name}: ${state.name} keeps a ball at ${Object.keys(kept).join(' ')}`);
      }
    }
    if (parts.includes('reach')) {
      for (const level of levels) {
        const played = compile(table, level);
        const line = [];
        for (const state of statesOf(played)) {
          const sim = createSim(played);
          state.prepare(sim);
          let { size } = sim;
          const down = [];
          let left = table.story[state.step].goals.filter((g) => sim.on[played.byId[g.by ?? g.id].index]);
          while (left.length) { // a target may hide another one: those that can be reached fall first
            const found = [];
            for (const g of left) {
              const goal = g.by ?? g.id;
              const wide = reach(played, (s) => {
                state.prepare(s);
                s.size = size;
                for (const id of down) s.set(id, false);
              }, goal, middle(played, goal));
              size = played.byId[g.id].def.size ?? size;
              if (wide) found.push(g);
              if (wide) line.push(`${goal} ${wide}`);
              if (wide && wide < LIMITS.reach[level]) wrong.push(`${name}: ${goal} at ${level}, only ${wide} ms`);
            }
            if (!found.length) line.push(...left.map((g) => `${g.id} NEVER`));
            if (!found.length && LIMITS.reach[level]) wrong.push(`${name}: no way to ${left.map((g) => g.id).join(', ')} at ${level}`);
            down.push(...found.filter((g) => played.byId[g.id].kind === 'drop').map((g) => g.id));
            left = found.length ? left.filter((g) => !found.includes(g)) : [];
          }
        }
        console.log('  reach  ', level.padEnd(8), line.join(', '));
      }
    }
    if (parts.includes('rounds')) {
      for (const level of levels) {
        const played = compile(table, level);
        for (const who of NATURAL[level]) {
          const r = play(played, who, count);
          console.log('  rounds ', level.padEnd(8), who.padEnd(6), `told ${Math.round((100 * r.told) / count)} %, steps ${r.steps.map((s) => Math.round((100 * s) / count)).join('/')},`,
            `${r.seconds[count >> 1].toFixed(0)} s, 9 in 10 under ${r.seconds[Math.floor(count * 0.9)].toFixed(0)} s, lost ${(r.lost / count).toFixed(1)} (${(r.sides / count).toFixed(1)} by the sides), saved ${(r.saved / count).toFixed(1)},`,
            `score ${r.score.toFixed(0)}, stopped`, Object.keys(r.stuck).length ? JSON.stringify(r.stuck) : 'never');
          const median = r.seconds[count >> 1];
          if (r.told / count < LIMITS.told[`${level} ${who}`]) wrong.push(`${name}: ${level} ${who} tells ${r.told} of ${count}`);
          if (median < LIMITS.seconds[0] || median > LIMITS.seconds[1]) wrong.push(`${name}: ${level} ${who} plays ${median.toFixed(0)} s`);
          if (Object.keys(r.stuck).length) wrong.push(`${name}: a ball stops at ${Object.keys(r.stuck).join(' ')}`);
        }
      }
    }
  }
  console.log(wrong.length ? `OUTSIDE THE LIMITS\n  ${wrong.join('\n  ')}` : 'everything is inside the limits');
  if (wrong.length) process.exitCode = 1;
}
if (process.argv[1]?.endsWith('check.mjs')) await main(process.argv.slice(2));
