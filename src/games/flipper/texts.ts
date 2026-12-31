/**
 * Every text that all the stories share, in French and in English. Those of one story are in `stories/`. Port of `docs/design/pinball/texts.mjs`, where the sentences with a number are
 * examples and the French is the formal one: here it says "tu".
 * A name of a step has 26 characters at most and a status 38; a goal, what is said when it is done and a step of the tutorial, 60.
 */
import { formatNumber, spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export type Lang = 'fr' | 'en';

export interface Common {
  readonly title: string;
  readonly summary: string;
  readonly learning: string;
  /** Of the recorded pieces, and of the instruments that play them. */
  readonly credits: { readonly music: string; readonly instruments: string };
  readonly rules: readonly Words[];
  /** Labels of the options `table`, `doigts` and `vue`, and of their choices. */
  readonly options: Readonly<Record<'table' | 'doigts' | 'cotes' | 'ensemble' | 'vue', string>>;
  /** Of the stories that players can choose, in this order, by the value of the option. */
  readonly tables: Readonly<Record<string, string>>;
  /** Launcher, left, right, goal, push, story bonus. `keys`: the same gesture with the keyboard. */
  readonly tutorial: readonly { readonly text: string; readonly keys?: string }[];
  readonly status: {
    ready(ball: number, balls: number): Words;
    step(name: string, done: number, of: number): string;
    readonly saved: string;
    /** After a ball is lost: how many are left, with the one that comes. */
    lost(left: number): string;
    /** The launcher was let go, and the ball still waits for the pictures. */
    readonly soon: string;
  };
  storyBonus(points: number): string;
  /** `name`: step where the last ball was lost. */
  ended(name: string): string;
  /** Shown when several balls start playing together, by table id. */
  readonly loose: Readonly<Record<string, string>>;
  readonly final: Readonly<Record<string, string>>;
  readonly commonFinal: string;
}
export interface StepText {
  readonly name: string;
  /** A list when the goals come one after the other and need their own sentence. */
  readonly goal: string | readonly string[];
  /** Said when the step is over. The last step has none: `told` is said instead. */
  readonly done?: string;
}
export interface Story { readonly title: string; readonly from: string; readonly steps: Readonly<Record<string, StepText>>; readonly told: string }

export const fr: Common = {
  title: 'Flipper des histoires',
  summary: 'Une histoire à raconter avec deux flippers, une balle, puis plusieurs.',
  learning: 'Viser, attendre le bon moment, suivre une histoire jusqu’au bout.',
  credits: { music: 'Musiques du flipper · CC BY-NC 4.0', instruments: 'Versilian Studios, Karoryfer, FreePats et autres · CC0 1.0' },
  rules: [
    ['Tire le lanceur vers le bas, puis lâche.', 'Garde la flèche du bas appuyée, puis lâche : la balle part.'],
    [
      'Touche la moitié gauche ou la moitié droite : le flipper de ce côté se lève.',
      'Flèche gauche ou flèche droite : le flipper de ce côté se lève. Espace lève les deux.',
    ],
    'La flèche ambre montre le but du moment.',
    'Enchaîne des tirs différents : ×2, ×3, jusqu’à ×5.',
    'Après 90 secondes de jeu, une balle attend en haut de la rampe. Monte la libérer !',
    'À plusieurs balles, la flèche violette montre le trésor.',
    'Une balle ne se perd qu’entre les deux flippers.',
    'Une balle perdue juste après le lancement revient.',
    'Termine l’histoire pour gagner une étoile et des points bonus, puis recommence pour un bonus plus gros.',
    'La partie se termine quand tu perds ta dernière balle.',
    ['', 'Au clavier, la touche V passe de la 3D à la 2D, sans arrêter la partie.'],
  ],
  options: {
    table: 'Histoire',
    doigts: 'Flippers', cotes: 'Un flipper par côté', ensemble: 'Les deux flippers ensemble', vue: 'Vue',
  },
  tables: { 'ile-au-tresor': 'L’Île au trésor', 'vingt-mille-lieues': 'Vingt mille lieues sous les mers', 'tour-du-monde': 'Le Tour du monde en 80 jours', odyssee: 'L’Odyssée', 'neuf-mondes': 'Les Neuf Mondes', 'mille-et-une-nuits': 'Les Mille et Une Nuits' },
  tutorial: [
    { text: 'Tire vers le bas, puis lâche.', keys: 'Garde la flèche du bas appuyée, puis lâche.' },
    { text: 'Touche à gauche : le flipper gauche se lève.', keys: 'Flèche gauche : le flipper gauche se lève.' },
    { text: 'Touche à droite : le flipper droit se lève.', keys: 'Flèche droite : le flipper droit se lève.' },
    { text: 'Touche l’écran : la balle part vers la flèche ambre.', keys: 'Appuie sur Espace : elle part vers la flèche ambre.' },
    { text: 'Glisse vers le haut : la table bouge un peu.', keys: 'Flèche du haut : la table bouge un peu.' },
    { text: 'Termine l’histoire et rejoue-la pour un plus gros bonus.' },
  ],
  status: {
    ready: (ball, balls) => [`Balle ${ball} sur ${balls}. Tire, puis lâche !`, `Balle ${ball} sur ${balls}. Tiens la flèche du bas.`],
    step: (name, done, of) => `${name} : ${done} sur ${of}`,
    saved: 'La balle revient !',
    lost: (left) => (left > 1 ? `Il reste ${left} balles.` : 'Dernière balle.'),
    soon: 'La balle part dans un instant.',
  },
  storyBonus: (points) => `Histoire terminée ! +${formatNumber(points)}`,
  ended: (name) => `La dernière balle est partie, à l’étape « ${name} ».`,
  loose: {
    'ile-au-tresor': 'À l’abordage, toutes les balles !',
    'vingt-mille-lieues': 'Les balles plongent ensemble !',
    'tour-du-monde': 'Tous les voyageurs en route !',
    odyssee: 'Tout l’équipage aux rames !',
    'neuf-mondes': 'Les balles courent sur le pont !',
    'mille-et-une-nuits': 'Toutes les balles sur le tapis !',
  },
  final: {
    'ile-au-tresor': 'Le partage du trésor',
    'vingt-mille-lieues': 'Retour à l’air libre',
    'tour-du-monde': 'Le jour gagné',
    odyssee: 'Le festin d’Ithaque',
    'neuf-mondes': 'La fête des neuf mondes',
    'mille-et-une-nuits': 'La mille et deuxième nuit',
  },
  commonFinal: 'Le grand final',
};
export const en: Common = {
  title: 'Storybook Pinball',
  summary: 'A story to tell with two flippers, one ball, then several.',
  learning: 'Aim, wait for the right moment, follow a story to its end.',
  credits: { music: 'Pinball music · CC BY-NC 4.0', instruments: 'Versilian Studios, Karoryfer, FreePats and others · CC0 1.0' },
  rules: [
    ['Pull the launcher down, then let go.', 'Hold the down arrow, then let go: the ball leaves.'],
    [
      'Touch the left half or the right half: the flipper on that side rises.',
      'Left arrow or right arrow: the flipper on that side rises. Space raises both.',
    ],
    'The amber arrow shows the goal of the moment.',
    'Link different shots: ×2, ×3, up to ×5.',
    'After 90 seconds of play, a ball waits at the top of the ramp. Shoot up the ramp to free it!',
    'With several balls, the treasure shines violet.',
    'A ball is lost only between the two flippers.',
    'A ball lost just after launch comes back.',
    'Finish the story to earn a star and bonus points, then play it again for a bigger bonus.',
    'The round ends when you lose your last ball.',
    ['', 'The V key goes from 3D to 2D, without ending the round.'],
  ],
  options: {
    table: 'Story',
    doigts: 'Flippers', cotes: 'One flipper on each side', ensemble: 'Both flippers together', vue: 'View',
  },
  tables: { 'ile-au-tresor': 'Treasure Island', 'vingt-mille-lieues': 'Twenty Thousand Leagues Under the Seas', 'tour-du-monde': 'Around the World in Eighty Days', odyssee: 'The Odyssey', 'neuf-mondes': 'The Nine Worlds', 'mille-et-une-nuits': 'The Thousand and One Nights' },
  tutorial: [
    { text: 'Pull down, then let go.', keys: 'Hold the down arrow, then let go.' },
    { text: 'Touch the left side: the left flipper rises.', keys: 'Left arrow: the left flipper rises.' },
    { text: 'Touch the right side: the right flipper rises.', keys: 'Right arrow: the right flipper rises.' },
    { text: 'Touch the screen: the ball goes to the amber arrow.', keys: 'Press Space: it goes to the amber arrow.' },
    { text: 'Swipe up: the table moves a little.', keys: 'Up arrow: the table moves a little.' },
    { text: 'Finish the story and play it again for a bigger bonus.' },
  ],
  status: {
    ready: (ball, balls) => [`Ball ${ball} of ${balls}. Pull, then let go!`, `Ball ${ball} of ${balls}. Hold the down arrow.`],
    step: (name, done, of) => `${name}: ${done} of ${of}`,
    saved: 'The ball comes back!',
    lost: (left) => (left > 1 ? `${left} balls left.` : 'Last ball.'),
    soon: 'The ball leaves in a moment.',
  },
  storyBonus: (points) => `Story complete! +${formatNumber(points)}`,
  ended: (name) => `The last ball has gone, at the step “${name}”.`,
  loose: {
    'ile-au-tresor': 'All aboard, every ball!',
    'vingt-mille-lieues': 'The balls dive together!',
    'tour-du-monde': 'All the travellers set off!',
    odyssee: 'The whole crew at the oars!',
    'neuf-mondes': 'The balls run on the bridge!',
    'mille-et-une-nuits': 'Every ball onto the carpet!',
  },
  final: {
    'ile-au-tresor': 'Sharing the treasure',
    'vingt-mille-lieues': 'Back to the open air',
    'tour-du-monde': 'The day gained',
    odyssee: 'The feast of Ithaca',
    'neuf-mondes': 'Feast of the nine worlds',
    'mille-et-une-nuits': 'Night one thousand and two',
  },
  commonFinal: 'The grand finale',
};

export const texts = spoken({ fr, en });
