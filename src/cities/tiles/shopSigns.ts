/** Debug façades use a tiny painted alphabet on the fascia quad itself. */
export const SHOP_SIGN_SEED = 384;
export const SHOP_NAMES = ['CAFE VELUNE', 'FLEURS ORVINE', 'PAIN NERVALO', 'THE AZURIN', 'LIVRES ELOVRE', 'VELO MAREL', 'TISSUS ALVANE', 'PHOTO SOLVIR'];
const alphabet = {
  ' ': 0x0000000,
  A: 0x0e8fe31, C: 0x0f8420f, E: 0x1f87a1f, F: 0x1f87a10,
  H: 0x118fe31, I: 0x1f2109f, L: 0x108421f, M: 0x11dd631,
  N: 0x11cd671, O: 0x0e8c62e, P: 0x1e8fa10, R: 0x1e8fa51,
  S: 0x0f8383e, T: 0x1f21084, U: 0x118c62e, V: 0x118c544,
  Z: 0x1f1111f,
};
const letters = Object.keys(alphabet);
const stride = 1 + Math.max(...SHOP_NAMES.map((word) => word.length));
const words = SHOP_NAMES.flatMap((word) => [...word.padEnd(stride)].map((letter) => {
  const index = letters.indexOf(letter);
  if (index < 0) throw new Error('Missing shop letter ' + letter);
  return index;
}));

export const SHOP_PAINT = `
const uint alphabet[${letters.length}] = uint[](${Object.values(alphabet).map((value) => value + 'u')});
const int words[${words.length}] = int[](${words});
float signInk(int sign, float u, float y) {
  // Let the painted strokes resolve into the board colour as the pixels run out.
  float visibility = 1.0 - smoothstep(0.07, 0.24, fwidth(y));
  if (visibility <= 0.0 || y < 0.0 || y >= 0.26 || u < 0.0 || u >= ${stride - 1}.0) return 0.0;
  int letter = clamp(int(floor(u)), 0, ${stride - 1});
  int column = int(fract(u) * 6.0);
  if (column >= 5) return 0.0;
  uint glyph = alphabet[words[sign * ${stride} + letter]];
  int row = min(4, int(y / 0.052));
  return visibility * float((glyph >> uint(row * 5 + 4 - column)) & 1u);
}
`;
