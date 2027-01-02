import type { Elevations } from './stone';

/** Both halves keep their original row indices. The ODbL export and
 * the private viewer use exactly the same assembly as the game. */
export function survey(map: { id: string; version: number }, rows0: unknown[], rows1: unknown[], horizon0: number[][], horizon1: number[][]): Elevations {
  if (map.id !== 'etoile' || map.version !== 1) throw Error('Invalid street drawing');
  const { version, id, ...rest } = map;
  return {
    version, id,
    rows: rows0.concat(rows1) as Elevations['rows'],
    horizon: horizon0.concat(horizon1),
    ...rest,
  };
}
