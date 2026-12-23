/** The things, the nine spots of the room, and the sentences: each one is data, put into words by `say`, in French or in English. */

export type Lang = 'fr' | 'en';

export const SPOTS = ['etagere:sur', 'lit:sur', 'lit:sous', 'table:sur', 'table:sous', 'boite:dans', 'boite:cote', 'chaise:sur', 'chaise:sous'] as const;
export type Spot = (typeof SPOTS)[number];
export type Furniture = 'etagere' | 'lit' | 'table' | 'boite' | 'chaise';
export type Way = 'sur' | 'sous' | 'dans' | 'cote';
export const furnitureOf = (spot: Spot): Furniture => spot.split(':')[0] as Furniture;
export const wayOf = (spot: Spot): Way => spot.split(':')[1] as Way;
/** The other spot of the same piece of furniture, or null: the shelf has one. */
export const twinOf = (spot: Spot): Spot | null => SPOTS.find((other) => other !== spot && furnitureOf(other) === furnitureOf(spot)) ?? null;

interface Name { readonly fr: string; /** Feminine in French. */ readonly f?: true; readonly en: string }
/** The twelve things of every level. */
export const PLAIN = {
  ballon: { fr: 'ballon', en: 'ball' },
  livre: { fr: 'livre', en: 'book' },
  chapeau: { fr: 'chapeau', en: 'hat' },
  parapluie: { fr: 'parapluie', en: 'umbrella' },
  cadeau: { fr: 'cadeau', en: 'present' },
  chat: { fr: 'chat', en: 'cat' },
  lapin: { fr: 'lapin', en: 'rabbit' },
  cle: { fr: 'clé', f: true, en: 'key' },
  pomme: { fr: 'pomme', f: true, en: 'apple' },
  fleur: { fr: 'fleur', f: true, en: 'flower' },
  voiture: { fr: 'voiture', f: true, en: 'car' },
  toupie: { fr: 'toupie', f: true, en: 'spinning top' },
} as const satisfies Record<string, Name>;
/** Told apart by one word, and by what is seen: a pattern or a size, never a colour. */
const PAIRED = {
  'ballon-raye': { fr: 'ballon rayé', en: 'striped ball' },
  'ballon-pois': { fr: 'ballon à pois', en: 'spotted ball' },
  'cadeau-grand': { fr: 'grand cadeau', en: 'big present' },
  'cadeau-petit': { fr: 'petit cadeau', en: 'small present' },
  'voiture-grande': { fr: 'grande voiture', f: true, en: 'big car' },
  'voiture-petite': { fr: 'petite voiture', f: true, en: 'small car' },
} as const satisfies Record<string, Name>;
export type PlainThing = keyof typeof PLAIN;
export type Thing = PlainThing | keyof typeof PAIRED;
export const PAIRS: readonly (readonly [Thing, Thing, PlainThing])[] = [['ballon-raye', 'ballon-pois', 'ballon'], ['cadeau-grand', 'cadeau-petit', 'cadeau'], ['voiture-grande', 'voiture-petite', 'voiture']];
const NAMES: Readonly<Record<Thing, Name>> = { ...PLAIN, ...PAIRED };
export const THINGS = Object.keys(NAMES) as Thing[];
export const PLAIN_THINGS = Object.keys(PLAIN) as PlainThing[];
export const isFeminine = (thing: Thing): boolean => NAMES[thing].f === true;
export const isAnimal = (thing: Thing): boolean => thing === 'chat' || thing === 'lapin';

/** "la clé", "the key". */
export const the = (thing: Thing, lang: Lang): string => (lang === 'en' ? `the ${NAMES[thing].en}` : `${isFeminine(thing) ? 'la' : 'le'} ${NAMES[thing].fr}`);
/** "une clé", "a key", "an apple". */
const one = (thing: Thing, lang: Lang): string => {
  const { fr, en } = NAMES[thing];
  return lang === 'en' ? `${/^[aeiou]/.test(en) ? 'an' : 'a'} ${en}` : `${isFeminine(thing) ? 'une' : 'un'} ${fr}`;
};

