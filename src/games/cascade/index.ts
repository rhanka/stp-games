import type { GameModule } from '../../core/contract';
import { VIEW } from './layout';
import { createSession } from './session';

const game: GameModule = {
  meta: {
    id: 'cascade',
    title: 'Cascade',
    summary: 'Empile des feuilles, des gouttes, des soleils et des pierres, puis regarde-les tomber en chaîne.',
    learning: 'Se repérer dans l’espace, imaginer une rotation et prévoir les effets d’une action.',
    rules: [
      'Place chaque pièce qui descend dans le puits.',
      'Le contour en pointillé montre où la pièce va se poser.',
      'Une ligne pleine disparaît.',
      'Cinq symboles pareils ou plus qui se touchent par un côté disparaissent aussi.',
      'Ensuite, tout ce qui est en l’air tombe : une chaîne peut commencer et rapporte plus de points.',
      'La partie se termine quand une nouvelle pièce n’a plus de place en haut.',
      [
        'Au doigt : touche le puits pour tourner, glisse pour déplacer, lance vers le bas pour poser. Les boutons font la même chose.',
        'Au clavier : flèches pour déplacer, descendre et tourner, Espace pour poser, X pour tourner dans l’autre sens.',
      ],
    ],
    players: 1, // no `hands`: a finger holds a button while a key turns the piece, and a gesture never goes on to the next piece
    view: VIEW,
    // The pieces fall faster and faster, and a full well is the only end.
    energy: 'very-lively',
    endless: true,
    options: [
      {
        id: 'pace',
        label: 'Rythme',
        choices: [
          { value: 'progressive', label: 'Progressif' },
          { value: 'calm', label: 'Calme, vitesse constante', energy: 'lively' },
        ],
        default: 'progressive',
      },
    ],
  },
  create: (ctx) => createSession(ctx),
};

export default game;
