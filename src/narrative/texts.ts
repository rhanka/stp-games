/** The sentences of the engine itself, in both languages, and the list of those of a scenario. */
import type { Words } from '../core/words';
import { language, type Translated } from '../core/i18n';
import type { Paragraph, Scenario, Step, Text, Tone } from './format';
import type { RankId } from './clock';

const minutes = (count: number) => `${count} min`;

const fr = {
  places: 'Lieux',
  notebook: 'Carnet',
  help: 'Aide',
  close: 'Fermer',
  goOn: 'Continuer',
  clock: 'Chrono',
  timed: (count: number) => `Avec chrono, ${minutes(count)}`,
  calm: 'Sans chrono',
  // The capsule
  penalty: (count: number) => `+ ${minutes(count)}`,
  penaltyTold: (count: number) => `Pénalité : ${minutes(count)}.`,
  // Mistakes
  mismatch: 'Ces deux-là ne vont pas ensemble.',
  gotThing: 'Dans ton sac',
  gotClue: 'Dans ton carnet',
  things: 'Choses de ton sac',
  spots: 'Ce que tu vois',
  done: 'fait',
  locked: 'fermé',
  answer: 'Ta réponse',
  choose: 'À choisir',
  almost: 'Il manque encore quelque chose.',
  noUse: 'Rien à faire avec ça ici.',
  // Questions
  ready: 'Tu as tous les indices.',
  notReady: 'Il te manque un indice.',
  tryIt: 'Essayer',
  up: 'Monter',
  down: 'Descendre',
  more: 'Suivant',
  less: 'Précédent',
  costs: (count: number) => `Une erreur coûte ${minutes(count)}.`,
  limit: 'Plus de pénalité ici, mais une erreur fait attendre un peu.',
  waits: (seconds: number) => `Encore ${seconds} s`,
  freeTry: 'Un essai est gratuit pour l’instant.',
  erase: 'Effacer',
  // Gestures
  turnText: 'Tourne le mécanisme avec le doigt.',
  turnMore: 'Tourner',
  turned: (count: number, all: number) => `${count} sur ${all}`,
  found: (count: number, all: number) => `Trouvé : ${count} sur ${all}`,
  searchKeys: 'Déplace la lumière avec le doigt ou avec les flèches.',
  listen: 'Écouter',
  watch: 'Regarder',
  tones: { long: 'long', short: 'court', low: 'grave', middle: 'moyen', high: 'aigu' } as Record<Tone, string>,
  reachKeys: 'Glisse avec le doigt, ou avec les flèches.',
  throwKeys: 'Tire en arrière avec le doigt, puis lâche. Au clavier : les flèches règlent ce recul.',
  throwIt: 'Lancer',
  missed: 'Raté, et sans conséquence. Le trajet entier s’affiche maintenant.',
  aim: (right: number, down: number) => `Crans de flèche : ${[right && `${Math.abs(right)} à ${right > 0 ? 'droite' : 'gauche'}`, down && `${Math.abs(down)} en ${down < 0 ? 'haut' : 'bas'}`].filter(Boolean).join(', ') || 0}.`,
  tooFar: (over: boolean): string => (over ? 'Trop haut.' : 'Trop bas.'),
  twice: 'Chaque réponse ne sert qu’une fois.',
  // The second part of a story
  nextComing: 'La suite arrive…',
  nextNotCome: 'La suite n’a pas pu arriver. Ta partie est gardée. Vérifie la connexion.',
  // Bag and notebook
  emptyBag: 'Ton sac est vide.',
  joinWith: 'Touche une autre chose pour les assembler, ou un endroit de la scène.',
  emptyBook: 'Aucun indice pour le moment.',
  anew: 'Ta partie gardée ne peut plus être lue : l’histoire reprend au début.',
  coming: 'L’image arrive…',
  notCome: 'L’image n’a pas pu arriver. Vérifie la connexion.',
  // Hints
  stuck: 'Où es-tu bloqué ?',
  nothingStuck: 'Aucune énigme ouverte ici. Regarde partout, et change de lieu.',
  rungs: ['Ce qu’il faut', 'Un coup de pouce', 'La solution'] as readonly string[],
  free: 'gratuit',
  showAnswer: 'Montrer la solution ?',
  // The end
  ending: 'Voir mon résultat',
  result: (time: string, cost: number, hints: number) => `Temps : ${time}. Pénalités : ${minutes(cost)}. Aides : ${hints}.`,
  calmResult: (hints: number) => `Partie sans chrono. Aides : ${hints}.`,
  rank: (name: string) => `Rang ${name}`,
  best: (told: string) => `Ton meilleur résultat : ${told}`,
  ranks: { comet: 'Comète', compass: 'Boussole', lantern: 'Lanterne', anchor: 'Ancre' } as Record<RankId, string>,
  finished: 'Histoire terminée.',
  // The page of the game
  length: (count: number, age: number) => `Environ ${minutes(count)}, à partir de ${age} ans.`,
  rules: [
    'Observe la scène et touche ce qui t’intrigue : objets, indices et mécanismes.',
    'Touche une chose de ton sac, puis une autre chose ou un endroit, pour les utiliser ensemble.',
    'Avec le chrono, une erreur et certaines aides coûtent des minutes. À zéro, la partie continue.',
    'Bloqué ? L’aide avance par étapes : ce qu’il faut, un coup de pouce, puis la solution.',
    ['', 'Au clavier : les flèches vont d’un bouton à l’autre, Entrée le presse, Retour arrière ferme.'],
  ] as readonly Words[],
};

