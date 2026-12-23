/** The colours of the game, the same in both themes (docs/GAME_CONTRACT.md allows it), and the shapes that are made once. */
import type { Color } from '../../gl/types';
import { lathe, type Mesh } from '../../gl3d/shapes';

const paint = (code: number): Color => [(code >> 16) / 255, ((code >> 8) & 255) / 255, (code & 255) / 255, 1];

export const PAINT = {
  ink: paint(0x2b1a4f), cream: paint(0xfff4dc), white: paint(0xffffff), tomato: paint(0xff4a3d), orange: paint(0xff8a1f),
  lemon: paint(0xffd12e), gold: paint(0xffc23d), pale: paint(0xd9d3e6), mint: paint(0x14c7b0), azure: paint(0x2e9bff),
  /** For large faces in full sun, which the light makes much paler. */
  red: paint(0xd41f14), road: paint(0xf0ad68), seam: paint(0xcf7f42), sand: paint(0xffdca4), hay: paint(0xffc832), grass: paint(0x74bf4a), sea: paint(0x1fb0e6),
} satisfies Record<string, Color>;

let wheel: Mesh | null = null;
/** Turned around y: lay it on its side. */
export const wheelMesh = (): Mesh => (wheel ??= lathe([[0, -0.1], [0.27, -0.12], [0.35, -0.05], [0.35, 0.05], [0.27, 0.12], [0, 0.1]], 12));
export const WHEEL = 0.35;
