/** Every text of the game, except those of a world, which are in its own file. A status has 38 characters at most: one line at 360 px. */
import type { Idea } from './chapters';
import type { HeroId } from './heroes';
import { WORLDS } from './worlds';
import type { WorldId } from './worlds/ids';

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
  rules: string[];
  options: { world: string; look: string; pace: string; view: string };
  looks: { doux: string; pixels: string };
  paces: { calme: string; vif: string };
  worlds: Record<WorldId, string>;
  blocked: string;
  /** Helps of the moment, shown by the shell: 60 characters at most. */
  hint: string;
  chooseHint: string;
  /** Names of the chapters that every world has, then the help while one lasts. */
  ideas: Record<Exclude<Idea, 'twist' | 'veil'>, string>;
  chapter: (number: number, name: string, also: string | null) => string;
  heroes: Record<HeroId, HeroTexts>;
  /** Buttons in the canvas. */
  choose: string;
  take: string;
  locked: string;
  /** What opens a hero, 34 characters at most, then where the player is. */
  byRow: (goal: number, world: WorldId | null) => string;
  byLanterns: (goal: number) => string;
  given: string;
  opened: string;
  advance: (done: number, goal: number) => string;
  /** Status of the choice. */
  showing: (name: string, open: boolean) => string;
  record: (row: number) => string;
  outcome: (init: { splash: boolean; rows: number; lanterns: number; record: string | null; opened: readonly string[] }) => string;
}

const names = (language: 'fr' | 'en') => Object.fromEntries(WORLDS.map(({ id, texts }) => [id, texts[language].name])) as Record<WorldId, string>;
const places = (language: 'fr' | 'en', id: WorldId) => WORLDS.find((world) => world.id === id)?.texts[language].record ?? '';

export const fr: Texts = {
  title: 'Petit Saut',
  summary: 'Aide un petit héros à traverser des mondes pleins de surprises, un saut à la fois.',
  learning: 'Observer un rythme, anticiper un déplacement et choisir le bon moment pour agir.',
  rules: [
    'Touche le décor, ou presse Entrée, pour sauter en avant.',
    'Glisse le doigt, ou utilise les flèches, pour choisir la direction.',
    'Sur un chemin, passe entre ce qui roule.',
    'Sur l’eau, saute sur ce qui flotte : tu avances avec.',
    'Sur l’herbe, la neige ou le quai, rien ne presse : prends le temps de regarder.',
    'Le voyage a des chapitres : un effort, puis une pause. La vitesse monte très doucement.',
    'Un rebond te lance par-dessus la rangée suivante.',
    ...WORLDS.map(({ texts }) => texts.fr.twist),
    'Le score est la rangée la plus lointaine atteinte.',
    'Les rangées et les lanternes ramassées ouvrent de nouveaux héros. Ils restent sur cet appareil.',
  ],
  options: { world: 'Monde', look: 'Aspect', pace: 'Rythme', view: 'Vue' },
  looks: { doux: 'Doux', pixels: 'Gros pixels' },
  paces: { calme: 'Calme', vif: 'Vif' },
  worlds: names('fr'),
  blocked: 'Passage fermé : essaie un autre côté.',
  hint: 'Touche le décor ou presse Entrée pour sauter.',
  chooseHint: 'Flèches pour changer de héros, Entrée pour jouer.',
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
  choose: 'Héros',
  take: 'Jouer',
  locked: 'Pas encore',
  byRow: (goal, world) => `Atteins la rangée ${goal}${world ? ` ${places('fr', world)}` : ''}`,
  byLanterns: (goal) => `Ramasse ${goal} lanternes`,
  given: 'Toujours prêt',
  opened: 'Ouvert',
  advance: (done, goal) => `${done} sur ${goal}`,
  showing: (name, open) => (open ? `${name} : prêt à sauter.` : `${name} : pas encore prêt.`),
  record: (row) => `Record ${row}`,
  outcome: ({ splash, rows, lanterns, record, opened }) => [
    splash ? 'Plouf ! Tout va bien.' : 'Petite pause bien méritée.',
    rows === 0 ? 'La balade commence à peine.' : `Tu as traversé ${rows} rangée${rows > 1 ? 's' : ''}.`,
    lanterns > 0 && `Lanternes : ${lanterns}.`,
    record && `Nouveau record ${record} !`,
    opened.length > 0 && `Nouveau héros : ${opened.join(', ')} !`,
  ].filter(Boolean).join(' '),
};

export const en: Texts = {
  title: 'Little Hop',
  summary: 'Help a small hero across worlds full of surprises, one hop at a time.',
  learning: 'Watch a rhythm, see a move coming and choose the right moment to act.',
  rules: [
    'Tap the scene, or press Enter, to hop forward.',
    'Slide a finger, or use the arrows, to choose the direction.',
    'On a path, go between the things that roll.',
    'On the water, hop onto what floats: it carries you.',
    'On grass, snow or the quay there is no hurry: take the time to look.',
    'The journey has chapters: an effort, then a rest. The speed grows very gently.',
    'A spring throws you over the next row.',
    ...WORLDS.map(({ texts }) => texts.en.twist),
    'The score is the furthest row reached.',
    'Rows and gathered lanterns open new heroes. They stay on this device.',
  ],
  options: { world: 'World', look: 'Look', pace: 'Pace', view: 'View' },
  looks: { doux: 'Soft', pixels: 'Big pixels' },
  paces: { calme: 'Calm', vif: 'Lively' },
  worlds: names('en'),
  blocked: 'Closed: try another side.',
  hint: 'Tap the scene or press Enter to hop.',
  chooseHint: 'Arrows to change hero, Enter to play.',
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
  choose: 'Hero',
  take: 'Play',
  locked: 'Not yet',
  byRow: (goal, world) => `Reach row ${goal}${world ? ` ${places('en', world)}` : ''}`,
  byLanterns: (goal) => `Gather ${goal} lanterns`,
  given: 'Always ready',
  opened: 'Open',
  advance: (done, goal) => `${done} of ${goal}`,
  showing: (name, open) => (open ? `${name}: ready to hop.` : `${name}: not open yet.`),
  record: (row) => `Record ${row}`,
  outcome: ({ splash, rows, lanterns, record, opened }) => [
    splash ? 'Splash! All is well.' : 'A well earned little rest.',
    rows === 0 ? 'The walk has only just begun.' : `You crossed ${rows} row${rows > 1 ? 's' : ''}.`,
    lanterns > 0 && `Lanterns: ${lanterns}.`,
    record && `New record ${record}!`,
    opened.length > 0 && `New hero: ${opened.join(', ')}!`,
  ].filter(Boolean).join(' '),
};