export type EngineTexts = typeof fr;

const en: EngineTexts = {
  places: 'Places',
  notebook: 'Notebook',
  help: 'Hints',
  close: 'Close',
  goOn: 'Continue',
  clock: 'Clock',
  timed: (count) => `With the clock, ${minutes(count)}`,
  calm: 'No clock',
  penalty: (count) => `+ ${minutes(count)}`,
  penaltyTold: (count) => `Penalty: ${minutes(count)}.`,
  mismatch: 'These two do not go together.',
  gotThing: 'In your bag',
  gotClue: 'In your notebook',
  things: 'Things in your bag',
  spots: 'What you see',
  done: 'done',
  locked: 'locked',
  answer: 'Your answer',
  choose: 'To choose',
  almost: 'Something is still missing.',
  noUse: 'Nothing to do with that here.',
  ready: 'You have all the clues.',
  notReady: 'You are missing a clue.',
  tryIt: 'Try',
  up: 'Move up',
  down: 'Move down',
  more: 'Next',
  less: 'Previous',
  costs: (count) => `A mistake costs ${minutes(count)}.`,
  limit: 'No more penalties here, but a mistake makes you wait a little.',
  waits: (seconds) => `${seconds} s to wait`,
  freeTry: 'A try is free for now.',
  erase: 'Erase',
  turnText: 'Turn the mechanism with your finger.',
  turnMore: 'Turn',
  turned: (count, all) => `${count} of ${all}`,
  found: (count, all) => `Found: ${count} of ${all}`,
  searchKeys: 'Move the light with your finger or with the arrow keys.',
  listen: 'Listen',
  watch: 'Watch',
  tones: { long: 'long', short: 'short', low: 'low', middle: 'middle', high: 'high' },
  reachKeys: 'Slide with your finger, or with the arrow keys.',
  throwKeys: 'Pull back with your finger, then let go. With the keyboard: the arrows set the pull.',
  throwIt: 'Throw',
  missed: 'Missed, at no cost. The whole path is shown now.',
  aim: (right, down) => `Arrow steps: ${[right && `${Math.abs(right)} ${right > 0 ? 'right' : 'left'}`, down && `${Math.abs(down)} ${down < 0 ? 'up' : 'down'}`].filter(Boolean).join(', ') || 0}.`,
  tooFar: (over) => (over ? 'Too high.' : 'Too low.'),
  twice: 'Each answer serves once only.',
  nextComing: 'The next part is on its way…',
  nextNotCome: 'The next part could not come. Your game is kept. Check the connection.',
  emptyBag: 'Your bag is empty.',
  joinWith: 'Touch another thing to put them together, or a spot in the scene.',
  emptyBook: 'No clue yet.',
  anew: 'Your saved game can no longer be read: the story starts again.',
  coming: 'The picture is on its way…',
  notCome: 'The picture could not come. Check the connection.',
  stuck: 'Where are you stuck?',
  nothingStuck: 'No open puzzle here. Look everywhere, and go to another place.',
  rungs: ['What you need', 'A nudge', 'The solution'],
  free: 'free',
  showAnswer: 'Show the solution?',
  ending: 'See my result',
  result: (time, cost, hints) => `Time: ${time}. Penalties: ${minutes(cost)}. Hints: ${hints}.`,
  calmResult: (hints) => `Played without the clock. Hints: ${hints}.`,
  rank: (name) => `${name} rank`,
  best: (told) => `Your best result: ${told}`,
  ranks: { comet: 'Comet', compass: 'Compass', lantern: 'Lantern', anchor: 'Anchor' },
  finished: 'The story is over.',
  length: (count, age) => `About ${minutes(count)}, from age ${age}.`,
  rules: [
    'Look at the scene and touch what puzzles you: things, clues and mechanisms.',
    'Touch a thing in your bag, then another thing or a spot, to use them together.',
    'With the clock, a mistake and some hints cost minutes. At zero, the game goes on.',
    'Stuck? Hints come step by step: what you need, a nudge, then the solution.',
    ['', 'With the keyboard: the arrows go from one button to the next, Enter presses it, Backspace closes.'],
  ],
};

