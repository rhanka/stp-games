/** Every text of the game, except those of a world, which are in its own file. A status has 38 characters at most: one line at 360 px. */
import { spoken } from '../../core/i18n';
import type { Idea } from './chapters';
import type { HeroId } from './heroes';
import type { HatId, Reward, RewardType, ThingId, TrailId } from './path';
import { WORLD_IDS, type WorldId } from './worlds/ids';
import { NAMES } from './worlds/names';
import type { Words } from '../../core/words';

export interface HeroTexts {
  /** 18 characters at most. */
  name: string;
  /** Status when a cart sends it to rest. */
  rest: string;
}

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  options: { world: string; game: string; look: string; pace: string; view: string };
  looks: { doux: string; pixels: string };
  paces: { calme: string; vif: string };
  worlds: Record<WorldId, string>;
  /** "Record au jardin". */
  places: Record<WorldId, string>;
  /** The obstacle in front of the hero: it acts or is about to, or its gate is open. 38 characters at most. */
  trapNow: { busy: string; open: string; push: string; turned: string; crate: string; raft: string; deep: string; aside: string; shade: string; lit: string; thick: string; gone: string; stir: string; gaze: string; watch: string; mime: string; way: string; free: string };
  /** On ice that is about to break. */
  cracking: string;
  /** On a burning row, out of the shade. */
  sun: string;
  /** Label of a world that the path opens, then the help of a round when it is still closed. */
  worldAt: (name: string, step: number) => string;
  closedWorld: (step: number) => string;
  blocked: string;
  /** Under a kite: status, and the help when it takes the hero. */
  flying: string;
  landing: string;
  kite: string;
  /** As a giant: status, its last two seconds, a round of one minute and its end, then the helps. */
  giant: (name: string) => string;
  smaller: string;
  minute: (seconds: number) => string;
  timeUp: string;
  /** Level finish: status on crossing it, one row before, and the start hint. */
  goal: string;
  finishAhead: string;
  levelHint: (goal: number) => string;
  seed: string;
  giantHint: string;
  games: Record<'balade' | 'niveau-1' | 'geant', string>;
  /** The number of toys is the score, which the page writes. */
  minuteOver: (init: { record: boolean; opened: readonly string[]; next: string | null }) => string;
  /** Helps of the moment, shown by the shell: 60 characters at most. */
  hint: Words;
  chooseHint: Words;
  /** Names of the chapters that every world has, then the help while one lasts. */
  ideas: Record<Exclude<Idea, 'twist' | 'veil'>, string>;
  chapter: (number: number, name: string, also: string | null) => string;
  heroes: Record<HeroId, HeroTexts>;
  /** Buttons in the canvas. */
  choose: string;
  take: string;
  locked: string;
  /** What opens a hero, 37 characters at most: its own goal, or its step on the path. */
  byRow: (goal: number, world: WorldId | null, step: number) => string;
  byLanterns: (goal: number, step: number) => string;
  /** What opens anything else. */
  byStep: (step: number) => string;
  /** Pages of the camp: 8 characters at most. */
  pages: { hero: string; hat: string; trail: string; path: string; house: string };
  hats: Record<HatId, string>;
  trails: Record<TrailId, string>;
  things: Record<ThingId, string>;
  /** Without a hat, without a trail. */
  bare: { hat: string; trail: string };
  /** Kinds of rewards, before a name. */
  kinds: Record<RewardType, string>;
  /** 34 characters at most. */
  missions: Record<string, string>;
  /** Card of the path: which step, the footprints left, and the end of the path. */
  step: (number: number, all: number) => string;
  left: (prints: number) => string;
  pathDone: string;
  /** Status of the pages of the path and of the house. */
  pathStatus: (number: number, left: number) => string;
  houseStatus: (things: number, all: number) => string;
  pathHint: Words;
  /** In its place while the garden stands for the worlds that are on their way. */
  worldsMissing: string;
  /** Helps shown for a moment during an outing. */
  missionDone: (name: string) => string;
  rewardOpen: (name: string) => string;
  nextStep: (name: string, prints: number) => string;
  given: string;
  opened: string;
  advance: (done: number, goal: number) => string;
  /** Status of the choice. */
  showing: (name: string, open: boolean) => string;
  /** The same for a hat or a trail. */
  wearing: (name: string, open: boolean) => string;
  record: (row: number) => string;
  /** The page writes the score, which is the number of rows: the message does not. */
  outcome: (init: { won?: boolean; splash: boolean; moved: boolean; lanterns: number; record: string | null; opened: readonly string[]; next: string | null }) => string;
}

