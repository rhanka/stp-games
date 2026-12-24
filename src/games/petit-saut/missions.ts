/**
 * Small missions that make one play in another way. Three at a time, any of them changed for the next one at will, as often as
 * one likes: no date, no price, nothing lost. The next one is always the next of the list, never a draw.
 */
import type { FeatId, Feats } from './feats';
import type { WorldId } from './worlds/ids';

export interface Mission {
  readonly id: string;
  readonly feat: FeatId;
  readonly goal: number;
  /** In one outing, or added up from one outing to the next. */
  readonly scope: 'outing' | 'total';
  /** Only counts in this world. */
  readonly world?: WorldId;
}

export const MISSIONS: readonly Mission[] = [
  { id: 'rivieres', feat: 'rivers', goal: 3, scope: 'outing' },
  { id: 'balade', feat: 'lanterns', goal: 4, scope: 'outing' },
  { id: 'rebonds', feat: 'springs', goal: 6, scope: 'total' },
  { id: 'elan', feat: 'run', goal: 8, scope: 'outing' },
  { id: 'frole', feat: 'nears', goal: 6, scope: 'total' },
  { id: 'glace', feat: 'ice', goal: 5, scope: 'total', world: 'village' },
  { id: 'droit', feat: 'straight', goal: 10, scope: 'outing' },
  { id: 'voile', feat: 'veil', goal: 15, scope: 'total' },
  { id: 'tapis', feat: 'belts', goal: 8, scope: 'total', world: 'port' },
  { id: 'chaine', feat: 'chain', goal: 2, scope: 'outing' },
  { id: 'etroit', feat: 'narrow', goal: 12, scope: 'total' },
  { id: 'plongeurs', feat: 'dives', goal: 8, scope: 'total', world: 'vallee' },
  { id: 'chapitres', feat: 'efforts', goal: 2, scope: 'outing' },
  { id: 'foule', feat: 'crowd', goal: 12, scope: 'total' },
  { id: 'champignons', feat: 'springs', goal: 10, scope: 'total', world: 'jardin' },
  { id: 'loin', feat: 'row', goal: 40, scope: 'outing' },
  { id: 'rivieres-6', feat: 'rivers', goal: 5, scope: 'outing' },
  { id: 'ciel', feat: 'sky', goal: 6, scope: 'total' },
  { id: 'geant', feat: 'tossed', goal: 25, scope: 'total' },
  { id: 'demi-tours', feat: 'turns', goal: 8, scope: 'total', world: 'marche' },
  { id: 'balade-8', feat: 'lanterns', goal: 8, scope: 'outing' },
  { id: 'soleil', feat: 'shades', goal: 8, scope: 'total', world: 'midi' },
  { id: 'enseignes', feat: 'signs', goal: 8, scope: 'total', world: 'toits' },
];
export const missionOf = (id: string): Mission | undefined => MISSIONS.find((mission) => mission.id === id);

/** Missions shown at a time. */
export const SHOWN = 3;

export interface MissionState {
  /** Always SHOWN different ids. */
  readonly active: readonly string[];
  /** What is done of each active one. */
  readonly counts: Readonly<Record<string, number>>;
  /** How many were finished since the first round. */
  readonly done: number;
  /** Place in the list of the last one that was given. */
  readonly last: number;
}

export const FIRST_MISSIONS: MissionState = { active: MISSIONS.slice(0, SHOWN).map(({ id }) => id), counts: {}, done: 0, last: SHOWN - 1 };

export const isDone = ({ counts }: MissionState, id: string): boolean => (counts[id] ?? 0) >= (missionOf(id)?.goal ?? Infinity);

/** Puts the next mission of the list in the place of one of the three: `canPlay` leaves out those of a world that is still closed. */
export function change(state: MissionState, place: number, canPlay: (mission: Mission) => boolean = () => true): MissionState {
  const { active, last } = state;
  let next = last;
  do next = (next + 1) % MISSIONS.length; while (active.includes(MISSIONS[next].id) || !canPlay(MISSIONS[next]));
  const counts = Object.fromEntries(Object.entries(state.counts).filter(([id]) => id !== active[place]));
  return { ...state, active: active.with(place, MISSIONS[next].id), counts, last: next };
}

/** Gives new missions in the place of the finished ones. */
export function renew(state: MissionState, canPlay?: (mission: Mission) => boolean): MissionState {
  let next = state;
  state.active.forEach((id, place) => {
    if (isDone(state, id)) next = change(next, place, canPlay);
  });
  return next;
}

/** Adds what an outing has brought: `feats` now, `before` at the last time. Returns the missions finished just now. */
export function advanceMissions(state: MissionState, world: WorldId, feats: Feats, before: Feats): { state: MissionState; finished: Mission[] } {
  const counts = { ...state.counts };
  const finished: Mission[] = [];
  for (const id of state.active) {
    const mission = missionOf(id);
    if (!mission || isDone(state, id) || (mission.world && mission.world !== world)) continue;
    const { feat, goal, scope } = mission;
    const count = counts[id] ?? 0;
    counts[id] = Math.min(goal, scope === 'total' ? count + feats[feat] - before[feat] : Math.max(count, feats[feat]));
    if (counts[id] >= goal) finished.push(mission);
  }
  return { state: { ...state, counts, done: state.done + finished.length }, finished };
}
