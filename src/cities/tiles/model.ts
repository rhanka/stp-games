import type { Point } from './grid';
import { Mason } from '../mason';
import type { Theme } from '../theme';
import { drawBuildings, drawGreen } from './buildings';
import { drawLanterns, drawStreets, drawStreetTrees, streetsOf, type Detail } from './streets';
import type { Tile } from './tile';

export function tileModel(tile: Tile, theme: Theme, detail: Detail, focus?: Point) {
  const m = new Mason();
  const streets = streetsOf(tile);
  drawStreets(m, tile, theme, detail, streets);
  drawLanterns(m, tile, theme, detail, streets, focus);
  drawStreetTrees(m, tile, theme, detail, streets);
  drawBuildings(m, tile, streets, theme, detail, focus);
  drawGreen(m, tile, theme, detail);
  return m.model();
}
