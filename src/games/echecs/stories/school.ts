/**
 * What the chess school says, in two lines under the bar: LINES letters at most. Each sentence is made from a fact of facts.ts: "on peut te prendre",
 * never "c'est un mauvais coup".
 */
import { spoken } from '../../../core/i18n';
import type { Ref } from '../../../core/teacher';
import type { Fact, Goal, Kind } from '../facts';

/** Letters of the longest sentence. */
export const LINES = 92;

const capitalized = (text: string): string => text[0].toUpperCase() + text.slice(1);
const isHers = ({ id }: Ref): boolean => 'RQrq'.includes(id[0]);
/** What both languages do in the same way, with their own small words. By the letter of a piece: a capital for White, the pieces of the pupil. */
const wordsOf = (pieces: Readonly<Record<string, string>>, on: string, and: string) => {
  const named = ({ id }: Ref): string => pieces[id[0]];
  return {
    /** "ta tour", "le roi". */
    named,
    /** "la dame en d5". */
    nameAt: (ref: Ref): string => `${named(ref)} ${on} ${ref.id.slice(1)}`,
    listed: (words: readonly string[]): string => (words.length < 2 ? words.join() : `${words.slice(0, -1).join(', ')} ${and} ${words.at(-1)}`),
  };
};
const several = (count: number, word: string): string => `${count} ${word}${count > 1 ? 's' : ''}`;

const FRENCH = {
  P: 'ton pion', N: 'ton cavalier', B: 'ton fou', R: 'ta tour', Q: 'ta dame', K: 'ton roi',
  p: 'le pion', n: 'le cavalier', b: 'le fou', r: 'la tour', q: 'la dame', k: 'le roi',
};
const { named, nameAt, listed } = wordsOf(FRENCH, 'en', 'et');

