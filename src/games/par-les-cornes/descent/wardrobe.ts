import { RIDERS, RIDER_IDS, type RiderId } from '../riders';
import { CREW, dress, signed, thin } from './crew';
import type { Rig } from './rig';
import { loadRigs, type Rigs } from './rigs';

type Detail = 'near' | 'middle' | 'far';
type Choice = readonly [RiderId, Detail];
export interface Outfit { readonly rig: Rig; readonly own: Rig['poses'] }

export function raceOutfits(ids: readonly RiderId[], hero: RiderId): Choice[] {
  return [[hero, 'near'], ...ids.map((id): Choice => [id, 'middle']), ...ids.filter((id) => id !== hero).map((id): Choice => [id, 'far'])];
}

/** The same dressed meshes serve the title and every round. The joints still belong to each view. */
export function createWardrobe(load = loadRigs) {
  const finished = new Map<string, Outfit>(), pending = new Map<string, Generator<undefined, void>>();
  function* sew(id: RiderId, level: 'near' | 'far', rigs: Rigs): Generator<undefined, void> {
    const recipe = CREW[id], { craft } = RIDERS[id];
    const keep = (detail: Detail, rig: Rig) => finished.set(key([id, detail]), { rig, own: signed(rig.poses, recipe.hold) });
    if (level === 'near') {
      keep('near', yield* dress(rigs[craft].near, recipe, craft, true));
    } else {
      const base = yield* dress(rigs[craft].far, recipe, craft, false);
      keep('far', yield* thin(base, (rig) => keep('middle', rig)));
    }
  }
  const key = ([id, level]: Choice) => `${id}:${level}`;
  return {
    prepare(wanted: readonly Choice[]): boolean {
      const started = performance.now();
      for (const choice of wanted) {
        const name = key(choice);
        if (finished.has(name)) continue;
        const rigs = load();
        if (!rigs) return false;
        const [id, detail] = choice, level = detail === 'near' ? 'near' : 'far', job = key([id, level]);
        let work = pending.get(job);
        if (!work) pending.set(job, work = sew(id, level, rigs));
        do {
          if (work.next().done) pending.delete(job);
        } while (!finished.has(name) && performance.now() - started < 3);
        if (performance.now() - started >= 3) return false;
      }
      return true;
    },
    copy(id: RiderId, detail: Detail): Outfit | undefined {
      const ready = finished.get(key([id, detail]));
      if (!ready) return;
      const { rig, own } = ready;
      return { own, rig: { ...rig, model: { ...rig.model, joints: new Float32Array(rig.model.joints.length) } } };
    },
  };
}

export const wardrobe = createWardrobe();
export const titleOutfits = (hero: RiderId): Choice[] => raceOutfits(RIDER_IDS, hero);
