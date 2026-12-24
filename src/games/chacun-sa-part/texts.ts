/** Every sentence of the game, in French and in English with the same keys. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import { type Food, type Fraction, fractionOf, type Guest, type Help, type Level, type Page, type Piece, shareOf, WHOLE } from './rules';

export type Lang = 'fr' | 'en';
const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);
export const said = ({ top, bottom }: Fraction): string => `${top}/${bottom}`;

const GUEST_NAMES: Readonly<Record<Lang, Readonly<Record<Guest, string>>>> = {
  fr: { lapin: 'le lapin', renard: 'le renard', ours: 'l’ours', chat: 'le chat', souris: 'la souris', herisson: 'le hérisson', chouette: 'la chouette', grenouille: 'la grenouille' },
  en: { lapin: 'the rabbit', renard: 'the fox', ours: 'the bear', chat: 'the cat', souris: 'the mouse', herisson: 'the hedgehog', chouette: 'the owl', grenouille: 'the frog' },
};
export const the = (guest: Guest, lang: Lang): string => GUEST_NAMES[lang][guest];

/** `one`: a whole one, with its article. `e`: the ending of what is said of it. */
const FOOD_NAMES = {
  fr: {
    pain: { name: 'pain', names: 'pains', one: 'un pain', entire: 'un pain entier', entires: 'pains entiers', e: '' },
    tarte: { name: 'tarte', names: 'tartes', one: 'une tarte', entire: 'une tarte entière', entires: 'tartes entières', e: 'e' },
    chocolat: { name: 'tablette', names: 'tablettes', one: 'une tablette', entire: 'une tablette entière', entires: 'tablettes entières', e: 'e' },
  },
  en: {
    pain: { name: 'loaf', names: 'loaves', one: 'a loaf', entire: 'a whole loaf', entires: 'whole loaves', e: '' },
    tarte: { name: 'tart', names: 'tarts', one: 'a tart', entire: 'a whole tart', entires: 'whole tarts', e: '' },
    chocolat: { name: 'bar', names: 'bars', one: 'a bar', entire: 'a whole bar', entires: 'whole bars', e: '' },
  },
} as const satisfies Record<Lang, Record<Food, unknown>>;

/** What was begun before, as it is on the table: "1/2 tarte", "3/4 de tarte". */
function begun(food: Food, length: number, lang: Lang): string {
  const fraction = fractionOf(length);
  const { name, one } = FOOD_NAMES[lang][food];
  if (lang === 'en') return `${said(fraction)} of ${one}`;
  return fraction.bottom === 2 ? `1/2 ${name}` : `${said(fraction)} de ${name}`;
}

/** "2 tartes et 1/2 tarte pour 5 amis." */
function orderOf({ food, goods, guests }: Page, lang: Lang): string {
  const { name, names } = FOOD_NAMES[lang][food];
  const whole = goods.filter((length) => length === WHOLE).length;
  const parts = [...(whole ? [`${whole} ${whole > 1 ? names : name}`] : []), ...goods.filter((length) => length < WHOLE).map((length) => begun(food, length, lang))];
  return lang === 'fr' ? `${parts.join(' et ')} pour ${guests.length} amis.` : `${parts.join(' and ')} for ${guests.length} friends.`;
}

/** What the eyes see of some pieces: how many, and how they were cut, "un tiers d’une moitié de tarte". What it makes in all is for the player to find. */
function seenOf({ food, goods }: Page, pieces: readonly Piece[], lang: Lang): string {
  const groups = new Map<string, Piece[]>();
  for (const piece of pieces) {
    const key = `${goods[piece.good]} ${piece.path.join()}`;
    groups.set(key, [...(groups.get(key) ?? []), piece]);
  }
  const { name, one, entire, entires } = FOOD_NAMES[lang][food];
  const told = [...groups.values()].map((group) => {
    const [{ good, path }] = group;
    const count = group.length;
    const whole = goods[good] === WHOLE;
    if (path.length === 0) return !whole ? begun(food, goods[good], lang) : count > 1 ? `${count} ${entires}` : entire;
    // The last cut first: a third of a half.
    const cuts = [...path.map((parts) => partOf(food, WHOLE / parts, lang)).reverse(), ...(whole ? [] : [partOf(food, goods[good], lang)])];
    if (lang === 'en') return `${count} ${count > 1 ? 'pieces, each' : 'piece,'} ${[...cuts, one].join(' of ')}`;
    return `${count} ${count > 1 ? 'morceaux, chacun' : 'morceau,'} ${cuts.reduce((all, one) => `${all} ${one.startsWith('un') ? 'd’' : 'de '}${one}`)} de ${name}`;
  });
  return told.join(lang === 'fr' ? ', et aussi ' : ', and also ');
}

