import type { GameModule } from '../../core/contract';
import { VIEW } from '../../note-highway/layout';
import { createHighway, highwayOptions } from '../../note-highway/round';
import { guitarBox } from './box';
import { FIFTH_END_HOLD, guitar } from './guitar';
import { guitarOption, texts } from './texts';

const game: GameModule = {
  meta: {
    id: 'cordes-d-ambre',
    ...texts,
    credits: [
      { text: 'Geoff’s Guitar DI', href: 'https://github.com/gwaggott/geoffs-guitar-di/releases/tag/v1.0' },
      { text: 'GuitarSet', href: 'https://doi.org/10.5281/zenodo.3371780' },
      { text: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/' },
    ],
    players: 1,
    fingers: 2,
    view: VIEW,
    wide: { height: VIEW.height },
    options: [...highwayOptions(), guitarOption],
    categories: ['adresse'],
    energy: 'calm',
    educational: true,
  },
  create: (ctx) => createHighway(ctx, (tones) => guitar(tones, ctx.options.guitar === 'acoustic'),
    ctx.options.piece === 'fifth' ? FIFTH_END_HOLD : undefined),
  cover: { box: guitarBox },
};
export default game;
