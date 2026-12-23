/** The colour of the band under the picture of a box. White reads on each of them at 7.7:1 or more. */
const BANDS: Readonly<Record<string, string>> = {
  echecs: '#1c4a40', dames: '#6b2029', reversi: '#17493a', 'aligne-4': '#74450b', demineur: '#2f5526', sudoku: '#363a6b', 'un-chat-par-jardin': '#5a2f63', briques: '#1c4a6b',
  'petit-saut': '#255a30', serpent: '#7d3018', cascade: '#144d4b', solitaire: '#173f2c', paires: '#6d2a41', 'jardin-des-nombres': '#7d400f',
  course: '#7a2323', mahjong: '#1f4b52', 'mot-mystere': '#53306a', bulles: '#155058', envahisseurs: '#23235e', labyrinthe: '#1d4b24', verger: '#3f4f16', 'bond-par-bond': '#1c5160', 'dix-par-boite': '#1f5652', 'ecris-et-hop': '#1d4a72', 'a-sa-place': '#413a86', cube: '#25475c', 'gare-en-retard': '#1b4a3c', 'poudre-d-escampette': '#17457f', degringolade: '#5c1450',
  'caisses-au-quai': '#1a4a5e', 'sur-la-glace': '#1f4a63', 'bloc-qui-roule': '#2f5a24', 'dernier-pion': '#6e3a1c', 'tableau-cache': '#5e4c10',
};
const OTHERS = [...new Set(Object.values(BANDS))];

/** A game that is not in the list always gets the same one of these colours. */
export function bandOf(id: string): string {
  let sum = 0;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  return BANDS[id] ?? OTHERS[sum % OTHERS.length];
}
