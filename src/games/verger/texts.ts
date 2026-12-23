/** All player-visible words of La cueillette, in French and in English. The game uses `fr` for now. */

export interface Texts {
  readonly title: string;
  /** Plural fruit names, by fruit index: apple, pear, plum, strawberry, cherry, grapes. */
  readonly fruits: readonly [string, string, string, string, string, string];
  readonly movesLeft: (count: number) => string;
  readonly freeMoves: string;
  readonly gatherGoal: (fruit: number, have: number, need: number) => string;
  readonly freeGoal: (have: number, need: number) => string;
  readonly orderGoal: (have: number, need: number) => string;
  readonly ripeGoal: (have: number, need: number) => string;
  /** Two sentences on the basket order, as shown in the rules. */
  readonly rulesOrder: readonly [string, string];
  /** Two sentences on picking ripe fruit, as shown in the rules. */
  readonly rulesRipe: readonly [string, string];
  readonly levelLabel: (level: number, name: string) => string;
  readonly levelShort: (level: number) => string;
  readonly hintButton: string;
  readonly shuffleButton: string;
  readonly prevButton: string;
  readonly nextButton: string;
  readonly msgFocusButton: (label: string) => string;
  readonly msgFocusBoard: string;
  readonly freeLabel: string;
  /** Short status line: moves remaining plus the current goal. */
  readonly statusLine: (moves: string, goal: string) => string;
  readonly msgInvalid: string;
  readonly msgShuffle: string;
  readonly msgShuffleManual: string;
  readonly msgSpecialBorn: string;
  readonly msgHint: string;
  readonly msgBusy: string;
  readonly msgQueued: string;
  readonly msgLeave: string;
  readonly msgTapFruit: string;
  readonly msgEdge: string;
  readonly msgSelected: string;
  readonly msgCombo: string;
  readonly msgBasket: string;
  readonly msgSpecialLine: string;
  readonly msgSpecialColumn: string;
  readonly msgChain: (chain: number) => string;
  readonly msgWin: (level: number, name: string) => string;
  readonly msgLose: (level: number, name: string) => string;
  readonly msgFreeMode: string;
}

const frFruits: Texts['fruits'] = ['Pommes', 'Poires', 'Prunes', 'Fraises', 'Cerises', 'Raisins'];

export const fr: Texts = {
  title: 'La cueillette',
  fruits: frFruits,
  movesLeft: (count) => `${count} coup${count > 1 ? 's' : ''}`,
  freeMoves: 'Sans limite',
  gatherGoal: (fruit, have, need) => `${frFruits[fruit]} ${have}/${need}`,
  freeGoal: (have, need) => `Caisses ${have}/${need}`,
  orderGoal: (have, need) => `Commande ${have}/${need}`,
  ripeGoal: (have, need) => `À point ${have}/${need}`,
  rulesOrder: [
    'La commande du panier demande les fruits dans l’ordre affiché : seul le fruit demandé compte pour le but.',
    'Sers d’abord le fruit demandé, même si une plus longue ligne t’attend ailleurs.',
  ],
  rulesRipe: [
    'Un fruit compte pour le but seulement cinq coups après son arrivée sur le plateau, quand la marque dorée paraît.',
    'Laisse mûrir les fruits que tu vises, puis cueille-les à point : un fruit cueilli trop tôt ne compte pas.',
  ],
  levelLabel: (level, name) => `Niveau ${level} · ${name}`,
  levelShort: (level) => `Niv. ${level}`,
  hintButton: 'Indice',
  shuffleButton: 'Mélanger',
  prevButton: 'Précédent',
  nextButton: 'Suivant',
  msgFocusButton: (label) => `${label} : Entrée pour activer.`,
  msgFocusBoard: 'Plateau : flèches et Entrée.',
  freeLabel: 'Libre',
  statusLine: (moves, goal) => `${moves} · ${goal}`,
  msgInvalid: 'Aucun alignement : réessaie.',
  msgShuffle: 'Plus aucun coup : on mélange.',
  msgShuffleManual: 'Tu mélanges le plateau.',
  msgSpecialBorn: 'Un fruit spécial vient de naître !',
  msgHint: 'Un coup possible est entouré.',
  msgBusy: 'Encore un instant…',
  msgQueued: 'Coup noté pour la suite.',
  msgLeave: 'Quitter le niveau ? Retouche.',
  msgTapFruit: 'Touche un fruit du plateau.',
  msgEdge: 'Bord du plateau.',
  msgSelected: 'Fruit choisi : touche son voisin.',
  msgCombo: 'Combinaison surprise au verger !',
  msgBasket: 'La corbeille récolte un genre entier.',
  msgSpecialLine: 'Fruit fléché : toute la ligne part !',
  msgSpecialColumn: 'Fruit fléché : toute la colonne part !',
  msgChain: (chain) => `Chaîne x${chain} !`,
  msgWin: (level, name) => `Niveau ${level} réussi : ${name}. Beau verger !`,
  msgLose: (level, name) => `Plus aucun coup au niveau ${level} : ${name}.`,
  msgFreeMode: 'Mode libre : sans limite de coups.',
};