export const fr = {
  pieces: FRENCH as Readonly<Record<string, string>>,
  /** By the `say` of a step. {n}: the squares that are lit, counted by the rules. */
  steps: {
    line: 'La tour est en d4 : colonne d, rangée 4. Elle va tout droit, ici vers {n} cases.',
    stops: 'Ton pion l’arrête. Une pièce adverse l’arrête aussi, mais la tour peut la prendre.',
    free: 'Une des deux pièces est défendue : si tu la prends, on te reprend. Prends l’autre.',
    freeAgain: 'Prends une pièce sans qu’on puisse te reprendre.',
    far: 'Donne échec : attaque le roi avec la tour, d’une case où rien ne peut la prendre.',
    freeGame: 'En pleine partie : ta tour a4 peut prendre deux pièces. Une seule n’est pas défendue.',

    threeWays: 'Ton roi est attaqué : c’est échec. Il n’y a que trois façons de répondre.',
    take: 'Un : prendre la pièce qui donne échec.',
    block: 'Deux : mettre une pièce entre les deux. Le roi défend le fou : il pourrait reprendre.',
    flee: 'Trois : écarter le roi vers une case que rien n’attaque.',
    doTake: 'Échec ! Prends la pièce qui attaque ton roi.',
    doBlock: 'Échec ! Mets une pièce entre les deux, sans la perdre.',
    doAny: 'Échec ! Choisis la réponse qui ne perd rien.',
    doKnight: 'Le cavalier saute : rien ne peut se mettre entre lui et ton roi. Prends-le.',

    locked: 'Ses trois pions bloquent le roi noir : il ne peut aller qu’en f8 ou en h8.',
    corridor: 'La tour arrive au fond : échec, et aucune case libre. C’est le mat du couloir.',
    mateOne: 'Donne mat en un coup.',
    air: 'Le pion est en h6, la case h7 est vide. Il y a pourtant un mat en un coup.',
    guards: 'Deux tours gardent le fond. Trouve le mat en deux coups.',
    mateGame: 'En pleine partie : mat en un coup.',

    wall: 'La tour a7 tient toute la rangée : le roi ne peut plus la traverser.',
    second: 'L’autre tour prend la rangée du roi. Il n’a plus de case : mat.',
    ladderTwo: 'Mat en deux coups. Une tour ferme une rangée, l’autre donne échec sur la suivante.',
    ladder: 'Repousse le roi rangée par rangée. Mat en 5 coups au plus.',
    attacked: 'Le roi attaque ta tour. Garde-la, puis fais mat en 6 coups au plus.',
    middle: 'Le roi est au milieu. Fais mat en 12 coups au plus.',

    twoAtOnce: 'Le cavalier attaque deux pièces d’un seul coup : c’est une fourchette.',
    harvest: 'Le roi, en échec, est allé en g7. La dame est restée en d5 : tu la prends.',
    knightFork: 'Attaque le roi et la tour d’un seul coup, puis prends la tour.',
    pawnFork: 'Un pion peut suffire. Attaque deux pièces à la fois, puis gagnes-en une.',
    queenFork: 'La dame voit loin. Attaque deux pièces à la fois, puis prends-en une.',
    gameFork: 'En pleine partie : trouve la fourchette, puis prends plus que tu ne perds.',
  } as Record<string, string>,

  /** What the move has done. */
  facts: {
    mate: () => 'Échec, et plus une case pour le roi : c’est mat.',
    stalemate: () => 'Le roi n’a plus de case, mais il n’est pas attaqué : c’est pat, partie nulle.',
    check: () => 'Échec, et aucune prise ne rapporte aux Noirs.',
    'no-check': () => 'Le roi n’est pas attaqué après ce coup.',
    takes: () => 'Pris, et aucune prise ne rapporte aux Noirs.',
    'no-take': () => 'Ce coup ne prend rien.',
    take: () => 'Paré : la pièce qui attaquait est prise.',
    block: () => 'Paré : la ligne est coupée.',
    flee: () => 'Paré : le roi n’est plus attaqué.',
    'other-way': () => 'L’échec est paré, mais pas de la façon demandée.',
    taken: ([own, by], alone) => `${capitalized(nameAt(by))} peut prendre ${named(own)}. ${alone ? 'Rien ne peut reprendre.' : 'Tu peux reprendre, mais tu y perds.'}`,
    exits: (refs) => `Il reste ${several(refs.length, 'case')} au roi noir.`,
    escape: ([move, by], left) => `Les Noirs ont une réponse : ${named(by)} en ${move.id.slice(2)}.${left ? ' Le mat n’y est plus.' : ''}`,
    forks: ([, ...targets]) => `Fourchette : tu attaques à la fois ${listed(targets.map(named))}.`,
    'one-target': ([own, target]) => (target ? `${capitalized(named(own))} n’attaque qu’une pièce : ${nameAt(target)}.` : 'Ce coup n’attaque pas deux pièces.'),
    wins: (_, points) => `Tu gagnes ${several(points, 'point')}. Pion 1, cavalier ou fou 3, tour 5, dame 9.`,
    left: ([target]) => `${capitalized(nameAt(target))} pouvait être ${isHers(target) ? 'prise' : 'pris'}.`,
    late: () => 'Tous les coups sont joués, et le but n’est pas atteint.',
    where: ([own]) => `Regarde ${nameAt(own)}.`,
    move: ([move, own]) => `${capitalized(named(own))} va de ${move.id.slice(0, 2)} en ${move.id.slice(2)}.`,
  } as Record<Exclude<Kind, 'aim'>, (refs: readonly Ref[], value: number) => string>,
  /** After the reply of the other side. */
  replied: (piece: Ref, left: number) => `${capitalized(nameAt(piece))}. À toi : encore ${several(left, 'coup')}.`,

  /** The second help, the fact `aim`, by what the exercise asks for. */
  ideas: {
    take: 'Regarde ce qui défend chaque pièce à ta portée.',
    check: 'Cherche une ligne libre jusqu’au roi, puis ce qui peut te prendre sur cette case.',
    parry: 'Pour chaque réponse possible, cherche ce que les Noirs peuvent prendre ensuite.',
    mate: 'Les cases éclairées sont les sorties du roi. Il faut l’attaquer et les fermer toutes.',
    fork: 'Les pièces éclairées peuvent être attaquées ensemble, d’une seule case.',
  } as Record<Goal['do'], string>,

  lost: 'Le but n’est plus à portée dans les coups qui restent. Recommence l’exercice.',

  hints: ['Un indice', 'Autre indice', 'Montre-moi'],
  goOn: 'Suivant',
  again: 'Revoir',
  retry: 'Réessayer',
  restart: 'Recommencer',
  nextLesson: 'Leçon suivante',
  finish: 'Terminer',

  unaided: (found: number, count: number) => `Leçon terminée. Trouvé sans aide : ${found} sur ${count}.`,
  over: 'Leçon terminée. La suite t’attend dans Apprendre.',
  // For a screen reader
  lit: (squares: readonly string[]) => ` Cases éclairées : ${squares.join(', ')}.`,
  arrow: (move: Ref) => ` Flèche de ${move.id.slice(0, 2)} à ${move.id.slice(2)}.`,
  button: (label: string) => `Bouton : ${label}.`,
  square: (name: string, piece: Ref | null, lit: boolean) => `${name}, ${piece ? named(piece) : 'vide'}${lit ? ', éclairée' : ''}.`,
};

