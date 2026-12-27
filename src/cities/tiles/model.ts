import { Mason } from '../mason';
import type { Theme } from '../theme';
import { drawBuildings, drawGreen } from './buildings';
import { drawStreets, streetsOf, type Detail } from './streets';
import type { Tile } from './tile';

export function tileModel(tile: Tile, theme: Theme, detail: Detail) {
  const m = new Mason();
  const streets = streetsOf(tile);
  drawStreets(m, tile, theme, detail, streets);
  drawBuildings(m, tile, streets, theme, detail);
  drawGreen(m, tile, theme, detail);
  return m.model();
}
