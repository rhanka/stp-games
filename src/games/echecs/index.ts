import type { GameModule } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { ChessGame } from './game';
import { EARLIER_LEVELS, RUNGS } from './search';
import { VIEW } from './layout';
import { learn, lessonNames } from './texts';

const module: GameModule = {
  meta: {
    id: 'echecs',
    title: 'Échecs',
    summary: 'Mets le roi adverse en échec et mat, à deux ou contre l’ordinateur, ou apprends en cinq leçons.',
    learning: 'Anticiper, comparer plusieurs coups avant de choisir et tenir compte des intentions de l’autre.',
    rules: [
      'Touche une pièce, puis une case marquée : un point pour avancer, un anneau pour prendre. Tu peux aussi faire glisser la pièce.',
      ['', 'Au clavier : les flèches déplacent le cadre, Entrée choisit, Retour arrière annule le choix.'],
      'En 3D, fais glisser la table ou une case vide pour tourner autour du plateau. Avec deux doigts, tu peux partir de n’importe où, même d’une pièce.',
      ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
      'Un roi attaqué est en échec : il faut le protéger tout de suite. S’il ne peut plus l’être, c’est échec et mat.',
      'Roque : touche le roi puis la tour, ou fais glisser le roi sur elle. Le roi avance de deux cases et la tour passe de l’autre côté. Toucher la case d’arrivée du roi marche aussi.',
      'Deux flèches opposées marquent la tour et la case d’arrivée quand le roque est possible. Il faut que ni le roi ni la tour n’aient bougé, qu’aucune pièce ne les sépare, et que ni le roi, ni la case qu’il traverse, ni celle où il arrive ne soient attaqués.',
      'Prise en passant : un pion qui vient d’avancer de deux cases peut être pris comme s’il n’avait avancé que d’une.',
      'Un pion arrivé au bout devient une dame, une tour, un fou ou un cavalier, au choix.',
      'Partie nulle : pat, position répétée trois fois, cinquante coups sans prise ni coup de pion, ou trop peu de pièces pour faire mat.',
      'Dans Apprendre, chaque leçon montre une idée, puis te la fait trouver sur d’autres positions. Elle reprend là où tu l’as laissée.',
      'Le bouton Annuler enlève le dernier coup. Contre l’ordinateur, il annule ton dernier coup et sa réponse.',
    ],
    players: '1-2',
    hands: 'one',
    parts: { option: 'mode', only: ['apprendre'] },
    view: VIEW,
    options: [
      {
        id: 'mode',
        label: 'Adversaire',
        choices: [{ value: 'ordinateur', label: 'Ordinateur' }, { value: 'duo', label: 'Deux joueurs' }, { value: 'apprendre', label: learn.mode }],
        default: 'ordinateur',
      },
      {
        id: 'niveau',
        label: 'Échelon : 1 débute, 10 est le plus fort',
        choices: Array.from({ length: RUNGS }, (_, index) => ({ value: `${index + 1}`, label: `${index + 1}` })),
        default: '1',
        rungs: true,
        was: EARLIER_LEVELS,
        when: { option: 'mode', value: 'ordinateur' },
      },
      {
        id: 'lecon',
        label: learn.lesson,
        choices: [{ value: 'suite', label: learn.next }, ...Object.entries(lessonNames).map(([value, label]) => ({ value, label }))],
        default: 'suite',
        when: { option: 'mode', value: 'apprendre' },
      },
      {
        id: 'camp',
        label: 'Tes pièces',
        choices: [
          { value: 'blancs', label: 'Blancs (commencent)' },
          { value: 'noirs', label: 'Noirs' },
          { value: 'hasard', label: 'Au hasard' },
        ],
        default: 'blancs',
        when: { option: 'mode', value: 'ordinateur' },
      },
      {
        id: 'plateau',
        label: 'Plateau',
        choices: [{ value: 'fixe', label: 'Fixe' }, { value: 'tourne', label: 'Tourne à chaque coup' }],
        default: 'fixe',
        when: { option: 'mode', value: 'duo' },
      },
      {
        id: 'vue',
        label: 'Vue',
        choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }],
        default: '3d',
      },
      {
        id: 'camera',
        label: 'Caméra',
        choices: [{ value: 'assis', label: 'Assis' }, { value: 'haut', label: 'Haut' }],
        default: 'assis',
        when: { option: 'vue', value: '3d' },
      },
    ],
  },
  create: (ctx) => new ChessGame(ctx),
  scene: SceneRenderer,
};

export default module;
