import { isWide } from './words';

const OPEN = /[（［｛《〈「『【〔〖〘〚“‘]/u;
const CLOSE = /[。，、：；！？）］｝》〉」』】〕〗〙〛”’％…—]/u;
type Token = [text: string, join: '' | ' '];

/** Places where a canvas can wrap. Opening punctuation stays with what follows, and closing punctuation with what precedes it. */
export function tokensOf(text: string): Token[] {
  const words = text.split(' ');
  if (!isWide(text)) return words.map((word, i) => [word, i === 0 ? '' : ' ']);
  const tokens: Token[] = [];
  words.forEach((word, i) => {
    let token: Token = ['', i === 0 ? '' : ' '];
    let opening = false;
    let latin = false;
    for (const character of word) {
      const opens = OPEN.test(character);
      const runs = !opens && !CLOSE.test(character) && !isWide(character);
      if (token[0] && !opening && !CLOSE.test(character) && !/\p{M}/u.test(character) && !(latin && runs)) {
        tokens.push(token);
        token = ['', ''];
      }
      token[0] += character;
      opening = opens;
      latin = runs;
    }
    tokens.push(token);
  });
  return tokens;
}
