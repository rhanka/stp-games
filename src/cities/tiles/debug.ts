/** Entry point for the standalone Vite debug page. */
import { testTheme } from '../../core/testing';
import { orbit, perspective } from '../../gl3d/matrix';
import { QUALITIES, pixelRatioFor, type Meter } from '../../gl3d/quality';
import { Scene } from '../../gl3d/scene';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { drawMachine, drawWheel, WHEELS } from '../../games/degringolade/karts3d';
import { hex, Mason } from '../mason';
import rawAudit from '../../../debug/city-data/route-audit.json?raw';
import rawGrandLoop from '../../../debug/city-data/paris-grand-loop.json?raw';
import { loopPosition, type Alignment } from './grandLoop';
import { geographic, mercator, PILOT, PILOT_ORIGIN, worldPoint, type Point } from './grid';
import { kartLine, kartModel, type RouteAudit } from './kart';
import { LOOKS, type Look } from './look';
import { offset } from './plan';
import { TileRenderer } from './renderer';
import { PlainTileSource, TileStream, VIEWS, type Quality } from './stream';
import { ASPHALT, at, PAVEMENT } from './streets';

const canvas = document.querySelector('canvas')!;
const status = document.querySelector<HTMLOutputElement>('#status')!;
const mode = document.querySelector<HTMLSelectElement>('#mode')!;
const qualitySelect = document.querySelector<HTMLSelectElement>('#quality')!;
const themeSelect = document.querySelector<HTMLSelectElement>('#theme')!;
const kart = document.querySelector<HTMLInputElement>('#kart')!;
const grand = document.querySelector<HTMLInputElement>('#grand-loop')!;
const gl = canvas.getContext('webgl2', { depth: true, antialias: true, alpha: false });
const radians = Math.PI / 180;
const initial = [2.33316, 48.86865, 343, -1] as const;
const query = new URLSearchParams(location.search);
const CHASE_BACK = 6.8;
const CHASE_UP = 2.5;

function drawChaseKart(scene: Renderer3D) {
  drawMachine(scene, 'lame', 'nox');
  for (const { x, z, r, wide } of WHEELS) {
    scene.push();
    scene.translate(x, r, z);
    scene.scale(wide, r, r);
    drawWheel(scene);
    scene.pop();
  }
}

interface GrandRoute extends Alignment {
  readonly misses: { readonly pavement: readonly { readonly from: number; readonly to: number }[] };
  readonly sourceRoads: readonly { readonly street: string }[];
}

function grandModel(route: GrandRoute) {
  const m = new Mason();
  const { length, misses } = route;
  const outside = (s: number) => misses.pavement.some(({ from, to }) =>
    (s >= from && s < to) || (s + length >= from && s + length < to));
  const stations = [...new Set([0, length, ...Array.from({ length: Math.ceil(length) - 1 }, (_, i) => i + 1),
    ...misses.pavement.flatMap(({ from, to }) => [from % length, to % length])])].sort((a, b) => a - b);
  m.use('enamel', 0.85);
  for (let i = 1; i < stations.length; i++) {
    const a = loopPosition(route, stations[i - 1]), b = loopPosition(route, stations[i]);
    const cut = outside((stations[i - 1] + stations[i]) / 2);
    const y = (cut ? PAVEMENT : ASPHALT) + 0.025;
    const edge = (pose: typeof a, side: number) => at(offset(pose.point, [pose.way[1], -pose.way[0]], side * 0.15), y);
    m.face(hex(cut ? 0xe46a4f : 0x2bd3bd), [0, 1, 0], edge(a, 1), edge(b, 1), edge(b, -1), edge(a, -1));
  }
  return { model: m.model(), outside };
}

const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const [west, north] = worldPoint([PILOT[0], PILOT[1]]);
const [east, south] = worldPoint([PILOT[2], PILOT[3]]);
const groundMap = ([x, z]: Point): Point => {
  const [mx, mz] = worldPoint([PILOT_ORIGIN[0] + 1, PILOT_ORIGIN[1] + 1]);
  return geographic([PILOT_ORIGIN[0] + x / mx, PILOT_ORIGIN[1] + z / mz]);
};

