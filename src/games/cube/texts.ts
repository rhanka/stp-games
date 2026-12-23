/**
 * Every sentence of the game. Those of the lessons are written to be said too: 64 letters at most, no figure, no letter of a turn
 * (docs/VOICE.md). Two at most are shown together: a list of sentences is what the paper shows and what the voice says.
 */
import type { Words } from '../../core/words';
import type { Kind, Step } from './method';
import type { LessonId } from './lessons';

export type Say = readonly string[];
/** Clockwise, the other way, half a turn. */
type Turns = readonly [clockwise: string, counter: string, half: string];

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  options: {
    mode: string; play: string; learn: string; tasks: string;
    depth: string; easy: string; medium: string; hard: string;
    task: string; few: string; daily: string;
    lesson: string; follow: string;
    look: string; marks: string; quiet: string; strong: string; pad: string; hidden: string; visible: string; now: string; later: string; view: string;
  };
  colors: readonly string[];
  /** Of the buttons: 16 letters at most. */
  buttons: { undo: string; help: string; again: string; next: string; pass: string; ready: string };
  clock: string;
  turns: (count: number, most?: number) => string;
  best: (time: string) => string;
  time: (seconds: number) => string;
  goal: Say;
  back: Say;
  looking: Say;
  looked: Say;
  taken: string;
  nothing: string;
  layer: (turn: string) => { keys: string };
  key: { button: (name: string) => string; piece: (colors: readonly string[]) => string };
  steps: Readonly<Record<LessonId, string>>;
  parts: readonly string[];
  /** The step and how much of it is right. */
  where: (step: Step, right: number) => Say;
  look: (colors: readonly string[]) => string;
  see: Readonly<Record<Kind, string>>;
  todo: Readonly<Record<Kind, string>>;
  /** What to turn, by the letter of the layer. */
  turn: Readonly<Record<string, Turns>>;
  wrongWay: string;
  around: string;
  wrongLayer: string;
  takeBack: string;
  shown: string;
  solved: Say;
  first: {
    centres: Say; edges: Say; corners: Say;
    touch: readonly [centre: string, edge: string, corner: string];
    find: (colors: readonly string[]) => Say;
    /** What was touched in its place. */
    is: (colors: readonly string[]) => Say;
    yes: string;
  };
  lesson: Readonly<Record<LessonId, { watch: Say; alone: Say }>>;
  done: Say;
  finished: (lesson: string, next: string | null) => string;
  near: string;
  puzzle: (turns: number) => Say;
  puzzleDone: Say;
  puzzleOver: Say;
  puzzleFar: Say;
  puzzlesWon: (count: number) => string;
  daily: Say;
  won: (time: string, turns: number, isBest: boolean) => string;
  tutorial: readonly { text: string; keys: string }[];
}

