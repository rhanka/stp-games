/** The story of a table: steps made of goals, small points, balls. The same rules for the ten tables. Pure, on top of `physics.mjs`. */
import { createSim, LANE } from './physics.mjs';

/** Points stay small: a round ends between 300 and 1,200. */
export const POINTS = {
  bumper: 1, spot: 1, lane: 1, spinner: 1, target: 2, drop: 2, door: 2, hole: 3, rail: 5, goal: 10, step: 50, story: 200, spare: 50,
};
/** The event of the physics that makes a part count. */
const COUNTS = { bumper: 'hit', target: 'hit', drop: 'hit', door: 'hit', spot: 'pass', lane: 'pass', spinner: 'pass', hole: 'catch', rail: 'arrive' };
const LEVEL = { calm: 0, classic: 1, quick: 2 };

/** Where a shot at a part should go: `aim` when the straight way to its middle is not free. */
export function middle(world, id) {
  const d = world.byId[id].def;
  const at = d.aim ?? d.at;
  if (at) return { x: at[0], z: at[1] };
  const [a, b] = d.p ?? d.mouth;
  return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 };
}

export function createRound(world, seed = 1) {
  const { table, level, levelName, byId } = world;
  const sim = createSim(world, seed);
  const dt = level.pace / 60;
  /** Solid parts that wait to appear, and groups of drop targets that wait to stand up again. */
  const waiting = [];
  let gust = null;

  const chainId = ({ id, def }) => def.swap && def.mouth && def.swap < id ? def.swap : id;
  const same = (goalId, part) => goalId === part.id || chainId(byId[goalId]) === chainId(part);
  const round = {
    sim, step: 0, score: 0, balls: level.balls,
    /** Goals of the step: { id, by?, count, meter? }, with what is left to do. `by`: the part that leads there. */
    left: [],
    /** Seconds during which a lost ball still comes back. */
    save: 0,
    told: false, over: false,
    /** For sounds and drawing, emptied at each update: `goal`, `step`, `told`, `saved`, `lost`, `served`, `over`. */
    events: [],
    wants: (id) => open().some((g) => g.id === id || g.by === id || (byId[id] && same(g.id, byId[id]))),
    update,
  };

  /** Goals that are lit now. */
  function open() {
    const todo = round.left.filter((g) => g.count > 0);
    return table.story[round.step].inOrder ? todo.slice(0, 1) : todo;
  }
  const aim = () => {
    sim.goals = open().map((g) => middle(world, g.by ?? g.id));
  };
  function begin(n) {
    const s = table.story[n];
    round.step = n;
    round.left = s.goals.map((g) => ({ ...g, count: (Array.isArray(g.count) ? g.count[LEVEL[levelName]] : g.count) ?? 1 }));
    sim.feel = { pull: 1, drag: 0, ...s.feel };
    if (s.size) sim.size = s.size;
    for (const id of gust?.ids ?? []) sim.set(id, false);
    gust = s.gust ? { ...s.gust, wait: 0, n: -1 } : null;
    for (const id of s.on ?? []) {
      if (sim.clear(id)) sim.set(id, true);
      else waiting.push({ ids: [id], wait: 0 });
    }
    for (const id of s.off ?? []) sim.set(id, false);
    aim();
  }
  function serve() {
    sim.add({});
    round.save = level.save;
    round.events.push({ type: 'served' });
  }

  function update() {
    round.events.length = 0;
    sim.step();
    if (!sim.balls.some((b) => b.x > LANE && b.z > 19)) round.save = Math.max(0, round.save - dt); // it waits with the ball on the launcher
    blow();
    standUp();
    for (const e of sim.events) {
      const part = byId[e.id];
      if (e.type === 'lost') lose();
      else {
        if (e.type === 'spin') round.score += POINTS.spinner;
        const meter = e.type === 'spin' ? 'turn' : e.type === 'back' ? 'echo' : undefined;
        if (part && (meter || COUNTS[part.kind] === e.type)) count(part, e, meter);
      }
    }
  }

  /** Wind: the zones of the step take turns. */
  function blow() {
    if (!gust) return;
    gust.wait -= dt;
    if (gust.wait > 0) return;
    gust.wait = gust.every;
    if (gust.n >= 0) sim.set(gust.ids[gust.n], false);
    gust.n = (gust.n + 1) % gust.ids.length;
    sim.set(gust.ids[gust.n], true);
  }
  /** Nothing solid ever appears under a ball: a group stands up again after `back` seconds, when its place is free. */
  function standUp() {
    for (let i = waiting.length - 1; i >= 0; i--) {
      const { ids, group } = waiting[i];
      waiting[i].wait -= dt;
      if (waiting[i].wait > 0 || !ids.every((id) => sim.clear(id))) continue;
      waiting.splice(i, 1);
      if (!group || !keeps(group)) for (const id of ids) sim.set(id, true);
    }
  }
  const keeps = (group) => (table.story[round.step].keep ?? []).includes(group.id);

  function lose() {
    if (round.told || sim.balls.some((b) => b.live)) return;
    if (round.save > 0) {
      sim.add({});
      round.events.push({ type: 'saved' });
      return;
    }
    round.balls--;
    round.events.push({ type: 'lost' });
    if (round.balls > 0) return serve();
    round.over = true;
    round.events.push({ type: 'over' });
  }

  function count(part, e, meter) {
    const { id, kind, def } = part;
    if (kind === 'lane' && (/^in[LR]$/.test(id) || (e.speed < 0 && !def.both))) return; // a lane counts when the ball goes away from the player
    const goal = round.told ? undefined : open().find((g) => (!meter || g.meter === meter) && same(g.id, part));
    if (meter) {
      if (goal && sim.on[part.index]) progress(part, goal, meter === 'echo' ? 2 : 1);
      return;
    }
    round.score += POINTS[kind];
    if (kind === 'spinner' && e.speed < 0) return;
    if (def.size) sim.size = def.size;
    if (def.swap) {
      sim.set(id, false);
      sim.set(def.swap, true);
    }
    if (kind === 'drop') {
      sim.set(id, false);
      const group = table.groups?.find((g) => g.ids.includes(id));
      if (group && !keeps(group) && group.ids.every((q) => !sim.on[byId[q].index])) waiting.push({ ids: group.ids, wait: group.back, group });
    }
    if (goal) progress(part, goal, 1);
  }

  function progress({ id, kind, def }, goal, units) {
    goal.count = Math.max(0, goal.count - units);
    round.score += POINTS.goal;
    round.events.push({ type: 'goal', id: goal.id, left: goal.count });
    if (kind === 'door' && goal.count === 0) { // it opens only when the story asks for it
      sim.set(id, false);
      sim.set(def.opens, true);
    }
    if (open().length) return aim();
    round.score += POINTS.step;
    round.events.push({ type: 'step', step: round.step });
    if (round.step + 1 < table.story.length) return begin(round.step + 1);
    round.told = true;
    sim.goals = [];
    round.score += POINTS.story + POINTS.spare * (round.balls - 1);
    round.events.push({ type: 'told' });
  }

  begin(0);
  serve();
  return round;
}