const PLACES: Readonly<Record<Lang, Readonly<Record<Furniture, string>>>> = {
  fr: { etagere: 'l’étagère', lit: 'le lit', table: 'la table', boite: 'la boîte', chaise: 'la chaise' },
  en: { etagere: 'the shelf', lit: 'the bed', table: 'the table', boite: 'the box', chaise: 'the chair' },
};
const WAYS: Readonly<Record<Lang, Readonly<Record<Way, string>>>> = {
  fr: { sur: 'sur', sous: 'sous', dans: 'dans', cote: 'à côté de' },
  en: { sur: 'on', sous: 'under', dans: 'in', cote: 'next to' },
};
/** When the piece of furniture has just been named: "elle est dessous", "under it". */
const NEARBY: Readonly<Record<Lang, Readonly<Record<Way, string>>>> = {
  fr: { sur: 'dessus', sous: 'dessous', dans: 'dedans', cote: 'à côté' },
  en: { sur: 'on it', sous: 'under it', dans: 'in it', cote: 'next to it' },
};
/** "sous la table", "under the table". */
export const placeWords = (spot: Spot, lang: Lang): string => `${WAYS[lang][wayOf(spot)]} ${PLACES[lang][furnitureOf(spot)]}`;
/** "la table", "the table". */
export const furnitureWords = (spot: Spot, lang: Lang): string => PLACES[lang][furnitureOf(spot)];
export const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);

export type Person = 'Léo' | 'Mia';
export const PEOPLE: readonly Person[] = ['Léo', 'Mia'];

/** How a thing is said to be somewhere. `cache` is for the animals, `cachee` for the things, `roule` for what is round. */
export type How = 'est' | 'assis' | 'cache' | 'cachee' | 'roule';
export type Sentence =
  | { readonly kind: 'is'; readonly how: How; readonly thing: Thing; readonly spot: Spot }
  | { readonly kind: 'there'; readonly thing: Thing; readonly spot: Spot }
  /** The other one of the pair is at the other spot of the same piece of furniture. */
  | { readonly kind: 'both'; readonly thing: Thing; readonly spot: Spot; readonly other: Thing }
  /** Not at the other spot of the same piece of furniture: at this one. */
  | { readonly kind: 'not'; readonly thing: Thing; readonly spot: Spot }
  /** Of a story. `then`: the same person goes on. */
  | { readonly kind: 'put'; readonly thing: Thing; readonly spot: Spot; readonly who: Person; readonly then: boolean; readonly verb: 'pose' | 'met' | 'range' }
  /** `named`: `it` when the thing has just been named, `the` when it is named again, `found` when time has gone by. */
  | { readonly kind: 'take'; readonly thing: Thing; readonly spot: Spot; readonly who: Person; readonly named: 'it' | 'the' | 'found' }
  /** True, and useless. */
  | { readonly kind: 'aside'; readonly index: number }
  /** One sentence of `CLUES`. */
  | { readonly kind: 'clue'; readonly index: number; readonly part: number };

/** A piece of a sentence. `thing`: what is spoken of; `spot`: where it is; `clue`: what tells which thing it is. */
export interface Segment { readonly text: string; readonly role?: 'thing' | 'spot' | 'clue'; readonly of?: Thing }

/**
 * Texts that never name the place: it is always to be worked out, from what one does there or from another word. In most of them the thing is
 * not named either. `{…}` tells which thing it is, `[…]` where it goes. `fits` are all the things of the game that the text could mean: only
 * the first one is ever offered.
 */