const FR_COUNT = ['Aucune pièce', 'Une pièce', 'Deux pièces', 'Trois pièces', 'Quatre pièces'];
const frList = (words: readonly string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} et ${words[words.length - 1]}`);
const frPiece = (colors: readonly string[]) => (colors.length === 1 ? `centre ${colors[0]}` : colors.length === 2 ? `arête ${frList(colors)}` : `coin ${frList(colors)}`);
const the = (piece: string) => (piece.startsWith('arête') ? `l’${piece}` : `le ${piece}`);

export const fr: Texts = {
  title: 'Quart de tour',
  summary: 'Tourne les faces du cube jusqu’à ce que chacune n’ait qu’une couleur, ou apprends à y arriver.',
  learning: 'Se repérer dans l’espace, suivre une suite de gestes et résoudre un grand problème étape par étape.',
  rules: [
    ['Glisse un doigt sur le cube : la rangée touchée tourne avec lui.', 'Flèches gauche et droite : choisis une rangée. Haut et bas : tourne-la.'],
    ['Glisse à côté du cube pour le tourner en entier.', 'Les trois derniers choix des flèches tournent le cube entier.'],
    'Le cube est fini quand chaque face est d’une seule couleur.',
    ['« Défaire » reprend le dernier tour.', 'Retour arrière reprend le dernier tour.'],
    '« Et maintenant ? » regarde ton cube et te dit la suite, un peu plus à chaque appui.',
    'Le mode Apprendre explique une méthode, étage par étage.',
  ],
  options: {
    mode: 'Partie', play: 'Jouer', learn: 'Apprendre', tasks: 'Défis',
    depth: 'Mélange', easy: 'Léger', medium: 'Moyen', hard: 'Complet',
    task: 'Défi', few: 'En peu de tours', daily: 'Cube du jour',
    lesson: 'Leçon', follow: 'La suite du parcours',
    look: 'Départ du chrono', marks: 'Signes sur les couleurs', quiet: 'Discrets', strong: 'Bien visibles', pad: 'Boutons des tours', hidden: 'Cachés', visible: 'Affichés', now: 'Au premier tour', later: 'Après 15 s pour observer', view: 'Vue',
  },
  colors: ['prune', 'corail', 'ambre', 'ivoire', 'ciel', 'vert'],
  buttons: { undo: 'Défaire', help: 'Et maintenant ?', again: 'Revoir', next: 'À moi', pass: 'Passer', ready: 'Reprendre à zéro' },
  clock: 'Temps',
  turns: (count, most) => (most === undefined ? `${count} ${count > 1 ? 'tours' : 'tour'}` : `${count} sur ${most} ${most > 1 ? 'tours' : 'tour'}`),
  best: (time) => `Record : ${time}`,
  time: (seconds) => {
    const whole = Math.floor(seconds);
    return whole < 60 ? `${whole} s` : `${Math.floor(whole / 60)} min ${String(whole % 60).padStart(2, '0')}`;
  },
  goal: ['Donne une seule couleur à chaque face.', 'Glisse sur le cube pour tourner une rangée.'],
  back: ['Voici ton cube, comme tu l’avais laissé.'],
  looking: ['Observe le cube, et tourne tout le cube si tu veux.', 'Le temps part à ton premier tour.'],
  looked: ['L’observation est finie : le temps part.'],
  taken: 'Tour repris.',
  nothing: 'Rien à défaire.',
  layer: (turn) => ({ keys: `Haut ou bas. ${turn}` }),
  key: { button: (name) => `${name} : Entrée.`, piece: (colors) => `${capital(the(frPiece(colors)))} : Entrée.` },
  steps: {
    pieces: 'Ce qui tourne', cross: 'La première croix', corners: 'Les premiers coins', middle: 'Le deuxième étage',
    topCross: 'La dernière croix', place: 'Les coins à leur place', turn: 'Les coins bien tournés',
  },
  parts: ['Regarde', 'Avec moi', 'Seul, un', 'Seul, deux', 'Seul, trois'],
  where: (step, right) => [`Tu en es à cette étape : ${fr.steps[step].toLowerCase()}.`, `${FR_COUNT[right]} sur quatre ${right > 1 ? 'sont déjà bonnes' : 'est déjà bonne'}.`],
  look: (colors) => `Regarde ${the(frPiece(colors))}.`,
  see: {
    hold: 'Le centre ivoire n’est pas en bas.',
    bring: 'Cette pièce n’est pas devant toi.',
    face: 'Cette arête va sur un autre côté du cube.',
    over: 'Cette arête est en haut, mais pas encore face à toi.',
    lower: 'Elle est juste en haut de sa place, ivoire dessus.',
    lowerFlipped: 'Elle est en haut de sa place, mais retournée.',
    liftMiddle: 'Cette arête est coincée à l’étage du milieu.',
    flippedBelow: 'Cette arête est au bon endroit, mais retournée.',
    wrongBelow: 'Cette arête est en bas, mais pas à sa place.',
    slot: 'La place de ce coin n’est pas devant toi.',
    cornerOver: 'Ce coin est en haut, mais pas face à sa place.',
    cornerDown: 'Ce coin est juste en haut de sa place.',
    cornerTwisted: 'Ce coin est au bon endroit, mais mal tourné.',
    cornerWrong: 'Ce coin est en bas, mais pas à sa place.',
    edgeFace: 'Le côté de cette arête a la couleur d’un autre centre.',
    edgeOver: 'Cette arête n’a pas de prune : elle va au milieu.',
    edgeRight: 'Elle est alignée, et sa place est à droite.',
    edgeLeft: 'Elle est alignée, et sa place est à gauche.',
    edgeFlipped: 'Cette arête est au bon endroit, mais retournée.',
    edgeWrong: 'Cette arête est au milieu, mais pas à sa place.',
    dot: 'Aucune arête ne montre sa couleur prune en haut.',
    hook: 'L’angle prune est derrière et à gauche.',
    line: 'La ligne prune est couchée devant toi.',
    hookHold: 'Deux arêtes prune font un angle.',
    lineHold: 'Deux arêtes prune font une ligne.',
    align: 'Les arêtes du haut ne sont pas face à leurs centres.',
    twoHold: 'Deux arêtes voisines sont à leur place.',
    twoSide: 'Deux arêtes sont bonnes, les autres sont à échanger.',
    twoFacing: 'Les deux bonnes arêtes se font face.',
    oneHold: 'Ce coin est déjà à sa place, même mal tourné.',
    oneCorner: 'Ce coin ne bouge pas : les trois autres changent.',
    noCorner: 'Aucun coin du haut n’est encore à sa place.',
    twist: 'Ce coin est à sa place, mais mal tourné.',
    nextCorner: 'Ce coin est bon. Le bas est dérangé : c’est normal.',
    last: 'Tous les coins sont bien tournés.',
  },
  todo: {
    hold: 'Tourne le cube entier pour mettre l’ivoire en bas.',
    bring: 'Tourne le cube entier pour l’amener devant toi.',
    face: 'Tourne le cube entier pour avoir ce côté devant toi.',
    over: 'Tourne le dessus pour l’amener face à son centre.',
    lower: 'Tourne le devant deux fois : elle descend.',
    lowerFlipped: 'Tourne le dessus, la droite, le devant, puis la droite.',
    liftMiddle: 'Trois tours la font monter, sans casser la croix.',
    flippedBelow: 'Tourne le devant deux fois : elle remonte.',
    wrongBelow: 'Tourne le devant deux fois : elle remonte.',
    slot: 'Tourne le cube entier pour avoir sa place à droite.',
    cornerOver: 'Tourne le dessus pour l’amener devant, à droite.',
    cornerDown: 'Répète la série de quatre tours : il descend.',
    cornerTwisted: 'Répète la série de quatre tours jusqu’à l’ivoire en bas.',
    cornerWrong: 'Fais une fois la série de quatre tours : il remonte.',
    edgeFace: 'Tourne le cube entier pour avoir ce centre devant toi.',
    edgeOver: 'Tourne le dessus pour l’aligner avec le centre de devant.',
    edgeRight: 'Elle s’éloigne, puis revient avec le coin de droite.',
    edgeLeft: 'Elle s’éloigne, puis revient avec le coin de gauche.',
    edgeFlipped: 'Fais la série de droite : elle remonte.',
    edgeWrong: 'Fais la série de droite : elle remonte.',
    dot: 'Fais une première fois la série de la croix.',
    hook: 'Fais deux fois la série de la croix.',
    line: 'Fais une fois la série de la croix.',
    hookHold: 'Tourne le dessus : un bras derrière, un bras à gauche.',
    lineHold: 'Tourne le dessus pour coucher la ligne devant toi.',
    align: 'Tourne seulement le dessus.',
    twoHold: 'Tourne le cube : une derrière, une à droite.',
    twoSide: 'Fais la série des côtés.',
    twoFacing: 'Fais la série des côtés : deux voisines seront bonnes.',
    oneHold: 'Tourne le cube entier pour l’avoir devant, à droite.',
    oneCorner: 'Fais la série des trois coins.',
    noCorner: 'Fais la série des trois coins : un coin sera bon.',
    twist: 'Répète la série droite et dessous jusqu’au prune en haut.',
    nextCorner: 'Tourne seulement le dessus : amène le coin suivant.',
    last: 'Tourne le dessus pour finir.',
  },
  turn: {
    U: ['Tourne le dessus vers la gauche.', 'Tourne le dessus vers la droite.', 'Tourne le dessus deux fois.'],
    R: ['Tourne la droite vers le haut.', 'Tourne la droite vers le bas.', 'Tourne la droite deux fois.'],
    F: ['Tourne le devant vers la droite.', 'Tourne le devant vers la gauche.', 'Tourne le devant deux fois.'],
    D: ['Tourne le dessous vers la droite.', 'Tourne le dessous vers la gauche.', 'Tourne le dessous deux fois.'],
    L: ['Tourne la gauche vers le bas.', 'Tourne la gauche vers le haut.', 'Tourne la gauche deux fois.'],
    B: ['Tourne l’arrière vers la gauche.', 'Tourne l’arrière vers la droite.', 'Tourne l’arrière deux fois.'],
    M: ['Tourne la rangée du milieu vers le bas.', 'Tourne la rangée du milieu vers le haut.', 'Tourne la rangée du milieu deux fois.'],
    E: ['Tourne l’étage du milieu vers la droite.', 'Tourne l’étage du milieu vers la gauche.', 'Tourne l’étage du milieu deux fois.'],
    S: ['Tourne la tranche du milieu vers la droite.', 'Tourne la tranche du milieu vers la gauche.', 'Tourne la tranche du milieu deux fois.'],
    x: ['Bascule le cube entier vers l’arrière.', 'Bascule le cube entier vers toi.', 'Retourne le cube entier, le dessus en bas.'],
    y: ['Tourne le cube entier vers la gauche.', 'Tourne le cube entier vers la droite.', 'Tourne le cube entier deux fois.'],
    z: ['Penche le cube entier vers la droite.', 'Penche le cube entier vers la gauche.', 'Retourne le cube entier sur le côté.'],
  },
  wrongWay: 'C’était le bon geste, mais dans l’autre sens.',
  around: 'Tu as tourné le cube : la suite tourne avec lui.',
  wrongLayer: 'Ce n’était pas cette rangée.',
  takeBack: 'Reprends ce tour, puis suis la flèche.',
  shown: 'J’ai fait ce tour pour toi. Continue.',
  solved: ['Chaque face est d’une seule couleur : le cube est fini.'],
  first: {
    centres: ['Les six centres tournent, et c’est tout.', 'Ils ne changent jamais de place : ils donnent la couleur.'],
    edges: ['Entre deux coins, il y a une arête.', 'Une arête a deux couleurs, et une seule bonne place.'],
    corners: ['Un coin a trois couleurs.', 'Un coin reste un coin, une arête reste une arête.'],
    touch: ['Touche un centre.', 'Touche une arête : elle a deux couleurs.', 'Touche un coin : il a trois couleurs.'],
    find: (colors) => [`Touche ${the(frPiece(colors))}.`, 'Glisse à côté du cube pour voir derrière.'],
    is: (colors) => [`Là, c’est ${the(frPiece(colors))}.`, 'Cherche encore, et regarde toutes les faces.'],
    yes: 'Oui, c’est bien cette pièce !',
  },
  lesson: {
    pieces: { watch: ['Regarde ce qui bouge, et ce qui ne bouge pas.'], alone: ['Trouve la bonne pièce.'] },
    cross: { watch: ['Une croix ivoire en bas, bien alignée sur les côtés.'], alone: ['À toi : fais la croix ivoire en bas.'] },
    corners: { watch: ['Une même série de quatre tours range chaque coin.'], alone: ['À toi : range les quatre coins ivoire du bas.'] },
    middle: { watch: ['Quatre arêtes sans prune remplissent le milieu.'], alone: ['À toi : remplis l’étage du milieu.'] },
    topCross: { watch: ['Une croix prune en haut, puis bien alignée.'], alone: ['À toi : fais la croix prune, bien alignée.'] },
    place: { watch: ['Chaque coin du haut va dans son coin.'], alone: ['À toi : amène chaque coin du haut à sa place.'] },
    turn: { watch: ['Il reste à tourner chaque coin, sans le déplacer.'], alone: ['À toi : tourne les derniers coins.'] },
  },
  done: ['Bravo, cette étape est faite !'],
  finished: (lesson, next) => `Leçon faite : ${lesson.toLowerCase()}. ${next ? `La suite : ${next.toLowerCase()}.` : 'Tu connais toute la méthode.'}`,
  near: 'Tu es tout près de la fin.',
  puzzle: (turns) => [`Finis ce cube en ${['un seul tour', 'deux tours', 'trois tours', 'quatre tours'][turns - 1]}.`],
  puzzleDone: ['Bien vu ! Au suivant.'],
  puzzleOver: ['Plus de tours : défais, ou reprends à zéro.'],
  puzzleFar: ['On ne peut plus y arriver d’ici : défais un tour.'],
  puzzlesWon: (count) => `${count} cubes finis avec le moins de tours possible.`,
  daily: ['Voici le cube du jour, le même pour tout le monde.'],
  won: (time, turns, isBest) => `Cube fini en ${time}, avec ${turns} tours.${isBest ? ' C’est ton record !' : ''}`,
  tutorial: [
    { text: 'Glisse un doigt sur le cube : une rangée tourne.', keys: 'Flèche droite pour choisir, puis flèche du haut.' },
    { text: 'Glisse à côté du cube : il tourne en entier.', keys: 'Flèche gauche, puis flèche du haut : tout tourne.' },
    { text: 'Touche « Défaire » pour reprendre un tour.', keys: 'Retour arrière reprend un tour.' },
    { text: 'Le grand bouton regarde ton cube et te dit la suite.', keys: 'Flèches jusqu’au bouton « Et maintenant », puis Entrée.' },
  ],
};

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const EN_COUNT = ['No piece', 'One piece', 'Two pieces', 'Three pieces', 'Four pieces'];
const enList = (words: readonly string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);
const enPiece = (colors: readonly string[]) => `the ${enList(colors)} ${colors.length === 1 ? 'centre' : colors.length === 2 ? 'edge' : 'corner'}`;

export const en: Texts = {
  title: 'Quarter Turn',
  summary: 'Turn the faces of the cube until each one has a single colour, or learn how to get there.',
  learning: 'Finding your way in space, following a series of moves and solving a big problem step by step.',
  rules: [
    ['Slide a finger on the cube: the row you touch turns with it.', 'Left and right Arrows: choose a row. Up and down: turn it.'],
    ['Slide beside the cube to turn all of it.', 'The last three choices of the Arrows turn the whole cube.'],
    'The cube is done when each face has a single colour.',
    ['“Undo” takes the last turn back.', 'Backspace takes the last turn back.'],
    '“What now?” looks at your cube and tells you what comes next, a little more at each press.',
    'The Learn mode explains a method, layer by layer.',
  ],
  options: {
    mode: 'Round', play: 'Play', learn: 'Learn', tasks: 'Challenges',
    depth: 'Scramble', easy: 'Light', medium: 'Medium', hard: 'Full',
    task: 'Challenge', few: 'In a few turns', daily: 'Cube of the day',
    lesson: 'Lesson', follow: 'Go on with the path',
    look: 'Start of the clock', marks: 'Signs on the colours', quiet: 'Quiet', strong: 'Easy to see', pad: 'Buttons for the turns', hidden: 'Hidden', visible: 'Shown', now: 'At the first turn', later: 'After 15 s to look', view: 'View',
  },
  colors: ['plum', 'coral', 'amber', 'ivory', 'sky', 'green'],
  buttons: { undo: 'Undo', help: 'What now?', again: 'See again', next: 'My turn', pass: 'Skip', ready: 'Start over' },
  clock: 'Time',
  turns: (count, most) => (most === undefined ? `${count} ${count === 1 ? 'turn' : 'turns'}` : `${count} of ${most} ${most > 1 ? 'turns' : 'turn'}`),
  best: (time) => `Best: ${time}`,
  time: fr.time,
  goal: ['Give each face a single colour.', 'Slide on the cube to turn a row.'],
  back: ['Here is your cube, as you left it.'],
  looking: ['Look at the cube: turn all of it.', 'The clock starts at your first turn.'],
  looked: ['The time to look is over: the clock starts.'],
  taken: 'Turn taken back.',
  nothing: 'Nothing to take back.',
  layer: (turn) => ({ keys: `Up or down. ${turn}` }),
  key: { button: (name) => `${name}: Enter.`, piece: (colors) => `${capital(enPiece(colors))}: Enter.` },
  steps: {
    pieces: 'What turns', cross: 'The first cross', corners: 'The first corners', middle: 'The second layer',
    topCross: 'The last cross', place: 'Corners in place', turn: 'Corners the right way',
  },
  parts: ['Watch', 'With me', 'Alone, one', 'Alone, two', 'Alone, three'],
  where: (step, right) => [`You are at this step: ${en.steps[step].toLowerCase()}.`, `${EN_COUNT[right]} out of four ${right === 1 ? 'is' : 'are'} already right.`],
  look: (colors) => `Look at ${enPiece(colors)}.`,
  see: {
    hold: 'The ivory centre is not at the bottom.',
    bring: 'This piece is not in front of you.',
    face: 'This edge goes to another side of the cube.',
    over: 'This edge is at the top, but not facing you yet.',
    lower: 'It is right above its place, with ivory on top.',
    lowerFlipped: 'It is above its place, but flipped.',
    liftMiddle: 'This edge is stuck in the middle layer.',
    flippedBelow: 'This edge is in the right place, but flipped.',
    wrongBelow: 'This edge is at the bottom, but not in its place.',
    slot: 'The place of this corner is not in front of you.',
    cornerOver: 'This corner is at the top, but not above its place.',
    cornerDown: 'This corner is right above its place.',
    cornerTwisted: 'This corner is in the right place, but twisted.',
    cornerWrong: 'This corner is at the bottom, but not in its place.',
    edgeFace: 'The side of this edge has the colour of another centre.',
    edgeOver: 'This edge has no plum: it goes to the middle.',
    edgeRight: 'It is lined up, and its place is on the right.',
    edgeLeft: 'It is lined up, and its place is on the left.',
    edgeFlipped: 'This edge is in the right place, but flipped.',
    edgeWrong: 'This edge is in the middle, but not in its place.',
    dot: 'No edge shows its plum colour on top.',
    hook: 'The plum corner is at the back and on the left.',
    line: 'The plum line lies across in front of you.',
    hookHold: 'Two plum edges make a corner.',
    lineHold: 'Two plum edges make a line.',
    align: 'The top edges do not face their centres.',
    twoHold: 'Two edges side by side are in place.',
    twoSide: 'Two edges are right, the others must be swapped.',
    twoFacing: 'The two right edges face each other.',
    oneHold: 'This corner is already in its place, even twisted.',
    oneCorner: 'This corner stays: the three others change.',
    noCorner: 'No top corner is in its place yet.',
    twist: 'This corner is in its place, but twisted.',
    nextCorner: 'This one is right. The bottom is messy: that is normal.',
    last: 'All the corners are the right way.',
  },
  todo: {
    hold: 'Turn the whole cube to put ivory at the bottom.',
    bring: 'Turn the whole cube to bring it in front of you.',
    face: 'Turn the whole cube to have this side in front of you.',
    over: 'Turn the top to bring it above its centre.',
    lower: 'Give the front half a turn: it goes down.',
    lowerFlipped: 'Turn the top, the right, the front, then the right.',
    liftMiddle: 'Bring it up in three turns, without breaking the cross.',
    flippedBelow: 'Give the front half a turn: it comes up.',
    wrongBelow: 'Give the front half a turn: it comes up.',
    slot: 'Turn the whole cube to have its place on the right.',
    cornerOver: 'Turn the top to bring it to the front, on the right.',
    cornerDown: 'Repeat the series of four turns: it goes down.',
    cornerTwisted: 'Repeat the series of four turns until ivory is below.',
    cornerWrong: 'Do the series of four turns once: it comes up.',
    edgeFace: 'Turn the whole cube to have this centre in front of you.',
    edgeOver: 'Turn the top to line it up with the front centre.',
    edgeRight: 'Move it away, then bring it back with the right corner.',
    edgeLeft: 'Move it away, then bring it back with the left corner.',
    edgeFlipped: 'Do the series of the right: it comes up.',
    edgeWrong: 'Do the series of the right: it comes up.',
    dot: 'Do the series of the cross a first time.',
    hook: 'Do the series of the cross twice.',
    line: 'Do the series of the cross once.',
    hookHold: 'Turn the top: one arm at the back, one on the left.',
    lineHold: 'Turn the top to lay the line across in front of you.',
    align: 'Turn only the top.',
    twoHold: 'Turn the cube: put them at the back and on the right.',
    twoSide: 'Do the series of the sides.',
    twoFacing: 'Do the series of the sides: two neighbours will be right.',
    oneHold: 'Turn the whole cube to have it in front, on the right.',
    oneCorner: 'Do the series of the three corners.',
    noCorner: 'Do the series of the three corners: one will be right.',
    twist: 'Repeat the right and bottom series until plum is on top.',
    nextCorner: 'Turn only the top: bring the next corner.',
    last: 'Turn the top to finish.',
  },
  turn: {
    U: ['Turn the top to the left.', 'Turn the top to the right.', 'Give the top half a turn.'],
    R: ['Turn the right side up.', 'Turn the right side down.', 'Give the right side half a turn.'],
    F: ['Turn the front to the right.', 'Turn the front to the left.', 'Give the front half a turn.'],
    D: ['Turn the bottom to the right.', 'Turn the bottom to the left.', 'Give the bottom half a turn.'],
    L: ['Turn the left side down.', 'Turn the left side up.', 'Give the left side half a turn.'],
    B: ['Turn the back to the left.', 'Turn the back to the right.', 'Give the back half a turn.'],
    M: ['Turn the middle row down.', 'Turn the middle row up.', 'Give the middle row half a turn.'],
    E: ['Turn the middle layer to the right.', 'Turn the middle layer to the left.', 'Give the middle layer half a turn.'],
    S: ['Turn the middle slice to the right.', 'Turn the middle slice to the left.', 'Give the middle slice half a turn.'],
    x: ['Tip the whole cube away from you.', 'Tip the whole cube towards you.', 'Turn the whole cube over, top to bottom.'],
    y: ['Turn the whole cube to the left.', 'Turn the whole cube to the right.', 'Give the whole cube half a turn.'],
    z: ['Lean the whole cube to the right.', 'Lean the whole cube to the left.', 'Turn the whole cube over on its side.'],
  },
  wrongWay: 'That was the right move, but the other way.',
  around: 'You turned the cube: the next turns go with it.',
  wrongLayer: 'That was not this row.',
  takeBack: 'Take this turn back, then do as the drawing shows.',
  shown: 'I made this turn for you. Go on.',
  solved: ['Each face has a single colour: the cube is done.'],
  first: {
    centres: ['The six centres turn on themselves.', 'They never change places: they give the colour.'],
    edges: ['Between two corners, there is an edge.', 'An edge has two colours, and only one right place.'],
    corners: ['A corner has three colours.', 'A corner stays a corner, an edge stays an edge.'],
    touch: ['Touch a centre.', 'Touch an edge: it has two colours.', 'Touch a corner: it has three colours.'],
    find: (colors) => [`Touch ${enPiece(colors)}.`, 'Slide beside the cube to see behind it.'],
    is: (colors) => [`That is ${enPiece(colors)}.`, 'Look again, on every face.'],
    yes: 'Yes, this is the piece!',
  },
  lesson: {
    pieces: { watch: ['Look at what moves, and at what does not.'], alone: ['Find the right piece.'] },
    cross: { watch: ['An ivory cross at the bottom, lined up with the sides.'], alone: ['Your turn: make the ivory cross at the bottom.'] },
    corners: { watch: ['One series of four turns puts each corner in its place.'], alone: ['Your turn: put the four ivory corners at the bottom.'] },
    middle: { watch: ['Four edges without plum fill the middle.'], alone: ['Your turn: fill the middle layer.'] },
    topCross: { watch: ['A plum cross on top, then lined up.'], alone: ['Your turn: make the plum cross, then line it up.'] },
    place: { watch: ['Each top corner goes to its own corner.'], alone: ['Your turn: bring each top corner to its place.'] },
    turn: { watch: ['Each corner still has to turn on itself.'], alone: ['Your turn: twist the last corners.'] },
  },
  done: ['Well done, this step is finished!'],
  finished: (lesson, next) => `Lesson done: ${lesson.toLowerCase()}. ${next ? `Next: ${next.toLowerCase()}.` : 'You know the whole method.'}`,
  near: 'You are very close to the end.',
  puzzle: (turns) => [`Finish this cube in ${['one turn', 'two turns', 'three turns', 'four turns'][turns - 1]}.`],
  puzzleDone: ['Well seen! Here is the next one.'],
  puzzleOver: ['No turns left: undo, or start over.'],
  puzzleFar: ['It cannot be done from here: take a turn back.'],
  puzzlesWon: (count) => `${count} cubes finished with the fewest turns.`,
  daily: ['Here is the cube of the day, the same for everybody.'],
  won: (time, turns, isBest) => `Cube finished in ${time}, with ${turns} turns.${isBest ? ' Your best result!' : ''}`,
  tutorial: [
    { text: 'Slide a finger on the cube: a row turns.', keys: 'Right Arrow to choose, then up Arrow to turn.' },
    { text: 'Slide beside the cube: all of it turns.', keys: 'Left Arrow, then up Arrow: all of it turns.' },
    { text: 'Touch “Undo” to take a turn back.', keys: 'Backspace takes a turn back.' },
    { text: 'The big button looks at your cube and tells you what is next.', keys: 'Arrows to the “What now” button, then Enter.' },
  ],
};

/** French is in use: the one place to change for the language of the page. */
export const texts: Texts = fr;
/** The names of the turns, for the page and for the voice. */
export const turnWords = (t: Pick<Texts, 'turn'>, name: string): string => t.turn[name[0]][name[1] === '2' ? 2 : name[1] === '\'' ? 1 : 0];