const NUMBERS = {
  fr: ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit'],
  en: ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'],
} as const;
/** One part, by how many of them make a whole. */
const PARTS: Readonly<Record<Lang, Readonly<Record<number, string>>>> = {
  fr: { 2: 'moitié', 3: 'tiers', 4: 'quart', 5: 'cinquième', 6: 'sixième', 8: 'huitième', 10: 'dixième' },
  en: { 2: 'half', 3: 'third', 4: 'quarter', 5: 'fifth', 6: 'sixth', 8: 'eighth', 10: 'tenth' },
};
/** A length in plain words: "trois quarts", "une moitié", "une tarte et demie". */
export function partOf(food: Food, length: number, lang: Lang): string {
  const { top, bottom } = fractionOf(length);
  const { one, e } = FOOD_NAMES[lang][food];
  if (top === 3 && bottom === 2) return lang === 'fr' ? `${one} et demi${e}` : `${one} and a half`;
  const part = PARTS[lang][bottom];
  if (top === 1) return `${lang === 'fr' && bottom === 2 ? 'une' : NUMBERS[lang][1]} ${part}`;
  return `${NUMBERS[lang][top]} ${part}${part.endsWith('s') ? '' : 's'}`;
}
/** The order as it is said aloud, without a figure: "Deux tartes et la moitié d’une tarte pour cinq amis." */
export function orderAloud({ food, goods, guests }: Page, lang: Lang): string {
  const { one, name, names } = FOOD_NAMES[lang][food];
  const whole = goods.filter((length) => length === WHOLE).length;
  const parts = goods.filter((length) => length < WHOLE).map((length) => {
    if (length === WHOLE / 2) return lang === 'fr' ? `la moitié d’${one}` : `half of ${one}`;
    return lang === 'fr' ? `${partOf(food, length, lang)} de ${name}` : `${partOf(food, length, lang)} of ${one}`;
  });
  const all = [...(whole ? [whole > 1 ? `${NUMBERS[lang][whole]} ${names}` : one] : []), ...parts].join(lang === 'fr' ? ' et ' : ' and ');
  return capital(lang === 'fr' ? `${all} pour ${NUMBERS.fr[guests.length]} amis.` : `${all} for ${NUMBERS.en[guests.length]} friends.`);
}

export interface Texts {
  lang: Lang;
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  optionLevel: string;
  levels: Readonly<Record<Level, string>>;
  optionView: string;
  /** In the place of the name of the game, before "2/4". */
  page: string;
  pageOf: (page: number, pages: number) => string;
  order: (page: Page) => string;
  first: string;
  /** On the first page, whose two touches are shown. */
  guide: string;
  /** For who has not moved for a while: what can be done now. */
  helps: Readonly<Record<Help, string>>;
  /** Of a round that was kept: nothing of it can be read, or its last moves are lost. */
  damaged: string;
  earlier: string;
  /** Under the paper that is as long as one whole. */
  whole: (food: Food) => string;
  /** For those who listen: what some pieces are, as the eyes see them. */
  seen: (page: Page, pieces: readonly Piece[]) => string;
  chosen: string;
  cut: (parts: number) => string;
  gave: string;
  gaveTo: (guest: Guest) => string;
  took: (guest: Guest) => string;
  missing: (count: number) => string;
  small: string;
  full: (guest: Guest) => string;
  empty: string;
  undone: string;
  start: string;
  left: (count: number) => string;
  unequal: (most: Guest, least: Guest) => string;
  /** After more mistakes, what can be done. */
  equal: string;
  share: string;
  fair: string;
  /** The share in plain words, where nothing is written. */
  told: (page: Page) => string;
  ask: (food: Food) => string;
  both: string;
  short: (fraction: Fraction, food: Food) => string;
  long: (fraction: Fraction, food: Food) => string;
  swapped: (fraction: Fraction, food: Food) => string;
  /** After more mistakes: the share and the whole are cut again in equal parts, to be counted, then the counts are given. */
  count: (food: Food) => string;
  counted: (marks: Fraction, food: Food) => string;
  again: string;
  same: string;
  /** The share in plain words, then the numbers of the player. */
  named: (fraction: Fraction, page: Page) => string;
  other: (fraction: Fraction) => string;
  twice: (first: Fraction, second: Fraction) => string;
  all: string;
  serve: string;
  undo: string;
  check: string;
  /** What the arrows of the keyboard point at. Never whether it is right. */
  atGuest: (guest: Guest, has: string) => string;
  atRow: (food: Food, row: number, has: string) => string;
  atKnife: (parts: number) => string;
  atNumber: (value: number) => string;
  atSlot: (top: boolean, value: number) => string;
  atButton: (name: string) => string;
  /** `stars` out of the `pages`. */
  won: (stars: number, pages: number) => string;
  tutorial: readonly { readonly text: string; readonly keys: string }[];
}

