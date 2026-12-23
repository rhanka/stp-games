import type { Words } from '../../core/words';

/** Every sentence of the game, in French and in English with the same keys. The site speaks French for now: `texts` is what to change. */
export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  optionLevel: string;
  levels: { a: string; b: string; c: string };
  optionView: string;
  /** The first message of a round: what a crossing asks for. */
  goal: string;
  /** Under it, what to touch, at each level. */
  first: { a: string; b: string; c: string };
  start: string;
  chosen: (hops: number) => string;
  stepByStep: Words;
  exact: (stone: number) => string;
  startCounted: (stone: number) => string;
  off: (stone: number) => string;
  nextStone: (before: number) => string;
  berry: string;
  missed: (berries: number) => string;
  tooFar: string;
  beyond: string;
  undone: (stone: number) => string;
  crossing: (index: number, total: number) => string;
  /** What the arrows of the keyboard point at: a card, by its hops and its place among those left. */
  atCard: (hops: number, place: number, total: number) => string;
  /** A stone whose number is on show. */
  atStone: (stone: number, holds: 'frog' | 'berry' | 'flag' | 'nothing') => string;
  /**
   * A stone whose number is hidden, and the way the arrows went: neither its number nor its distance, which are what the player counts.
   * `again` is the same in other words: a status that stays the same is not read again.
   */
  atBlank: (side: -1 | 1, holds: 'berry' | 'flag' | 'nothing', again: boolean) => string;
  atButton: (name: string) => string;
  undo: string;
  restart: string;
  won: (crossings: number) => string;
  tutorial: readonly { readonly text: string; readonly keys: string }[];
}

export const fr: Texts = {
  title: 'Bond par bond',
  summary: 'Choisis les bons bonds pour que la rainette traverse l’étang et passe par toutes les baies.',
  learning: 'Compter à partir d’un nombre, prévoir où l’on arrive, et voir qu’une distance se fait de plusieurs façons.',
  rules: [
    'Choisis une carte : elle dit combien de cailloux la rainette saute.',
    ['Touche le caillou où elle va arriver.', 'Montre avec les flèches le caillou où elle va arriver, puis presse Entrée.'],
    'Passe par toutes les baies, puis arrête-toi sur le drapeau.',
    ['', 'Au clavier : flèches et Entrée pour choisir une carte, Retour arrière pour revenir.'],
  ],
  optionLevel: 'Niveau',
  levels: { a: 'Jusqu’à 10, pas à pas', b: 'Jusqu’à 20', c: 'Jusqu’à 30, avec des reculs' },
  optionView: 'Vue',
  goal: 'Toutes les baies, puis le drapeau !',
  first: { a: 'Choisis une carte.', b: 'Quelle carte mène à une baie ?', c: 'Choisis une carte. Une fait reculer.' },
  start: 'Choisis une carte.',
  chosen: (hops) => {
    const count = Math.abs(hops);
    const what = `${count} ${count > 1 ? 'bonds' : 'bond'}`;
    return hops < 0 ? `${what} en arrière : où arrives-tu ?` : `${what} : où arrives-tu ?`;
  },
  stepByStep: ['Touche les cailloux un à un.', 'Un à un : flèche droite, puis Entrée.'],
  exact: (stone) => `Oui, ${stone} ! Bien vu.`,
  startCounted: (stone) => `Le ${stone} est le départ, pas un bond.`,
  off: (stone) => `Tu arrives sur ${stone}. Regarde les bonds.`,
  nextStone: (before) => `Après ${before}, c’est ${before + 1}.`,
  berry: 'Une baie !',
  missed: (berries) => (berries > 1 ? `Il reste ${berries} baies. Annule un bond.` : 'Il reste une baie. Annule un bond.'),
  tooFar: 'Trop loin : essaie une autre carte.',
  beyond: 'Trop loin : arrête-toi au drapeau.',
  undone: (stone) => `Retour sur ${stone}.`,
  crossing: (index, total) => `Traversée ${index} sur ${total}.`,
  atCard: (hops, place, total) => {
    const count = Math.abs(hops);
    return `${count} ${count > 1 ? 'bonds' : 'bond'}${hops < 0 ? ' en arrière' : ''}, carte ${place} sur ${total}.`;
  },
  atStone: (stone, holds) =>
    `${stone === 0 ? 'La rive' : `Caillou ${stone}`}${{ frog: ', la rainette', berry: ', une baie', flag: ', le drapeau', nothing: '' }[holds]}.`,
  atBlank: (side, holds, again) => {
    const way = side < 0 ? 'à gauche' : 'à droite';
    const what = { berry: ', baie', flag: ', drapeau', nothing: '' }[holds];
    return again ? `${side < 0 ? 'À gauche' : 'À droite'}, caillou sans numéro${what}.` : `Caillou sans numéro ${way}${what}.`;
  },
  atButton: (name) => `Bouton ${name}.`,
  undo: 'Annuler',
  restart: 'Recommencer',
  won: (crossings) => `${['Trois', 'Quatre', 'Cinq'][crossings - 3]} traversées ! Tu comptes à partir de n’importe quel nombre.`,
  tutorial: [
    { text: 'La carte 3 fait sauter trois cailloux : touche-la.', keys: 'Au clavier : flèches jusqu’à la carte 3, puis Entrée.' },
    { text: 'La rainette est sur 2 : touche le caillou 5.', keys: 'Au clavier : flèche droite jusqu’au 5, puis Entrée.' },
    { text: 'La rainette a mangé la baie : joue les autres cartes.', keys: 'Flèches et Entrée, et Retour arrière pour revenir.' },
  ],
};

