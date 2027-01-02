// The order of the games on the shelf of an age, written once: src/shell/build/looks.ts gives each card its place, the page never has this list.
import type { Age } from './ages';

/**
 * From the subject, the pace and the tone of each game; not measured with players. A game of that age that is not here comes after them, by name. An age
 * without an order has its games by name: docs/AGES.md.
 */
export const AGE_ORDER: Partial<Record<Age, readonly string[]>> = {
  '7-10': ['poudre-d-escampette', 'par-les-cornes'],
  '11-14': [
    'par-les-cornes', 'degringolade', 'grand-ressort', 'nuit-des-huit-bras', 'station-muette', 'gare-en-retard', 'theatre-des-ombres', 'flipper', 'echecs', 'avis-de-beau-temps', 'asteroides',
    'cascade', 'reversi', 'dames', 'demineur', 'cube', 'moulin', 'la-percee', 'le-morpion-gigogne', 'labyrinthe', 'quatre-cases-libres', 'cinq-fois-cinq',
    'le-grand-demenagement', 'doublons', 'les-quatre-escaliers', 'solitaire', 'aligne-4', 'sudoku', 'en-orbite', 'alunissage', 'trois-qui-vont-ensemble', 'le-palet-glissant', 'rayon-de-lune', 'les-veilleuses',
    'six-nombres', 'la-suite-en-chemin', 'bloc-qui-roule', 'taquin', 'mare', 'renard', 'le-roi-s-echappe', 'les-toits-en-vue',
    // Beyond the first 24, behind "Tout voir".
    'mot-mystere', 'le-message-code', 'la-cloture-du-pre', 'enclos-a-calcul', 'pris-en-sandwich', 'quatre-familles-de-mots', 'la-foire-aux-noisettes', 'le-creneau', 'vu-d-en-haut', 'tape-en-rythme', 'sommes-croisees', 'le-labyrinthe-de-memoire', 'dernier-pion', 'caisses-au-quai', 'pyramide-de-treize', 'les-collines', 'le-code-des-coquillages', 'tableau-cache', 'les-bassins', 'envahisseurs',
    'serpent', 'un-chat-par-jardin', 'mahjong', 'sur-la-glace', 'balance-du-marche', 'chacun-sa-part',
  ],
};
