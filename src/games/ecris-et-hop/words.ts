/**
 * The words: things that can be written with pieces, and the tray of each obstacle, in each language. Every order of one to three
 * pieces of a tray was tried against a word list, to know the real words that have no drawing and to keep rude words out. Try them
 * again before a piece changes.
 * In French, the pieces of a thing are its written syllables, as they are cut at school: "é-chel-le", with a cut between two consonants,
 * and the final e counts. In English, the words have one syllable: they are cut in their first sound and the rest, "b-oat", which are
 * no syllables and are never called so.
 */
export type Lang = 'fr' | 'en';
export const OBSTACLES = ['riviere', 'mur', 'nuit', 'pluie', 'ours', 'route'] as const;
/** The six that come with the game. Those of the book, in parts/histoires.ts, have a name of their own: see book.ts. */
export type FirstId = (typeof OBSTACLES)[number];
export type ObstacleId = string;

export const TOY_NAMES = [
  'boat', 'raft', 'canoe', 'gift', 'hat', 'castle', 'rake', 'ladder', 'rope', 'fir', 'rabbit', 'salad', 'lamp', 'moon', 'star', 'umbrella', 'house',
  'apple', 'pear', 'grapes', 'bike', 'moto', 'truck', 'car', 'bridge', 'coat', 'goat', 'ramp', 'stair', 'chair', 'light', 'jar', 'loon', 'tent', 'cat', 'mouse',
  'cake', 'fish', 'pie', 'lake', 'van', 'train', 'trike',
] as const;
export type FirstToy = (typeof TOY_NAMES)[number];
export type ToyName = string;

export interface Thing {
  readonly word: string;
  /** Before the word, with its capital: "Un", "Une", "Du", "A". */
  readonly article: string;
  readonly toy: ToyName;
}
export interface Tray {
  readonly obstacle: ObstacleId;
  readonly pieces: readonly string[];
  /** Words that get the snail past the obstacle, each with the pieces to join. */
  readonly helps: readonly string[];
  readonly appears: readonly string[];
  /** Real words without a drawing. */
  readonly real: readonly string[];
  /** Real words that a child has no reason to know: verb forms of old tales, words of a trade. They are not presented as ordinary words. */
  readonly rare: readonly string[];
  /** One more piece, for a player who needs no help. */
  readonly extra: string;
  /** Real words made with that piece. */
  readonly more: readonly string[];
}

/** A tray before it has a name: that of its obstacle, or of its story. */
export type Pieces = Omit<Tray, 'obstacle'>;

export const things = (article: string, list: string): Thing[] =>
  list.split(' ').map((pair) => {
    const [word, toy] = pair.split(':');
    return { word, article, toy: toy ?? word };
  });
/** Pieces are told apart by a dash: "ba-teau". A star is for a rare word. */
export const tray = (pieces: string, helps: string, appears: string, real: string, extra: string, more = ''): Pieces => {
  const list = (text: string) => (text ? text.split(' ') : []);
  const [ordinary, added] = [list(real), list(more)];
  const isRare = (word: string) => word.startsWith('*');
  return {
    pieces: list(pieces), helps: list(helps), appears: list(appears), extra, real: ordinary.filter((word) => !isRare(word)), more: added.filter((word) => !isRare(word)),
    rare: [...ordinary, ...added].filter(isRare).map((word) => word.slice(1)),
  };
};

/** What can be written, in the whole game: the stories of the book add theirs. */
export const THINGS: Readonly<Record<Lang, Thing[]>> = {
  fr: [
    ...things('Un', 'bateau:boat radeau:raft canot:canoe cadeau:gift chapeau:hat château:castle râteau:rake sapin:fir lapin:rabbit parapluie:umbrella chaton:cat vélo:bike camion:truck'),
    ...things('Une', 'échelle:ladder corde:rope salade:salad lampe:lamp lune:moon étoile:star maison:house pomme:apple poire:pear moto:moto auto:car'),
    ...things('Du', 'raisin:grapes'),
  ],
  en: things('A', 'boat raft bridge coat goat rope ramp stair chair lamp moon star light jar loon hat house tent cat mouse cake pear fish pie lake bike van car train trike'),
};

