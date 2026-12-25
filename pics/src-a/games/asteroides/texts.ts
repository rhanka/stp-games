/** Every text of the game. The statuses fit on one line at 360 px: 38 characters at most. Helps have 60 at most. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Way } from './controls';
import type { Surprise } from './rules';
import type { Level, SectorId, Trip } from './sectors';

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  options: { trip: string; level: string; steering: string; view: string };
  trips: Record<Trip, string>;
  levels: Record<Level, string>;
  ways: Record<Way, string>;
  /** Name of each sector, then what it teaches: a help. */
  sectors: Record<SectorId, readonly [name: string, lesson: string]>;
  /** Steps of the tutorial: with a finger, then with the keyboard. */
  tutorial: Record<LessonId, readonly [touch: string, keys: string]>;
  sector: (name: string, number: number) => string;
  progress: (brought: number, goal: number) => string;
  /** On the button of the line, 9 characters at most. */
  grab: string;
  throw: string;
  line: string;
  shield: string;
  hull: string;
  /** Events, in the status. */
  shieldHeld: string;
  hullHit: string;
  shieldBack: string;
  cut: (count: number) => string;
  merged: string;
  surprises: Record<Surprise, string>;
  grabbed: string;
  nothing: string;
  smuggler: string;
  stolen: string;
  caught: string;
  longRow: (count: number) => string;
  clear: string;
  winning: string;
  losing: string;
  /** The same moments, in large letters over the scene. */
  banners: Record<'clear' | 'winning' | 'losing', string>;
  won: (crystals: number) => string;
  lost: (sector: number, crystals: number) => string;
  finished: (sector: number, crystals: number) => string;
}

export const LESSONS = ['elan', 'marteau', 'cable', 'phare', 'lancer', 'bord'] as const;
export type LessonId = (typeof LESSONS)[number];

const cristaux = (count: number) => (count < 2 ? `${count} cristal` : `${count} cristaux`);
const crystalsOf = (count: number) => (count === 1 ? '1 crystal' : `${count} crystals`);

