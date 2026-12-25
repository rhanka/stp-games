/** The circuits that are here. Each one comes with its part (parts/): the game itself has none. */
import { buildTrack, type Circuit, type CircuitId, type Track } from './track';

const CIRCUITS = new Map<CircuitId, Circuit>();
export const addCircuit = (circuit: Circuit): void => void CIRCUITS.set(circuit.id, circuit);

const built = new Map<CircuitId, Track>();
/** The same for everybody and for every race: it is not a part of the state. */
export function trackOf(id: CircuitId): Track {
  const known = built.get(id);
  if (known) return known;
  const track = buildTrack(CIRCUITS.get(id)!);
  built.set(id, track);
  return track;
}
