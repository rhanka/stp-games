/** What the night forest says in place of the words of the garden: see texts.ts. */
import { spoken } from '../../core/i18n';

export const words = spoken({
  fr: {
    lightsLeft: (count: number) => (count === 1 ? '1 étincelle à trouver.' : `${count} étincelles à trouver.`),
    bonusStart: 'Fleur du soir : la forêt s’endort !',
    bonusEnd: 'La forêt se réveille.',
    caught: (name: string) => `${name} t’a rattrapé !`,
    soon: 'Le drone part dans un instant.',
    respawn: 'Le drone redécolle.',
    waveClear: 'Clairière vidée. Suivante !',
    wonStatus: 'Toute la forêt est explorée !',
    lostStatus: 'Le drone rentre à la base.',
    wonOutcome: 'Mission accomplie : le drone a ramassé toutes les étincelles de la forêt.',
    lostOutcome: (collected: number, score: number) =>
      `Le drone rapporte ${collected} étincelle${collected > 1 ? 's' : ''}, pour ${score} point${score > 1 ? 's' : ''}. La forêt était bien gardée.`,
    mothNames: { keeper: 'Vesper', tracker: 'Cobalt', roamer: 'Suie', lurker: 'Ronce' },
  },
  en: {
    lightsLeft: (count: number) => (count === 1 ? '1 spark to find.' : `${count} sparks to find.`),
    bonusStart: 'Evening flower: the forest sleeps!',
    bonusEnd: 'The forest is waking up.',
    caught: (name: string) => `${name} caught you!`,
    soon: 'The drone leaves in a moment.',
    respawn: 'The drone takes off again.',
    waveClear: 'Clearing done. Next one!',
    wonStatus: 'The whole forest is explored!',
    lostStatus: 'The drone goes back to base.',
    wonOutcome: 'Mission complete: the drone gathered every spark of the forest.',
    lostOutcome: (collected: number, score: number) =>
      `The drone brings back ${collected} spark${collected === 1 ? '' : 's'}, for ${score} point${score === 1 ? '' : 's'}. The forest was well guarded.`,
    mothNames: { keeper: 'Vesper', tracker: 'Cobalt', roamer: 'Soot', lurker: 'Bramble' },
  },
});
