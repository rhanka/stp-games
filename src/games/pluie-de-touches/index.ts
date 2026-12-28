import type { GameModule } from '../../core/contract';
import { VIEW } from '../../note-highway/layout';
import { createHighway, highwayOptions } from '../../note-highway/round';
import { pianoBox } from './box';
import { piano } from './piano';
import { texts } from './texts';

const game: GameModule = {
  meta: {
    id: 'pluie-de-touches',
    ...texts,
    players: 1,
    fingers: 2,
    view: VIEW,
    wide: { height: VIEW.height },
    options: highwayOptions(),
    categories: ['adresse'],
    energy: 'calm',
    educational: true,
  },
  create: (ctx) => createHighway(ctx, piano),
  cover: { box: pianoBox },
};
export default game;