function start(gl: WebGL2RenderingContext) {
  const keys = new Set<string>();
  const camera = {
    x: 0, z: 0, yaw: 0, pitch: 0, speed: 0,
    jump(lon: number, lat: number, bearing: number, pitch: number) {
      const [x, z] = worldPoint(mercator(lon, lat));
      this.x = limit(x, west + 3, east - 3);
      this.z = limit(z, north + 3, south - 3);
      this.yaw = -bearing * radians;
      this.pitch = limit(pitch * radians, -0.9, 0.9);
      this.speed = 0;
    },
  };
  const param = (name: string, value: number) => {
    const input = query.get(name);
    return input && Number.isFinite(Number(input)) ? Number(input) : value;
  };
  camera.jump(param('lon', initial[0]), param('lat', initial[1]), param('bearing', initial[2]), param('pitch', initial[3]));
  const eye = { projection: new Float32Array(16), view: new Float32Array(16), area: { x: 0, y: 0, width: 0, height: 0 } };
  const views = { views: [eye] };
  const quality = () => qualitySelect.value as Quality;
  const preset = query.get('quality');
  if (preset === 'medium' || preset === 'low') qualitySelect.value = preset;
  const lookPreset = query.get('look');
  if (lookPreset === 'cyberpunk' || lookPreset === '1900') themeSelect.value = lookPreset;
  const fog = (level: Quality): NonNullable<SceneLook['fog']> => ({
    near: VIEWS[level].fog, far: VIEWS[level].reach,
  });
  const looks = Object.fromEntries(Object.entries(LOOKS).map(([name, theme]) => [
    name, { mood: theme.mood, whole: true, fog: fog(quality()) } satisfies SceneLook,
  ]));
  const init = { view: eye.area, theme: testTheme, reducedMotion: true };
  const meter: Meter = { get level() { return quality(); }, begin: () => false, add: () => false, end: () => {} };
  const scene = new Scene(init);
  const renderer = new TileRenderer(gl, init, scene, meter);
  qualitySelect.addEventListener('change', () => renderer.refreshQuality());
  const place = { left: 0, top: 0, scale: 1 };
  const slots = new Map<string, number>();
  const audit = JSON.parse(rawAudit) as RouteAudit;
  const overlay = kartModel(audit.flags);
  const grandAudit = JSON.parse(rawGrandLoop) as { recommended: string; routes: GrandRoute[] };
  const grandRoute = grandAudit.routes.find(({ id }) => id === grandAudit.recommended)!;
  const lapStreets = new Set(grandRoute.sourceRoads.map(({ street }) => street));
  const stream = new TileStream(new PlainTileSource(new URL('./city-data/', location.href)), undefined, lapStreets);
  const grandLine = grandModel(grandRoute);
  const preview = new Scene(init);
  preview.begin(views, looks.day);
  drawChaseKart(preview);
  const kartCost = preview.stats();
  let chase: { point: Point; yaw: number; ground: number; fov: number } | undefined;
  grand.checked = query.get('grand') === '1';
  grand.addEventListener('change', () => { if (!grand.checked) chase = undefined; });
  const showGrandLoopAt = (metres: number, pan = 0, pitch = 6, fov = 62) => {
    const { point, way } = loopPosition(grandRoute, metres);
    const yaw = Math.atan2(-way[0], -way[1]);
    const ground = grandLine.outside((metres % grandRoute.length + grandRoute.length) % grandRoute.length) ? PAVEMENT : ASPHALT;
    chase = { point, yaw, ground, fov };
    grand.checked = true;
    [camera.x, camera.z] = offset(point, way, -CHASE_BACK);
    camera.yaw = yaw + pan * radians;
    camera.pitch = pitch * radians;
    camera.speed = 0;
    ready = false;
    return { point, camera: [camera.x, ground + CHASE_UP, camera.z], yaw: camera.yaw, pitch: camera.pitch };
  };
  const auditPanel = document.querySelector<HTMLElement>('#audit')!;
  const updateAudit = () => { auditPanel.hidden = !kart.checked; };
  kart.checked = query.get('kart') === '1';
  updateAudit();
  kart.addEventListener('change', updateAudit);
  document.querySelector('#audit-total')!.textContent =
    `${Math.round(audit.outside)} m across ${audit.deviations.length} stretches, more than 1 m from an IGN carriageway. Coral marks the excursions.`;
  const deviations = document.querySelector('#deviations')!;
  for (const run of audit.deviations) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.textContent = `${run.from}–${run.to} m · ${run.nearest} · +${run.max.toFixed(1)} m`;
    button.addEventListener('click', () => {
      chase = undefined;
      const i = (run.from + kartLine.length - 12) % kartLine.length;
      const [x, z] = kartLine[i], [tx, tz] = kartLine[run.at];
      const [lon, lat] = groundMap([x, z]);
      camera.jump(lon, lat, Math.atan2(tx - x, z - tz) / radians, 3);
    });
    item.append(button);
    deviations.append(item);
  }

  addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key)) return;
    chase = undefined;
    keys.add(key);
    event.preventDefault();
  });
  addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  let pointer: number | null = null;
  canvas.addEventListener('pointerdown', (event) => {
    chase = undefined;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    camera.yaw += event.movementX * 0.003;
    camera.pitch = limit(camera.pitch - event.movementY * 0.003, -0.9, 0.9);
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; });

  let last = 0, lastHud = -Infinity;
  let ready = false;
  let coverage = { visible: 0, missing: 0 };
  const stats = () => {
    const counts = scene.stats();
    return { ...counts, drawCalls: counts.drawCalls + 1, triangles: counts.triangles + 1 }; // Fullscreen backdrop
  };
  const frameTimes: number[] = [], submitTimes: number[] = [], gpuTimes: number[] = [];
  const queries: WebGLQuery[] = [];
  const measuring = query.get('measure') === '1';
  const timer = measuring ? gl.getExtension('EXT_disjoint_timer_query_webgl2') as {
    GPU_DISJOINT_EXT: number; TIME_ELAPSED_EXT: number;
  } | null : null;
  const sample = (values: number[], value: number) => {
    values.push(value);
    if (values.length > 240) values.shift();
  };
  const beginGpuSample = () => {
    if (!timer) return null;
    if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      for (const pending of queries.splice(0)) gl.deleteQuery(pending);
      gpuTimes.length = 0;
      return null;
    }
    while (queries[0] && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
      const finished = queries.shift()!;
      sample(gpuTimes, gl.getQueryParameter(finished, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(finished);
    }
    if (queries.length >= 6) return null;
    const token = gl.createQuery();
    if (token) gl.beginQuery(timer.TIME_ELAPSED_EXT, token);
    return token;
  };
  const move = (dt: number) => {
    const driving = mode.value === 'Drive' || chase !== undefined;
    const forward = Number(keys.has('w') || keys.has('arrowup')) - Number(keys.has('s') || keys.has('arrowdown'));
    const side = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
    if (driving) {
      const target = forward * (keys.has('shift') ? 28 : 60 / 3.6);
      camera.speed += limit(target - camera.speed, -22 * dt, 12 * dt);
      camera.yaw -= side * dt * Math.min(1.7, Math.abs(camera.speed) * 0.14) * Math.sign(camera.speed);
    } else camera.speed = forward * (keys.has('shift') ? 6 : 2.1);
    const angle = camera.yaw, strafe = driving ? 0 : side * 2.1;
    camera.x = limit(camera.x + (-Math.sin(angle) * camera.speed + Math.cos(angle) * strafe) * dt, west + 3, east - 3);
    camera.z = limit(camera.z + (-Math.cos(angle) * camera.speed - Math.sin(angle) * strafe) * dt, north + 3, south - 3);
  };
  function frame(now: number) {
    const start = measuring ? performance.now() : 0;
    const elapsed = now - last;
    move(Math.min(0.05, elapsed / 1000));
    last = now;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const ratio = pixelRatioFor(QUALITIES[meter.level], width, height, devicePixelRatio) * (quality() === 'low' ? 0.75 : 1);
    const pixelWidth = Math.round(width * ratio), pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    Object.assign(eye.area, { width, height });
    scene.width = width;
    scene.height = height;
    place.scale = ratio;
    const driving = mode.value === 'Drive' || chase !== undefined;
    const name = themeSelect.value as Look;
    const theme = LOOKS[name], look = looks[name];
    const fov = chase?.fov ?? (driving ? 62 : 54);
    perspective(eye.projection, fov * radians, width / height, 0.14, 560);
    orbit(eye.view, camera.x, chase ? chase.ground + CHASE_UP : driving ? 1.18 : 1.7, camera.z, camera.yaw, camera.pitch, 0);
    const overlays = [kart.checked && overlay, grand.checked && grandLine.model];
    const view = stream.update({ x: camera.x, z: camera.z, lookX: -Math.sin(camera.yaw), lookZ: -Math.cos(camera.yaw),
      wide: Math.tan(fov * radians / 2) * width / height }, quality(), theme, {
      triangles: overlays.reduce((sum, model) => sum + (model ? model.indices.length / 3 : 0), chase ? kartCost.triangles : 0),
      drawCalls: overlays.filter(Boolean).length + (chase ? kartCost.drawCalls : 0),
    });
    const activeKeys = new Set(view.models.map(({ key }) => key));
    for (const key of slots.keys()) if (!activeKeys.has(key)) slots.delete(key);
    const taken = new Set(slots.values());
    for (const { key } of view.models) if (!slots.has(key)) {
      let slot = 0;
      while (taken.has(slot)) slot++;
      slots.set(key, slot);
      taken.add(slot);
    }
    look.fog = fog(quality());
    const painted = renderer.record((s) => {
      scene.begin(views, look);
      s.box((west + east) / 2, -0.12, (north + south) / 2, east - west + 160, 0.14, south - north + 160, [...theme.road.pavement[0], 1], 0);
      for (const { key, model } of view.models) s.still('tile-' + slots.get(key), () => model, () => {}, model);
      if (kart.checked) s.still('published-kart', () => overlay, () => {}, overlay);
      if (grand.checked) s.still(grandRoute.id, () => grandLine.model, () => {}, grandLine.model);
      if (chase) {
        s.push();
        s.translate(chase.point[0], chase.ground, chase.point[1]);
        s.rotateY(chase.yaw);
        drawChaseKart(s);
        s.pop();
      }
    }, testTheme, true);
    if (painted) {
      const token = ready ? beginGpuSample() : null;
      renderer.draw(canvas.width, canvas.height, now, place);
      if (token && timer) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        queries.push(token);
      }
      if (ready && elapsed > 0) {
        sample(frameTimes, elapsed);
        if (measuring) sample(submitTimes, performance.now() - start);
      }
    }
    ready = view.ready;
    coverage = { visible: view.visible, missing: view.missing };
    if (now - lastHud > 230) {
      const { triangles, drawCalls } = stats();
      const [lon, lat] = groundMap([camera.x, camera.z]);
      status.value = ready ? `${triangles.toLocaleString()} triangles · ${drawCalls} calls · ${lat.toFixed(5)}, ${lon.toFixed(5)}` :
        view.failures ? `Retrying ${view.failures} tiles · ${view.lastFailure}` : `Street tiles ${view.models.length} / ${view.visible}…`;
      lastHud = now;
    }
    requestAnimationFrame(frame);
  }
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const jump = (lon: number, lat: number, bearing: number, pitch: number) => {
    chase = undefined;
    camera.jump(lon, lat, bearing, pitch);
  };
  const grandMetres = query.get('grandAt');
  if (grandMetres && Number.isFinite(Number(grandMetres))) showGrandLoopAt(Number(grandMetres));
  Object.assign(window, { cityTiles: { jump, showGrandLoopAt, stats, ready: () => ready, coverage: () => coverage, get error() { return renderer.failure; },
    timings: () => ({ frames: [...frameTimes], submit: [...submitTimes], gpu: [...gpuTimes],
      fetch: [...stream.loads], mesh: [...stream.bakes], ...stream.memory() }),
    resetTimings: () => {
      for (const values of [frameTimes, submitTimes, gpuTimes]) values.length = 0;
      for (const pending of queries.splice(0)) gl.deleteQuery(pending);
    },
    renderer: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) } });
  requestAnimationFrame(frame);
}

try {
  if (gl) start(gl);
  else status.value = 'WebGL 2 is required for this pilot.';
} catch (error) {
  status.value = String(error);
  console.error(error);
}