export const en: Texts = {
  title: 'Hop by Hop',
  summary: 'Choose the right hops so that the frog crosses the pond and lands on every berry.',
  learning: 'Counting on from a number, foreseeing where you land, and seeing that a distance can be made in several ways.',
  rules: [
    'Choose a card: it says how many stones the frog hops.',
    ['Tap the stone where she will land.', 'Point with the arrows at the stone where she will land, then press Enter.'],
    'Land on every berry, then stop on the flag.',
    ['', 'Keyboard: arrows and Enter to choose a card, Backspace to go back.'],
  ],
  optionLevel: 'Level',
  levels: { a: 'Up to 10, step by step', b: 'Up to 20', c: 'Up to 30, with steps back' },
  optionView: 'View',
  goal: 'Every berry, then the flag!',
  first: { a: 'Choose a card.', b: 'Which card leads to a berry?', c: 'Choose a card. One goes back.' },
  start: 'Choose a card.',
  chosen: (hops) => {
    const count = Math.abs(hops);
    const what = `${count} ${count > 1 ? 'hops' : 'hop'}`;
    return hops < 0 ? `${what} back: where will you land?` : `${what}: where will you land?`;
  },
  stepByStep: ['Tap the stones one by one.', 'One by one: right arrow, then Enter.'],
  exact: (stone) => `Yes, ${stone}! Well spotted.`,
  startCounted: (stone) => `${stone} is the start, not a hop.`,
  off: (stone) => `You land on ${stone}. Watch the hops.`,
  nextStone: (before) => `After ${before} comes ${before + 1}.`,
  berry: 'A berry!',
  missed: (berries) => (berries > 1 ? `${berries} berries are left. Undo a hop.` : 'One berry is left. Undo a hop.'),
  tooFar: 'Too far: try another card.',
  beyond: 'Too far: stop at the flag.',
  undone: (stone) => `Back on ${stone}.`,
  crossing: (index, total) => `Crossing ${index} of ${total}.`,
  atCard: (hops, place, total) => {
    const count = Math.abs(hops);
    return `${count} ${count > 1 ? 'hops' : 'hop'}${hops < 0 ? ' back' : ''}, card ${place} of ${total}.`;
  },
  atStone: (stone, holds) =>
    `${stone === 0 ? 'The bank' : `Stone ${stone}`}${{ frog: ', the frog', berry: ', a berry', flag: ', the flag', nothing: '' }[holds]}.`,
  atBlank: (side, holds, again) => {
    const way = side < 0 ? 'left' : 'right';
    const what = { berry: ', a berry', flag: ', the flag', nothing: '' }[holds];
    return again ? `${side < 0 ? 'Left' : 'Right'}, stone with no number${what}.` : `Stone with no number, ${way}${what}.`;
  },
  atButton: (name) => `${name} button.`,
  undo: 'Undo',
  restart: 'Start again',
  won: (crossings) => `${['Three', 'Four', 'Five'][crossings - 3]} crossings! You can count on from any number.`,
  tutorial: [
    { text: 'Card 3 hops three stones: tap it.', keys: 'Keyboard: arrows to card 3, then Enter.' },
    { text: 'The frog is on 2: tap stone 5.', keys: 'Keyboard: right arrow to 5, then Enter.' },
    { text: 'The frog ate the berry: play the other cards.', keys: 'Arrows and Enter, and Backspace to go back.' },
  ],
};

export const texts: Texts = fr;
