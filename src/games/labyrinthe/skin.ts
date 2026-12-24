/**
 * Another look for the same rounds: who plays, the colours, the place around and the words. The rules know nothing of it. A look is the file of one choice of
 * the option « Décor », in parts/: a device loads it only when somebody chooses it. docs/GAME_CONTRACT.md, "Looks".
 */
import type { Color, Renderer } from '../../gl/types';
import type { CameraRig } from '../../gl3d/camera';
import type { Renderer3D } from '../../gl3d/types';
import type { Cast } from './cast';
import type { Layout, MazeLayout } from './layout';
import type { MeadowColors } from './meadow';
import type { Maze } from './rules';
import type { Texts } from './texts';

/** The colours of the garden itself, in both views. */
export interface GardenColors extends MeadowColors {
  /** Words written over the picture. */
  words: Color;
  shadow: Color;
  leafLight: Color;
  path: Color;
  pathAlt: Color;
  /** Glow lightened once, for the heart of a light or flower; never mixed per frame. */
  glowLight: Color;
  petal: Color;
  petalDark: Color;
  /** What grows on the hedges: small flowers, or mushrooms with their own light. */
  cap: Color;
  ink: Color;
}

export interface Skin {
  readonly cast: Cast;
  readonly colors: GardenColors;
  /** What changes in the sentences of a round. */
  readonly words: Partial<Texts>;
  /** The light around the player and ahead of it, in 3D: the brightest place of the picture, for an eye that tells no colours too. */
  readonly beam: Color;
  /** Begins the scene, then draws the place with the garden in it. `garden` draws the ground and the hedges, which never move: a model, made again for another `state`. */
  around(r3: Renderer3D, camera: CameraRig, room: Layout, maze: Maze, time: number, garden: (r3: Renderer3D) => void, state: object): void;
  /** The place from above, and nothing over the garden. */
  aroundFlat(r: Renderer, room: Layout, garden: MazeLayout, time: number): void;
}
