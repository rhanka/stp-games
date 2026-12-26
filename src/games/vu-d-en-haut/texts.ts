import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  levelLabel: string;
  levels: [string, string, string];
  viewLabel: string;
  views: [string, string];
  rules: Words[];
  screens: { top: string; front: string; side: string };
  buttons: { place: string; remove: string; undo: string; hint: string; clear: string };
  layerLabel: (y: number) => string;
  budgetLabel: (placed: number, budget: number) => string;
  stageNames: string[];
  stageCount: (current: number, total: number) => string;
  hintLine: { base: string; arch: string };
  status: {
    ready: (budget: number) => string;
    placed: (placed: number, budget: number) => string;
    removed: (placed: number, budget: number) => string;
    floating: string;
    overBuilt: string;
    cantRemoveSupport: string;
    cleared: string;
    undone: string;
    hintAdd: string;
    hintRemove: string;
    hintApplied: string;
    hintNone: string;
    hintsSpent: string;
    stageClear: (name: string) => string;
    resumed: string;
    damaged: string;
    modePlace: string;
    modeRemove: string;
    layerChanged: (y: number) => string;
    fullColumn: string;
    needSupport: string;
  };
  outcomeWon: (stars: string, actions: string) => string;
  kept: (stars: string) => string;
  tutorial: { text: string; keys: string }[];
}

export const fr: Texts = {
  title: 'Vu d’en haut',
  summary: 'Assemble des blocs de pierre pour retrouver exactement les trois ombres gravées sur les écrans.',
  learning: 'Relier trois vues planes pour imaginer un volume et économiser les blocs.',
  levelLabel: 'Niveau',
  levels: ['Facile', 'Moyen', 'Difficile'],
  viewLabel: 'Vue',
  views: ['2D', '3D'],
  rules: [
    'Place exactement le nombre de blocs demandé sur le socle pour reproduire les trois silhouettes.',
    'Un bloc manquant apparaît en pointillé doré, un bloc en trop marque un trait rouge.',
    ['Touche le socle pour poser ou retirer un bloc selon le bouton choisi.',
      'Au clavier : flèches pour choisir une case ou un bouton, Entrée pour agir, X pour retirer ou annuler.'],
    'En mode Difficile, les chiffres imposent le nombre de blocs dans chaque ligne et les arches sont permises.',
    'Toute sculpture qui tient au sol et valide les trois écrans avec le bon compte est acceptée.',
    'Indice montre un bloc utile ou en trop, trois fois par partie au plus. Un deuxième appui joue la correction.',
  ],
  screens: { top: 'Dessus', front: 'Face', side: 'Côté' },
  buttons: { place: 'Poser', remove: 'Retirer', undo: 'Annuler', hint: 'Indice', clear: 'Vider' },
  layerLabel: (y) => `Niv ${y + 1}`,
  budgetLabel: (placed, budget) => `${placed} / ${budget}`,
  stageNames: [
    'Marche double',
    'Tourelle basse',
    'Tours jumelles',
    'Gradin décalé',
    'Diagonale sobre',
    'Crête carrée',
    'Éperon d’angle',
    'Muret brisé',
    'Double pilier',
    'Cour ouverte',
    'Grand socle',
    'Triple flèche',
  ],
  stageCount: (current, total) => `${current}/${total}`,
  hintLine: {
    base: 'Observe les trois ombres avant de poser.',
    arch: 'Les chiffres comptent les blocs par ligne.',
  },
  status: {
    ready: (budget) => `Construis avec ${budget} blocs exactement.`,
    placed: (placed, budget) => `Blocs posés : ${placed} sur ${budget}.`,
    removed: (placed, budget) => `Bloc retiré : ${placed} sur ${budget}.`,
    floating: 'Attention : un bloc ne touche pas le socle.',
    overBuilt: 'Un bloc dépasse l’ombre ou un chiffre.',
    cantRemoveSupport: 'Enlève d’abord le bloc au-dessus.',
    cleared: 'Socle vidé.',
    undone: 'Dernier coup annulé.',
    hintAdd: 'Un bloc irait sur la case indiquée.',
    hintRemove: 'Ce bloc empêche de finir dans le budget.',
    hintApplied: 'Correction posée par l’indice.',
    hintNone: 'Vérifie les ombres et le budget.',
    hintsSpent: 'Indices épuisés pour cette partie.',
    stageClear: (name) => `${name} : silhouettes validées !`,
    resumed: 'Partie reprise.',
    damaged: 'Sauvegarde illisible : nouvelle partie.',
    modePlace: 'Mode poser actif.',
    modeRemove: 'Mode retirer actif.',
    layerChanged: (y) => `Hauteur choisie : ${y + 1}.`,
    fullColumn: 'Cette colonne est déjà pleine.',
    needSupport: 'Il faut un bloc voisin pour soutenir celui-ci.',
  },
  outcomeWon: (stars, actions) => `Gagné ! ${stars} étoiles en ${actions} actions.`,
  kept: (stars) => `Étoiles gagnées : ${stars}.`,
  tutorial: [
    { text: 'Touche une case du socle pour poser un bloc.', keys: 'Appuie sur Entrée pour poser un bloc.' },
    { text: 'Touche Retirer pour sélectionner l’outil.', keys: 'Choisis Retirer avec les flèches puis Entrée.' },
    { text: 'Touche Indice pour voir un bloc utile.', keys: 'Descends sur Indice puis appuie sur Entrée.' },
    { text: 'Touche Annuler pour revenir en arrière.', keys: 'Appuie sur X pour annuler ton dernier coup.' },
  ],
};

