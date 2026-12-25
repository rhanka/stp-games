import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export const fr = {
  title: 'Les rubans',
  summary: 'Relie les bobines qui portent le même signe et couvre toute la planche.',
  learning: 'Prévoir où passer et garder de la place pour les autres chemins.',
  rules: [
    'Glisse d’une bobine à sa jumelle. Va en haut, en bas, à gauche ou à droite.',
    'Chaque case doit porter un seul ruban ou une bobine. Même les coins comptent !',
    'Reviens sur ton ruban pour le raccourcir. Touche le milieu pour garder le début, ou la bobine pour tout retirer.',
    'Si tu passes sur un autre ruban, tu le coupes. Annuler le remet en place.',
    'L’indice montre un chemin ou le ruban à refaire. Dans Chemin, choisis une grille ou reprends la même à zéro.',
    ['', 'Au clavier, vise avec les flèches. Entrée prend ou lâche le ruban. Les flèches le déroulent. X annule. Sous la dernière rangée, tu trouves les boutons.'],
    ['', 'Maj et les flèches tournent la planche, Début la redresse et V change la vue.'],
  ] as Words[],
  size: 'Planche', start: 'Glisse d’une bobine à sa jumelle.',
  names: ['Point', 'Croix', 'Losange', 'Deux traits', 'Anneau', 'Trois points', 'Étoile', 'Toit', 'Carré'],
  tutorial: [
    { text: 'Pars du losange à gauche et glisse vers la droite.', keys: 'Descends au losange, puis Entrée et deux fois à droite.' },
    { text: 'Annule pour reprendre ton ruban.', keys: 'Appuie sur X pour reprendre ton ruban.' },
    { text: 'Touche Indice pour voir un chemin.', keys: 'Descends sous la grille, puis à droite et Entrée.' },
    { text: 'Glisse du bout du ruban au losange de droite.', keys: 'Prends le bout avec Entrée et va à droite.' },
  ],
  place: (row: number, col: number) => 'Rangée ' + row + ', colonne ' + col,
  twin: 'Jumelle', gaps: 'Il reste des cases libres, essaie un détour.',
  free: 'Case libre', spool: (name: string) => 'Bobine ' + name, held: 'En main', cloth: 'Ruban', end: 'Bout', cut: 'Coupe', joined: 'Relié', blocked: 'Passage bloqué',
  totals: (done: number, all: number, free: number) => 'Paires : ' + done + '/' + all + '. Cases libres : ' + free + '.',
  guide: (name: string, wrong: boolean) => name + (wrong ? ' : ce ruban doit changer.' : ' : suis les pointillés.'),
  reset: 'À zéro', again: 'Choisis une grille pour la recommencer.',
  won: 'La planche est couverte !', result: 'Toutes les bobines ont retrouvé leur jumelle !',
  kept: (n: number) => 'Grilles terminées : ' + n + ' sur 90.',
};
export const en: typeof fr = {
  title: 'Ribbons',
  summary: 'Join the spools with matching signs and cover the whole board.',
  learning: 'Plan a route while leaving space for other paths.',
  rules: [
    'Slide from a spool to its twin. Go up, down, left or right.',
    'Every square needs a single ribbon or a spool. Even the corners count!',
    'Go back along your ribbon to shorten it. Tap the middle to keep the first part, or the spool to take it all off.',
    'If you go across another ribbon, you cut it. Undo puts it back.',
    'A hint shows a path or a ribbon to change. In Path, choose a grid or start the same one again.',
    ['', 'Use the arrow keys to aim. Enter picks up or drops a ribbon. Use the arrows to unroll it. X undoes a move. Go below the last row for the buttons.'],
    ['', 'Shift and the arrow keys turn the board, Home brings it back and V changes the view.'],
  ],
  size: 'Board', start: 'Slide from a spool to its twin.',
  names: ['Dot', 'Cross', 'Diamond', 'Two bars', 'Ring', 'Three dots', 'Star', 'Peak', 'Square'],
  tutorial: [
    { text: 'Start at the left diamond and slide right.', keys: 'Go down to the diamond, then Enter and right twice.' },
    { text: 'Tap Undo to take back your ribbon.', keys: 'Press X to take back your ribbon.' },
    { text: 'Tap Hint to see a path.', keys: 'Go down below the grid, then right and Enter.' },
    { text: 'Slide from the loose end to the diamond on its right.', keys: 'Pick up the end with Enter and go right.' },
  ],
  place: (row, col) => 'Row ' + row + ', column ' + col,
  twin: 'Twin', gaps: 'Some squares are still free, try a longer path.',
  free: 'Free square', spool: name => name + ' spool', held: 'In hand', cloth: 'Ribbon', end: 'Tip', cut: 'Cut', joined: 'Joined', blocked: 'Blocked',
  totals: (done, all, free) => 'Pairs: ' + done + '/' + all + '. Free squares: ' + free + '.',
  guide: (name, wrong) => name + (wrong ? ': change this ribbon.' : ': follow the dots.'),
  reset: 'Reset', again: 'Choose a grid to start it again.',
  won: 'The board is full!', result: 'Every spool has found its twin!',
  kept: n => 'Grids finished: ' + n + ' out of 90.',
};
export const texts = spoken({ fr, en });