const enFruits: Texts['fruits'] = ['Apples', 'Pears', 'Plums', 'Strawberries', 'Cherries', 'Grapes'];

export const en: Texts = {
  title: 'Fruit Picking',
  fruits: enFruits,
  movesLeft: (count) => `${count} move${count > 1 ? 's' : ''}`,
  freeMoves: 'No limit',
  gatherGoal: (fruit, have, need) => `${enFruits[fruit]} ${have}/${need}`,
  freeGoal: (have, need) => `Crates ${have}/${need}`,
  orderGoal: (have, need) => `Order ${have}/${need}`,
  ripeGoal: (have, need) => `Ripe ${have}/${need}`,
  rulesOrder: [
    'The basket order asks for fruit in the order shown: only the fruit asked for counts toward the goal.',
    'Serve the fruit asked for first, even if a longer line-up waits elsewhere.',
  ],
  rulesRipe: [
    'A fruit counts toward the goal only five moves after it reaches the board, when the gold mark shows.',
    'Let the fruit you aim for ripen, then pick it ripe: a fruit picked too early does not count.',
  ],
  levelLabel: (level, name) => `Level ${level} · ${name}`,
  levelShort: (level) => `Lvl ${level}`,
  hintButton: 'Hint',
  shuffleButton: 'Shuffle',
  prevButton: 'Previous',
  nextButton: 'Next',
  msgFocusButton: (label) => `${label}: press Enter.`,
  msgFocusBoard: 'Board: arrows and Enter.',
  freeLabel: 'Free',
  statusLine: (moves, goal) => `${moves} · ${goal}`,
  msgInvalid: 'No line-up: try another pair.',
  msgShuffle: 'No move left: shuffling softly.',
  msgShuffleManual: 'You shuffle the board.',
  msgSpecialBorn: 'A special fruit was just born!',
  msgHint: 'A possible move is circled.',
  msgBusy: 'One moment…',
  msgQueued: 'Move noted for next.',
  msgLeave: 'Leave this level? Tap again.',
  msgTapFruit: 'Tap a fruit on the board.',
  msgEdge: 'Edge of the board.',
  msgSelected: 'Fruit picked: tap a neighbour.',
  msgCombo: 'A surprise combo in the orchard!',
  msgBasket: 'The basket harvests a whole kind.',
  msgSpecialLine: 'Arrow fruit: the whole row goes!',
  msgSpecialColumn: 'Arrow fruit: the whole column goes!',
  msgChain: (chain) => `Chain x${chain}!`,
  msgWin: (level, name) => `Level ${level} cleared: ${name}. Fine orchard!`,
  msgLose: (level, name) => `No moves left at level ${level}: ${name}.`,
  msgFreeMode: 'Free mode: no move limit.',
};
