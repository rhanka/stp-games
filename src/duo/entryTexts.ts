/** What is read before the rest has come. */
import { spoken } from '../core/i18n';

export const fr = {
  play: 'Jouer avec un ami',
  loading: 'Un instant…',
  failed: 'Le jeu à deux n’a pas pu se charger. Vérifie la connexion.',
  again: 'Réessayer',
  back: 'Retour',
};

export const en: typeof fr = {
  play: 'Play with a friend',
  loading: 'One moment…',
  failed: 'The game for two could not load. Check the connection.',
  again: 'Try again',
  back: 'Back',
};

export const texts = spoken({ fr, en });
