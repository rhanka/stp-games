/**
 * What the chess school says, in two lines under the bar: LINES letters at most. Each sentence is made from a fact of facts.ts: "on peut te prendre",
 * never "c'est un mauvais coup". English will be a second object of the same form.
 */
import type { Ref } from '../../core/teacher';
import type { Fact, Goal, Kind } from './facts';

/** Letters of the longest sentence. */
export const LINES = 92;

const MINE: Record<string, string> = { P: 'ton pion', N: 'ton cavalier', B: 'ton fou', R: 'ta tour', Q: 'ta dame', K: 'ton roi' };
const THEIRS: Record<string, string> = { p: 'le pion', n: 'le cavalier', b: 'le fou', r: 'la tour', q: 'la dame', k: 'le roi' };
const capitalized = (text: string): string => text[0].toUpperCase() + text.slice(1);
/** "ta tour", "le roi". */
const named = ({ id }: Ref): string => MINE[id[0]] ?? THEIRS[id[0]];
/** The same, from the number of a piece: positive for White. */
export const pieceName = (piece: number): string => (piece > 0 ? MINE[' PNBRQK'[piece]] : THEIRS[' pnbrqk'[-piece]]);
/** "la dame en d5". */
const nameAt = (ref: Ref): string => `${named(ref)} en ${ref.id.slice(1)}`;
const listed = (words: readonly string[]): string => (words.length < 2 ? words.join() : `${words.slice(0, -1).join(', ')} et ${words.at(-1)}`);
const several = (count: number, word: string): string => `${count} ${word}${count > 1 ? 's' : ''}`;
const isHers = ({ id }: Ref): boolean => 'RQrq'.includes(id[0]);

export const fr = {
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

export const texts = fr;
/** The words of a fact. `goal`: what the exercise asks for now. */
export const factText = ({ kind, refs, value = 0 }: Pick<Fact, 'kind' | 'refs' | 'value'>, goal: Goal['do']): string => (kind === 'aim' ? texts.ideas[goal] : texts.facts[kind](refs, value));
