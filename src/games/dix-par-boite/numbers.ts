/** Numbers from 0 to 100 in words. French uses hyphens everywhere, as in the spelling of 1990. */
const FR = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const FR_TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
const EN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

export function frenchWords(n: number): string {
  if (n < 20) return FR[n];
  if (n === 100) return 'cent';
  const tens = Math.floor(n / 10);
  // Seventy and ninety go on with the numbers from ten to nineteen.
  const rest = tens === 7 || tens === 9 ? (n % 10) + 10 : n % 10;
  if (n === 80) return 'quatre-vingts';
  if (rest === 0) return FR_TENS[tens];
  return `${FR_TENS[tens]}${tens < 8 && (rest === 1 || rest === 11) ? '-et' : ''}-${FR[rest]}`;
}

export function englishWords(n: number): string {
  if (n < 20) return EN[n];
  if (n === 100) return 'one hundred';
  const tens = EN_TENS[Math.floor(n / 10)];
  return n % 10 === 0 ? tens : `${tens}-${EN[n % 10]}`;
}
