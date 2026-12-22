import type { GameModule } from '../../core/contract';
import { DamesGame } from './game';
import { VIEW } from './view';

const module: GameModule = {
  meta: {
    id: 'dames',
    title: 'Grand damier',
    summary: 'Le jeu de dames à dix cases de côté, à deux ou contre l’ordinateur.',
    learning: 'Anticiper plusieurs coups, comparer les prises et accepter un sacrifice pour en préparer une meilleure.',
    rules: [
      'Chaque camp a 20 pions sur les cases foncées. Les blancs commencent.',
      'Un pion avance d’une case en diagonale. Il prend vers l’avant et vers l’arrière.',
      'Prendre est obligatoire, et il faut prendre le plus de pièces possible. Les pièces concernées sont encadrées.',
      'Une prise à plusieurs sauts se joue case par case. Les pièces prises sont retirées à la fin.',
      'Un pion qui termine son coup sur la dernière rangée devient dame. S’il ne fait qu’y passer, il reste pion.',
      'La dame se déplace et prend à distance, sur toute la diagonale libre.',
      'Un joueur qui n’a plus de pièce ou qui ne peut plus jouer a perdu.',
      'La partie est nulle si une position revient trois fois, après 25 coups de dames chacun sans prise, ou si une dame seule résiste assez longtemps en fin de partie.',
      'Au clavier : flèches pour viser, Entrée pour choisir, Retour arrière pour revenir.',
    ],
    players: '1-2',
    view: VIEW,
    options: [
      {
        id: 'opponent',
        label: 'Adversaire',
        choices: [
          { value: 'facile', label: 'Ordinateur, facile' },
          { value: 'confirme', label: 'Ordinateur, confirmé' },
          { value: 'duo', label: 'Deux joueurs' },
        ],
        default: 'facile',
      },
      {
        id: 'side',
        label: 'Votre couleur contre l’ordinateur',
        choices: [
          { value: 'blancs', label: 'Blancs' },
          { value: 'noirs', label: 'Noirs' },
        ],
        default: 'blancs',
      },
    ],
  },
  create: (ctx) => new DamesGame(ctx),
};

export default module;
