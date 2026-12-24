// The rounds of a story where the bag is at its fullest, one at least for each step of each place. Used by words.spec.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Scenario, Step } from '../src/narrative/format';
import type { Picture } from '../src/narrative/picture';
import { begin, fromPosition, holds, joins, known, offers, places, type Play, sceneOf, toPosition, truths } from '../src/narrative/rules';
import { directory } from './catalogue';

const ROUNDS = 400;
const LONGEST = 220;

export interface FullBag { readonly place: string; readonly position: string; readonly steps: readonly string[]; readonly things: number }

const made = new Map<string, Promise<FullBag[]>>();
/** Counted once for all the tests of a story that a worker runs. */
export function fullBags(id: string): Promise<FullBag[]> {
  const bags = made.get(id) ?? count(id);
  made.set(id, bags);
  return bags;
}

/**
 * Rounds played at random, always the same ones: a story has too many orders to play them all. One round out of two uses its things as soon as it can, and reaches the
 * end. Throws when a step of the story is in none of them.
 */
async function count(id: string): Promise<FullBag[]> {
  const scenario = JSON.parse(readFileSync(join(directory, id, 'scenario.json'), 'utf8')) as Scenario;
  // Where each step is in the pictures. Of two in the same area, the page shows the last one offered: `latest` in src/narrative/game.ts, which needs a page.
  const { pictures } = await import(join(directory, id, 'pictures.ts')) as { pictures: Readonly<Record<string, Picture>> };
  const { default: later } = await import(join(directory, id, 'later.ts')) as { default: Readonly<Record<string, Picture>> };
  const areas = (play: Play) => ({ ...pictures, ...later })[sceneOf(play).picture ?? '']?.spots ?? {};
  const shown = (play: Play) => {
    const spots = areas(play);
    return offers(play).filter(({ step }, at, all) => !spots[step.id] || !all.slice(at + 1).some((other) => spots[other.step.id] === spots[step.id]));
  };
  /** Every step that a round could try, those behind another one of the same area too: the page never shows these alone. */
  const offered = new Set<string>();
  /** A step that can be done, with its things and its answer, or another place. As in rules.ts, without the words of the page. */
  const after = (play: Play, way: Step | string): Play => {
    const at = typeof way === 'string' ? way : way.to ?? play.at;
    const log = typeof way === 'string' ? play.log : [...play.log, way.id];
    return { ...play, at, log: log.includes(at) ? log : [...log, at] };
  };
  let seed = 7;
  const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  /** By step, the most that a round had there, and by round, what it had for its steps. */
  const best = new Map<string, number>();
  const met = new Map<string, { weight: number; names: string[]; things: number }>();
  for (let round = 0; round < ROUNDS; round++) {
    let play: Play = begin(scenario, true);
    for (let turn = 0; turn < LONGEST; turn++) {
      const things = known(play, 'thing').length;
      const weight = things * 10 + places(play).length;
      const names = shown(play).filter(({ state }) => state !== 'done').map(({ step }) => `${play.at}/${step.id}`);
      for (const { step } of offers(play)) offered.add(`${play.at}/${step.id}`);
      for (const name of names) best.set(name, Math.max(weight, best.get(name) ?? 0));
      met.set(toPosition(play), { weight, names, things });
      // What can be done here goes before another place, more often than not: else few rounds reach the end.
      const rooms = places(play).map((scene) => scene.id);
      const here = [...offers(play).filter(({ state }) => state !== 'done').map(({ step }) => step), ...joins(play)]
        .filter((step) => [step.needs, step.uses, step.air ? [step.air] : []].every((all) => holds(all, truths(play))));
      const ways = [...here, ...rooms.filter((room) => room !== play.at)]
        .map((way) => ({ way, order: chance() * (typeof way === 'string' ? 1 : 0.6) })).sort((a, b) => a.order - b.order);
      let next: Play | undefined;
      for (const { way } of ways) {
        const tried = after(play, way);
        // A thing is kept as long as something else can be done, nearly always.
        if (known(tried, 'thing').length >= things || chance() < (round % 2 ? 1 : 0.12)) {
          next = tried;
          break;
        }
      }
      if (!next) break;
      play = next;
    }
  }
  const missed = scenario.scenes.flatMap((scene) => (scene.steps ?? []).map((step) => `${scene.id}/${step.id}`)).filter((name) => !offered.has(name));
  if (missed.length) throw new Error(`No round of ${id} meets ${missed.join(', ')}`);
  // The fewest rounds that have each step with its fullest bag.
  const found: FullBag[] = [];
  const left = new Set(best.keys());
  const news = ({ weight, names }: { weight: number; names: string[] }) => names.filter((name) => left.has(name) && weight === best.get(name));
  while (left.size) {
    const [position, one] = [...met].reduce((most, next) => (news(next[1]).length > news(most[1]).length ? next : most));
    const steps = news(one);
    // The page plays the list of a round again: a step that it refuses would be missing there.
    if (fromPosition(scenario, position, true).log.length !== (JSON.parse(position) as { log: string[] }).log.length) throw new Error(`${id} refuses the round ${position}`);
    for (const name of steps) left.delete(name);
    found.push({ place: steps[0].split('/')[0], position, steps: steps.map((name) => name.split('/')[1]), things: one.things });
  }
  return found;
}
