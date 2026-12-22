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
  caught: (name: string) => string;
  respawn: string;
  waveClear: string;
  /** The small label over the maze, for example "Vague 2/3". */
  waveLabel: (wave: number, total: number) => string;
  wonStatus: string;
  lostStatus: string;
  wonOutcome: string;
  lostOutcome: (collected: number, score: number) => string;
  mothNames: Record<MothKind, string>;
}

export const fr: Texts = {
  ready: 'Glisse ou flèche pour partir.',
  hint: 'Glisse ou flèche pour partir',
  lightsLeft: (count) => (count === 1 ? '1 luciole à trouver.' : `${count} lucioles à trouver.`),
  bonusStart: 'Fleur du soir : les phalènes dorment !',
  bonusEnd: 'Les phalènes se réveillent.',
  caught: (name) => `${name} t’a rattrapé !`,
  respawn: 'Ouf ! On repart doucement.',
  waveClear: 'Jardin illuminé, bravo !',
  waveLabel: (wave, total) => `Vague ${wave}/${total}`,
  wonStatus: 'Le jardin brille tout entier !',
  lostStatus: 'La nuit douce pour tout le monde.',
  wonOutcome: 'Le jardin brille de mille feux : claire comme une luciole, tu as tout ramassé.',
  lostOutcome: (collected, score) =>
    collected === 1
      ? `Les phalènes sont trop rapides ce soir. Tu as ramassé 1 luciole pour ${score} points : le jardin t’attend demain.`
      : `Les phalènes sont trop rapides ce soir. Tu as ramassé ${collected} lucioles pour ${score} points : le jardin t’attend demain.`,
  mothNames: { keeper: 'Margot', tracker: 'Oscar', roamer: 'Rosalie', lurker: 'Mira' },
};

export const en: Texts = {
  ready: 'Swipe or arrow to set off.',
  hint: 'Swipe or arrow to set off',
  lightsLeft: (count) => (count === 1 ? '1 firefly to find.' : `${count} fireflies to find.`),
  bonusStart: 'Evening flower: the moths are asleep!',
  bonusEnd: 'The moths are waking up.',
  caught: (name) => `${name} caught you!`,
  respawn: 'Phew! Off we go, gently.',
  waveClear: 'The garden glows. Well done!',
  waveLabel: (wave, total) => `Wave ${wave}/${total}`,
  wonStatus: 'The whole garden glows!',
  lostStatus: 'A soft night for everyone.',
  wonOutcome: 'The garden sparkles with a thousand lights: bright as a firefly, you gathered them all.',
  lostOutcome: (collected, score) =>
    collected === 1
      ? `The moths were too quick tonight. You gathered 1 firefly for ${score} points: the garden waits for you tomorrow.`
      : `The moths were too quick tonight. You gathered ${collected} fireflies for ${score} points: the garden waits for you tomorrow.`,
  mothNames: { keeper: 'Margot', tracker: 'Oscar', roamer: 'Rosie', lurker: 'Mira' },
};
