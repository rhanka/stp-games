import type { GameModule } from '../../core/contract';
import { VIEW } from './layout';
import { createSession } from './session';
import { texts } from './texts';

const game: GameModule = {
  meta: {
    id: 'cascade',
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    players: 1, // no `hands`: a finger holds a button while a key turns the piece, and a gesture never goes on to the next piece
    view: VIEW,
    // The pieces fall faster and faster, and a full well is the only end.
    energy: 'very-lively',
    endless: true,
    options: [
      {
        id: 'pace',
        label: texts.pace.label,
        choices: [
          { value: 'progressive', label: texts.pace.progressive },
          { value: 'calm', label: texts.pace.calm, energy: 'lively' },
        ],
        default: 'progressive',
      },
    ],
  },
  create: (ctx) => createSession(ctx),
};

export default game;