export const fr: Texts = {
  lang: 'fr',
  title: 'Chacun sa part',
  summary: 'Coupe le pain, la tarte ou le chocolat pour que chaque ami reçoive exactement la même part.',
  learning: 'Partager en parts égales, écrire une part avec une fraction, et voir que deux fractions peuvent dire la même chose.',
  rules: [
    'Choisis un morceau, puis un couteau : il le coupe en parts égales.',
    'Donne la même quantité à chaque ami, sans rien laisser, puis choisis « Servir ».',
    'Aux deux derniers niveaux, écris ensuite la part d’un ami en fraction d’un entier.',
    'Un partage juste peut se couper de plusieurs façons, et 1/2 ou 2/4, c’est la même part.',
    'Un partage réussi du premier coup vaut une étoile. Trois étoiles, et c’est gagné !',
    ['', 'Au clavier : flèches et Entrée pour choisir, Retour arrière pour annuler.'],
  ],
  optionLevel: 'Parts',
  levels: { facile: 'Moitiés et quarts', moyen: 'Avec des tiers', difficile: 'Cinquièmes, huitièmes' },
  optionView: 'Vue',
  page: 'Partage',
  pageOf: (page, pages) => `Partage ${page} sur ${pages}.`,
  order: (page) => orderOf(page, 'fr'),
  whole: (food) => `1 ${FOOD_NAMES.fr[food].name}`,
  first: 'Coupe, puis donne la même part à chacun.',
  guide: 'Choisis le couteau 2, puis « Un à chacun ».',
  helps: {
    cut: 'Cherche un couteau qui fait assez de morceaux pour tous.',
    give: 'Il y en a assez pour tous : « Un à chacun ».',
    one: 'Touche un ami : ce morceau est pour lui.',
    smaller: 'Ce morceau est trop grand : coupe-le.',
    undo: 'Un ami a trop ? « Annuler », puis essaie autrement.',
    serve: 'Tout est donné : tu peux servir.',
    write: 'En bas : les parts d’un entier. En haut : les siennes.',
  },
  damaged: 'Ta partie était abîmée. On en commence une neuve !',
  earlier: 'On reprend un peu plus tôt.',
  seen: (page, pieces) => seenOf(page, pieces, 'fr'),
  chosen: 'Ce morceau : tu le coupes ou tu le donnes ?',
  cut: (parts) => `Voilà ${parts} parts égales.`,
  gave: 'Un morceau pour chacun.',
  gaveTo: (guest) => `Un morceau pour ${the(guest, 'fr')}.`,
  took: (guest) => `${capital(the(guest, 'fr'))} rend un morceau.`,
  missing: (count) => (count > 1 ? `Il manque ${count} morceaux de cette taille.` : 'Il manque 1 morceau de cette taille.'),
  small: 'Ce serait trop petit : prends un autre couteau.',
  full: (guest) => `Plus de place devant ${the(guest, 'fr')}.`,
  empty: 'Tout est donné. Un ami peut rendre un morceau.',
  undone: 'Un pas en arrière.',
  start: 'C’est déjà le début.',
  left: (count) => (count > 1 ? `Il reste ${count} morceaux à partager.` : 'Il reste un morceau à partager.'),
  unequal: (most, least) => `${capital(the(least, 'fr'))} a moins que ${the(most, 'fr')}.`,
  equal: 'Un ami peut rendre un morceau, à recouper.',
  share: 'Coupe ce qui reste, pour en donner à tous.',
  fair: 'La même part pour tous !',
  told: (page) => `La même part pour tous : ${partOf(page.food, shareOf(page), 'fr')} chacun !`,
  ask: (food) => `Quelle fraction ${food === 'pain' ? 'd’un pain entier' : `d’${FOOD_NAMES.fr[food].entire}`} a chacun ?`,
  both: 'Il faut un nombre en haut et un nombre en bas.',
  short: (fraction, food) => `${said(fraction)} d’${FOOD_NAMES.fr[food].one}, c’est plus court que sa part.`,
  long: (fraction, food) => `${said(fraction)} d’${FOOD_NAMES.fr[food].one}, c’est plus long que sa part.`,
  swapped: (fraction, food) => `${said(fraction)}, c’est ${fraction.top > fraction.bottom ? 'plus' : 'moins'} d’${FOOD_NAMES.fr[food].entire}.`,
  count: (food) => `Compte les cases : dans ${FOOD_NAMES.fr[food].entire}, puis dans sa part.`,
  counted: ({ top, bottom }, food) => `${capital(FOOD_NAMES.fr[food].entire)} : ${bottom} cases. Sa part : ${top}.`,
  again: 'Tu viens de l’essayer. Regarde les deux longueurs.',
  same: 'Ce sont les mêmes nombres. Cherches-en d’autres.',
  named: (fraction, page) => `${capital(partOf(page.food, shareOf(page), 'fr'))} chacun : ${said(fraction)} d’${FOOD_NAMES.fr[page.food].one}.`,
  other: (fraction) => `Oui, ${said(fraction)} ! Et avec d’autres nombres, pour la même part ?`,
  twice: (first, second) => `${said(first)} = ${said(second)} : deux écritures, une seule part.`,
  all: 'Un à chacun',
  serve: 'Servir',
  undo: 'Annuler',
  check: 'Vérifier',
  atGuest: (guest, has) => `${capital(the(guest, 'fr'))} : ${has || 'rien'}.`,
  atRow: (food, row, has) => `${capital(FOOD_NAMES.fr[food].name)} ${row} : ${has || 'plus rien'}.`,
  atKnife: (parts) => `Couteau : en ${parts} parts égales.`,
  atNumber: (value) => `Nombre ${value}.`,
  atSlot: (top, value) => `Nombre du ${top ? 'haut' : 'bas'} : ${value || 'vide'}.`,
  atButton: (name) => `Bouton ${name}.`,
  won: (stars, pages) => (stars === pages ? 'Quatre partages réussis, tous du premier coup !' : stars > 0 ? `Quatre partages réussis, dont ${stars} du premier coup !` : 'Quatre partages réussis, sans en laisser un seul !'),
  tutorial: [
    { text: 'Une tarte pour 2 amis : touche le couteau 2.', keys: 'Au clavier : flèches jusqu’au couteau 2, puis Entrée.' },
    { text: 'Touche « Un à chacun » pour donner les deux parts.', keys: 'Au clavier : flèches jusqu’à « Un à chacun », puis Entrée.' },
    { text: 'Rien ne reste, et c’est égal : touche « Servir ».', keys: 'Au clavier : flèches jusqu’à « Servir », puis Entrée.' },
    { text: 'Une part sur les 2 de la tarte : touche 2, pour 1/2.', keys: 'Au clavier : flèches jusqu’au 2, puis Entrée.' },
    { text: 'La part est écrite : touche « Vérifier ».', keys: 'Au clavier : flèches jusqu’à « Vérifier », puis Entrée.' },
  ],
};

