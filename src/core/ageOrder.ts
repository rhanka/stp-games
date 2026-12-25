// The order of the games on the shelf of an age, written once: src/shell/build/looks.ts gives each card its place, the page never has this list.
import type { Age } from './ages';

/**
 * From the subject, the pace and the tone of each game; not measured with players. A game of that age that is not here comes after them, by name. An age
 * without an order has its games by name: docs/AGES.md.
 */
export const AGE_ORDER: Partial<Record<Age, readonly string[]>> = {
  '11-14': [
    'degringolade', 'grand-ressort', 'nuit-des-huit-bras', 'station-muette', 'gare-en-retard', 'theatre-des-ombres', 'flipper', 'echecs', 'poudre-d-escampette', 'avis-de-beau-temps', 'asteroides',
    'cascade', 'reversi', 'dames', 'demineur', 'cube', 'moulin', 'la-percee', 'le-morpion-gigogne', 'labyrinthe', 'quatre-cases-libres', 'le-grand-demenagement', 'doublons', 'les-quatre-escaliers',
    'solitaire', 'aligne-4', 'sudoku', 'le-palet-glissant', 'bloc-qui-roule', 'mare', 'renard', 'les-toits-en-vue',
    'cascade', 'reversi', 'dames', 'demineur', 'cube', 'moulin', 'la-percee', 'le-morpion-gigogne', 'labyrinthe', 'quatre-cases-libres', 'le-grand-demenagement', 'les-quatre-escaliers',
    'solitaire', 'aligne-4', 'sudoku', 'bloc-qui-roule', 'taquin', 'mare', 'renard', 'les-toits-en-vue',
    'solitaire', 'aligne-4', 'sudoku', 'la-suite-en-chemin', 'bloc-qui-roule', 'mare', 'renard', 'les-toits-en-vue',
    'solitaire', 'aligne-4', 'sudoku', 'six-nombres', 'bloc-qui-roule', 'mare', 'renard', 'les-toits-en-vue',
    'solitaire', 'aligne-4', 'sudoku', 'les-veilleuses', 'bloc-qui-roule', 'mare', 'renard', 'les-toits-en-vue',
    // Beyond the first 24, behind "Tout voir".
    'mot-mystere', 'dernier-pion', 'caisses-au-quai', 'pyramide-de-treize', 'les-collines', 'le-code-des-coquillages', 'tableau-cache', 'les-bassins', 'envahisseurs',
    'serpent', 'un-chat-par-jardin', 'mahjong', 'sur-la-glace', 'balance-du-marche', 'chacun-sa-part',
  ],
};