/** Name of a reward in the words of a language. */
export function nameOf(texts: Texts, { type, id }: Reward): string {
  if (type === 'hero') return texts.heroes[id].name;
  return type === 'hat' ? texts.hats[id] : type === 'trail' ? texts.trails[id] : type === 'thing' ? texts.things[id] : texts.worlds[id];
}

const all = (language: 'fr' | 'en', key: 'name' | 'record') => Object.fromEntries(WORLD_IDS.map((id) => [id, NAMES[id][language][key]])) as Record<WorldId, string>;
const twists = (language: 'fr' | 'en') => WORLD_IDS.map((id) => NAMES[id][language].twist);

export const fr: Texts = {
  title: 'Petit Saut',
  summary: 'Aide un petit héros à traverser des mondes pleins de surprises, un saut à la fois.',
  learning: 'Observer un rythme, anticiper un déplacement et choisir le bon moment pour agir.',
  rules: [
    ['Touche le décor pour sauter en avant.', 'Presse Entrée pour sauter en avant.'],
    ['Glisse le doigt pour choisir la direction.', 'Utilise les flèches pour choisir la direction.'],
    'Sur un chemin, passe entre ce qui roule.',
    'Sur l’eau, saute sur ce qui flotte : tu avances avec.',
    'Sur l’herbe, la neige ou le quai, rien ne presse : prends le temps de regarder.',
    'Le voyage a des chapitres : un effort, puis une pause. La vitesse monte très doucement.',
    'Un rebond te lance par-dessus la rangée suivante.',
    'Rarement, une graine te rend géant : tout ce que tu touches est un jouet, qui vole et se repose en douceur.',
    'Parfois, un cerf-volant t’emporte : va à gauche et à droite pour suivre les lanternes, puis il te pose sur une case sûre.',
    ...twists('fr'),
    'Chaque monde a aussi deux ou trois obstacles à lui. Chacun prévient toujours avant de bouger.',
    'Le score est la rangée la plus lointaine atteinte.',
    'Rangées, lanternes et petites missions te font avancer sur le chemin : héros, chapeaux, traînées et objets pour ta maison.',
    'Tout ce qui est ouvert reste ouvert, sur cet appareil. Rien ne presse : le chemin t’attend.',
  ],
  options: { world: 'Monde', game: 'Jeu', look: 'Aspect', pace: 'Rythme', view: 'Vue' },
  looks: { doux: 'Doux', pixels: 'Gros pixels' },
  paces: { calme: 'Calme', vif: 'Vif' },
  worlds: all('fr', 'name'),
  places: all('fr', 'record'),
  trapNow: { busy: 'Attends : ça bouge devant toi.', open: 'Le portillon devant toi est ouvert.', push: 'Tourniquet fermé : pousse-le !', turned: 'Tourniquet ouvert : saute !', crate: 'Caisse devant toi : pousse-la !', raft: 'La caisse flotte : avance !', deep: 'Eau libre : recule, pousse une caisse.', aside: 'Eau libre : va vers la caisse à l’eau.', shade: 'L’ombre est devant toi : saute !', lit: 'L’enseigne est allumée : saute !', thick: 'Glace épaisse devant toi : elle tient.', gone: 'Plus de glace ici : va sur le côté.', stir: 'Il remue : arrête-toi !', gaze: 'Il te regarde : ne bouge plus !', watch: 'Il regarde : attends un peu.', mime: 'Il fait comme toi, à l’envers !', way: 'Passage libre devant toi : passe !', free: 'Il bâille et s’en va : passe !' },
  cracking: 'La glace craque : pars vite !',
  sun: 'Ça chauffe : marche dans l’ombre !',
  worldAt: (name, step) => `${name} (étape ${step})`,
  closedWorld: (step) => `Ce monde s’ouvre à l’étape ${step} du chemin. Voici le jardin.`,
  blocked: 'Passage fermé : essaie un autre côté.',
  giant: (name) => `${name} : saute partout !`,
  smaller: 'Attention, tu vas rapetisser.',
  minute: (seconds) => `Encore ${seconds} seconde${seconds > 1 ? 's' : ''} de géant.`,
  timeUp: 'La minute est finie.',
  goal: 'Arrivée franchie ! Bravo !',
  finishAhead: 'Arrivée devant : encore un saut !',
  levelHint: (goal) => `Rejoins l’arche d’arrivée à la rangée ${goal} !`,
  seed: 'La graine te fait grandir : les jouets s’envolent !',
  giantHint: 'Une minute de géant : fais voler les jouets !',
  games: { balade: 'Balade', 'niveau-1': 'Niveau 1', geant: 'Géant' },
  minuteOver: ({ record, opened, next }) => [
    'Quelle minute ! Tout s’est reposé en douceur.',
    record && 'Nouveau record de géant !',
    opened.length > 0 && `Nouveau : ${opened.join(', ')} !`,
    next && `${next}.`,
  ].filter(Boolean).join(' '),
  flying: 'Tu voles ! Gauche, droite.',
  landing: 'Atterrissage sur la case marquée.',
  kite: 'Le cerf-volant t’emporte : suis les lanternes !',
  hint: ['Touche le décor pour sauter.', 'Presse Entrée pour sauter.'],
  chooseHint: ['Glisse pour choisir, puis touche Jouer.', 'Gauche, droite : choisir. Bas : autre page. Entrée : jouer.'],
  ideas: {
    calm: 'Pause tranquille', river: 'Grande rivière', road: 'Longue route', springs: 'Rebonds en chaîne', narrow: 'Passage étroit', crowd: 'Il y a foule',
  },
  chapter: (number, name, also) => `Chapitre ${number} : ${name}${also ? ` + ${also}` : ''}`,
  heroes: {
    herisson: { name: 'Hérisson', rest: 'Le hérisson se met en boule.' },
    lapin: { name: 'Lapin', rest: 'Le lapin fait une sieste sur le dos.' },
    tortue: { name: 'Tortue', rest: 'La tortue rentre et tourne en toupie.' },
    girafe: { name: 'Girafe', rest: 'La girafe s’assoit, le cou en vague.' },
    cactus: { name: 'Cactus', rest: 'Le cactus s’endort et fleurit.' },
    flamant: { name: 'Flamant', rest: 'Le flamant cache sa tête.' },
    pieuvre: { name: 'Pieuvre', rest: 'La pieuvre s’aplatit comme une crêpe.' },
    bonhomme: { name: 'Bonhomme de neige', rest: 'La tête du bonhomme part en balade.' },
  },
  choose: 'Camp',
  take: 'Jouer',
  locked: 'Pas encore',
  byRow: (goal, world, step) => `Rangée ${goal}${world ? ` ${NAMES[world].fr.record}` : ''}, ou étape ${step}`,
  byLanterns: (goal, step) => `${goal} lanternes, ou étape ${step}`,
  byStep: (step) => `Étape ${step} du chemin`,
  pages: { hero: 'Héros', hat: 'Chapeau', trail: 'Traînée', path: 'Chemin', house: 'Maison' },
  hats: {
    paille: 'Chapeau de paille', bonnet: 'Bonnet à pompon', fleurs: 'Couronne de fleurs', bateau: 'Bateau en papier', toque: 'Toque de chef', feuille: 'Grande feuille',
    helice: 'Casquette à hélice', champignon: 'Chapeau champignon',
  },
  trails: {
    petales: 'Pétales', bulles: 'Bulles', feuilles: 'Feuilles d’automne', flocons: 'Flocons', confettis: 'Confettis', notes: 'Notes de musique', plumes: 'Plumes',
    etoiles: 'Étoiles',
  },
  things: {
    tapis: 'Tapis rond', lampe: 'Lampe', lit: 'Petit lit', plante: 'Plante verte', table: 'Table basse', theiere: 'Théière', tableau: 'Tableau', etagere: 'Étagère',
    coussin: 'Gros coussin', poele: 'Poêle', horloge: 'Horloge', jardiniere: 'Fenêtre fleurie', guirlande: 'Guirlande', musique: 'Boîte à musique', globe: 'Globe',
    lunette: 'Longue-vue',
  },
  bare: { hat: 'Sans chapeau', trail: 'Sans traînée' },
  kinds: { hero: 'Héros', hat: 'Chapeau', trail: 'Traînée', thing: 'Maison', world: 'Monde' },
  missions: {
    rivieres: '3 rivières sans t’arrêter', balade: '4 lanternes en une balade', rebonds: 'Rebondis 6 fois', elan: '8 rangées sans t’arrêter',
    frole: 'Frôle 6 fois ce qui roule', glace: 'Village : 5 lanternes sur la glace', droit: '10 rangées sans pas de côté', voile: '15 rangées de nuit ou de brume',
    tapis: 'Port : traverse 8 tapis', chaine: '2 rebonds de suite', etroit: '12 rangées de passage étroit', plongeurs: 'Vallée : 8 rivières à plongeurs',
    chapitres: '2 chapitres en une balade', foule: '12 rangées dans la foule', champignons: 'Jardin : rebondis 10 fois', loin: 'Rangée 40 en une balade',
    ciel: '6 lanternes en cerf-volant', geant: 'Géant : 25 jouets qui volent', 'demi-tours': 'Marché : 8 rues à demi-tours', 'rivieres-6': '5 rivières sans t’arrêter', 'balade-8': '8 lanternes en une balade', soleil: 'Désert : 8 rangées en plein soleil', enseignes: 'Toits : 8 enseignes allumées',
  },
  step: (number, all) => `Étape ${number} sur ${all}`,
  left: (prints) => `encore ${prints}`,
  pathDone: 'Le chemin est fini. Bravo !',
  pathStatus: (number, left) => `Étape ${number} : encore ${left} empreinte${left > 1 ? 's' : ''}.`,
  houseStatus: (things, all) => `Ta maison a ${things} objet${things > 1 ? 's' : ''} sur ${all}.`,
  pathHint: ['Touche une mission pour la changer.', 'Gauche, droite : une mission. Entrée : la changer.'],
  worldsMissing: 'Le jardin remplace les mondes qui ne sont pas encore là.',
  missionDone: (name) => `Mission réussie : ${name} !`,
  rewardOpen: (name) => `Nouveau : ${name} !`,
  nextStep: (name, prints) => `Prochaine étape du chemin : ${name}, encore ${prints} empreinte${prints > 1 ? 's' : ''}`,
  given: 'Toujours prêt',
  opened: 'Ouvert',
  advance: (done, goal) => `${done} sur ${goal}`,
  wearing: (name, open) => (open ? `${name} : c’est mis.` : `${name} : pas encore.`),
  showing: (name, open) => (open ? `${name} : prêt à sauter.` : `${name} : pas encore prêt.`),
  record: (row) => `Record ${row}`,
  outcome: ({ won, splash, moved, lanterns, record, opened, next }) => [
    won ? 'Bravo, tu as franchi l’arrivée !' : splash ? 'Plouf ! Tout va bien.' : 'Petite pause bien méritée.',
    !moved && 'La balade commence à peine.',
    lanterns > 0 && `Lanternes : ${lanterns}.`,
    record && `Nouveau record ${record} !`,
    opened.length > 0 && `Nouveau : ${opened.join(', ')} !`,
    next && `${next}.`,
  ].filter(Boolean).join(' '),
};

