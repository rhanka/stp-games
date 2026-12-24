/** Every sentence of the game, in French and in English with the same keys. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Level } from './rules';

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  optionLevel: string;
  levels: Readonly<Record<Level, string>>;
  optionView: string;
  /** The names of the tunes, in order: each brings one more friend. */
  tunes: readonly string[];
  start: string;
  jump: string;
  /** For the first note, and those that follow. */
  good: string;
  quicker: string;
  slower: string;
  trip: string;
  /** The rope now waits longer at the feet. */
  kinder: string;
  /** A tune is over: its stars, and somebody comes. */
  sung: (stars: number) => string;
  damaged: string;
  resumed: (tune: string) => string;
  won: (stars: number, most: number) => string;
  tutorial: readonly { readonly text: string; readonly keys: string }[];
}

export const fr: Texts = {
  title: 'La corde à sauter',
  summary: 'Saute quand la corde arrive : chaque saut joue une note, et l’air se chante avec les pieds.',
  learning: 'Suivre un rythme avec les yeux et les oreilles, et sauter au bon moment.',
  rules: [
    ['Touche l’écran pour sauter quand la corde arrive aux pieds.', 'Appuie sur Entrée ou Espace pour sauter quand la corde arrive aux pieds.'],
    'Le tapis s’allume : c’est le moment de sauter.',
    'Chaque saut réussi joue une note de l’air.',
    'La corde touche les pieds ? On rit, et on reprend à la même note.',
    'Il y a six airs. À chaque air, un ami de plus vient sauter.',
  ],
  optionLevel: 'Corde',
  levels: { facile: 'Tranquille', moyen: 'Qui change', difficile: 'Pressée' },
  optionView: 'Vue',
  tunes: ['L’air de la cour', 'L’air de la pluie', 'L’air des canards', 'L’air de la colline', 'L’air des lampions', 'L’air de la fête'],
  start: 'Touche pour lancer la corde.',
  jump: 'Saute quand le tapis s’allume !',
  good: 'Oui ! Chaque saut joue une note.',
  quicker: 'Attention, plus vite !',
  slower: 'Attention, plus doucement !',
  trip: 'Oups, la corde ! On reprend quand tu veux.',
  kinder: 'La corde va t’attendre un peu. On reprend ?',
  sung: (stars) => `${stars === 3 ? 'Magnifique' : stars === 2 ? 'Très joli' : 'Tout l’air est joué'} ! Un ami arrive pour l’air suivant.`,
  damaged: 'Ta partie était abîmée. On en commence une neuve !',
  resumed: (tune) => `On reprend avec « ${tune} ». Lance la corde !`,
  won: (stars, most) => `Les six airs sont joués, et tous les amis ont sauté ! ${stars} étoiles sur ${most}.`,
  tutorial: [
    { text: 'Touche pour lancer la corde.', keys: 'Au clavier : Entrée lance la corde.' },
    { text: 'Le tapis s’allume : touche pour sauter.', keys: 'Le tapis s’allume : Entrée pour sauter.' },
    { text: 'Un saut, une note ! Et la corde revient…', keys: 'Un saut, une note ! Et la corde revient…' },
  ],
};

export const en: Texts = {
  title: 'Jump Rope',
  summary: 'Jump when the rope comes: each jump plays a note, and your feet play the tune.',
  learning: 'Following a beat with eyes and ears, and jumping at the right moment.',
  rules: [
    ['Tap the screen to jump when the rope comes to the feet.', 'Press Enter or Space to jump when the rope comes to the feet.'],
    'The mat lights up: this is the moment to jump.',
    'Each good jump plays a note of the tune.',
    'Does the rope touch the feet? Everybody laughs, and the tune goes on from the same note.',
    'There are six tunes. With each tune, one more friend comes to jump.',
  ],
  optionLevel: 'Rope',
  levels: { facile: 'Quiet', moyen: 'Changing', difficile: 'In a hurry' },
  optionView: 'View',
  tunes: ['The Schoolyard Tune', 'The Rain Tune', 'The Duck Tune', 'The Hill Tune', 'The Lantern Tune', 'The Party Tune'],
  start: 'Tap to start the rope.',
  jump: 'Jump when the mat lights up!',
  good: 'Yes! Each jump plays a note.',
  quicker: 'Look out, quicker!',
  slower: 'Look out, slower!',
  trip: 'Oops, the rope! Go on when you like.',
  kinder: 'The rope will wait for you a little. Shall we go on?',
  sung: (stars) => `${stars === 3 ? 'Wonderful' : stars === 2 ? 'Very nice' : 'The whole tune is played'}! A friend is coming for the next tune.`,
  damaged: 'Your game was damaged. Let’s start a new one!',
  resumed: (tune) => `We go on with “${tune}”. Start the rope!`,
  won: (stars, most) => `All six tunes are played, and every friend has jumped! ${stars} stars out of ${most}.`,
  tutorial: [
    { text: 'Tap to start the rope.', keys: 'Keyboard: Enter starts the rope.' },
    { text: 'The mat lights up: tap to jump.', keys: 'The mat lights up: Enter to jump.' },
    { text: 'One jump, one note! And the rope comes back…', keys: 'One jump, one note! And the rope comes back…' },
  ],
};

export const texts = spoken({ fr, en });
