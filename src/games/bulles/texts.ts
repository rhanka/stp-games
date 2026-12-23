/** Every text of the game, twice, with the same keys. French is in use. A status has 45 characters at most and a tip 55, for the shell. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Difficulty, Failure, Mode } from './rules';

/** Names of the six creatures, singular then plural. */
type Creature = readonly [one: string, many: string];

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  options: { mode: string; stage: string; level: string; view: string };
  modes: Record<Mode, string>;
  levels: Record<Difficulty, string>;
  stages: string[];
  creatures: Creature[];
  /** What each reef teaches, in the order of `LEVELS`. */
  tips: string[];
  endlessTip: string;
  /** The state of the round, 45 characters at most like the news below: the shell shows a tip under it. */
  state: (level: number, left: number) => string;
  stateTide: (level: number, left: number, high: boolean, shots: number) => string;
  stateEndless: (shots: number) => string;
  /** Short name of the reef, over the scene. */
  place: (level: number) => string;
  endless: string;
  /** Under the shells that count the shots, 10 characters at most. */
  dial: { low: string; high: string; reef: string };
  freed: (creature: number, count: number) => string;
  fell: (count: number, points: number) => string;
  landed: string;
  swapped: string;
  noSwap: string;
  high: string;
  low: string;
  descended: string;
  cleared: (points: number) => string;
  retry: Record<Failure, string>;
  won: (freed: number) => string;
  lost: Record<Failure, string>;
  finished: (freed: number, rows: number) => string;
  /** Drawn over the scene for a moment. */
  banner: { cleared: string; retry: string; won: string; over: string };
  tutorial: { text: string; keys?: string }[];
}

const some = (one: string, many: string) => (count: number) => `${count} ${count > 1 ? many : one}`;
const bubbles = some('bulle', 'bulles');
const shotsFr = some('tir', 'tirs');

