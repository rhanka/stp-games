/** Render the two plans and five chase views per look from the existing IGN pilot. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { runnerImport } from 'vite';
import { withPilot, work } from './city-tiles-browser.mjs';

const load = async (name) => (await runnerImport('src/cities/tiles/' + name + '.ts', { configFile: false })).module;
const { worldPoint } = await load('grid');
const { loopPosition } = await load('grandLoop');
const { boundsOf } = await load('plan');
const { MAX_CALLS, VIEWS } = await load('stream');

const output = work + '/grand-loop';
const viewport = { width: 1280, height: 720 };
const audit = JSON.parse(await readFile('debug/city-data/paris-grand-loop.json', 'utf8'));
const route = audit.routes.find(({ id }) => id === audit.recommended);
const snapshot = JSON.parse(await readFile(work + '/working.json', 'utf8'));
const viewSpecs = [
  { slug: 'boulevard-des-italiens', name: 'Boulevard des Italiens start straight', near: [350, -380] },
  { slug: 'place-de-l-opera', name: 'Place de l’Opéra', near: [57, -308] },
  { slug: 'palais-garnier', name: 'Palais Garnier across the square', near: [39, -301], pan: -42, pitch: 4, fov: 78 },
  { slug: 'boulevard-haussmann', name: 'Boulevard Haussmann', near: [160, -538] },
  { slug: 'richelieu-drouot', name: 'Richelieu–Drouot', near: [565, -445], pan: -23 },
];
const inRun = (at, runs) => runs.some(({ from, to }) => (at >= from && at < to) ||
  (at + route.length >= from && at + route.length < to));
const line = Array.from({ length: Math.ceil(route.length) + 1 }, (_, i) => {
  const at = Math.min(i, route.length);
  const middle = Math.min(at + 0.5, route.length);
  return {
    at, ...loopPosition(route, at),
    class: inRun(middle, route.misses.pavement) ? 'pavement' :
      inRun(middle, route.symmetricCorridorWidth.below8_55m) ? 'pinch' :
      inRun(middle, route.symmetricCorridorWidth.below12m) ? 'narrow' : 'wide',
  };
});
const views = viewSpecs.map(({ near, ...spot }, i) => {
  const d2 = ({ point: [x, z] }) => (near[0] - x) ** 2 + (near[1] - z) ** 2;
  const { point, at } = line.reduce((a, b) => d2(a) <= d2(b) ? a : b);
  return { ...spot, point, at, index: i + 1 };
});
const cuts = route.misses.pavement.map(({ peakAt, maxPavementDepth }) =>
  ({ point: loopPosition(route, peakAt).point, metres: maxPavementDepth }));
const tightTurns = route.misses.radius22.map(({ from, to, minRadius }) =>
  ({ point: loopPosition(route, (from + to) / 2).point, minRadius }));
const geometry = {
  buildings: snapshot.buildings.map(({ rings }) => rings.map((ring) => ring.map(worldPoint))),
  cover: snapshot.cover.map(({ kind, rings }) => ({ kind, rings: rings.map((ring) => ring.map(worldPoint)) })),
  roads: snapshot.roads.filter((r) => !r.fictitious && r.kind === 0 && r.level === 0).map(({ width, points }) =>
    ({ width: width ?? 5, points: points.map(worldPoint) })),
};
const bounds = boundsOf(line.map(({ point }) => point));

function paintPlan({ geometry, bounds, line, views, cuts, tightTurns, grid, length, fullWidthShare, corridorShare, minRadius, look }) {
  const canvas = document.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const night = look === 'night';
  const theme = night ? {
    ground: '#161f2b', blocks: '#283646', verge: '#3b4655', road: '#1c2a38', water: '#213e59', green: '#233e3e',
    panel: '#101923', text: '#f4f2e9', muted: '#b0c3d6', faint: '#3a4d63', halo: '#14212d',
    wide: '#52e1bd', narrow: '#f4ce72', pinch: '#ffa168', pavement: '#ff6b70',
  } : {
    ground: '#eee6d6', blocks: '#d0c2ab', verge: '#e5dcc9', road: '#f7f2e7', water: '#a1c6d0', green: '#c0cdae',
    panel: '#f9f5eb', text: '#202e32', muted: '#455553', faint: '#d3c9b8', halo: '#f4efe4',
    wide: '#06796c', narrow: '#b68116', pinch: '#b74e15', pavement: '#a82049',
  };
  const split = 941;
  const [west, north, east, south] = bounds;
  const scale = Math.min((split - 130) / (east - west), (height - 150) / (south - north));
  const x0 = (split - (east - west) * scale) / 2, y0 = (height - (south - north) * scale) / 2;
  const px = (x) => x0 + (x - west) * scale;
  const py = (z) => y0 + (z - north) * scale;
  const move = ([x, z]) => ctx.moveTo(px(x), py(z));
  const to = ([x, z]) => ctx.lineTo(px(x), py(z));
  const path = (points) => { move(points[0]); points.slice(1).forEach(to); };
  const polygon = (rings, fill) => {
    ctx.beginPath();
    for (const ring of rings) { path(ring); ctx.closePath(); }
    ctx.fillStyle = fill;
    ctx.fill('evenodd');
  };
  const text = (value, x, y, size = 14, weight = 500, color = theme.text) => {
    ctx.font = weight + ' ' + size + 'px system-ui';
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };

  ctx.fillStyle = theme.ground;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, split, height);
  ctx.clip();
  for (const { kind, rings } of geometry.cover) polygon(rings, theme[kind]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [colour, collar] of [[theme.verge, 4], [theme.road, 0]]) {
    ctx.strokeStyle = colour;
    for (const { points, width } of geometry.roads) {
      ctx.lineWidth = (width + collar) * scale;
      ctx.beginPath();
      path(points);
      ctx.stroke();
    }
  }
  for (const rings of geometry.buildings) polygon(rings, theme.blocks);

  const mapLabel = (label, x, z, angle = 0) => {
    ctx.save();
    ctx.translate(px(x), py(z));
    ctx.rotate(angle * Math.PI / 180);
    ctx.font = '650 12px system-ui';
    ctx.lineWidth = 4;
    ctx.strokeStyle = theme.halo;
    ctx.strokeText(label, 0, 0);
    text(label, 0, 0, 12, 650);
    ctx.restore();
  };
  mapLabel('GALERIES LAFAYETTE', -40, -612, 11);
  mapLabel('PALAIS GARNIER', -78, -443);
  mapLabel('OPÉRA-COMIQUE', 392, -293);
  mapLabel('RICHELIEU–DROUOT', 471, -490);
  mapLabel('BOULEVARD HAUSSMANN', 182, -563, 11);
  mapLabel('BOULEVARD DES ITALIENS', 216, -327, -15);
  mapLabel('PLACE DE L’OPÉRA', 17, -268, -14);

  ctx.strokeStyle = theme.halo;
  ctx.lineWidth = 12;
  ctx.beginPath();
  path(line.map(({ point }) => point));
  ctx.stroke();
  ctx.lineWidth = 6;
  for (let i = 1; i < line.length; i++) {
    ctx.strokeStyle = theme[line[i - 1].class];
    ctx.beginPath();
    move(line[i - 1].point);
    to(line[i].point);
    ctx.stroke();
  }
  for (const { at, point, way, class: kind } of line) {
    if (at % 160 !== 70 || kind === 'pavement') continue;
    const [x, z] = point, [dx, dz] = way, normal = [-dz, dx];
    ctx.beginPath();
    move([x + dx * 6, z + dz * 6]);
    to([x - dx * 5 + normal[0] * 4, z - dz * 5 + normal[1] * 4]);
    to([x - dx * 5 - normal[0] * 4, z - dz * 5 - normal[1] * 4]);
    ctx.closePath();
    ctx.fillStyle = theme[kind];
    ctx.strokeStyle = theme.halo;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fill();
  }
  for (const { point: [x, z], metres } of cuts) {
    const x1 = px(x), y1 = py(z);
    const leftSide = x1 > split - 126;
    const labelX = leftSide ? x1 - 92 : x1 + 22;
    const labelY = leftSide ? y1 - 45 : y1 + 16;
    ctx.strokeStyle = theme.pavement;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(labelX + (leftSide ? 68 : 0), labelY + 10);
    ctx.stroke();
    ctx.fillStyle = theme.panel;
    ctx.fillRect(labelX, labelY, 68, 23);
    ctx.strokeRect(labelX, labelY, 68, 23);
    text(metres.toFixed(2) + ' m', labelX + 12, labelY + 16, 12, 750, theme.pavement);
    ctx.beginPath();
    ctx.moveTo(x1, y1 - 5); ctx.lineTo(x1 + 5, y1); ctx.lineTo(x1, y1 + 5); ctx.lineTo(x1 - 5, y1);
    ctx.closePath();
    ctx.fillStyle = theme.pavement;
    ctx.fill();
  }
  for (const { point: [x, z], index } of views) {
    const x1 = px(x), y1 = py(z);
    ctx.beginPath();
    ctx.arc(x1, y1, 10, 0, 2 * Math.PI);
    ctx.fillStyle = theme.panel;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = theme.text;
    ctx.stroke();
    ctx.textAlign = 'center';
    text(String(index), x1, y1 + 4, 11, 750);
    ctx.textAlign = 'left';
  }
  for (const { point: [x, z], minRadius } of tightTurns) {
    const x1 = px(x), y1 = py(z);
    const labelX = x1 < 90 ? x1 + 20 : x1 - 87;
    ctx.fillStyle = theme.panel;
    ctx.fillRect(labelX, y1 + 24, 69, 22);
    ctx.strokeStyle = theme.muted;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1 < 90 ? labelX : labelX + 69, y1 + 30);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    text('R ' + minRadius.toFixed(1) + ' m', labelX + 5, y1 + 39, 12, 680, theme.text);
  }

  const { point: [sx, sz], way: [dx, dz] } = line[0];
  ctx.save();
  ctx.translate(px(sx), py(sz));
  ctx.rotate(Math.atan2(dz, dx));
  for (let row = 0; row < 4; row++) for (let col = 0; col < 2; col++) {
    ctx.fillStyle = (row + col) % 2 ? theme.text : theme.panel;
    ctx.fillRect(col * 4 - 4, row * 4 - 8, 4, 4);
  }
  ctx.restore();

  // Orientation and scale are in the same local metric frame as the route.
  ctx.fillStyle = theme.panel;
  ctx.fillRect(26, 27, 44, 59);
  ctx.beginPath();
  ctx.moveTo(48, 40); ctx.lineTo(40, 59); ctx.lineTo(48, 55); ctx.lineTo(56, 59); ctx.closePath();
  ctx.fillStyle = theme.text;
  ctx.fill();
  text('N', 43, 75, 12, 750);
  ctx.fillStyle = theme.panel;
  ctx.fillRect(23, 649, 30 + 100 * scale, 47);
  ctx.fillStyle = theme.text;
  ctx.fillRect(35, 679, 100 * scale, 3);
  for (const mark of [0, 50, 100]) ctx.fillRect(35 + mark * scale, 674, 1.5, 8);
  text('0', 35, 668, 11);
  text('100 m', 35 + 100 * scale - 32, 668, 11);
  ctx.restore();

  ctx.fillStyle = theme.panel;
  ctx.fillRect(split, 0, width - split, height);
  const left = split + 28;
  text('PARIS', left, 47, 13, 760, theme.muted);
  text('Grands Boulevards', left, 86, 26, 720);
  text(look === 'night' ? 'Night plan' : 'Day plan', left, 112, 14, 550, theme.muted);
  const rules = (y) => { ctx.fillStyle = theme.faint; ctx.fillRect(left, y, width - left - 28, 1); };
  rules(133);
  text((length / 1000).toFixed(2) + ' km', left, 169, 27, 700);
  text('Lap share at least 12 m wide', left, 196, 14, 720);
  text(fullWidthShare.toFixed(1) + '% full street width', left, 218, 14, 600, theme.muted);
  text(corridorShare.toFixed(1) + '% symmetric corridor width', left, 239, 14, 600, theme.muted);
  text(minRadius.toFixed(1) + ' m tightest radius', left, 263, 14, 600, theme.muted);
  rules(281);
  text('Symmetric corridor width', left, 307, 14, 720);
  const legend = [['wide', '12 m or more'], ['narrow', '8.55 m to under 12 m'], ['pinch', 'Below 8.55 m'], ['pavement', 'Pavement cut']];
  for (const [i, [kind, label]] of legend.entries()) {
    const y = 333 + 24 * i;
    ctx.strokeStyle = theme[kind];
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(left + 2, y - 5); ctx.lineTo(left + 25, y - 5); ctx.stroke();
    text(label, left + 39, y, 14, 560);
  }
  text('Start grid · ' + grid.street, left, 433, 13, 600, theme.muted);
  rules(451);
  text('Driver views', left, 475, 15, 730);
  for (const { index, name } of views) {
    const y = 482 + index * 24;
    text(String(index).padStart(2, '0'), left, y, 12, 720, theme.muted);
    text(name, left + 30, y, 14, 540);
  }
  rules(621);
  text('IGN BD TOPO® · Licence Ouverte 2.0', left, 645, 12, 560, theme.muted);
  text('27 December 2026 · Modified data', left, 665, 12, 490, theme.muted);
  text('Kerbs and obstructions await survey.', left, 691, 12, 540, theme.muted);
}

await mkdir(output, { recursive: true });
await withPilot(async ({ page, open, renderer, chromium }) => {
  const captures = [];
  const budgets = [];
  for (const [look, palette] of [['day', 'day'], ['night', 'cyberpunk']]) {
    await open('?look=' + palette);
    await page.addStyleTag({ content: 'header { display: none } footer { font-size: 10px; opacity: 0.75; }' });
    for (const { at, slug, name, index, pan = 0, pitch = 6, fov = 62 } of views) {
      const pose = await page.evaluate(([metres, pan, pitch, fov]) => window.cityTiles.showGrandLoopAt(metres, pan, pitch, fov), [at, pan, pitch, fov]);
      await page.waitForFunction(() => window.cityTiles.ready() && window.cityTiles.coverage().missing === 0);
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const stats = await page.evaluate(() => window.cityTiles.stats());
      const image = `${String(index).padStart(2, '0')}-${slug}-${look}.jpg`;
      await page.screenshot({ path: output + '/' + image, type: 'jpeg', quality: 94 });
      captures.push({ image, look, palette, at, place: name, pan, verticalFov: fov, ...pose, ...stats });
      const bothLines = await page.evaluate(async () => {
        const published = document.querySelector('#kart');
        published.checked = true;
        const frame = () => new Promise((done) => requestAnimationFrame(done));
        await frame();
        await frame();
        const stats = window.cityTiles.stats();
        published.checked = false;
        return stats;
      });
      for (const counts of [stats, bothLines]) {
        if (counts.triangles > VIEWS.high.budget || counts.drawCalls > MAX_CALLS) {
          throw new Error(image + ' exceeds the preview budget: ' + JSON.stringify(counts));
        }
      }
      budgets.push({ image, bothLines });
      console.log(image, stats.triangles, 'triangles');
    }
  }
  await page.goto('about:blank');
  await page.setContent('<body style="margin:0"><canvas width="1280" height="720"></canvas></body>');
  for (const look of ['day', 'night']) {
    await page.evaluate(paintPlan, { geometry, bounds, line, views, cuts, tightTurns, grid: route.grid,
      length: route.length, fullWidthShare: route.fullStreetWidth.shareAtLeast12m,
      corridorShare: route.symmetricCorridorWidth.shareAtLeast12m, minRadius: route.minRadius, look });
    const image = 'plan-' + look + '.png';
    await page.screenshot({ path: output + '/' + image });
    captures.push({ image, look });
    console.log(image);
  }
  await writeFile(output + '/manifest.json', JSON.stringify({
    road: route.id, length: route.length, chromium, renderer, viewport, kart: 'Lame / Nox',
    camera: { behind: 6.8, aboveGround: 2.5 }, captures, budgets,
  }, null, 2) + '\n');
}, viewport);
