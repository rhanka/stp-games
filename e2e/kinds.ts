// What a game shows, which the short check has to know before any page is open. Read from its files: no list of names. catalogue.unit.ts compares it with
// the game itself, so that a kind that the short check does not know is refused there.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { directory } from './catalogue.ts';
import { pathsIn } from './graph.ts';

/** 'canvas': a board or a scene that is played by itself. 'story': a picture, and under it the texts and the buttons of src/narrative/. */
export type Kind = 'canvas' | 'story';

export function kindOf(id: string): Kind {
  const paths = pathsIn(`src/games/${id}/index.ts`, readFileSync(join(directory, id, 'index.ts'), 'utf8'));
  return paths.some(({ path }) => /^src\/narrative\/game(\.ts)?$/.test(path)) ? 'story' : 'canvas';
}