export const fr: Texts = {
  title: 'Les bulles du lagon',
  summary: 'Avec Lontra la loutre, vise au lance-bulles et rends au lagon les petites bêtes accrochées au récif.',
  learning: 'Estimer un angle et un rebond, prévoir une chute et choisir le bon moment.',
  rules: [
    'Glisse le doigt pour viser, puis lâche pour tirer. Toucher un endroit tire droit dessus.',
    'Trois bêtes pareilles, ou plus, qui se touchent : leurs bulles éclatent.',
    'Ce qui ne tient plus au récif tombe à l’eau. Plus la grappe est longue, plus elle rapporte.',
    'Les pointillés montrent le chemin exact, avec les rebonds. Au niveau Difficile, ils s’arrêtent en route.',
    'Touche la bulle du panier, à gauche, pour l’échanger.',
    'La palourde n’éclate pas : fais tomber ce qui la tient.',
    'Quand la marée est haute, le récif est plus près. Les coquillages comptent les tirs avant qu’elle tourne.',
    'Un courant pousse toutes les bulles du même côté. Les pointillés en tiennent compte.',
    'Vide le récif avant ton panier, sans laisser de bulle sous la ligne d’écume.',
    'Sans fin : le récif descend d’un rang tous les quelques tirs, puis de plus en plus souvent.',
    'Au niveau Facile, Lontra choisit des bulles utiles.',
    ['', 'Au clavier : flèches gauche et droite pour viser, Entrée pour tirer, X ou bas pour échanger.'],
  ],
  options: { mode: 'Partie', stage: 'Escale', level: 'Niveau', view: 'Vue' },
  modes: { voyage: 'Voyage, 5 récifs', sansfin: 'Sans fin' },
  levels: { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' },
  stages: ['1. La crique', '2. Les ricochets', '3. La marée', '4. Les courants', '5. Le large', '6. Le grand récif'],
  creatures: [
    ['crabe', 'crabes'], ['étoile', 'étoiles'], ['méduse', 'méduses'], ['poisson', 'poissons'], ['tortue', 'tortues'], ['oursin', 'oursins'],
    ['palourde', 'palourdes'],
  ],
  tips: [
    'Vise deux bêtes pareilles : à trois, elles éclatent.',
    'Tire à gauche, à droite : chaque bête a son côté.',
    'Coupe en haut : tout ce qui pend tombe à l’eau.',
    'Cette bulle ne sert pas encore ? Touche le panier.',
    'Une seule bulle bien placée fait tomber la grappe.',
    'Le passage est bouché ? Fais rebondir à gauche.',
    'Cette fois, le bord de droite t’aide.',
    'Vise le bord plus haut : la bulle repart plus haut.',
    'Un bord pour chaque côté, le milieu pour le reste.',
    'La palourde n’éclate pas : fais tomber ce qui la tient.',
    'Compte les coquillages : la marée va monter.',
    'Vide le bas avant la marée haute.',
    'À marée haute, vise plus à plat pour toucher les bords.',
    'La marée tourne vite : garde un tir facile.',
    'Fais tomber les palourdes avant la marée haute.',
    'Le courant pousse à droite : vise un peu à gauche.',
    'Le courant pousse à gauche : suis les pointillés.',
    'Deux courants contraires : la bulle fait un S.',
    'Rebond et courant : le bord change le départ.',
    'Laisse le courant porter la bulle derrière la grappe.',
    'Prépare une paire, le prochain tir la complète.',
    'Range la bulle inutile près de ses pareilles.',
    'Ouvre le milieu avant les côtés.',
    'Le courant et la marée : regarde les deux.',
    'Des rayures en biais : coupe la plus haute.',
    'Cherche ce qui tient le plus de bulles.',
    'Un S de courant, et des palourdes à faire tomber.',
    'Les poissons du haut tiennent presque tout.',
    'Garde une bulle en réserve dans le panier.',
    'Tout le lagon à la fois : prends ton temps.',
  ],
  endlessTip: 'Le récif descend : garde de la place sous lui.',
  state: (level, left) => `Récif ${level} : ${bubbles(left)} à tirer`,
  stateTide: (level, left, high, shots) => `Récif ${level} : ${bubbles(left)}, marée ${high ? 'basse' : 'haute'} dans ${shotsFr(shots)}`,
  stateEndless: (shots) => `Sans fin : le récif descend dans ${shotsFr(shots)}`,
  place: (level) => `Récif ${level}`,
  endless: 'Sans fin',
  dial: { low: 'marée basse', high: 'marée haute', reef: 'le récif' },
  freed: (creature, count) => `${count} ${fr.creatures[creature][1]} à l’eau !`,
  fell: (count, points) => (count > 1 ? `La grappe tombe : ${count} bulles, ${points} points !` : `Une bulle tombe : ${points} points !`),
  landed: 'La bulle s’accroche au récif.',
  swapped: 'Bulles échangées.',
  noSwap: 'Le panier est vide.',
  high: 'Marée haute : le récif se rapproche.',
  low: 'Marée basse : le récif s’éloigne.',
  descended: 'Le récif descend.',
  cleared: (points) => (points > 0 ? `Récif vide ! Bulles gardées : ${points} points.` : 'Récif vide, bravo !'),
  retry: {
    basket: 'Panier vide : on recommence ce récif.',
    line: 'L’écume est touchée : on recommence.',
  },
  won: (freed) => `Cinq récifs vidés, ${freed} bêtes rendues au lagon.`,
  lost: {
    basket: 'Le panier est vide et le récif tient encore.',
    line: 'Une bulle a passé la ligne d’écume.',
  },
  finished: (freed, rows) => `${freed} bêtes rendues au lagon, ${rows} rangs descendus.`,
  banner: { cleared: 'Récif vide !', retry: 'On recommence', won: 'Bravo !', over: 'C’est fini' },
  tutorial: [
    { text: 'Touche les deux crabes : la troisième bulle les libère.', keys: 'Au clavier : flèches pour viser, puis Entrée.' },
    { text: 'Touche les étoiles du haut : tout ce qui pend tombe.', keys: 'Vise les étoiles du haut, puis Entrée.' },
    { text: 'Touche la bulle du panier pour l’échanger.', keys: 'Appuie sur X pour échanger les deux bulles.' },
    { text: 'Touche le bord de gauche : la bulle rebondit.', keys: 'Vise le bord de gauche, puis Entrée.' },
    { text: 'Tire vers les crabes : la marée monte ensuite.', keys: 'Appuie sur Entrée : la marée monte ensuite.' },
  ],
};

const bubblesEn = some('bubble', 'bubbles');
const shotsEn = some('shot', 'shots');

export const en: Texts = {
  title: 'Lagoon Bubbles',
  summary: 'With Lontra the otter, aim the slingshot and give the lagoon back the little creatures held by the reef.',
  learning: 'Estimate an angle and a rebound, foresee a fall and choose the right moment.',
  rules: [
    'Drag your finger to aim, then let go to shoot. A tap on a place shoots straight at it.',
    'Three creatures of a kind, or more, that touch each other: their bubbles pop.',
    'What no longer hangs on the reef falls into the water. The longer the bunch, the more it is worth.',
    'The dots show the exact way, rebounds included. On the Hard level, they stop on the way.',
    'Tap the bubble in the basket, on the left, to exchange it.',
    'The clam does not pop: make what holds it fall.',
    'At high tide, the reef is nearer. The shells count the shots before the tide turns.',
    'A current pushes every bubble to the same side. The dots take it into account.',
    'Empty the reef before your basket, and leave no bubble below the line of foam.',
    'Endless: the reef comes down by one row every few shots, then more and more often.',
    'On the Easy level, Lontra chooses useful bubbles.',
    ['', 'On a keyboard: left and right arrows to aim, Enter to shoot, X or down to exchange.'],
  ],
  options: { mode: 'Game', stage: 'Stop', level: 'Level', view: 'View' },
  modes: { voyage: 'Voyage, 5 reefs', sansfin: 'Endless' },
  levels: { facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  stages: ['1. The cove', '2. The rebounds', '3. The tide', '4. The currents', '5. The open sea', '6. The great reef'],
  creatures: [
    ['crab', 'crabs'], ['starfish', 'starfish'], ['jellyfish', 'jellyfish'], ['fish', 'fish'], ['turtle', 'turtles'], ['urchin', 'urchins'],
    ['clam', 'clams'],
  ],
  tips: [
    'Aim at two of a kind: with three, they pop.',
    'Shoot left, shoot right: each creature has its side.',
    'Cut at the top: all that hangs falls into the water.',
    'No use for this bubble yet? Tap the basket.',
    'One well placed bubble brings the whole bunch down.',
    'No way through? Bounce off the left side.',
    'This time, the right side helps you.',
    'Aim higher on the side: the bubble leaves higher.',
    'One side for each corner, the middle for the rest.',
    'The clam does not pop: make what holds it fall.',
    'Count the shells: the tide will rise.',
    'Empty the bottom before high tide.',
    'At high tide, aim flatter to reach the sides.',
    'The tide turns fast: keep an easy shot.',
    'Bring the clams down before high tide.',
    'The current pushes right: aim a little to the left.',
    'The current pushes left: follow the dots.',
    'Two opposite currents: the bubble draws an S.',
    'Rebound and current: the side changes the start.',
    'Let the current carry the bubble behind the bunch.',
    'Prepare a pair, the next shot completes it.',
    'Put a useless bubble next to its own kind.',
    'Open the middle before the sides.',
    'The current and the tide: watch both.',
    'Slanted stripes: cut the highest one.',
    'Look for what holds the most bubbles.',
    'An S of currents, and clams to bring down.',
    'The fish at the top hold almost everything.',
    'Keep one bubble in reserve in the basket.',
    'The whole lagoon at once: take your time.',
  ],
  endlessTip: 'The reef comes down: keep some room below it.',
  state: (level, left) => `Reef ${level}: ${bubblesEn(left)} to shoot`,
  stateTide: (level, left, high, shots) => `Reef ${level}: ${bubblesEn(left)}, ${high ? 'low' : 'high'} tide in ${shotsEn(shots)}`,
  stateEndless: (shots) => `Endless: the reef comes down in ${shotsEn(shots)}`,
  place: (level) => `Reef ${level}`,
  endless: 'Endless',
  dial: { low: 'low tide', high: 'high tide', reef: 'the reef' },
  freed: (creature, count) => `${count} ${en.creatures[creature][1]} back in the water!`,
  fell: (count, points) => (count > 1 ? `The bunch falls: ${count} bubbles, ${points} points!` : `One bubble falls: ${points} points!`),
  landed: 'The bubble holds on to the reef.',
  swapped: 'Bubbles exchanged.',
  noSwap: 'The basket is empty.',
  high: 'High tide: the reef comes nearer.',
  low: 'Low tide: the reef moves away.',
  descended: 'The reef comes down.',
  cleared: (points) => (points > 0 ? `Empty reef! Bubbles kept: ${points} points.` : 'Empty reef, well done!'),
  retry: {
    basket: 'Empty basket: this reef starts again.',
    line: 'The foam is touched: once more.',
  },
  won: (freed) => `Five empty reefs, ${freed} creatures back in the lagoon.`,
  lost: {
    basket: 'The basket is empty and the reef still holds.',
    line: 'A bubble went past the line of foam.',
  },
  finished: (freed, rows) => `${freed} creatures back in the lagoon, ${rows} rows came down.`,
  banner: { cleared: 'Empty reef!', retry: 'Once more', won: 'Well done!', over: 'The end' },
  tutorial: [
    { text: 'Tap the two crabs: the third bubble sets them free.', keys: 'On a keyboard: arrows to aim, then Enter.' },
    { text: 'Tap the starfish at the top: all that hangs falls.', keys: 'Aim at the starfish at the top, then Enter.' },
    { text: 'Tap the bubble in the basket to exchange it.', keys: 'Press X to exchange the two bubbles.' },
    { text: 'Tap the left side: the bubble bounces.', keys: 'Aim at the left side, then Enter.' },
    { text: 'Shoot at the crabs: then the tide rises.', keys: 'Press Enter: then the tide rises.' },
  ],
};

export const texts = spoken({ fr, en });