export interface Clue { readonly spot: Spot; readonly fits: readonly PlainThing[]; readonly fr: readonly string[]; readonly en: readonly string[] }
export const CLUES: readonly Clue[] = [
  // The thing and the place are to be found.
  { spot: 'chaise:sur', fits: ['parapluie', 'chapeau', 'cle', 'voiture'], fr: ['{Il pleut} et Mia va sortir.', 'Ce qu’il lui faut est [sur le siège].'], en: ['{It is raining} and Mia is going out.', 'What she needs is [on the seat].'] },
  { spot: 'boite:dans', fits: ['pomme', 'fleur', 'lapin'], fr: ['Le lapin a {faim}.', 'Son goûter l’attend [au fond du coffre à jouets].'], en: ['The rabbit is {hungry}.', 'Its snack is waiting [at the bottom of the toy chest].'] },
  { spot: 'lit:sous', fits: ['livre'], fr: ['Léo [s’est endormi].', 'Ce qu’il {lisait} a glissé [par terre, sous lui].'], en: ['Léo [fell asleep].', 'What he was {reading} slid [to the floor, under him].'] },
  { spot: 'etagere:sur', fits: ['cle'], fr: ['La porte est fermée.', 'Mia trouve de quoi {l’ouvrir} [tout en haut, contre le mur].'], en: ['The door is locked.', 'Mia finds what will {open it} [high up, against the wall].'] },
  { spot: 'table:sur', fits: ['fleur'], fr: ['Elle sent bon et elle a des {pétales}.', 'Mia la pose [entre les assiettes].'], en: ['It smells nice and it has {petals}.', 'Mia puts it [between the plates].'] },
  { spot: 'boite:dans', fits: ['lapin'], fr: ['Qui se cache ?', 'Deux {longues oreilles} dépassent [du coffre à jouets].'], en: ['Who is hiding?', 'Two {long ears} stick [out of the toy chest].'] },
  { spot: 'chaise:sous', fits: ['ballon', 'toupie'], fr: ['Après le match, Mia [s’assoit pour goûter].', 'Ce qu’elle {lançait} roule [sous elle].'], en: ['After the match, Mia [sits down to eat].', 'What she was {throwing} rolls [under her].'] },
  { spot: 'lit:sur', fits: ['chapeau', 'parapluie'], fr: ['Le soleil tape.', 'Ce qui protège la {tête} de Léo est [près de l’oreiller].'], en: ['The sun is strong.', 'What protects Léo’s {head} is [near the pillow].'] },
  { spot: 'boite:cote', fits: ['voiture'], fr: ['Elle a quatre {roues}.', 'Léo la gare [tout près du coffre à jouets].'], en: ['It has four {wheels}.', 'Léo parks it [right beside the toy chest].'] },
  { spot: 'table:sous', fits: ['cadeau'], fr: ['C’est l’anniversaire de Léo !', 'Ce qu’il va {déballer} est [sous le meuble où l’on mange].'], en: ['It is Léo’s birthday!', 'What he will {unwrap} is [under the place where we eat].'] },
  { spot: 'table:sur', fits: ['toupie', 'ballon'], fr: ['Elle {tourne}, tourne, puis elle tombe.', 'Mia la lance [au milieu des assiettes].'], en: ['It {spins} and spins, then it falls over.', 'Mia sets it going [among the plates].'] },
  { spot: 'etagere:sur', fits: ['livre'], fr: ['Léo a lu la dernière {page}.', 'Il range son histoire [en haut, contre le mur].'], en: ['Léo has read the last {page}.', 'He puts his story away [up high, against the wall].'] },
  { spot: 'chaise:sous', fits: ['cadeau'], fr: ['Un {ruban} dessus, une surprise dedans !', 'Mia le cache [sous le siège].'], en: ['A {ribbon} on top, a surprise inside!', 'Mia hides it [under the seat].'] },
  { spot: 'boite:cote', fits: ['parapluie', 'chapeau'], fr: ['Dehors, il pleut encore.', 'Ce qui a {protégé} Mia sèche [à côté du coffre à jouets].'], en: ['Outside, it is still raining.', 'What kept Mia {dry} is dripping [next to the toy chest].'] },
  // The thing is named, and the place is to be found.
  { spot: 'lit:sous', fits: ['chat'], fr: ['Le {chat} se cache [sous le meuble où l’on dort].'], en: ['The {cat} is hiding [under the thing we sleep in].'] },
  { spot: 'table:sur', fits: ['chat'], fr: ['Le {chat} a sauté [sur le meuble où l’on met le couvert].'], en: ['The {cat} jumped up [where we put our plates for dinner].'] },
  { spot: 'table:sous', fits: ['lapin'], fr: ['Le {lapin} grignote [sous le meuble où l’on met le couvert].'], en: ['The {rabbit} is nibbling [under the place where we put our plates].'] },
  { spot: 'chaise:sur', fits: ['lapin'], fr: ['Léo veut [s’asseoir] pour manger.', 'Le {lapin} a pris [sa place] !'], en: ['Léo wants to [sit down] to eat.', 'The {rabbit} took [his seat]!'] },
  { spot: 'boite:dans', fits: ['cle'], fr: ['Mia ouvre [le coffre à jouets].', 'Une {clé} brille [tout au fond] !'], en: ['Mia opens [the toy chest].', 'A {key} is shining [at the bottom]!'] },
  { spot: 'lit:sur', fits: ['voiture'], fr: ['La {voiture} roule [sur la couverture], jusqu’à [l’oreiller].'], en: ['The {car} drives [over the blanket], up to [the pillow].'] },
  { spot: 'lit:sur', fits: ['cadeau'], fr: ['Léo va [se coucher].', 'Surprise : un {cadeau} l’attend [sur la couverture] !'], en: ['Léo is [going to sleep].', 'Surprise: a {present} is waiting [on the blanket]!'] },
  { spot: 'etagere:sur', fits: ['fleur'], fr: ['La {fleur} est trop haute pour Léo.', 'Elle est [sur la planche fixée au mur].'], en: ['The {flower} is too high up for Léo.', 'It is [on the board fixed to the wall].'] },
  { spot: 'chaise:sous', fits: ['pomme'], fr: ['Léo [s’assoit pour manger].', 'Sa {pomme} tombe et roule [sous lui] !'], en: ['Léo [sits down to eat].', 'His {apple} falls and rolls [under him]!'] },
  { spot: 'boite:cote', fits: ['ballon'], fr: ['Le {ballon} n’est pas [dans le coffre à jouets].', 'Il est par terre, [juste à côté].'], en: ['The {ball} is not [in the toy chest].', 'It is on the floor, [right beside it].'] },
];

