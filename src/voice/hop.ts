export const model = 'voxtral-mini-tts-3-1';
export const servedPath = 'assets/voice/ecris-et-hop/fr/v1';
export const voices = {
  julien: '01a27ceb-a5ae-7126-bbc1-e3abb137b262',
  lea: '01a151d2-8c29-766d-9ca2-30f33707cef6',
} as const;

/** FNV-1a over the exact French text, shared by the player and the inventory. */
export function clipFile(sentence: string, voice: keyof typeof voices): string {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(sentence)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return `${model}-${voices[voice]}-${hash.toString(36)}.mp3`;
}
