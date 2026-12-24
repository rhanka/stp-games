// The rounds of a story where the bag is at its fullest, one at least for each step of each place. Used by words.spec.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Scenario } from '../src/narrative/format';
import type { Picture } from '../src/narrative/picture';
import { begin, fromPosition, joins, known, offers, places, type Play, sceneOf, toPosition } from '../src/narrative/rules';
import { directory } from './catalogue';

const ROUNDS = 400;
const LONGEST = 220;

/**
 * Rounds played at random, always the same ones: a story has too many orders to play them all. One round out of two uses its things as soon as it can, and reaches the
 * end. Throws when a step of the story is in none of them.
 */
export async function fullBags(id: string, timed = false): Promise<{ position: string; steps: string[] }[]> {
  const scenario = JSON.parse(readFileSync(join(directory, id, 'scenario.json'), 'utf8')) as Scenario;
  // Where each step is in the pictures. Of two in the same area, the page shows the last one offered: `latest` in src/narrative/game.ts, which needs a page.
  const { pictures } = await import(join(directory, id, 'pictures.ts')) as { pictures: Readonly<Record<string, Picture>> };
  const { default: later } = await import(join(directory, id, 'later.ts')) as { default: Readonly<Record<string, Picture>> };
  const areas = (play: Play) => ({ ...pictures, ...later })[sceneOf(play).picture ?? '']?.spots ?? {};
  const shown = (play: Play) => {
    const spots = areas(play);
    return offers(play).filter(({ step }, at, all) => !spots[step.id] || !all.slice(at + 1).some((other) => spots[other.step.id] === spots[step.id]));
  };
  let seed = 7;
  const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const best = new Map<string, { weight: number; position: string }>();
  for (let round = 0; round < ROUNDS; round++) {
    let play: Play = begin(scenario, timed);
    for (let turn = 0; turn < LONGEST; turn++) {
      const things = known(play, 'thing').length;
      const weight = things * 10 + places(play).length;
      for (const { step, state } of shown(play)) {
        const name = `${play.at}/${step.id}`;
        if (state !== 'done' && weight > (best.get(name)?.weight ?? -1)) best.set(name, { weight, position: toPosition(play) });
      }
      const { log, at, ...rest } = JSON.parse(toPosition(play)) as { log: string[]; at: string };
      const rooms = places(play).map((scene) => scene.id);
      const ways = [...offers(play).filter(({ state }) => state !== 'done').map(({ step }) => step.id), ...joins(play).map((step) => step.id), ...rooms.filter((room) => room !== at)]
        .map((way) => ({ way, order: chance() })).sort((a, b) => a.order - b.order);
      let next: Play | undefined;
      for (const { way } of ways) {
        const tried = fromPosition(scenario, JSON.stringify({ ...rest, log: [...log, way], at: rooms.includes(way) ? way : at }), timed);
        // A thing is kept as long as something else can be done, nearly always.
        if ((tried.log.length > play.log.length || tried.at !== play.at) && (known(tried, 'thing').length >= things || chance() < (round % 2 ? 1 : 0.12))) {
          next = tried;
          break;
        }
      }
      if (!next) break;
      play = next;
    }
  }
  const missed = scenario.scenes.flatMap((scene) => (scene.steps ?? []).map((step) => `${scene.id}/${step.id}`)).filter((name) => !best.has(name));
  if (missed.length) throw new Error(`No round of ${id} meets ${missed.join(', ')}`);
  const found = new Map<string, string[]>();
  for (const [name, { position }] of best) found.set(position, [...(found.get(position) ?? []), name]);
  return [...found].map(([position, steps]) => ({ position, steps }));
}