export const ASIDES: Readonly<Record<Lang, readonly string[]>> = {
  fr: ['C’est bientôt l’heure du goûter.', 'Papi arrive ce soir.', 'Demain, il y a école.', 'Dehors, les oiseaux chantent.'],
  en: ['It is almost snack time.', 'Grandpa is coming tonight.', 'There is school tomorrow.', 'Outside, the birds are singing.'],
};

const marked = (text: string, of: Thing): Segment[] => (text.match(/\{[^}]*\}|\[[^\]]*\]|[^{[]+/g) ?? []).map((part): Segment =>
  (part[0] === '{' ? { text: part.slice(1, -1), role: 'clue', of } : part[0] === '[' ? { text: part.slice(1, -1), role: 'spot', of } : { text: part }));

/** A sentence in words. Its pieces, one after the other, are the whole text of it. */
export function say(sentence: Sentence, lang: Lang): Segment[] {
  const fr = lang === 'fr';
  if (sentence.kind === 'aside') return [{ text: ASIDES[lang][sentence.index] }];
  if (sentence.kind === 'clue') {
    const { fits, [lang]: texts } = CLUES[sentence.index];
    return marked(texts[sentence.part], fits[0]);
  }
  const { thing, spot } = sentence;
  const name: Segment = { text: the(thing, lang), role: 'thing', of: thing };
  const first: Segment = { ...name, text: capital(name.text) };
  const place: Segment = { text: placeWords(spot, lang), role: 'spot', of: thing };
  const e = isFeminine(thing) ? 'e' : '';
  switch (sentence.kind) {
    case 'is': {
      const verb = fr ? { est: 'est', assis: 'est assis', cache: 'se cache', cachee: `est caché${e}`, roule: 'a roulé' } : { est: 'is', assis: 'is sitting', cache: 'is hiding', cachee: 'is hidden', roule: 'rolled' };
      return [first, { text: ` ${verb[sentence.how]} ` }, place, { text: '.' }];
    }
    case 'there': {
      const thingHere: Segment = { ...name, text: one(thing, lang) };
      return fr ? [{ ...place, text: capital(place.text) }, { text: ', il y a ' }, thingHere, { text: '.' }] : [{ text: 'There is ' }, thingHere, { text: ' ' }, place, { text: '.' }];
    }
    case 'both': {
      const { other } = sentence;
      const beside: Segment = { text: NEARBY[lang][wayOf(twinOf(spot)!)], role: 'spot', of: other };
      return [first, { text: fr ? ' est ' : ' is ' }, place, { text: fr ? ' et ' : ' and ' }, { text: fr ? 'l’autre' : 'the other one', role: 'thing', of: other }, { text: fr ? ' est ' : ' is ' }, beside, { text: '.' }];
    }
    case 'not': {
      const denied = placeWords(twinOf(spot)!, lang);
      const beside: Segment = { ...place, text: NEARBY[lang][wayOf(spot)] };
      return fr ? [first, { text: ` n’est pas ${denied} : ${isFeminine(thing) ? 'elle' : 'il'} est ` }, beside, { text: '.' }] : [first, { text: ` is not ${denied} but ` }, beside, { text: '.' }];
    }
    case 'put': {
      const { who, then, verb } = sentence;
      const start = then ? (fr ? `Puis ${who === 'Léo' ? 'il' : 'elle'} ` : `Then ${who === 'Léo' ? 'he' : 'she'} `) : `${who} `;
      return [{ text: `${start}${fr ? verb : 'puts'} ` }, name, { text: ' ' }, place, { text: '.' }];
    }
    case 'take': {
      const { who, named } = sentence;
      const it = fr ? (e ? 'la' : 'le') : 'it';
      if (named === 'it') return fr ? [{ text: `${who} ` }, { ...name, text: it }, { text: ` prend et ${it} met ` }, place, { text: '.' }] : [{ text: `${who} takes ` }, { ...name, text: it }, { text: ' and puts it ' }, place, { text: '.' }];
      const verb = fr ? (named === 'found' ? 'retrouve' : 'prend') : named === 'found' ? 'finds' : 'takes';
      return [{ text: `${who} ${verb} ` }, name, { text: fr ? ` et ${it} met ` : ' and puts it ' }, place, { text: '.' }];
    }
  }
}
export const textOf = (segments: readonly Segment[]): string => segments.map(({ text }) => text).join('');
/** Where the things are once this sentence is true, or done. */
export function factsOf(sentence: Sentence): readonly { readonly thing: Thing; readonly spot: Spot }[] {
  if (sentence.kind === 'aside' || sentence.kind === 'clue') return [];
  const { thing, spot } = sentence;
  return sentence.kind === 'both' ? [{ thing, spot }, { thing: sentence.other, spot: twinOf(spot)! }] : [{ thing, spot }];
}

/** The words that differ between two places: "sur" and "sous" for "sur le lit" and "sous le lit". From, then to, in letters. */
export function differs(text: string, other: string): readonly [from: number, to: number] {
  const [a, b] = [text.split(' '), other.split(' ')];
  let head = 0;
  while (head < a.length - 1 && head < b.length - 1 && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - 1 - head && tail < b.length - 1 - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const start = a.slice(0, head).join(' ').length + (head ? 1 : 0);
  return [start, start + a.slice(head, a.length - tail).join(' ').length];
}
