// The rules that the service of the rooms runs: one classic script, `var rooms = { '<game>': RoomCode }`, apart from the site. Its SHA-256 names the
// version that a device and the service must share. Only the trial page asks for it today: no build of the site makes it.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { build, type Rolldown } from 'vite';

const ENTRY = 'virtual:rooms';

export interface RulesScript { readonly source: string; readonly sha256: string; readonly games: readonly string[] }

/** Holds each game that has `online/room.ts`, which exports `room`. */
export async function buildRules(root: string): Promise<RulesScript> {
  const directory = join(root, 'src/games');
  const games = readdirSync(directory).filter((id) => existsSync(join(directory, id, 'online/room.ts'))).sort();
  const entry = [
    ...games.map((id, i) => `import { room as room${i} } from '/src/games/${id}/online/room.ts';`),
    `export default { ${games.map((id, i) => `'${id}': room${i}`).join(', ')} };`,
  ].join('\n');
  const result = await build({
    root,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: 'silent',
    plugins: [{
      name: 'stp-games:rooms',
      resolveId: (id) => (id === ENTRY ? `\0${ENTRY}` : null),
      load: (id) => (id === `\0${ENTRY}` ? entry : null),
    }],
    build: { write: false, target: 'es2022', lib: { entry: ENTRY, formats: ['iife'], name: 'rooms', fileName: 'rooms' }, rolldownOptions: { input: ENTRY } },
  });
  const [{ output }] = [result].flat() as Rolldown.RolldownOutput[];
  if (output.length !== 1) throw new Error(`One script expected, not ${output.length}`);
  const source = output[0].code;
  return { source, sha256: createHash('sha256').update(source).digest('hex'), games };
}