export const fr: Texts = {
  title: 'Le remorqueur des comètes',
  summary: 'Aux commandes d’un remorqueur rond, Taisson le blaireau casse les comètes et tracte leurs cristaux jusqu’au phare.',
  learning: 'Anticiper une trajectoire, doser un élan, et choisir entre une longue file et la prudence.',
  rules: [
    'Casse les comètes, attrape leurs cristaux et ramène-les au phare.',
    'Montre où aller : le remorqueur pousse, puis glisse sur son élan. Le marteau frappe seul le danger le plus proche.',
    'Le câble accroche seul les cristaux. Une longue file rapporte plus, mais une comète peut la couper.',
    'Avec le bouton du câble, attrape une petite comète, fais-la tourner, puis lance-la.',
    'La glace file vite. Deux morceaux d’argile se recollent. Une comète creuse s’ouvre en deux coups.',
    'Ce qui sort par un bord revient par le bord d’en face, là où les balises s’allument.',
    'Le bouclier prend le premier choc, puis il revient tout seul.',
    ['', 'Au clavier : flèches gauche et droite pour tourner, haut pour pousser, Espace pour frapper, X ou bas pour le câble.'],
  ],
  options: { trip: 'Voyage', level: 'Niveau', steering: 'Pilotage', view: 'Vue' },
  trips: { proche: 'La rade', anneaux: 'Les anneaux', large: 'Le grand large', sansfin: 'Sans fin' },
  levels: { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' },
  ways: { doigt: 'Montrer où aller', barre: 'Tenir et glisser' },
  sectors: {
    drift: ['La dérive', 'Vise et relâche, puis montre où aller : ici, tout glisse.'],
    hammer: ['Le marteau', 'Approche une comète : le marteau la casse en deux.'],
    chain: ['L’attelage', 'Une longue file vaut plus, mais elle balance.'],
    edges: ['Les passages', 'Sors par un bord : tu reviens par celui d’en face.'],
    giant: ['La géante', 'Une géante en donne deux, puis quatre : garde de la place.'],
    throw: ['La fronde', 'Attrape une petite comète et lance-la sur une grosse.'],
    ice: ['La glace vive', 'Les éclats de glace filent loin : reste à distance.'],
    clay: ['L’argile', 'Deux morceaux d’argile se recollent : ne tarde pas.'],
    hollow: ['Les creuses', 'Deux coups ouvrent une comète creuse : surprise !'],
    current: ['Le courant', 'Le courant emporte tout vers le bas : pousse contre lui.'],
    smuggler: ['La contrebande', 'Mirette vole les cristaux : frappe quand elle tire.'],
    swirl: ['Le tourbillon', 'Ici, tout tourne autour du phare : coupe par le centre.'],
    wander: ['Le phare errant', 'Le phare se promène : va à sa rencontre.'],
    shower: ['L’averse', 'Les comètes arrivent en ligne : cherche le trou.'],
    convoy: ['Le grand convoi', 'Tout arrive à la fois : reste près du phare.'],
  },
  tutorial: {
    elan: ['Touche l’espace : Taisson s’élance de ce côté.', 'Appuie sur Espace : Taisson s’élance.'],
    marteau: ['Touche près de la comète : le marteau frappe seul.', 'Avance avec la flèche du haut, frappe avec Espace.'],
    cable: ['Touche le cristal : en passant, le câble l’accroche.', 'Avance avec la flèche du haut : le câble l’accroche.'],
    phare: ['Touche le phare : une longue file rapporte plus.', 'Avance jusqu’au phare : une longue file rapporte plus.'],
    lancer: ['Touche Lancer : la petite comète part vers la grosse.', 'Appuie sur X : la petite comète part vers la grosse.'],
    bord: ['Touche à droite du bord : tu reviens en face.', 'Tourne à droite, avance : tu reviens en face.'],
  },
  sector: (name, number) => `Secteur ${number} : ${name}`,
  progress: (brought, goal) => `Au phare : ${cristaux(brought)} sur ${goal}`,
  grab: 'Attraper',
  throw: 'Lancer',
  line: 'Câble',
  shield: 'Bouclier',
  hull: 'Coque',
  shieldHeld: 'Choc ! Le bouclier a tenu.',
  hullHit: 'Aïe ! La coque a une bosse.',
  shieldBack: 'Le bouclier est revenu.',
  cut: (count) => (count === 1 ? 'Câble coupé : un cristal s’en va.' : `Câble coupé : ${count} cristaux s’en vont.`),
  merged: 'L’argile se recolle !',
  surprises: {
    crystals: 'Surprise : trois cristaux !',
    shield: 'Surprise : un bouclier neuf !',
    pulse: 'Surprise : une onde écarte tout !',
    traveller: 'Surprise : un voyageur te salue !',
  },
  grabbed: 'Comète au câble : lance-la !',
  nothing: 'Rien à attraper tout près.',
  smuggler: 'Mirette la pie approche…',
  stolen: 'Mirette emporte un cristal !',
  caught: 'Mirette lâche son butin !',
  longRow: (count) => `Belle file : ${count} cristaux d’un coup !`,
  clear: 'La voie est libre, en avant !',
  winning: 'Les voyageurs te font signe !',
  losing: 'Le remorqueur a besoin d’un garage.',
  banners: { clear: 'Secteur ouvert !', winning: 'Voyage réussi !', losing: 'Retour au port' },
  won: (crystals) => `Cinq secteurs ouverts et ${cristaux(crystals)} au phare. Taisson peut enfin goûter !`,
  lost: (sector, crystals) => `Arrivée au secteur ${sector}, avec ${cristaux(crystals)} au phare. Taisson répare la coque.`,
  finished: (sector, crystals) => `Balade jusqu’au secteur ${sector}, avec ${cristaux(crystals)} au phare.`,
};

export const en: Texts = {
  title: 'The Comet Tug',
  summary: 'At the helm of a round tug, Taisson the badger cracks comets and tows their crystals to the lighthouse.',
  learning: 'Foresee a path, measure a drift, and choose between a long chain and caution.',
  rules: [
    'Crack the comets, catch their crystals and bring them to the lighthouse.',
    'Show where to go: the tug pushes, then drifts on. The hammer strikes the nearest danger by itself.',
    'The line hooks crystals by itself. A long chain is worth more, but a comet can cut it.',
    'With the button of the line, catch a small comet, swing it round, then throw it.',
    'Ice flies off fast. Two pieces of clay stick together again. A hollow comet opens in two blows.',
    'What leaves through an edge comes back through the opposite one, where the buoys light up.',
    'The shield takes the first hit, then comes back by itself.',
    ['', 'On a keyboard: left and right arrows to turn, up to push, Space to strike, X or down for the line.'],
  ],
  options: { trip: 'Trip', level: 'Level', steering: 'Steering', view: 'View' },
  trips: { proche: 'The harbour', anneaux: 'The rings', large: 'The open sky', sansfin: 'Endless' },
  levels: { facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  ways: { doigt: 'Show where to go', barre: 'Hold and slide' },
  sectors: {
    drift: ['The drift', 'Aim and let go, then show where to go: all things slide.'],
    hammer: ['The hammer', 'Come near a comet: the hammer cracks it in two.'],
    chain: ['The chain', 'A long chain is worth more, but it swings.'],
    edges: ['The passages', 'Leave through an edge: you come back opposite.'],
    giant: ['The giant', 'A giant gives two, then four: keep some room.'],
    throw: ['The sling', 'Catch a small comet and throw it at a large one.'],
    ice: ['Quick ice', 'Pieces of ice fly far: keep your distance.'],
    clay: ['The clay', 'Two pieces of clay stick together again: be quick.'],
    hollow: ['The hollow ones', 'Two blows open a hollow comet: surprise!'],
    current: ['The current', 'The current takes everything down: push against it.'],
    smuggler: ['The smuggler', 'Mirette steals crystals: strike while she pulls.'],
    swirl: ['The whirl', 'Here, all things turn round the lighthouse: cut across.'],
    wander: ['The rover', 'The lighthouse goes for a walk: go and meet it.'],
    shower: ['The shower', 'The comets come in a line: look for the gap.'],
    convoy: ['The convoy', 'Everything comes at once: stay near the lighthouse.'],
  },
  tutorial: {
    elan: ['Touch the sky: Taisson sets off that way.', 'Press Space: Taisson sets off.'],
    marteau: ['Touch near the comet: the hammer strikes by itself.', 'Push with the up arrow, strike with Space.'],
    cable: ['Touch the crystal: the line hooks it on the way.', 'Push with the up arrow: the line hooks it.'],
    phare: ['Touch the lighthouse: a long chain is worth more.', 'Push to the lighthouse: a long chain is worth more.'],
    lancer: ['Touch Throw: the small comet flies to the large one.', 'Press X: the small comet flies to the large one.'],
    bord: ['Touch right of the edge: you come back opposite.', 'Turn right and push: you come back opposite.'],
  },
  sector: (name, number) => `Sector ${number}: ${name}`,
  progress: (brought, goal) => `At the lighthouse: ${brought} of ${goal}`,
  grab: 'Catch',
  throw: 'Throw',
  line: 'Line',
  shield: 'Shield',
  hull: 'Hull',
  shieldHeld: 'Bump! The shield held.',
  hullHit: 'Ouch! The hull has a dent.',
  shieldBack: 'The shield is back.',
  cut: (count) => (count === 1 ? 'Line cut: a crystal drifts off.' : `Line cut: ${count} crystals drift off.`),
  merged: 'The clay sticks together!',
  surprises: {
    crystals: 'Surprise: three crystals!',
    shield: 'Surprise: a new shield!',
    pulse: 'Surprise: a wave clears the way!',
    traveller: 'Surprise: a traveller says hello!',
  },
  grabbed: 'Comet on the line: throw it!',
  nothing: 'Nothing to catch nearby.',
  smuggler: 'Mirette the magpie is coming…',
  stolen: 'Mirette takes a crystal away!',
  caught: 'Mirette drops her loot!',
  longRow: (count) => `Fine chain: ${count} crystals at once!`,
  clear: 'The way is open, off you go!',
  winning: 'The travellers wave at you!',
  losing: 'The tug needs a repair shop.',
  banners: { clear: 'Sector open!', winning: 'Trip complete!', losing: 'Back to port' },
  won: (crystals) => `Five sectors open and ${crystalsOf(crystals)} at the lighthouse. Time for Taisson’s tea!`,
  lost: (sector, crystals) => `You reached sector ${sector}, with ${crystalsOf(crystals)} at the lighthouse. Taisson mends the hull.`,
  finished: (sector, crystals) => `A ride to sector ${sector}, with ${crystalsOf(crystals)} at the lighthouse.`,
};

export const texts = spoken({ fr, en });