export const en: Texts = {
  lang: 'en',
  title: 'Fair Shares',
  summary: 'Cut the loaf, the tart or the chocolate so that each friend gets exactly the same share.',
  learning: 'Sharing into equal parts, writing a share as a fraction, and seeing that two fractions can say the same thing.',
  rules: [
    'Choose a piece, then a knife: it cuts it into equal parts.',
    'Give each friend the same amount, with nothing left, then choose “Serve”.',
    'At the last two levels, then write the share of one friend as a fraction of a whole one.',
    'A fair share can be cut in several ways, and 1/2 or 2/4 is the same share.',
    'A share that is right on the first try is worth a star. Three stars win the round!',
    ['', 'Keyboard: arrows and Enter to choose, Backspace to undo.'],
  ],
  optionLevel: 'Shares',
  levels: { facile: 'Halves and quarters', moyen: 'With thirds', difficile: 'Fifths and eighths' },
  optionView: 'View',
  page: 'Share',
  pageOf: (page, pages) => `Share ${page} of ${pages}.`,
  order: (page) => orderOf(page, 'en'),
  whole: (food) => `1 ${FOOD_NAMES.en[food].name}`,
  first: 'Cut, then give everyone the same share.',
  guide: 'Choose knife 2, then “One each”.',
  helps: {
    cut: 'Look for a knife that makes enough pieces for all.',
    give: 'There is enough for all: “One each”.',
    one: 'Tap a friend: this piece is for them.',
    smaller: 'This piece is too big: cut it.',
    undo: 'Too much for a friend? “Undo”, then try another way.',
    serve: 'All is given: you can serve.',
    write: 'Below: the parts of a whole one. Above: those it has.',
  },
  damaged: 'Your game was damaged. Let’s start a new one!',
  earlier: 'We go on from a little earlier.',
  seen: (page, pieces) => seenOf(page, pieces, 'en'),
  chosen: 'This piece: do you cut it or give it?',
  cut: (parts) => `Here are ${parts} equal parts.`,
  gave: 'One piece for everyone.',
  gaveTo: (guest) => `One piece for ${the(guest, 'en')}.`,
  took: (guest) => `${capital(the(guest, 'en'))} gives a piece back.`,
  missing: (count) => (count > 1 ? `${count} more pieces of this size are needed.` : '1 more piece of this size is needed.'),
  small: 'That would be too small: take another knife.',
  full: (guest) => `No more room in front of ${the(guest, 'en')}.`,
  empty: 'All is given. A friend can give a piece back.',
  undone: 'One step back.',
  start: 'This is the start already.',
  left: (count) => (count > 1 ? `${count} pieces are still to be shared.` : 'One piece is still to be shared.'),
  unequal: (most, least) => `${capital(the(least, 'en'))} has less than ${the(most, 'en')}.`,
  equal: 'A friend can give a piece back, to cut it again.',
  share: 'Cut what is left, so that all get some.',
  fair: 'The same share for all!',
  told: (page) => `The same share for all: ${partOf(page.food, shareOf(page), 'en')} each!`,
  ask: (food) => `Each friend has what fraction of ${FOOD_NAMES.en[food].entire}?`,
  both: 'It needs a number above and a number below.',
  short: (fraction, food) => `${said(fraction)} of ${FOOD_NAMES.en[food].one} is shorter than the share.`,
  long: (fraction, food) => `${said(fraction)} of ${FOOD_NAMES.en[food].one} is longer than the share.`,
  swapped: (fraction, food) => `${said(fraction)} is ${fraction.top > fraction.bottom ? 'more' : 'less'} than ${FOOD_NAMES.en[food].entire}.`,
  count: (food) => `Count the boxes: in ${FOOD_NAMES.en[food].entire}, then in the share.`,
  counted: ({ top, bottom }, food) => `${capital(FOOD_NAMES.en[food].entire)}: ${bottom} boxes. The share: ${top}.`,
  again: 'You have just tried it. Look at the two lengths.',
  same: 'These are the same numbers. Look for others.',
  named: (fraction, page) => `${capital(partOf(page.food, shareOf(page), 'en'))} each: ${said(fraction)} of ${FOOD_NAMES.en[page.food].one}.`,
  other: (fraction) => `Yes, ${said(fraction)}! And with other numbers, for the same share?`,
  twice: (first, second) => `${said(first)} = ${said(second)}: written twice, one share.`,
  all: 'One each',
  serve: 'Serve',
  undo: 'Undo',
  check: 'Check',
  atGuest: (guest, has) => `${capital(the(guest, 'en'))}: ${has || 'nothing'}.`,
  atRow: (food, row, has) => `${capital(FOOD_NAMES.en[food].name)} ${row}: ${has || 'nothing left'}.`,
  atKnife: (parts) => `Knife: into ${parts} equal parts.`,
  atNumber: (value) => `Number ${value}.`,
  atSlot: (top, value) => `Number ${top ? 'above' : 'below'}: ${value || 'empty'}.`,
  atButton: (name) => `${name} button.`,
  won: (stars, pages) => (stars === pages ? 'Four fair shares, all on the first try!' : stars > 0 ? `Four fair shares, ${stars} on the first try!` : 'Four fair shares, and none left out!'),
  tutorial: [
    { text: 'One tart for 2 friends: tap knife 2.', keys: 'Keyboard: arrows to knife 2, then Enter.' },
    { text: 'Tap “One each” to give both parts.', keys: 'Keyboard: arrows to “One each”, then Enter.' },
    { text: 'Nothing is left, and all is equal: tap “Serve”.', keys: 'Keyboard: arrows to “Serve”, then Enter.' },
    { text: 'One part out of the 2 of the tart: tap 2, for 1/2.', keys: 'Keyboard: arrows to the 2, then Enter.' },
    { text: 'The share is written: tap “Check”.', keys: 'Keyboard: arrows to “Check”, then Enter.' },
  ],
};

export const texts = spoken({ fr, en });
