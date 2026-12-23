import type { Plugin } from 'vite';
import { readMovedTo } from './moved.ts';

/** The part of the bundler file API used here. */
export interface FileSystem {
  readdir(path: string, options: { withFileTypes: true }): Promise<{ name: string; isDirectory(): boolean }[]>;
  readFile(path: string): Promise<Uint8Array>;
  writeFile(path: string, data: string): Promise<void>;
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(data)));
}

/** The chunk of src/ergo/ergo.ts. The browser test of the debugger looks for the same name. */
const DEBUGGER = /^assets\/ergo-[^/]*\.js$/;

/**
 * Hidden files are left out: the Pages upload skips them, and one missing file would fail the whole install.
 * The ergonomics debugger too: storing it would make every player download it.
 */
const isStored = (path: string) => path !== 'sw.js' && !path.endsWith('.map') && !/(^|\/)\./.test(path) && !DEBUGGER.test(path);

async function listFiles(fs: FileSystem, directory: string, prefix = ''): Promise<string[]> {
  const entries = await fs.readdir(`${directory}/${prefix}`, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const path = prefix + entry.name;
    return entry.isDirectory() ? listFiles(fs, directory, `${path}/`) : [path];
  }));
  return nested.flat().sort();
}

/**
 * Writes `sw.js` for the files found in `directory`. The list comes from the disk, not from the bundler, so it also
 * holds the files copied from `public/`. The version is a hash of the worker and of every file: same build, same version.
 */
export async function writeServiceWorker(fs: FileSystem, template: string, directory: string): Promise<void> {
  const paths = (await listFiles(fs, directory)).filter(isStored);
  if (!paths.includes('index.html')) throw new Error(`No index.html in ${directory}`);
  const files = await Promise.all(paths.map(async (path) => {
    const digest = await sha256(await fs.readFile(`${directory}/${path}`));
    return [path === 'index.html' ? './' : `./${encodeURI(path)}`, `sha256-${btoa(String.fromCharCode(...digest))}`];
  }));
  const list = JSON.stringify(files, null, 2);
  const digest = await sha256(new TextEncoder().encode(template + list));
  const version = [...digest.slice(0, 6)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

  let worker = template;
  for (const [placeholder, value] of [["'__VERSION__'", `'${version}'`], ["'__FILES__'", list]]) {
    if (worker.split(placeholder).length !== 2) throw new Error(`sw.js must contain ${placeholder} exactly once`);
    worker = worker.replace(placeholder, () => value);
  }
  await fs.writeFile(`${directory}/sw.js`, worker);
}

/** Publishes src/pwa/sw.js once the build has written everything else. */
export function serviceWorker(): Plugin {
  let root = '';
  return {
    name: 'stp-games:service-worker',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      readMovedTo(config.env.VITE_MOVED_TO); // a wrong address must stop the build, not break the page
    },
    writeBundle: {
      order: 'post',
      sequential: true,
      async handler({ dir }) {
        if (!dir) throw new Error('The service worker needs an output directory');
        const template = new TextDecoder().decode(await this.fs.readFile(`${root}/src/pwa/sw.js`));
        await writeServiceWorker(this.fs, template, dir);
      },
    },
  };
}
