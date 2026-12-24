// Which game takes which painted picture. The names are here, in the first script, so that nothing changes when the pictures arrive.

/** The games that have a large picture for the top of the catalogue. */
export const FEATURED: readonly string[] = ['echecs', 'petit-saut'];

const GARDEN: readonly string[] = ['petit-saut', 'serpent', 'course', 'jardin-des-nombres', 'mot-mystere', 'labyrinthe', 'verger', 'bloc-qui-roule', 'un-chat-par-jardin', 'poudre-d-escampette'];

/** Where a game is played: in the garden, or at the table of the living room like every game that is not in the list. */
export const placeOf = (id: string) => (GARDEN.includes(id) ? 'garden' : 'table');

export type Characters = 'men' | 'pawns';

/** Who stands for the three levels: a pawn, a knight and a king, or the three pawns of the house. */
export const charactersOf = (id: string): Characters => (id === 'echecs' ? 'men' : 'pawns');