const ENGLISH = {
  P: 'your pawn', N: 'your knight', B: 'your bishop', R: 'your rook', Q: 'your queen', K: 'your king',
  p: 'the pawn', n: 'the knight', b: 'the bishop', r: 'the rook', q: 'the queen', k: 'the king',
};
const english = wordsOf(ENGLISH, 'on', 'and');

export const en: typeof fr = {
  pieces: ENGLISH,
  steps: {
    line: 'The rook is on d4: file d, rank 4. It moves in straight lines, to {n} squares from here.',
    stops: 'Your pawn stops it. An enemy piece stops it too, but the rook can take that piece.',
    free: 'One of the two pieces is defended: take it, and you are taken back. Take the other one.',
    freeAgain: 'Take a piece without being taken back.',
    far: 'Give check: attack the king with the rook, from a square where nothing can take it.',
    freeGame: 'In a real game: your rook on a4 can take two pieces. Only one is not defended.',

    threeWays: 'Your king is attacked: that is check. There are only three ways to answer.',
    take: 'One: take the piece that gives check.',
    block: 'Two: put a piece in between. The king defends the bishop: it could take back.',
    flee: 'Three: move the king to a square that nothing attacks.',
    doTake: 'Check! Take the piece that attacks your king.',
    doBlock: 'Check! Put a piece in between, without losing it.',
    doAny: 'Check! Choose the answer that loses nothing.',
    doKnight: 'The knight jumps: nothing can go between it and your king. Take it.',

    locked: 'The black king is blocked by its own three pawns: it can only go to f8 or h8.',
    corridor: 'The rook reaches the last rank: check, and no free square. It is a back-rank mate.',
    mateOne: 'Give mate in one move.',
    air: 'The pawn is on h6, and h7 is empty. There is still a mate in one move.',
    guards: 'Two rooks guard the last rank. Find the mate in two moves.',
    mateGame: 'In a real game: mate in one move.',

    wall: 'The rook on a7 holds the whole rank: the king can no longer cross it.',
    second: 'The other rook takes the rank of the king. It has no square left: mate.',
    ladderTwo: 'Mate in two moves. One rook closes a rank, the other gives check on the next one.',
    ladder: 'Push the king back rank by rank. Mate in 5 moves at most.',
    attacked: 'The king attacks your rook. Keep it, then mate in 6 moves at most.',
    middle: 'The king is in the middle. Mate in 12 moves at most.',

    twoAtOnce: 'The knight attacks two pieces in a single move: this is a fork.',
    harvest: 'The king was in check and went to g7. The queen stayed on d5: you take it.',
    knightFork: 'Attack the king and the rook in a single move, then take the rook.',
    pawnFork: 'A pawn can be enough. Attack two pieces at once, then win one of them.',
    queenFork: 'The queen sees far. Attack two pieces at once, then take one of them.',
    gameFork: 'In a real game: find the fork, then take more than you lose.',
  },

  facts: {
    mate: () => 'Check, and no square left for the king: it is mate.',
    stalemate: () => 'The king has no square left, but it is not attacked: stalemate, a draw.',
    check: () => 'Check, and no capture is good for Black.',
    'no-check': () => 'The king is not attacked after this move.',
    takes: () => 'Taken, and no capture is good for Black.',
    'no-take': () => 'This move takes nothing.',
    take: () => 'Stopped: the piece that attacked is taken.',
    block: () => 'Stopped: the line is cut.',
    flee: () => 'Stopped: the king is no longer attacked.',
    'other-way': () => 'The check is stopped, but not in the way you were asked.',
    taken: ([own, by], alone) => `${capitalized(english.nameAt(by))} can take ${english.named(own)}. ${alone ? 'Nothing can take back.' : 'You can take back, but you lose by it.'}`,
    exits: (refs) => `The black king has ${several(refs.length, 'square')} left.`,
    escape: ([move, by], left) => `Black has an answer: ${english.named(by)} to ${move.id.slice(2)}.${left ? ' The mate is gone.' : ''}`,
    forks: ([, ...targets]) => `A fork: you attack ${english.listed(targets.map(english.named))} at once.`,
    'one-target': ([own, target]) => (target ? `${capitalized(english.named(own))} attacks only one piece: ${english.nameAt(target)}.` : 'This move does not attack two pieces.'),
    wins: (_, points) => `You win ${several(points, 'point')}. Pawn 1, knight or bishop 3, rook 5, queen 9.`,
    left: ([target]) => `${capitalized(english.nameAt(target))} could be taken.`,
    late: () => 'All the moves are played, and the goal is not reached.',
    where: ([own]) => `Look at ${english.nameAt(own)}.`,
    move: ([move, own]) => `${capitalized(english.named(own))} goes from ${move.id.slice(0, 2)} to ${move.id.slice(2)}.`,
  },
  replied: (piece, left) => `${capitalized(english.nameAt(piece))}. Your turn: ${several(left, 'move')} left.`,

  ideas: {
    take: 'Look at what defends each piece that you can take.',
    check: 'Find a free line to the king, then look at what can take you on that square.',
    parry: 'For each possible answer, look at what Black can take next.',
    mate: 'The lit squares are the ways out of the king. Attack it, and close them all.',
    fork: 'The lit pieces can be attacked together, from a single square.',
  },

  lost: 'The goal is out of reach in the moves that are left. Start the exercise again.',

  hints: ['A hint', 'Another hint', 'Show me'],
  goOn: 'Next',
  again: 'See again',
  retry: 'Try again',
  restart: 'Start again',
  nextLesson: 'Next lesson',
  finish: 'Finish',

  unaided: (found, count) => `Lesson over. Found without help: ${found} of ${count}.`,
  over: 'Lesson over. The next one is waiting for you in Learn.',
  lit: (squares) => ` Lit squares: ${squares.join(', ')}.`,
  arrow: (move) => ` Arrow from ${move.id.slice(0, 2)} to ${move.id.slice(2)}.`,
  button: (label) => `Button: ${label}.`,
  square: (name, piece, lit) => `${name}, ${piece ? english.named(piece) : 'empty'}${lit ? ', lit' : ''}.`,
};

export const texts = spoken({ fr, en });
/** A piece from its number, positive for White: "ta tour". */
export const pieceName = (piece: number): string => texts.pieces[(piece > 0 ? ' PNBRQK' : ' pnbrqk')[Math.abs(piece)]];
/** The words of a fact. `goal`: what the exercise asks for now. */
export const factText = ({ kind, refs, value = 0 }: Pick<Fact, 'kind' | 'refs' | 'value'>, goal: Goal['do']): string => (kind === 'aim' ? texts.ideas[goal] : texts.facts[kind](refs, value));
