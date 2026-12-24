import { spoken } from '../core/i18n';
import type { Side } from './shadow';

// Each text will be recorded: whole sentences, one after the other, the one with a number alone.

const fr = {
  outline: 'Le contour en mots',
  shadow: 'L’ombre en mots',
  filled: (percent: number) => `Rempli à ${percent} %`,
  better: 'C’est mieux.',
  worse: 'C’est moins bien.',
  same: 'C’est pareil.',
  empty: (side: Side | 'all') => `Il manque de l’ombre ${{ all: 'partout', left: 'à gauche', right: 'à droite', top: 'en haut', bottom: 'en bas' }[side]}.`,
  beyond: (side: Side) => `L’ombre dépasse ${{ left: 'à gauche', right: 'à droite', top: 'en haut', bottom: 'en bas' }[side]}.`,
  found: (shape: string) => `La forme est remplie. C’est ${shape} !`,
};
const en: typeof fr = {
  outline: 'The outline in words',
  shadow: 'The shadow in words',
  filled: (percent) => `${percent}% filled`,
  better: 'That is better.',
  worse: 'That is not as good.',
  same: 'That is the same.',
  empty: (side) => `Some shadow is missing ${{ all: 'everywhere', left: 'on the left', right: 'on the right', top: 'at the top', bottom: 'at the bottom' }[side]}.`,
  beyond: (side) => `The shadow goes too far ${{ left: 'on the left', right: 'on the right', top: 'at the top', bottom: 'at the bottom' }[side]}.`,
  found: (shape) => `The shape is filled. It is ${shape}!`,
};
export const texts = spoken({ fr, en });
