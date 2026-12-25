/** What is said on the screens that come in later.ts, in both languages: texts.ts goes with the start of the game. */
import { spoken } from '../../core/i18n';

export const fr = {
  begin: 'La mer monte ! Une lampe allumée la fait descendre',
  near: 'L’eau touche ta marche : monte !',
  down: (left: number) => (left > 1 ? `La mer redescend, encore ${left} lampes` : 'La mer redescend, encore une lampe'),
};
export const en: typeof fr = {
  begin: 'The sea is rising! A lit lamp makes it go down',
  near: 'The water is at your step: climb!',
  down: (left) => (left > 1 ? `The sea goes down, ${left} lamps to go` : 'The sea goes down, one lamp to go'),
};
export const words = spoken({ fr, en });