/** For the tests. The page has one language all its life: `texts`. */
export const engineTexts: Translated<EngineTexts> = { fr, en };
export const texts: EngineTexts = engineTexts[language];
/** A text of a scenario, in the language of the page. */
export const spokenText = (text: Text): string => text[language];

/** Every text for the player, with the key that names it: `ponton.text.0`, `cadenas.hints.2`. */
export function textsOf(scenario: Scenario): { key: string; text: Text }[] {
  const found: { key: string; text: Text }[] = [];
  const add = (key: string, text: Text | undefined) => {
    if (text !== undefined) found.push({ key, text });
  };
  const all = (key: string, paragraphs: readonly (Paragraph | Text)[] | undefined) => paragraphs?.forEach((paragraph, at) => add(`${key}.${at}`, paragraph));
  const step = (one: Step) => {
    add(`${one.id}.label`, one.label);
    add(`${one.id}.locked`, one.locked);
    all(`${one.id}.reply`, one.reply);
    add(`${one.id}.wrong`, one.wrong);
    all(`${one.id}.hints`, one.hints);
    const { ask } = one;
    if (!ask) return;
    add(`${one.id}.ask`, ask.text);
    ask.slots?.forEach((slot) => add(`${one.id}.slot.${slot.id}`, slot.label));
    Object.entries(ask.words ?? {}).forEach(([id, text]) => add(`${one.id}.word.${id}`, text));
    ask.rules?.forEach((rule, at) => add(`${one.id}.rule.${at}`, rule.text));
  };
  add('title', scenario.title);
  add('goal', scenario.goal);
  add('credit', scenario.credit);
  for (const part of [...(scenario.roles ?? []), ...(scenario.people ?? []), ...(scenario.quests ?? [])]) {
    add(`${part.id}.name`, part.name);
    add(`${part.id}.text`, part.text);
    all(`${part.id}.says`, 'says' in part ? (part.says as Paragraph[]) : undefined);
  }
  scenario.chapters?.forEach((chapter) => add(`${chapter.id}.title`, chapter.title));
  for (const [id, fact] of Object.entries(scenario.facts ?? {})) {
    add(`${id}.name`, fact.name);
    add(`${id}.text`, fact.text);
  }
  scenario.bag?.forEach(step);
  for (const scene of scenario.scenes) {
    add(`${scene.id}.name`, scene.name);
    add(`${scene.id}.alt`, scene.alt);
    all(`${scene.id}.text`, scene.text);
    all(`${scene.id}.hints`, scene.hints);
    Object.entries(scene.closed ?? {}).forEach(([door, text]) => add(`${scene.id}.closed.${door}`, text));
    scene.steps?.forEach(step);
  }
  const { rest, clock, moves } = scenario.play ?? {};
  add('play.rest', rest?.text);
  add('play.end.inTime', clock?.end?.inTime);
  add('play.end.over', clock?.end?.over);
  for (const [id, move] of Object.entries(moves ?? {})) {
    add(`${id}.gesture`, move.text);
    add(`${id}.gesture.alt`, move.alt);
    move.finds?.forEach(({ name }, at) => add(`${id}.find.${at}`, name));
  }
  return found;
}
