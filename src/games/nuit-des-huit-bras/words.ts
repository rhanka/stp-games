/** What is said on the screens that come in later.ts, in both languages: texts.ts goes with the start of the game. */
import { spoken } from '../../core/i18n';

export const fr = {
  begin: 'La mer monte ! Une lampe allumée la fait descendre',
  near: 'L’eau touche ta marche : monte !',
  down: (left: number) => (left > 1 ? `La mer redescend, encore ${left} lampes` : 'La mer redescend, encore une lampe'),
  arms: 'Ces bras te portent, ta flamme les brûle : avance !',
  hot: 'Le bras tremble : saute !',
  loose: 'Un bras trop chaud lâche, puis il revient',
};
export const en: typeof fr = {
  begin: 'The sea is rising! A lit lamp makes it go down',
  near: 'The water is at your step: climb!',
  down: (left) => (left > 1 ? `The sea goes down, ${left} lamps to go` : 'The sea goes down, one lamp to go'),
  arms: 'These arms carry you, your flame burns them: move!',
  hot: 'The arm trembles: jump!',
  loose: 'An arm that is too hot lets go, then comes back',
};
export const words = spoken({ fr, en });
