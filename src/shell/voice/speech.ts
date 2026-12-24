/**
 * The recorded sentences of this site: `voice/lists/<game>.<language>.json`, then `voice/<name>.mp3`, asked for one by one. docs/VOICE.md
 * This file is in the first script, which has room for it. GameEntry.tsx gives it to the page of a game.
 */
import { type Language, language } from '../../core/i18n';
import { createSpeech, type Place, type Recordings, type Speech } from '../../voice/speech';

/** The games with recorded sentences, and their languages. The others never ask for a list. */
export const RECORDED: Readonly<Record<string, readonly Language[]>> = { 'ecris-et-hop': ['fr'] };

const ask = async (path: string, signal?: AbortSignal) => {
  const response = await fetch(`./voice/${path}`, { signal });
  if (!response.ok) throw new Error(`${response.status} ${path}`);
  return response;
};

function deviceSpeech(): SpeechSynthesis | undefined {
  try {
    return window.speechSynthesis;
  } catch {
    return undefined;
  }
}

export const speechOf = (game: string, place: Place): Speech | undefined => createSpeech({
  lang: language,
  device: deviceSpeech(),
  ...(RECORDED[game]?.includes(language) && {
    recorded: {
      list: async () => (await ask(`lists/${game}.${language}.json`)).json() as Promise<Recordings>,
      file: async (name: string, signal: AbortSignal) => (await ask(`${name}.mp3`, signal)).arrayBuffer(),
      place,
    },
  }),
});
