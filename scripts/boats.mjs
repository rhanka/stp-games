// Node 24: node scripts/boats.mjs
// The studios and harbour pictures go to e2e-output/look/boats.
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { rolldown } from 'rolldown';

const { values } = parseArgs({
  options: { look: { type: 'string' }, wake: { type: 'string' }, help: { type: 'boolean' } },
});
if (values.help) {
  console.log('node scripts/boats.mjs [--look=both|plaisance|petit] [--wake=still|moving|fading|gone|all]');
  console.log('Defaults to both looks and the starting boards. All captures the three wake moments.');
  process.exit(0);
}
const look = values.look ?? 'both';
const wake = values.wake ?? 'still';
const looks = look === 'both' ? ['plaisance', 'petit'] : [look];
const wakeTimes = { still: null, moving: 0.065, fading: 0.78, gone: 1.70 };
if (!looks.every(id => id === 'plaisance' || id === 'petit')) throw new Error(`Unknown harbour look: ${look}`);
if (wake !== 'all' && !Object.hasOwn(wakeTimes, wake)) throw new Error(`Unknown wake moment: ${wake}`);
const moments = wake === 'all' ? ['moving', 'fading', 'gone'] : [wake];

const root = join(import.meta.dirname, '..');
const folder = join(root, 'e2e-output/look/boats');
const bundleDir = join(folder, `.capture-${process.pid}`);
const game = 'src/games/la-barque-coincee';
const imports = (names, file) => `import ${names} from ${JSON.stringify(join(root, file))};`;
const code = [
  'import { writeFileSync } from "node:fs";',
  imports('{ drawAll, Plain, png }', 'scripts/look/draw.mjs'),
  imports('{ createPainter }', 'scripts/look/paint.mjs'),
  imports('{ paintScene }', 'scripts/look/scene.mjs'),
  imports('{ testTheme as theme }', 'src/core/testing.ts'),
  imports('{ hex }', 'src/gl/color.ts'),
  imports('{ project }', 'src/gl3d/picking.ts'),
  imports('{ solidEye }', 'src/tiles/eye.ts'),
  imports('{ upright }', 'src/tiles/layout.ts'),
  imports('{ lightOf }', 'src/tiles/around.ts'),
  imports('{ VESSELS, PLAISANCE, PETIT_PORT }', `${game}/boat-looks.ts`),
  imports('{ vesselModel }', `${game}/boats.ts`),
  imports('{ LEVELS }', `${game}/path.ts`),
  imports('{ REFERENCE_LEVELS }', `${game}/reference-levels.ts`),
  imports('{ C, rim }', `${game}/view2d.ts`),
  imports('boatGame', `${game}/index.ts`),
  `const folder = ${JSON.stringify(folder)};`,
  `const studio = (${studio.toString()});`,
  `await (${capture.toString()})(${JSON.stringify(looks)}, ${JSON.stringify(moments.map(moment => [moment, wakeTimes[moment]]))});`,
].join('\n');

async function capture(ids, moments) {
  const shots = [];
  for (const look of [PLAISANCE, PETIT_PORT].filter(style => ids.includes(style.id))) {
    studio(look);
    for (const n of REFERENCE_LEVELS) for (const size of [[360,740], [1280,800]]) {
      for (const vue of ['2d', '3d']) for (const dark of [false, true]) for (const [moment, seconds] of moments) {
        const level = String(n).padStart(2, '0');
        const suffix = moment === 'still' ? '' : '-wake-' + moment;
        shots.push({
          name: `${look.id}-level-${level}-${size.join('x')}-${dark ? 'night' : 'day'}-${vue}${suffix}`,
          size, dark, options: { vue, decor: look.id }, prepared: LEVELS[n-1],
          play: seconds === null ? undefined : `press("primary", 2); wait(1.2); press("primary"); wait(${seconds});`,
        });
      }
    }
  }
  await drawAll(async () => boatGame, shots, folder, 1);
}

function studio(look) {
  const cellWidth = 286, cellHeight = 144, heading = 44;
  const width = cellWidth * 4, height = heading + cellHeight * VESSELS.length;
  const names = [
    'Gaff catboat', 'Rowing skiff', 'Sailing dinghy', 'Harbour punt', 'Motor launch',
    'Double-ended canoe', 'Rigid inflatable', 'Freight barge', 'Fishing boat', 'Sailing cruiser', 'River cruiser',
  ];
  const pixels = new Float32Array(width * height * 3);
  const label = createPainter(pixels, width, height, { left: 0, top: 0, unit: 1, theme, view: { width, height } });
  const camera = solidEye(upright, 7, 7, { rim, high: 0.45, pitch: 55*Math.PI/180 }).camera;
  const centre = [0, 0, 0];
  project(camera, 0, 0, 0, centre);
  label.clear(hex(look.sea[1]));
  const columns = ['3D from the game eye', '3D close-up', '2D from the game eye', '2D close-up'];
  columns.forEach((title, col) => label.text(title, (col + 0.5)*cellWidth, heading/2, 16, C.sail));

  for (const [row, kind] of VESSELS.entries()) for (let col = 0; col < columns.length; col++) {
    const panel = new Float32Array(cellWidth * cellHeight * 3);
    const model = vesselModel(kind, look);
    const enlarged = col % 2 === 1;
    if (col < 2) {
      const scene = new Plain({ view: upright, theme, reducedMotion: true });
      scene.begin(camera, {
        whole: true, stage: { min: [-5,-1,-5], max: [5,2,5] }, background: hex(look.basin[0]),
        mood: lightOf(false, [1.85,1.68,1.46]),
      });
      scene.material('water');
      scene.box(0,-0.05,0,12,0.1,12,hex(look.basin[0]),0);
      scene.shadow(0,0.012,0,model.stations.at(-1)[0]*2,0.86);
      model.draw3d(scene);
      const unit = enlarged ? 1.85 : 1;
      paintScene(scene, panel, cellWidth, cellHeight,
        { left: cellWidth/2-centre[0]*unit, top: cellHeight*0.54-centre[1]*unit, unit });
    } else {
      const flat = createPainter(panel, cellWidth, cellHeight,
        { left: 0, top: 0, unit: 1, theme, view: { width: cellWidth, height: cellHeight } });
      flat.clear(hex(look.basin[0]));
      model.draw2d(flat, cellWidth/2, cellHeight*0.54, enlarged ? 86 : 43, false);
    }
    const left = col*cellWidth, top = heading+row*cellHeight;
    for (let y = 0; y < cellHeight-1; y++) {
      pixels.set(panel.subarray(y*cellWidth*3,(y*cellWidth+cellWidth-1)*3), ((top+y)*width+left)*3);
    }
    if (col === 0) label.text(names[row], left+12, top+14, 13, C.ink, { align: 'left' });
  }
  writeFileSync(`${folder}/${look.id}-studio.png`, png(pixels, width, height));
  console.log(`${look.name}: ${VESSELS.length} boats in four views`);
}

mkdirSync(folder, { recursive: true });
try {
  const bundle = await rolldown({
    input: 'boats', platform: 'node', logLevel: 'silent',
    plugins: [{
      name: 'boats',
      resolveId: name => name === 'boats' ? '\0boats' : null,
      load: name => name === '\0boats' ? code : null,
    }],
    resolve: { modules: [join(root, 'node_modules')] },
  });
  await bundle.write({ dir: bundleDir, format: 'esm', entryFileNames: 'boats.js' });
  await import(pathToFileURL(join(bundleDir, 'boats.js')).href);
} finally {
  rmSync(bundleDir, { recursive: true, force: true });
}
