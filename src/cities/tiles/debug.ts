/** Entry point for the standalone Vite debug page. */
import { testTheme } from '../../core/testing';
import { orbit, perspective } from '../../gl3d/matrix';
import { QUALITIES, pixelRatioFor, type Meter } from '../../gl3d/quality';
import { SceneRenderer } from '../../gl3d/renderer';
import { Scene, type Model } from '../../gl3d/scene';
import type { SceneLook } from '../../gl3d/types';
import { TODAY } from '../themes/today';
import { geographic, mercator, PILOT, PILOT_BOX, PILOT_ORIGIN, PILOT_ZOOM, worldPoint, type Address, type Point } from './grid';
import { tileModel } from './model';
import { readTile, tileKey, worldBounds } from './tile';

const canvas = document.querySelector('canvas')!;
const status = document.querySelector<HTMLOutputElement>('#status')!;
const mode = document.querySelector<HTMLSelectElement>('#mode')!;
const gl = canvas.getContext('webgl2', { depth: true, antialias: true, alpha: false });
const radians = Math.PI / 180;
const initial = [2.33316, 48.86865, 343, -1] as const;
const query = new URLSearchParams(location.search);


const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const [west, north] = worldPoint([PILOT[0], PILOT[1]]);
const [east, south] = worldPoint([PILOT[2], PILOT[3]]);
const groundMap = ([x, z]: Point): Point => {
  const [mx, mz] = worldPoint([PILOT_ORIGIN[0] + 1, PILOT_ORIGIN[1] + 1]);
  return geographic([PILOT_ORIGIN[0] + x / mx, PILOT_ORIGIN[1] + z / mz]);
};

async function start(gl: WebGL2RenderingContext) {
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
  const look: SceneLook = { mood: TODAY.mood, whole: true, fog: { near: 170, far: 530, color: [0.64, 0.73, 0.81, 1] } };
  const init = { view: eye.area, theme: testTheme, reducedMotion: true };
  const meter: Meter = { level: 'high', begin: () => false, add: () => false, end: () => {} };
  const scene = new Scene(init);
  const renderer = new SceneRenderer(gl, init, scene, meter);
  const place = { left: 0, top: 0, scale: 1 };
  const tiles: { address: Address; model: Model; bounds: ReturnType<typeof worldBounds> }[] = [];
  const addresses: Address[] = [];
  for (let x = PILOT_BOX[0]; x < PILOT_BOX[2]; x++) for (let z = PILOT_BOX[1]; z < PILOT_BOX[3]; z++) addresses.push([PILOT_ZOOM, x, z]);
  let next = 0;
  async function load() {
    while (next < addresses.length) {
      const address = addresses[next++];
      const url = './city-data/' + tileKey(address) + '.json';
      const response = await fetch(url);
      if (!response.ok) throw new Error('Cannot load ' + url);
      const tile = readTile(await response.json(), address);
      tiles.push({ address, model: tileModel(tile, TODAY, 1), bounds: worldBounds(address) });
    }
  }
  await Promise.all([load(), load()]);

  addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLSelectElement || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key)) return;
    keys.add(key);
    event.preventDefault();
  });
  addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  let pointer: number | null = null;
  canvas.addEventListener('pointerdown', (event) => {
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    camera.yaw += event.movementX * 0.003;
    camera.pitch = limit(camera.pitch - event.movementY * 0.003, -0.9, 0.9);
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; });

  let last = 0;
  const move = (dt: number) => {
    const driving = mode.value === 'Drive';
    const forward = Number(keys.has('w') || keys.has('arrowup')) - Number(keys.has('s') || keys.has('arrowdown'));
    const side = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
    if (driving) {
      const target = forward * (keys.has('shift') ? 28 : 15);
      camera.speed += limit(target - camera.speed, -22 * dt, 12 * dt);
      camera.yaw -= side * dt * Math.min(1.7, Math.abs(camera.speed) * 0.14) * Math.sign(camera.speed);
    } else camera.speed = forward * (keys.has('shift') ? 6 : 2.1);
    const angle = camera.yaw, strafe = driving ? 0 : side * 2.1;
    camera.x = limit(camera.x + (-Math.sin(angle) * camera.speed + Math.cos(angle) * strafe) * dt, west + 3, east - 3);
    camera.z = limit(camera.z + (-Math.cos(angle) * camera.speed - Math.sin(angle) * strafe) * dt, north + 3, south - 3);
  };
  function frame(now: number) {
    move(Math.min(0.05, (now - last) / 1000));
    last = now;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const ratio = pixelRatioFor(QUALITIES[meter.level], width, height, devicePixelRatio);
    const pixelWidth = Math.round(width * ratio), pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    Object.assign(eye.area, { width, height });
    scene.width = width;
    scene.height = height;
    place.scale = ratio;
    const driving = mode.value === 'Drive';
    perspective(eye.projection, (driving ? 62 : 54) * radians, width / height, 0.14, 560);
    orbit(eye.view, camera.x, driving ? 1.18 : 1.7, camera.z, camera.yaw, camera.pitch, 0);
    if (renderer.record((s) => {
      scene.begin(views, look);
      for (const { address, model, bounds: [w, n, e, s_] } of tiles) {
        const dx = Math.max(w - camera.x, camera.x - e, 0), dz = Math.max(n - camera.z, camera.z - s_, 0);
        if (Math.hypot(dx, dz) > 195) continue;
        s.still(tileKey(address), () => model, () => {}, model);
      }
    }, testTheme, true)) renderer.draw(canvas.width, canvas.height, now, place);
    const stats = scene.stats();
    const [lon, lat] = groundMap([camera.x, camera.z]);
    status.value = `${stats.triangles.toLocaleString()} triangles · ${stats.drawCalls} calls · ${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    requestAnimationFrame(frame);
  }
  Object.assign(window, { cityTiles: { jump: camera.jump.bind(camera), stats: () => scene.stats(), renderer: gl.getExtension('WEBGL_debug_renderer_info') ?
    gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) } });
  requestAnimationFrame(frame);
}

if (gl) void start(gl).catch((error: unknown) => { status.value = String(error); console.error(error); });
else status.value = 'WebGL 2 is required for this pilot.';
