/** Every sentence of the game but those to read, in French and in English with the same keys. The site speaks French for now: `texts` is what to change. */
import type { Words } from '../../core/words';
import type { Level, State } from './rules';
import { capital, furnitureWords, isFeminine, type Lang, placeWords, type Spot, the, type Thing } from './words';

export interface Texts {
  lang: Lang;
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  optionLevel: string;
  levels: Readonly<Record<Level, string>>;
  optionView: string;
  /** In the place of the name of the game, before "2/5". */
  page: string;
  pageOf: (page: number, pages: number) => string;
  /** What to do, over the text of the first page. */
  task: string;
  /** The same where the text speaks of one thing only: over every page. */
  only: string;
  /** Over the page, when another thing takes the place of this one. */
  alone: (thing: Thing) => string;
  chosen: (thing: Thing) => string;
  /** It was chosen, and is not any more. */
  stays: (thing: Thing) => string;
  placed: string;
  ready: string;
  first: string;
  back: string;
  missing: (count: number) => string;
  right: string;
  /** What is seen in the room after a mistake, on two lines. */
  yours: (thing: Thing, spot: Spot) => readonly [string, string];
  /** Before the sentence that is framed, for those who listen. */
  rereadThis: string;
  /** The words that are underlined in the text, for those who listen. */
  underlined: (words: readonly string[]) => string;
  reread: string;
  ends: (thing: Thing) => string;
  early: string;
  story: string;
  again: string;
  clue: string;
  fewer: string;
  /** After more mistakes: the piece of furniture that a clue speaks of. */
  think: (spot: Spot) => string;
  unmoved: string;
  check: string;
  /** What the arrows of the keyboard point at. Never whether it is right. */
  atThing: (thing: Thing) => string;
  atSpot: (spot: Spot, thing: Thing | null) => string;
  atButton: (name: string) => string;
  /** `stars` out of the `pages` read. */
  won: (stars: number, pages: number) => string;
  tutorial: readonly { readonly text: string; readonly keys: string }[];
}

export const fr: Texts = {
  lang: 'fr',
  title: 'À sa place !',
  summary: 'Lis le texte et mets chaque chose à sa place dans la chambre.',
  learning: 'Comprendre des phrases et de petites histoires : les mots de lieu, « il » et « elle », l’ordre des actions, les indices.',
  rules: [
    'Lis tout le texte avant de commencer.',
    ['Glisse une chose à sa place, ou touche la chose, puis l’endroit où elle va.', 'Choisis une chose, puis l’endroit où elle va.'],
    'Dans une histoire, seule la fin compte.',
    'Un texte compris du premier coup vaut une étoile. Trois étoiles, et c’est gagné !',
    'À deux : l’un lit tout haut, l’autre place.',
    ['', 'Au clavier : flèches et Entrée pour choisir et poser, Retour arrière pour reprendre.'],
  ],
  optionLevel: 'Textes',
  levels: { phrase: 'Deux phrases', details: 'Des détails', histoire: 'De petites histoires', indices: 'Avec des indices' },
  optionView: 'Vue',
  page: 'Page',
  pageOf: (page, pages) => `Page ${page} sur ${pages}.`,
  task: 'Lis et mets chaque chose à sa place.',
  only: 'Une seule chose : trouve-la, place-la.',
  alone: (thing) => `Une seule chose : ${the(thing, 'fr')} revient.`,
  chosen: (thing) => `${capital(the(thing, 'fr'))} : où va-t-${isFeminine(thing) ? 'elle' : 'il'} ?`,
  stays: (thing) => `${capital(the(thing, 'fr'))} reste où ${isFeminine(thing) ? 'elle' : 'il'} est.`,
  placed: 'C’est placé. Et le reste ?',
  ready: 'C’est placé : tu peux vérifier.',
  first: 'Choisis d’abord une chose.',
  back: 'C’est repris. Où va chaque chose ?',
  missing: (count) => (count > 1 ? `Il reste ${count} choses à placer.` : 'Il reste une chose à placer.'),
  right: 'Oui, c’est bien ce que dit le texte.',
  yours: (thing, spot) => ['Dans ta chambre,', `${the(thing, 'fr')} est ${placeWords(spot, 'fr')}.`],
  rereadThis: 'Relis :',
  underlined: (words) => `Mots soulignés : ${words.map((one) => `« ${one} »`).join(', ')}.`,
  reread: 'Relis la phrase encadrée.',
  ends: (thing) => `Relis : où finit ${the(thing, 'fr')} ?`,
  early: 'C’était avant. Et à la fin ?',
  story: 'Suivons l’histoire, phrase par phrase.',
  again: 'À toi : où finit chaque chose ?',
  clue: 'Les mots soulignés peuvent t’aider.',
  fewer: 'Le texte ne parle que d’une chose.',
  think: (spot) => `Pense à ${furnitureWords(spot, 'fr')}.`,
  unmoved: 'Rien n’a bougé : change une chose.',
  check: 'Vérifier',
  atThing: (thing) => `${capital(the(thing, 'fr'))}, à placer`,
  atSpot: (spot, thing) => `${capital(placeWords(spot, 'fr'))} : ${thing ? the(thing, 'fr') : 'rien'}`,
  atButton: (name) => `Bouton ${name}.`,
  won: (stars, pages) => (stars === pages ? 'Cinq textes compris, tous du premier coup !' : stars > 0 ? `Cinq textes compris, dont ${stars} du premier coup !` : 'Cinq textes compris, sans en laisser un seul !'),
  tutorial: [
    { text: 'Lis le texte, puis touche le chat.', keys: 'Au clavier : flèches jusqu’au chat, puis Entrée.' },
    { text: 'Le chat est sous la table : touche cette place.', keys: 'Au clavier : flèches jusque sous la table, puis Entrée.' },
    { text: 'Touche « Vérifier » : la phrase s’allume.', keys: 'Au clavier : flèches jusqu’à « Vérifier », puis Entrée.' },
  ],
};