const named = (...trays: readonly Pieces[]): Tray[] => trays.map((one, i) => ({ obstacle: OBSTACLES[i], ...one }));
/** Those of the start are in the order of `OBSTACLES`. */
export const TRAYS: Readonly<Record<Lang, Tray[]>> = {
  fr: named(
    tray('ba teau ra deau ca not cha peau', 'ba-teau ra-deau ca-not', 'ca-deau cha-peau cha-teau ra-teau', 'peau *cacha *bâcha *rabâcha', 'mai', 'mai *ramai'),
    tray('é chel le cor de sa pin la', 'é-chel-le cor-de', 'sa-pin la-pin sa-la-de', 'le sale cor décor décoré de delà sa la pin *corsa *cordela *cordelé *sala *lésa *désa *lapiné', 'mo', 'mode modèle démo *môle *modela'),
    tray('lam pe lu ne é toi le', 'lam-pe lu-ne é-toi-le', '', 'lu ne le élu toi toile pelé épelé *lamé *pêne', 'son', 'son sonne *toison *peson'),
    tray('cha peau pa ra pluie mai son ton', 'cha-peau pa-ra-pluie mai-son', 'cha-ton', 'peau pacha raton pluie mai son ton *râpa *para *pâton *pâmai *ramai', 'to', '*topa *tomaison *toton'),
    tray('pom me poi re rai sin cou de', 'pom-me poi-re rai-sin', '', 'me mère de cou coude cousin raide remède *coure *couderai *pommerai *rai *raire', 'lo', '*mélo'),
    tray('vé lo mo to ca mion au ra', 'vé-lo mo-to ca-mion au-to', '', 'véto loto *lové au aura', 'sin'),
  ),
  en: named(
    tray('b c g r br oat aft idge', 'b-oat r-aft br-idge', 'c-oat g-oat', 'craft *graft ridge oat *aft', 'ish'),
    tray('r st ch l ope amp air', 'r-ope r-amp st-air ch-air', 'l-amp', 'stamp champ *lope lair *amp air', 'ish'),
    tray('m l st j oon amp ar ight', 'm-oon l-amp st-ar l-ight', 'j-ar l-oon', 'might stamp arm maroon *lampoon *aright *amp *mar', 'ent', 'lent *stent'),
    tray('h m c t at ouse oat ent', 'h-at h-ouse c-oat t-ent', 'c-at m-ouse', 'mat moat cent that math chat oat *oath at tenth *tat', 'ike', 'hike *tike'),
    tray('c p f l ake ear ish ie', 'c-ake p-ear f-ish p-ie', 'l-ake', 'fake fear lie ear flake clear pearl *earl *fie *lief', 'an', 'can pan fan an clan plan *flan'),
    tray('b v c tr ike an ar ain', 'b-ike v-an c-ar tr-ain tr-ike', '', 'can bar ban vain an arc', 'ight', '*aright *bight'),
  ),
};

/** The accents, without the cedilla: "ca" is not read as "ça", it is another word. */
const MARKS = /[\u0300-\u0326\u0328-\u036f]/g;
export const bare = (word: string): string => word.normalize('NFD').replace(MARKS, '');
/** Whether pieces give a word. A missing accent is forgiven, and added: "chateau" is château. A wrong one is not: "cordeé" is no word. */
export const spells = (text: string, word: string): boolean =>
  text.length === word.length && [...text].every((letter, i) => letter === word[i] || letter === bare(word[i]));
const FALLING: Readonly<Record<string, string>> = { '\u0300': '`', '\u0301': '´', '\u0302': '^', '\u0308': '¨', '\u0327': '¸' };
/** The accent of a letter, alone. */
export const accentOf = (letter: string): string => FALLING[letter.normalize('NFD')[1]] ?? '';
export const joined = (pieces: readonly string[]): string => pieces.join('');
export const partsOf = (dashed: string): string[] => dashed.split('-');
export const trayOf = (lang: Lang, obstacle: ObstacleId): Tray => TRAYS[lang].find((one) => one.obstacle === obstacle)!;
/** The thing drawn for a word. */
export const thingOf = (lang: Lang, word: string): Thing | undefined => THINGS[lang].find((thing) => spells(word, thing.word));
