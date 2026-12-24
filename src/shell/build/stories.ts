// The story of an escape game, src/games/<id>/scenario.json. In a build, the page loads it in one language (src/shell/games.ts), and the game
// reads what the page has told. A story that turns a page, `play.page`, or that names a step, `play.after`, leaves the texts of what follows
// to a second file, loaded ahead while the round goes. Elsewhere, the game imports the whole file.
import { readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';
import { LANGUAGES } from '../../core/i18n.ts';

const STORY = /\/scenario\.json\?language=(fr|en)(&rest)?$/;
const GAME = /\/src\/games\/([^/]+)\/index\.ts$/;
const IMPORT = "import scenario from './scenario.json' with { type: 'json' };\n";
/** For the people who draw and build, never for the player: src/narrative/format.ts. */
const NOTES = ['gesture', 'parts', 'sees', 'hears'];

export function storyInOneLanguage(code: string, language: string): string {
  const others: readonly string[] = LANGUAGES.filter((one) => one !== language);
  const isText = (value: object) => [language, ...others].every((one) => one in value);
  const story = JSON.parse(code, (_, value) => (value && typeof value === 'object' && isText(value)
    ? Object.fromEntries(Object.entries(value).filter(([key]) => !others.includes(key))) : value));
  for (const move of Object.values<Record<string, unknown>>(story.play?.moves ?? {})) for (const note of NOTES) delete move[note];
  return JSON.stringify(story);
}

type Condition = readonly (string | { readonly count: number; readonly of: readonly string[] })[];
interface Placed { id: string; needs?: Condition; gives?: string[]; to?: string }
interface Told { id: string; chapter?: string; needs?: Condition; gives?: string[]; steps?: (Placed & { label?: object; locked?: object; hints?: object[]; easy?: { hints?: object[] }; reply?: { when?: Condition }[] })[]; text: { when?: Condition }[]; name?: object; closed?: object }
interface Story {
  start: string; facts: Record<string, object>; bag?: Placed[]; people?: { says?: { when?: Condition }[] }[]; scenes: Told[];
  play?: { page?: string[]; after?: string[]; moves?: Record<string, object>; end?: object; rest?: object; cut?: string[] };
}

/**
 * Takes out of a story in one language the texts that nobody can read before the first page is turned, or the steps of `play.after` done: a number stands in
 * their place.
 * `texts` holds them, in the order of the numbers, or is null for a story without any.
 */
export function cutStory(code: string, language: string): { story: string; texts: string[] | null } {
  const story = JSON.parse(code) as Story;
  const { page: pages = [], after = [] } = story.play ?? {};
  const cut = story.scenes.flatMap(({ steps = [] }) => steps.filter(({ id, to }) => after.includes(id) || (to !== undefined && pages.includes(to))).map(({ id }) => id));
  if (!cut.length) return { story: code, texts: null };
  // All that can become true without those steps. Whatever the player tries, nothing else can be seen.
  const all = new Set<string>();
  const holds = (needs: Condition = []) => needs.every((one) => (typeof one === 'string' ? all.has(one) : one.of.filter((id) => all.has(id)).length >= one.count));
  const reached = new Set([story.start]);
  const chapterOf = (id: string) => story.scenes.find((scene) => scene.id === id)?.chapter;
  for (let before = -1; before !== all.size + reached.size;) {
    before = all.size + reached.size;
    const chapters = new Set([...reached].map(chapterOf));
    for (const scene of story.scenes) if (reached.has(scene.id) || (chapters.has(scene.chapter) && !pages.includes(scene.id) && holds(scene.needs))) {
      for (const id of [scene.id, ...(scene.gives ?? [])]) all.add(id);
      reached.add(scene.id);
    }
    const open = [...story.scenes.filter(({ id }) => reached.has(id)).flatMap(({ steps = [] }) => steps), ...(story.bag ?? [])];
    for (const step of open) if (!cut.includes(step.id) && holds(step.needs)) {
      for (const id of [step.id, ...(step.gives ?? [])]) all.add(id);
      if (step.to) reached.add(step.to);
    }
  }
  const texts: string[] = [];
  const leave = (value: unknown) => {
    if (typeof value !== 'object' || value === null) return;
    for (const [key, inside] of Object.entries(value)) {
      if (key === language && typeof inside === 'string') (value as Record<string, unknown>)[key] = texts.push(inside) - 1;
      else leave(inside);
    }
  };
  const isKnown = (id: string) => all.has(id) || cut.includes(id);
  for (const [id, fact] of Object.entries(story.facts)) if (!all.has(id)) leave(fact);
  for (const step of story.bag ?? []) if (!all.has(step.id)) leave(step);
  for (const { says = [] } of story.people ?? []) for (const paragraph of says) if (!holds(paragraph.when)) leave(paragraph);
  for (const [id, move] of Object.entries(story.play!.moves ?? {})) if (!isKnown(id)) leave(move);
  for (const scene of story.scenes) {
    // The name of a place, and that of a step which is still locked, can be seen from where one is.
    const { name, closed, steps = [], text, ...others } = scene;
    if (!reached.has(scene.id)) leave(others);
    for (const paragraph of text) if (!reached.has(scene.id) || !holds(paragraph.when)) leave(paragraph);
    for (const step of steps) {
      const { label, locked, hints, easy, reply = [], ...inside } = step;
      if (!reached.has(scene.id)) leave([label, locked]);
      if (!isKnown(step.id)) {
        // A step that is shown locked is in the help already, with its hints.
        const isOffered = locked !== undefined && reached.has(scene.id);
        leave([inside, isOffered ? { ...easy, hints: undefined } : { hints, easy }]);
      }
      for (const paragraph of reply) if (!isKnown(step.id) || cut.includes(step.id) || !holds(paragraph.when)) leave(paragraph);
    }
  }
  leave([story.play!.end, story.play!.rest]);
  story.play!.cut = cut;
  return { story: JSON.stringify(story), texts };
}

/** The source of a game without its story. */
export const withoutStory = (code: string, id: string): string =>
  code.replace(IMPORT, `import { toldOf } from '/src/core/i18n.ts';\nconst scenario = toldOf(${JSON.stringify(`${id}/scenario`)});\n`);

export function stories(): Plugin {
  let isBuild = false;
  return {
    name: 'stp-games:stories',
    enforce: 'pre',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    transform(code, id) {
      const game = GAME.exec(id.replaceAll('\\', '/'))?.[1];
      return isBuild && game && code.includes(IMPORT) ? { code: withoutStory(code, game), map: null } : null;
    },
    async load(id) {
      const [, language, rest] = STORY.exec(id) ?? [];
      if (!language) return null;
      const file = id.split('?')[0];
      this.addWatchFile(file);
      const { story, texts } = cutStory(storyInOneLanguage(await readFile(file, 'utf8'), language), language);
      return { code: `export default JSON.parse(${JSON.stringify(rest ? JSON.stringify(texts) : story)});`, moduleType: 'js' };
    },
  };
}
