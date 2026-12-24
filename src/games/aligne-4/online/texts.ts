/** What the round says when the other player is elsewhere. Each sentence of the turn fits on one line of the message at 360 px, or on two. */
import { spoken } from '../../../core/i18n';
import type { Player } from '../rules';

export const fr = {
  yourTurn: { 1: 'À toi de jouer, avec les Ronds.', 2: 'À toi de jouer, avec les Croix.' } as Record<Player, string>,
  /** With the disc of the other player, and their nickname. */
  theirTurn: (name: string, player: Player): string => `À ${name}, avec les ${player === 1 ? 'Ronds' : 'Croix'}.`,
  full: 'Cette colonne est pleine, il faut en choisir une autre.',
  notCounted: 'Ce coup n’a pas compté. Choisis de nouveau.',
  wonLine: 'Tu as aligné quatre jetons.',
  lostLine: (name: string): string => `${name} a aligné quatre jetons.`,
  drawLine: 'La grille est pleine, sans alignement de quatre jetons.',
};

export const en: typeof fr = {
  yourTurn: { 1: 'Your turn: you play the Circles.', 2: 'Your turn: you play the Crosses.' },
  theirTurn: (name, player) => `${name} to play, with the ${player === 1 ? 'Circles' : 'Crosses'}.`,
  full: 'This column is full. Choose another one.',
  notCounted: 'That move did not count. Choose again.',
  wonLine: 'You have four in a row.',
  lostLine: (name) => `${name} has four in a row.`,
  drawLine: 'The grid is full, and nobody has four in a row.',
};

export const texts = spoken({ fr, en });
