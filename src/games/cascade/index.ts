import type { GameModule } from '../../core/contract';
import { VIEW } from './layout';
import { createSession } from './session';

const game: GameModule = {
  meta: {
    id: 'cascade',
    title: { fr: 'Cascade', en: 'Cascade' },
    summary: {
      fr: 'Empilez des feuilles, des gouttes, des soleils et des pierres, puis regardez-les tomber en chaîne.',
      en: 'Stack up leaves, raindrops, suns and stones, then watch them tumble one after another.',
    },
    learning: {
      fr: 'Se repérer dans l’espace, imaginer une rotation et prévoir les effets d’une action.',
      en: 'Picturing how a shape turns, finding where it fits and guessing what happens next.',
    },
    rules: [
      {
        fr: 'Placez chaque pièce qui descend dans le puits.',
        en: 'Find a place in the well for each falling piece.',
      },
      {
        fr: 'Une ligne pleine disparaît.',
        en: 'A full row disappears.',
      },
      {
        fr: 'Cinq symboles pareils ou plus qui se touchent par un côté disparaissent aussi.',
        en: 'Five or more matching symbols that touch side by side disappear too.',
      },
      {
        fr: 'Ensuite, tout ce qui est en l’air tombe : une chaîne peut commencer et rapporte plus de points.',
        en: 'Then everything left in the air falls down. This can start a chain, which is worth more points.',
      },
      {
        fr: 'La partie se termine quand une nouvelle pièce n’a plus de place en haut.',
        en: 'The game ends when there is no room at the top for a new piece.',
      },
      {
        fr: 'Au doigt : touchez le puits pour tourner, glissez pour déplacer, lancez vers le bas pour poser. Les boutons font la même chose.',
        en: 'With a finger: tap the well to turn, slide to move, flick down to drop. The buttons do the same.',
      },
      {
        fr: 'Au clavier : flèches pour déplacer, descendre et tourner, Espace pour poser, X pour tourner dans l’autre sens.',
        en: 'With a keyboard: arrow keys to move, go down and turn, Space to drop, X to turn the other way.',
      },
    ],
    players: 1,
    view: VIEW,
    options: [
      {
        id: 'pace',
        label: { fr: 'Rythme', en: 'Pace' },
        choices: [
          { value: 'progressive', label: { fr: 'Progressif', en: 'Faster and faster' } },
          { value: 'calm', label: { fr: 'Calme, vitesse constante', en: 'Calm, always the same speed' } },
        ],
        default: 'progressive',
      },
    ],
  },
  create: (ctx) => createSession(ctx),
};

export default game;
