// A long list cut in shares, so that a page asks for the one that it needs. Whoever writes the list and whoever reads it find the same share for the
// same name, with nothing to keep about which name is where: the page only has to know how many shares there are.

/** Names in one share, about: more shares would each be too small to be compressed well. */
const IN_A_SHARE = 32;

/** How many shares a list of this many names has. */
export const sharesFor = (names: number): number => Math.max(1, Math.ceil(names / IN_A_SHARE));

/** The share of a name, from 0: always the same one for the same number of shares. */
export function shareOf(name: string, shares: number): number {
  let sum = 0;
  for (const letter of name) sum = (sum * 31 + letter.codePointAt(0)!) % 1_000_003;
  return sum % shares;
}
