/**
 * Every sentence shown or announced by the game, in French and in English.
 * Each status sentence fits on one line of the status area at 360 px: MAX_STATUS characters at most.
 */
import type { MothKind } from './rules';

export const MAX_STATUS = 38;

export interface Texts {
  ready: string;
  hint: string;
  lightsLeft: (count: number) => string;
  bonusStart: string;
  bonusEnd: string;
  mothEaten: (points: number) => string;
  caught: (name: string) => string;
  respawn: string;
  waveClear: string;
  waveStart: (wave: number) => string;
  wonStatus: string;
  lostStatus: string;
  wonOutcome: string;
  lostOutcome: (collected: number, score: number) => string;
  mothNames: Record<MothKind, string>;
}

export const fr: Texts = {
  ready: 'Glisse ou flèche pour partir.',
  hint: 'Glisse ou flèche pour partir',
  lightsLeft: (count) => `${count} lucioles à trouver.`,
  bonusStart: 'Fleur de lune : phalènes endormies !',
  bonusEnd: 'Les phalènes se réveillent.',
  mothEaten: (points) => `Phalène attrapée : +${points} !`,
  caught: (name) => `${name} t’a rattrapé !`,
  respawn: 'Ouf ! On repart doucement.',
  waveClear: 'Jardin illuminé, bravo !',
  waveStart: (wave) => `Vague ${wave} : le jardin respire.`,
  wonStatus: 'Le jardin brille tout entier !',
  lostStatus: 'Les phalènes dorment enfin.',
  wonOutcome: 'Le jardin brille de mille feux : claire comme une luciole, tu as tout ramassé.',
  lostOutcome: (collected, score) =>
    `Les phalènes sont trop rapides ce soir. Tu as ramassé ${collected} lucioles pour ${score} points : le jardin t’attend demain.`,
  mothNames: { direct: 'Jeanne', ambush: 'Gaspard', wander: 'Rosalie', shy: 'Léopold' },
};

export const en: Texts = {
  ready: 'Swipe or arrow to set off.',
  hint: 'Swipe or arrow to set off',
  lightsLeft: (count) => `${count} fireflies to find.`,
  bonusStart: 'Moon flower: the moths are sleepy!',
  bonusEnd: 'The moths are waking up.',
  mothEaten: (points) => `Moth caught: +${points}!`,
  caught: (name) => `${name} caught you!`,
  respawn: 'Phew! Off we go, gently.',
  waveClear: 'The garden glows. Well done!',
  waveStart: (wave) => `Wave ${wave}: the garden breathes.`,
  wonStatus: 'The whole garden glows!',
  lostStatus: 'The moths are asleep at last.',
  wonOutcome: 'The garden sparkles with a thousand lights: bright as a firefly, you gathered them all.',
  lostOutcome: (collected, score) =>
    `The moths were too quick tonight. You gathered ${collected} fireflies for ${score} points: the garden waits for you tomorrow.`,
  mothNames: { direct: 'June', ambush: 'Gus', wander: 'Rosie', shy: 'Leo' },
};
