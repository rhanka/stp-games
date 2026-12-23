import type { GameModule } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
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
      'La partie est nulle si la même position apparaît trois fois, après 25 coups chacun sans prise ni pion avancé, ou si une dame seule résiste assez longtemps en fin de partie.',
      ['', 'Au clavier : flèches pour viser, Entrée pour choisir, Retour arrière pour annuler.'],
      'En 3D, fais glisser la table ou une case vide pour tourner autour du plateau. Avec deux doigts, tu peux partir de n’importe où, même d’une pièce.',
      ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
    ],
    players: '1-2',
    hands: 'one',
    view: VIEW,
    options: [
      {
        id: 'opponent',
        label: 'Adversaire',
        choices: [
          { value: 'ordinateur', label: 'Ordinateur' },
          { value: 'duo', label: 'Deux joueurs' },
        ],
        default: 'ordinateur',
      },
      {
        id: 'level',
        label: 'Niveau de l’ordinateur',
        choices: [
          { value: 'facile', label: 'Facile' },
          { value: 'moyen', label: 'Moyen' },
          { value: 'difficile', label: 'Difficile' },
        ],
        default: 'facile',
        when: { option: 'opponent', value: 'ordinateur' },
      },
      {
        id: 'side',
        label: 'Ta couleur',
        choices: [
          { value: 'blancs', label: 'Blancs' },
          { value: 'noirs', label: 'Noirs' },
        ],
        default: 'blancs',
        when: { option: 'opponent', value: 'ordinateur' },
      },
      {
        id: 'plateau',
        label: 'Plateau',
        choices: [
          { value: 'fixe', label: 'Fixe' },
          { value: 'tourne', label: 'Tourne à chaque coup' },
        ],
        default: 'fixe',
        when: { option: 'opponent', value: 'duo' },
      },
      {
        id: 'vue',
        label: 'Vue',
        choices: [
          { value: '2d', label: '2D' },
          { value: '3d', label: '3D' },
        ],
        default: '3d',
      },
    ],
  },
  create: (ctx) => new DamesGame(ctx),
  scene: SceneRenderer,
};

export default module;