export const en: Texts = {
  title: 'Little Hop',
  summary: 'Help a small hero hop across worlds full of surprises, one jump at a time.',
  learning: 'Watch a rhythm, see a move coming and choose the right moment to act.',
  rules: [
    ['Tap the scene to hop forward.', 'Press Enter to hop forward.'],
    ['Slide a finger to choose the direction.', 'Use the arrows to choose the direction.'],
    'On a path, go between the things that roll.',
    'On the water, hop onto what floats: it carries you.',
    'On grass, snow or the quay there is no hurry: take the time to look.',
    'The journey has chapters: an effort, then a rest. The speed grows very gently.',
    'A spring throws you over the next row.',
    'Rarely, a seed makes you a giant: all that you touch is a toy, which flies and lands softly.',
    'Now and then a kite takes you away: go left and right to follow the lanterns, then it puts you down on a safe cell.',
    ...twists('en'),
    'Each world also has two or three obstacles of its own. Each always gives a warning before it moves.',
    'The score is the furthest row reached.',
    'Rows, lanterns and small missions take you along the path: heroes, hats, trails and things for your house.',
    'What is open stays open, on this device. There is no hurry: the path waits for you.',
  ],
  options: { world: 'World', game: 'Game', look: 'Look', pace: 'Pace', view: 'View' },
  looks: { doux: 'Soft', pixels: 'Big pixels' },
  paces: { calme: 'Calm', vif: 'Lively' },
  worlds: all('en', 'name'),
  places: all('en', 'record'),
  trapNow: { busy: 'Wait: it moves in front of you.', open: 'The gate in front of you is open.', push: 'Turnstile closed: push it!', turned: 'Turnstile open: hop!', crate: 'A crate in front of you: push it!', raft: 'The crate floats: go on!', deep: 'Open water: go back and push a crate.', aside: 'Open water: go to the floating crate.', shade: 'The shade is in front of you: hop!', lit: 'The sign is lit: hop!', thick: 'Thick ice in front of you: it holds.', gone: 'No ice left here: step aside.', stir: 'It stirs: stop!', gaze: 'It looks at you: do not move!', watch: 'It is looking: wait a little.', mime: 'It does as you do, the other way!', way: 'The way in front of you is free: go!', free: 'It yawns and goes away: go!' },
  cracking: 'The ice is cracking: leave quickly!',
  sun: 'It is hot: walk in the shade!',
  worldAt: (name, step) => `${name} (step ${step})`,
  closedWorld: (step) => `This world opens at step ${step}. Here is the garden.`,
  blocked: 'Closed: try another side.',
  giant: (name) => `${name}: hop everywhere!`,
  smaller: 'Careful, you are getting small.',
  minute: (seconds) => `Giant for ${seconds} more second${seconds > 1 ? 's' : ''}.`,
  timeUp: 'The minute is over.',
  goal: 'Finish reached! Well done!',
  finishAhead: 'Finish ahead: one more hop!',
  levelHint: (goal) => `Reach the finish arch at row ${goal}!`,
  seed: 'The seed makes you grow: the toys fly away!',
  giantHint: 'One minute as a giant: make the toys fly!',
  games: { balade: 'Stroll', 'niveau-1': 'Level 1', geant: 'Giant' },
  minuteOver: ({ record, opened, next }) => [
    'What a minute! Everything landed softly.',
    record && 'New giant record!',
    opened.length > 0 && `New: ${opened.join(', ')}!`,
    next && `${next}.`,
  ].filter(Boolean).join(' '),
  flying: 'You are flying! Left, right.',
  landing: 'Landing on the marked cell.',
  kite: 'The kite takes you away: follow the lanterns!',
  hint: ['Tap the scene to hop.', 'Press Enter to hop.'],
  chooseHint: ['Slide to choose, then tap Play.', 'Left, right: choose. Down: next page. Enter: play.'],
  ideas: { calm: 'Quiet rest', river: 'Wide river', road: 'Long road', springs: 'Chain of springs', narrow: 'Narrow passage', crowd: 'A crowd' },
  chapter: (number, name, also) => `Chapter ${number}: ${name}${also ? ` + ${also}` : ''}`,
  heroes: {
    herisson: { name: 'Hedgehog', rest: 'The hedgehog rolls up in a ball.' },
    lapin: { name: 'Rabbit', rest: 'The rabbit takes a nap on its back.' },
    tortue: { name: 'Tortoise', rest: 'The tortoise hides and spins.' },
    girafe: { name: 'Giraffe', rest: 'The giraffe sits, its neck in a wave.' },
    cactus: { name: 'Cactus', rest: 'The cactus falls asleep and blooms.' },
    flamant: { name: 'Flamingo', rest: 'The flamingo hides its head.' },
    pieuvre: { name: 'Octopus', rest: 'The octopus goes flat like a pancake.' },
    bonhomme: { name: 'Snowman', rest: 'The snowman’s head goes for a walk.' },
  },
  choose: 'Camp',
  take: 'Play',
  locked: 'Not yet',
  wearing: (name, open) => (open ? `${name}: it is on.` : `${name}: not yet.`),
  byRow: (goal, world, step) => `Row ${goal}${world ? ` ${NAMES[world].en.record}` : ''}, or step ${step}`,
  byLanterns: (goal, step) => `${goal} lanterns, or step ${step}`,
  byStep: (step) => `Step ${step} of the path`,
  pages: { hero: 'Hero', hat: 'Hat', trail: 'Trail', path: 'Path', house: 'House' },
  hats: {
    paille: 'Straw hat', bonnet: 'Bobble hat', fleurs: 'Flower crown', bateau: 'Paper boat', toque: 'Chef’s hat', feuille: 'Big leaf', helice: 'Propeller cap',
    champignon: 'Mushroom hat',
  },
  trails: {
    petales: 'Petals', bulles: 'Bubbles', feuilles: 'Autumn leaves', flocons: 'Snowflakes', confettis: 'Confetti', notes: 'Music notes', plumes: 'Feathers', etoiles: 'Stars',
  },
  things: {
    tapis: 'Round rug', lampe: 'Lamp', lit: 'Small bed', plante: 'Green plant', table: 'Low table', theiere: 'Teapot', tableau: 'Painting', etagere: 'Shelf',
    coussin: 'Big cushion', poele: 'Stove', horloge: 'Clock', jardiniere: 'Flower window', guirlande: 'Garland', musique: 'Music box', globe: 'Globe', lunette: 'Spyglass',
  },
  bare: { hat: 'No hat', trail: 'No trail' },
  kinds: { hero: 'Hero', hat: 'Hat', trail: 'Trail', thing: 'House', world: 'World' },
  missions: {
    rivieres: '3 rivers without a stop', balade: '4 lanterns in one outing', rebonds: 'Bounce 6 times', elan: '8 rows without a stop', frole: '6 near misses',
    glace: 'Village: 5 lanterns on the ice', droit: '10 rows without a side step', voile: '15 rows of night or mist', tapis: 'Harbour: cross 8 belts',
    chaine: '2 bounces in a row', etroit: '12 rows of narrow passage', plongeurs: 'Valley: 8 rivers with divers', chapitres: '2 chapters in one outing',
    foule: '12 rows in the crowd', champignons: 'Garden: bounce 10 times', loin: 'Row 40 in one outing', ciel: '6 lanterns under a kite', geant: 'Giant: 25 toys that fly', 'demi-tours': 'Market: 8 streets that turn back', 'rivieres-6': '5 rivers without a stop',
    'balade-8': '8 lanterns in one outing', soleil: 'Desert: 8 rows in full sun', enseignes: 'Roofs: 8 lit signs',
  },
  step: (number, all) => `Step ${number} of ${all}`,
  left: (prints) => `${prints} to go`,
  pathDone: 'The path is complete. Well done!',
  pathStatus: (number, left) => `Step ${number}: ${left} footprint${left > 1 ? 's' : ''} to go.`,
  houseStatus: (things, all) => `Your house has ${things} of ${all} things.`,
  pathHint: ['Tap a mission to change it.', 'Left, right: a mission. Enter: change it.'],
  worldsMissing: 'The garden stands in for worlds that are not here yet.',
  missionDone: (name) => `Mission done: ${name}!`,
  rewardOpen: (name) => `New: ${name}!`,
  nextStep: (name, prints) => `Next step of the path: ${name}, ${prints} footprint${prints > 1 ? 's' : ''} to go`,
  given: 'Always ready',
  opened: 'Open',
  advance: (done, goal) => `${done} of ${goal}`,
  showing: (name, open) => (open ? `${name}: ready to hop.` : `${name}: not open yet.`),
  record: (row) => `Record ${row}`,
  outcome: ({ won, splash, moved, lanterns, record, opened, next }) => [
    won ? 'Well done, you reached the finish!' : splash ? 'Splash! All is well.' : 'A well earned little rest.',
    !moved && 'The walk has only just begun.',
    lanterns > 0 && `Lanterns: ${lanterns}.`,
    record && `New record ${record}!`,
    opened.length > 0 && `New: ${opened.join(', ')}!`,
    next && `${next}.`,
  ].filter(Boolean).join(' '),
};

export const texts = spoken({ fr, en });