export const en: Texts = {
  title: 'Seen from Above',
  summary: 'Stack cut stone blocks to match all three engraved silhouette screens exactly.',
  learning: 'Combining three flat views to picture a 3D shape and save blocks.',
  levelLabel: 'Level',
  levels: ['Easy', 'Medium', 'Hard'],
  viewLabel: 'View',
  views: ['2D', '3D'],
  rules: [
    'Place the exact number of blocks asked on the plinth to match all three silhouettes.',
    'A missing shadow shows a dashed brass outline; an extra block marks a red fault.',
    ['Tap the plinth to place or remove a block using the active tool.',
      'Keyboard: arrows move over squares or buttons, Enter acts, X removes or undoes.'],
    'In Hard mode, stamped counts restrict each line and cantilever arches are allowed.',
    'Any connected sculpture matching all three screens and the exact count wins.',
    'Hint highlights a needed or wrong block, up to three times per round. A second tap applies the fix.',
  ],
  screens: { top: 'Top', front: 'Front', side: 'Side' },
  buttons: { place: 'Place', remove: 'Remove', undo: 'Undo', hint: 'Hint', clear: 'Clear' },
  layerLabel: (y) => `Lvl ${y + 1}`,
  budgetLabel: (placed, budget) => `${placed} / ${budget}`,
  stageNames: [
    'Double Step',
    'Low Turret',
    'Twin Spires',
    'Offset Stair',
    'Spare Diagonal',
    'Square Ridge',
    'Corner Spur',
    'Broken Wall',
    'Twin Pillar',
    'Open Court',
    'Grand Plinth',
    'Triple Peak',
  ],
  stageCount: (current, total) => `${current}/${total}`,
  hintLine: {
    base: 'Check all three shadows before placing.',
    arch: 'Stamped numbers count blocks along each line.',
  },
  status: {
    ready: (budget) => `Build with exactly ${budget} blocks.`,
    placed: (placed, budget) => `Blocks placed: ${placed} of ${budget}.`,
    removed: (placed, budget) => `Block removed: ${placed} of ${budget}.`,
    floating: 'Careful: a block is not linked to the plinth.',
    overBuilt: 'A block breaks a shadow or count stamp.',
    cantRemoveSupport: 'Remove the upper block first.',
    cleared: 'Plinth cleared.',
    undone: 'Last move undone.',
    hintAdd: 'Try placing a block on the highlighted spot.',
    hintRemove: 'This block prevents solving within budget.',
    hintApplied: 'Hint fix applied.',
    hintNone: 'Check the shadows and block count.',
    hintsSpent: 'No hints left for this round.',
    stageClear: (name) => `${name}: shadows matched!`,
    resumed: 'Round resumed.',
    damaged: 'Unreadable save: fresh round started.',
    modePlace: 'Place tool active.',
    modeRemove: 'Remove tool active.',
    layerChanged: (y) => `Selected height: ${y + 1}.`,
    fullColumn: 'This column is already full.',
    needSupport: 'A neighbour block is needed to hold this one.',
  },
  outcomeWon: (stars, actions) => `You win! ${stars} stars in ${actions} actions.`,
  kept: (stars) => `Stars earned: ${stars}.`,
  tutorial: [
    { text: 'Tap a plinth square to place a block.', keys: 'Press Enter to place a block.' },
    { text: 'Tap Remove to select the tool.', keys: 'Select Remove with the arrows, then press Enter.' },
    { text: 'Tap Hint to see a useful block.', keys: 'Move down to Hint and press Enter.' },
    { text: 'Tap Undo to step back one move.', keys: 'Press X to undo your last move.' },
  ],
};

export const texts = spoken({ fr, en });
