/** Run with nice -n 19 node scripts/cities/city-tiles-source.mjs from the worktree. */
import { execFile, execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, rename, rm, stat } from 'node:fs/promises';
import { promisify } from 'node:util';
import { runnerImport } from 'vite';
const { module: { PILOT } } = await runnerImport('src/cities/tiles/grid.ts', { configFile: false });

const run = promisify(execFile);
const dir = 'tmp/city-tiles';
const raw = dir + '/raw';
const megabyte = 1_000_000;
const common = 'geometrie,cleabs,date_creation,date_modification,date_d_apparition,date_de_confirmation';
const layers = [
  ['batiment', 'hauteur,nature'],
  ['troncon_de_route', 'nature,fictif,position_par_rapport_au_sol,largeur_de_chaussee,nombre_de_voies,nom_voie_ban_gauche,nom_voie_ban_droite'],
  ['surface_hydrographique', 'nature'],
  ['zone_de_vegetation', 'nature'],
];
const pageSize = 500;
const bbox = [PILOT[0] - 30, -PILOT[3] - 30, PILOT[2] + 30, -PILOT[1] + 30, 'EPSG:3857'].join(',');
await mkdir(raw, { recursive: true });

async function checkSpace() {
  const free = Number(execFileSync('df', ['-BM', '/home'], { encoding: 'utf8' }).trim().split('\n').at(-1).trim().split(/\s+/)[3].replace('M', ''));
  if (free < 42 * 1024) throw new Error('Under 42 GiB available on /home');
  async function bytes(path) {
    const entries = await readdir(path, { withFileTypes: true });
    const sizes = await Promise.all(entries.map(async (entry) => entry.isDirectory() ? bytes(path + '/' + entry.name) : (await stat(path + '/' + entry.name)).size));
    return sizes.reduce((total, size) => total + size, 0);
  }
  // At most two concurrent 20 MB page downloads.
  if (await bytes(dir) > 250 * megabyte) throw new Error('City working data exceeds the download allowance');
}

async function download([type, fields]) {
  for (let start = 0;; start += pageSize) {
    const path = `${raw}/${type}-${start}.json`;
    const pending = path + '.part';
    await checkSpace();
    const query = new URLSearchParams({
      SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', TYPENAMES: 'BDTOPO_V3:' + type, OUTPUTFORMAT: 'application/json',
      SRSNAME: 'EPSG:3857', BBOX: bbox, COUNT: String(pageSize), STARTINDEX: String(start), SORTBY: 'cleabs',
      PROPERTYNAME: common + ',' + fields,
    });
    try {
      await run('curl', ['--fail', '--silent', '--show-error', '--max-time', '60', '--retry', '2', '--max-filesize', String(20 * megabyte),
        '--output', pending, 'https://data.geopf.fr/wfs/ows?' + query]);
      const result = JSON.parse(await readFile(pending, 'utf8'));
      if (!Array.isArray(result.features) || result.crs?.properties.name !== 'urn:ogc:def:crs:EPSG::3857') throw new Error('Unexpected WFS response for ' + type);
      await rename(pending, path);
      console.log(type, start, result.numberReturned, result.numberMatched, result.timeStamp);
      if (start + result.features.length >= result.numberMatched || result.features.length < pageSize) return;
    } finally {
      await rm(pending, { force: true });
    }
  }
}

let next = 0;
async function worker() {
  while (next < layers.length) await download(layers[next++]);
}
const results = await Promise.allSettled([worker(), worker()]);
for (const result of results) if (result.status === 'rejected') throw result.reason;