export const en: Texts = {
  lang: 'en',
  title: 'Where Does It Go?',
  summary: 'Read the text and put each thing where it belongs in the room.',
  learning: 'Understanding sentences and little stories: place words, “he”, “she” and “it”, the order of events, clues.',
  rules: [
    'Read the whole text before you start.',
    ['Drag a thing to its place, or tap the thing, then the place where it goes.', 'Choose a thing, then the place where it goes.'],
    'In a story, only the end counts.',
    'A text understood on the first try is worth a star. Three stars win the round!',
    'With two players: one reads aloud, the other plays.',
    ['', 'Keyboard: arrows and Enter to choose and to put down, Backspace to take back.'],
  ],
  optionLevel: 'Texts',
  levels: { phrase: 'Two sentences', details: 'Details', histoire: 'Little stories', indices: 'With clues' },
  optionView: 'View',
  page: 'Page',
  pageOf: (page, pages) => `Page ${page} of ${pages}.`,
  task: 'Read, and put each thing in its place.',
  only: 'One thing only: find it, and place it.',
  alone: (thing) => `Only one: ${the(thing, 'en')} is back.`,
  chosen: (thing) => `${capital(the(thing, 'en'))}: where does it go?`,
  stays: (thing) => `${capital(the(thing, 'en'))} stays where it is.`,
  placed: 'It is placed. What about the rest?',
  ready: 'It is placed: you can check.',
  first: 'Choose a thing first.',
  back: 'Taken back. Where does each thing go?',
  missing: (count) => (count > 1 ? `${count} things are still to be placed.` : 'One thing is still to be placed.'),
  right: 'Yes, that is what the text says.',
  yours: (thing, spot) => ['In your room,', `${the(thing, 'en')} is ${placeWords(spot, 'en')}.`],
  rereadThis: 'Read again:',
  underlined: (words) => `Underlined words: ${words.map((one) => `“${one}”`).join(', ')}.`,
  reread: 'Read the framed sentence again.',
  ends: (thing) => `Where does ${the(thing, 'en')} end up?`,
  early: 'That was before. And at the end?',
  story: 'Let us follow the story, bit by bit.',
  again: 'Your turn: where does each thing go?',
  clue: 'The underlined words can help you.',
  fewer: 'The text speaks of one thing only.',
  think: (spot) => `Think of ${furnitureWords(spot, 'en')}.`,
  unmoved: 'Nothing has moved: change something.',
  check: 'Check',
  atThing: (thing) => `${capital(the(thing, 'en'))}, to be placed`,
  atSpot: (spot, thing) => `${capital(placeWords(spot, 'en'))}: ${thing ? the(thing, 'en') : 'nothing'}`,
  atButton: (name) => `${name} button.`,
  won: (stars, pages) => (stars === pages ? 'Five texts understood, all on the first try!' : stars > 0 ? `Five texts understood, ${stars} on the first try!` : 'Five texts understood, and none left out!'),
  tutorial: [
    { text: 'Read the text, then tap the cat.', keys: 'Keyboard: arrows to the cat, then Enter.' },
    { text: 'The cat is under the table: tap that place.', keys: 'Keyboard: arrows to under the table, then Enter.' },
    { text: 'Tap “Check”: the sentence lights up.', keys: 'Keyboard: arrows to “Check”, then Enter.' },
  ],
};

export const texts: Texts = fr;

/** The line over the text of this page, or none. */
export const taskOf = ({ task, only }: Texts, { at, pages }: Pick<State, 'at' | 'pages'>): string => (pages[at].level === 'indices' ? only : at === 0 ? task : '');
