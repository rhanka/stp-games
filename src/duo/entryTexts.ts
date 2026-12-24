/** The button of the page of a game: before, while the rest comes, and when it has not come. */
import { spoken } from '../core/i18n';

export const fr = { play: 'Jouer avec un ami', loading: 'Un instant…', failed: 'Pas de connexion. Réessayer' };

export const en: typeof fr = { play: 'Play with a friend', loading: 'One moment…', failed: 'No connection. Try again' };

export const texts = spoken({ fr, en });
