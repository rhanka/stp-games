// What the first page does without: a game with its round and its tutorial, the pages of the parents, and all that draws in 2D. A script apart,
// that every game has in its list (src/pwa/packs.ts): it is there, whole, before a game opens. loadRest.ts asks for it.
export { drawPrint } from './catalogue/painter'; // with the 2D renderer, which the round has already: the boxes with a print ask for both
export { GamePage } from './GamePage';
export { ParentsPage } from './learning/ParentsPage';
