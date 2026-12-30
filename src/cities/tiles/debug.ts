/** Entry point for the standalone Vite debug page. */
import { testTheme } from '../../core/testing';
import { orbit, perspective } from '../../gl3d/matrix';
import { QUALITIES, pixelRatioFor, type Meter } from '../../gl3d/quality';
import { Scene } from '../../gl3d/scene';
import type { SceneLook } from '../../gl3d/types';
import { createWheel } from '../../games/degringolade/controls';
import { DT } from '../../games/degringolade/maths';
import { isOver, lapOf, type Race } from '../../games/degringolade/rules';
import { placeAt, type Place } from '../../games/degringolade/track';
import { hex, Mason } from '../mason';
import rawAudit from '../../../debug/city-data/route-audit.json?raw';
import { barrierPanels } from './grandBarriers';
import { drawGrandSpectators, grandSpectators } from './grandSpectators';
import { CHASE_BACK, CHASE_UP, GrandChase, garnierView, raceVerticalFov } from './grandChase';
import { GrandContacts, contactSound } from './grandContacts';
import { assertAlignment, loopPosition, type Alignment } from './grandLoop';
import { drawGrid, drawPilotKart } from './grandKarts';
import { drawGrandPickups, grandRoadFeatures } from './grandPickups';
import { advanceGrandRace, assistGrand, grandDrivers, grandKart, grandLevel, GRAND_PLAYER, GRAND_START, installGrandRace, newGrandRace } from './grandRace';
import { assertClosures, type Closure, type RoadMetre } from './grandRoad';
import { DROUOT_NEIGHBOURS, geographic, mercator, PILOT, PILOT_ORIGIN, worldPoint, type Point } from './grid';
import { kartLine, kartModel, type RouteAudit } from './kart';
import { LOOKS, type Look } from './look';
import { offset } from './plan';
import { canvasAspect, PreviewSession } from './previewSession';
import { TileRenderer } from './renderer';
import { gridLoadingMessage, pilotAddresses, PlainTileSource, STREET_LOOKAHEAD, TileStream, VIEWS, type Quality } from './stream';
import { ASPHALT, at, PAVEMENT } from './streets';

const canvas = document.querySelector('canvas')!;
const status = document.querySelector<HTMLOutputElement>('#status')!;
const mode = document.querySelector<HTMLSelectElement>('#mode')!;
const qualitySelect = document.querySelector<HTMLSelectElement>('#quality')!;
const themeSelect = document.querySelector<HTMLSelectElement>('#theme')!;
const kart = document.querySelector<HTMLInputElement>('#kart')!;
const grand = document.querySelector<HTMLInputElement>('#grand-loop')!;
const raceButton = document.querySelector<HTMLButtonElement>('#race')!;
const raceLevel = document.querySelector<HTMLSelectElement>('#race-level')!;
const instructions = document.querySelector('#instructions')!;
const raceHud = document.querySelector<HTMLElement>('#race-hud')!;
const raceLap = document.querySelector('#race-lap')!;
const racePlace = document.querySelector('#race-place')!;
const raceSpeed = document.querySelector('#race-speed')!;
const racePickups = document.querySelector('#race-pickups')!;
const raceCount = document.querySelector('#race-count')!;
const radians = Math.PI / 180;
const initial = [2.33316, 48.86865, 343, -1] as const;
const query = new URLSearchParams(location.search);
const recording = query.get('record') === '1';
const gl = canvas.getContext('webgl2', { depth: true, antialias: true, alpha: false, preserveDrawingBuffer: recording });

const machine = grandKart(query.get('kart'));
const previewKart = { kart: machine, pilot: 'nox' } as const;
const player = GRAND_PLAYER;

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

async function start(gl: WebGL2RenderingContext, session: PreviewSession) {
  const { signal } = session;
  const listen = { signal };
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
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
    name, { mood: theme.mood, whole: true, fog: fog(quality()), shadow: [0.025, 0.027, 0.038, 0.58] } satisfies SceneLook,
  ]));
  const init = { view: eye.area, theme: testTheme, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches };
  const meter: Meter = { get level() { return quality(); }, begin: () => false, add: () => false, end: () => {} };
  const scene = new Scene(init);
  const renderer = new TileRenderer(gl, init, scene, meter);
  signal.addEventListener('abort', () => renderer.dispose(), { once: true });
  qualitySelect.addEventListener('change', () => renderer.refreshQuality(), listen);
  const place = { left: 0, top: 0, scale: 1 };
  const tileKeys = new Set<string>();
  const audit = JSON.parse(rawAudit) as RouteAudit;
  const overlay = kartModel(audit.flags);
  const packed = query.get('pack') === '1' ? (await import('../../../debug/grandPack')).openGrandPack() : undefined;
  const grandAudit = packed ? undefined : JSON.parse((await import('../../../debug/city-data/paris-grand-loop.json?raw')).default) as {
    recommended: string; routes: GrandRoute[]; driving: { metres: RoadMetre[]; closures: Closure[] };
  };
  signal.throwIfAborted();
  const grandRoute = grandAudit?.routes.find(({ id }) => id === grandAudit.recommended);
  if (grandAudit && !grandRoute) throw new Error('Missing recommended Paris alignment');
  if (grandRoute) assertAlignment(grandRoute);
  const lapStreets = packed?.streets ?? new Set(grandRoute?.sourceRoads.map(({ street }) => street));
  const raceData = packed ?? grandAudit!.driving;
  const source = new PlainTileSource(new URL('./city-data/', location.href));
  const trial = installGrandRace(raceData.metres);
  assertClosures(raceData.closures, trial.track.length);
  const panels = barrierPanels(raceData.metres, raceData.closures);
  let stream = new TileStream(source, undefined, lapStreets);
  let gridMessage: string | undefined;
  const grandLine = grandRoute && grandModel(grandRoute);
  const roadFeatures = grandRoadFeatures(trial.track, raceData.metres);
  let crowdLook: Look | undefined;
  let crowd: ReturnType<typeof grandSpectators>;
  let spins: number[] = [];
  let race: Race | undefined;
  let difficulty = grandLevel(query.get('level'));
  raceLevel.value = difficulty;
  let driver = grandDrivers(trial.track, trial.line, 1, undefined, player);
  let wheel = createWheel();
  let brake = 0;
  let demo = false, running = false, accumulator = 0;
  let replayPan = 0, replayFov = 59, replayPitch = 6, manualFrames = false, framedReplay = false;
  let soloPose = false;
  const raceChase = new GrandChase();
  const racePosition = raceChase.player;
  const aheadPosition: Place = { ...racePosition };
  const contacts = new GrandContacts();
  const raceContact = (a: number, b: number) => contacts.touch(race!, trial.track, a, b, recording, player);
  const raceInput = new Map<string, 'left' | 'right' | 'primary' | 'secondary'>([
    ['a', 'left'], ['arrowleft', 'left'], ['d', 'right'], ['arrowright', 'right'],
    ['shift', 'primary'], [' ', 'primary'], ['e', 'secondary'],
  ]);
  const held = new Set<string>();
  let chase: { point: Point; ahead: Point; yaw: number; ground: number; fov: number } | undefined;
  const raceCamera = (dt: number) => {
    raceChase.follow(trial.track, race!.karts, dt, player);
    camera.yaw = raceChase.yaw;
    camera.x = raceChase.x;
    camera.z = raceChase.z;
    camera.pitch = 6 * radians;
  };
  const gridEnd: Place = { ...racePosition };
  const raceView = () => {
    const running = race!;
    const height = racePosition.y + CHASE_UP + raceChase.lift;
    const view = framedReplay
      ? { x: raceChase.x, z: raceChase.z, yaw: raceChase.yaw, pitch: replayPitch, fov: replayFov, height }
      : garnierView(trial.racingStation(running.karts[player].s), raceChase, replayPitch, replayFov);
    if (soloPose || framedReplay || running.time >= 1.65) return { ...view, yaw: view.yaw + replayPan * radians };
    const trailing = running.karts.reduce((a, b) => a.s < b.s ? a : b);
    placeAt(gridEnd, trial.track, trailing.s, 0);
    const t = Math.max(0, running.time) / 1.65;
    const blend = t * t * (3 - 2 * t);
    const x = gridEnd.x - gridEnd.wayX * 12;
    const z = gridEnd.z - gridEnd.wayZ * 12;
    return {
      x: x + (view.x - x) * blend, z: z + (view.z - z) * blend, yaw: view.yaw,
      pitch: 10 + (view.pitch - 10) * blend, fov: view.fov,
      height: 5.35 + (height - 5.35) * blend,
    };
  };
  const startRace = (seed = 1, replay = false) => {
    if (!race) {
      stream.dispose();
      stream = new TileStream(packed?.source ?? source, packed?.addresses ?? [...pilotAddresses, ...DROUOT_NEIGHBOURS],
        lapStreets, panels);
    }
    difficulty = grandLevel(raceLevel.value);
    race = newGrandRace(seed, difficulty, machine, player);
    driver = grandDrivers(trial.track, trial.line, seed, difficulty, player);
    if (difficulty === 'nuit') themeSelect.value = 'cyberpunk';
    demo = replay;
    soloPose = false;
    framedReplay = false;
    replayPan = 0;
    replayFov = 59;
    replayPitch = 6;
    running = false;
    accumulator = 0;
    session.resetClock();
    spins = new Array<number>(race.karts.length).fill(0);
    contacts.reset();
    raceChase.lift = 0;
    wheel = createWheel();
    brake = 0;
    keys.clear();
    held.clear();
    chase = undefined;
    grand.checked = false;
    kart.checked = false;
    grand.disabled = kart.disabled = true;
    updateAudit();
    raceHud.hidden = false;
    instructions.textContent = 'A/D or arrows steer · ↓ brakes · Shift or Space drifts · E uses power';
    raceButton.textContent = 'Restart race';
    raceCamera(10);
    ready = false;
    gridMessage = undefined;
  };
  const leaveRace = () => {
    if (!race) return;
    race = undefined;
    contacts.dispose();
    if (crowdLook) {
      for (const { key } of crowd.pieces) scene.forgetStill(key);
      crowdLook = undefined;
    }
    scene.forgetStill('grid-fences');
    scene.forgetStill('grand-road-features');
    stream.dispose();
    stream = new TileStream(source, undefined, lapStreets);
    ready = false;
    grand.disabled = !grandRoute;
    kart.disabled = false;
    raceHud.hidden = true;
    instructions.textContent = 'WASD or arrow keys to move · drag to look';
    raceButton.textContent = 'Race Grands Boulevards';
  };
  raceButton.addEventListener('click', () => {
    contacts.listen();
    if (race && !running && gridMessage && !ready) stream.retryNow();
    else startRace(param('seed', 1));
    raceButton.blur();
  }, listen);
  mode.addEventListener('change', leaveRace, listen);
  grand.disabled = !grandRoute;
  grand.checked = !!grandRoute && query.get('grand') === '1';
  grand.addEventListener('change', () => { if (!grand.checked) chase = undefined; }, listen);
  const showGrandLoopAt = (metres: number, pan = 0, pitch = 6, fov = 62) => {
    if (!grandRoute || !grandLine) return;
    leaveRace();
    const { point, way } = loopPosition(grandRoute, metres);
    const yaw = Math.atan2(-way[0], -way[1]);
    const ground = grandLine.outside((metres % grandRoute.length + grandRoute.length) % grandRoute.length) ? PAVEMENT : ASPHALT;
    chase = { point, ahead: loopPosition(grandRoute, metres + STREET_LOOKAHEAD).point, yaw, ground, fov };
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
  kart.addEventListener('change', updateAudit, listen);
  document.querySelector('#audit-total')!.textContent =
    `${Math.round(audit.outside)} m across ${audit.deviations.length} stretches, more than 1 m from an IGN carriageway. Coral marks the excursions.`;
  const deviations = document.querySelector('#deviations')!;
  for (const run of audit.deviations) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.textContent = `${run.from}–${run.to} m · ${run.nearest} · +${run.max.toFixed(1)} m`;
    button.addEventListener('click', () => {
      chase = undefined;
      leaveRace();
      const i = (run.from + kartLine.length - 12) % kartLine.length;
      const [x, z] = kartLine[i], [tx, tz] = kartLine[run.at];
      const [lon, lat] = groundMap([x, z]);
      camera.jump(lon, lat, Math.atan2(tx - x, z - tz) / radians, 3);
    }, listen);
    item.append(button);
    deviations.append(item);
  }

  addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (race) {
      if (key === 'escape') { leaveRace(); return; }
      if (key === 'arrowdown') {
        held.add(key);
        event.preventDefault();
        return;
      }
      const action = raceInput.get(key);
      if (action) {
        if (!event.repeat && !recording) contacts.listen();
        if (!held.has(key)) wheel.input({ type: 'action', action, phase: 'down' });
        held.add(key);
        event.preventDefault();
      }
      return;
    }
    if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key)) return;
    chase = undefined;
    keys.add(key);
    event.preventDefault();
  }, listen);
  addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    keys.delete(key);
    const action = raceInput.get(key);
    if (action && held.delete(key)) wheel.input({ type: 'action', action, phase: 'up' });
    if (key === 'arrowdown') held.delete(key);
  }, listen);
  addEventListener('blur', () => {
    keys.clear();
    held.clear();
    wheel = createWheel();
  }, listen);
  let pointer: number | null = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (race) return;
    chase = undefined;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
  }, listen);
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    camera.yaw += event.movementX * 0.003;
    camera.pitch = limit(camera.pitch - event.movementY * 0.003, -0.9, 0.9);
  }, listen);
  canvas.addEventListener('lostpointercapture', () => { pointer = null; }, listen);

  let lastHud = -Infinity;
  const write = (node: Element, value: string) => { if (node.textContent !== value) node.textContent = value; };
  let ready = false;
  let coverage: Pick<ReturnType<TileStream['update']>, 'visible' | 'missing' | 'nearStreet' | 'aheadStreet' | 'droppedNearBuildings'> =
    { visible: 0, missing: 0, nearStreet: undefined, aheadStreet: undefined, droppedNearBuildings: 0 };
  const stats = () => {
    const counts = scene.stats();
    return { ...counts, drawCalls: counts.drawCalls + 1, triangles: counts.triangles + 1 }; // Fullscreen backdrop
  };
  const frameTimes: number[] = [], submitTimes: number[] = [], gpuTimes: number[] = [];
  const queries: WebGLQuery[] = [];
  signal.addEventListener('abort', () => {
    stream.dispose();
    contacts.dispose();
    for (const pending of queries.splice(0)) gl.deleteQuery(pending);
    Reflect.deleteProperty(window, 'cityTiles');
  }, { once: true });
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
  function tickRace(ticks: number) {
    for (let i = 0; race && i < ticks && !isOver(race); i++) {
      const kart = race.karts[player];
      const command = demo ? null : wheel.step(kart.slide);
      if (command) {
        brake = held.has('arrowdown') ? Math.min(1, brake + 2.5 * DT) : 0;
        command.brake = brake;
        assistGrand(command, kart, trial.track, difficulty);
      }
      advanceGrandRace(race, driver, command, raceContact, player);
      race.karts.forEach((kart, seat) => { spins[seat] += kart.vs * DT / 0.38; });
      raceCamera(DT);
    }
  }
  function paint(now: number, elapsed: number) {
    const start = measuring ? performance.now() : 0;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const aspect = canvasAspect(width, height);
    if (aspect === undefined) return;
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
    const driving = mode.value === 'Drive' || chase !== undefined || race !== undefined;
    const name = themeSelect.value as Look;
    const theme = LOOKS[name], look = looks[name];
    const view = race && raceView();
    const fov = view ? raceVerticalFov(view.fov * radians, aspect) : (chase?.fov ?? (driving ? 62 : 54)) * radians;
    const yaw = view ? view.yaw : camera.yaw;
    const eyeX = view ? view.x : camera.x, eyeZ = view ? view.z : camera.z;
    perspective(eye.projection, fov, aspect, 0.14, 560);
    orbit(eye.view, eyeX, view ? view.height : chase ? chase.ground + CHASE_UP : driving ? 1.18 : 1.7,
      eyeZ, yaw, view ? view.pitch * radians : camera.pitch, 0);
    if (race) placeAt(aheadPosition, trial.track, race.karts[player].s + STREET_LOOKAHEAD);
    const wasReady = ready;
    look.fog = fog(quality());
    const painted = renderer.record((s) => {
      scene.begin(views, look);
      const margin = race ? VIEWS.high.reach + 60 : 80;
      s.box((west + east) / 2, -0.12, (north + south) / 2, east - west + 2 * margin, 0.14, south - north + 2 * margin, [...theme.road.pavement[0], 1], 0);
      if (kart.checked) scene.stillModel('published-kart', overlay);
      if (grand.checked && grandRoute && grandLine) scene.stillModel(grandRoute.id, grandLine.model);
      if (race) {
        scene.stillModel('grand-road-features', roadFeatures);
        if (crowdLook !== name) {
          if (crowdLook) for (const { key } of crowd.pieces) scene.forgetStill(key);
          crowd = grandSpectators(trial.track, raceData.metres, raceData.closures, theme, init);
          crowdLook = name;
        }
        if (Math.hypot(eyeX - crowd.x, eyeZ - crowd.z) < 137) {
          scene.stillModel('grid-fences', crowd.grid);
        }
        drawGrandSpectators(scene, crowd, [eyeX, eyeZ], [-Math.sin(yaw), -Math.cos(yaw)],
          quality() === 'low' ? 66 : 105);
        drawGrandPickups(scene, trial.track, race, race.karts[player].s);
        drawGrid(scene, trial.track, race, spins, soloPose ? player : undefined);
        contacts.draw(s, race.time);
      }
      else if (chase) {
        s.push();
        s.translate(chase.point[0], chase.ground, chase.point[1]);
        s.rotateY(chase.yaw);
        drawPilotKart(s, previewKart, false);
        s.pop();
      }
      // The ground box and backdrop are already accounted for by the streamer.
      const { triangles, drawCalls } = scene.stats();
      const view = stream.update({ x: eyeX, z: eyeZ, lookX: -Math.sin(yaw), lookZ: -Math.cos(yaw),
        wide: Math.tan(fov / 2) * aspect }, quality(), theme,
        { triangles: triangles - 12, drawCalls: drawCalls - 1 }, race ? [racePosition.x, racePosition.z] : chase?.point,
        race ? [aheadPosition.x, aheadPosition.z] : chase?.ahead);
      for (const key of tileKeys) {
        if (view.models.some((tile) => tile.key === key)) continue;
        scene.forgetStill('tile-' + key);
        tileKeys.delete(key);
      }
      for (const { key, model } of view.models) {
        tileKeys.add(key);
        scene.stillModel('tile-' + key, model);
      }
      ready = view.ready;
      gridMessage = gridLoadingMessage(view);
      if (race && !running) write(raceButton, gridMessage ? 'Retry street tiles' : 'Restart race');
      const { visible, missing, nearStreet, aheadStreet, droppedNearBuildings } = view;
      coverage = { visible, missing, nearStreet, aheadStreet, droppedNearBuildings };
      if (now - lastHud > 230) {
        const { triangles, drawCalls } = stats();
        const [lon, lat] = groundMap([camera.x, camera.z]);
        status.value = ready ? `${triangles.toLocaleString()} triangles · ${drawCalls} calls · ${lat.toFixed(5)}, ${lon.toFixed(5)}` :
          view.failures ? `Retrying ${view.failures} tiles · ${view.lastFailure}` : `Street tiles ${view.models.length} / ${view.visible}…`;
        lastHud = now;
      }
    }, testTheme, init.reducedMotion);
    if (painted) {
      const token = wasReady ? beginGpuSample() : null;
      renderer.draw(canvas.width, canvas.height, now, place);
      if (token && timer) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        queries.push(token);
      }
      if (wasReady && elapsed > 0) {
        sample(frameTimes, elapsed);
        if (measuring) sample(submitTimes, performance.now() - start);
      }
    }
    if (race) {
      const me = race.karts[player];
      write(raceLap, 'Lap ' + lapOf(race, me) + ' / ' + race.laps);
      write(racePlace, (me.rank + 1) + ' / ' + race.karts.length);
      write(raceSpeed, Math.round(Math.hypot(me.vs, me.vd) * 3.6) + ' km/h');
      const nuts = me.nuts > 0 ? `${me.nuts} ${me.nuts === 1 ? 'nut' : 'nuts'}` : '';
      const gadget = me.gadget ? `${me.gadget} ×${me.count}` : '';
      write(racePickups, nuts && gadget ? nuts + ' · ' + gadget : nuts || gadget);
      write(raceCount, !ready && !running ? (gridMessage ?? 'Preparing grid') : race.time < 0 ? String(Math.ceil(-race.time)) :
        race.time < 0.65 ? 'GO' : me.finish !== null && race.time <= me.finish + 4 ? 'Finish · ' + me.finish.toFixed(2) + ' s' : '');
    }

  }
  function frame(now: number) {
    session.schedule(frame);
    if (manualFrames) return;
    const elapsed = session.elapsed(now);
    if (!race) move(Math.min(0.05, elapsed / 1000));
    else if (!recording && (running || ready)) {
      running = true;
      accumulator += Math.min(0.25, elapsed / 1000);
      const ticks = Math.floor(accumulator / DT);
      accumulator -= ticks * DT;
      tickRace(ticks);
    }
    paint(now, elapsed);
  }
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const jump = (lon: number, lat: number, bearing: number, pitch: number) => {
    leaveRace();
    chase = undefined;
    camera.jump(lon, lat, bearing, pitch);
  };
  const grandMetres = query.get('grandAt');
  if (grandMetres && Number.isFinite(Number(grandMetres))) showGrandLoopAt(Number(grandMetres));
  if (packed || query.get('race') === '1') startRace(param('seed', 1), recording);
  Object.assign(window, { cityTiles: { dispose: () => session.dispose(), jump, showGrandLoopAt, stats, ready: () => ready, coverage: () => coverage, get error() { return renderer.failure; },
    raceState: () => race && { time: race.time, player, station: trial.racingStation(race.karts[player].s),
      lift: raceChase.lift,
      eye: raceView(),
      karts: race.karts.map(({ kart, s, d, vs, curve, finish }) => ({ kart, s, d, vs, curve, finish })) },
    advanceReplay: recording ? (ticks: number, draw = true) => {
      tickRace(ticks);
      running = true;
      if (draw) paint(performance.now(), 0);
    } : undefined,
    manualReplay: recording ? () => { manualFrames = true; } : undefined,
    seekReplay: recording ? (ticks: number) => {
      startRace(param('seed', 1), true);
      tickRace(ticks);
    } : undefined,
    visibleRivals: recording ? () => {
      const view = raceView();
      const cos = Math.cos(view.yaw), sin = Math.sin(view.yaw);
      const pitch = view.pitch * radians;
      const aspect = canvasAspect(canvas.clientWidth, canvas.clientHeight);
      if (aspect === undefined) return [];
      const tall = Math.tan(raceVerticalFov(view.fov * radians, aspect) / 2);
      const rival: Place = { ...racePosition };
      return race!.karts.flatMap((kart, seat) => {
        if (seat === player) return [];
        placeAt(rival, trial.track, kart.s, kart.d, kart.y);
        const x = rival.x - view.x, z = rival.z - view.z, y = rival.y + 0.60 - view.height;
        const flat = -x * sin - z * cos;
        const depth = flat * Math.cos(pitch) - y * Math.sin(pitch);
        const rise = flat * Math.sin(pitch) + y * Math.cos(pitch);
        return depth > 2 && depth < 145 && Math.abs(x * cos - z * sin) + 0.48 < depth * tall * aspect &&
          Math.abs(rise) + 0.36 < depth * tall ? [seat] : [];
      });
    } : undefined,
    poseReplay: recording ? (station: number) => {
      const index = raceData.metres.findIndex((row) => row[5] >= station);
      if (index < 0) throw new Error('Pose beyond the Grand Loop');
      const me = race!.karts[player];
      Object.assign(me, { s: (index - GRAND_START + trial.track.length) % trial.track.length, d: 0, vs: 20, vd: 0, curve: 0, slide: 0 });
      soloPose = true;
      raceCamera(4);
      ready = false;
    } : undefined,
    replayAudio: recording ? async (from: number, duration: number) => {
      const rate = 24_000;
      const audio = new OfflineAudioContext(1, Math.round(duration * rate), rate);
      const cues = contacts.buffer.filter(({ time }) => time >= from && time < from + duration);
      for (const { time, gain } of cues) contactSound(audio, time - from, gain);
      const data = (await audio.startRendering()).getChannelData(0);
      const pcm = Int16Array.from(data, (sample) => Math.round(limit(sample, -1, 1) * 32767));
      const bytes = new Uint8Array(pcm.buffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { rate, pcm: btoa(binary), cues: cues.length,
        playerCueTimes: cues.filter(({ player }) => player).map(({ time }) => time - from),
        peak: data.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0) };
    } : undefined,
    frameReplay: recording ? (pan: number, fov: number, pitch = 6) => {
      framedReplay = true;
      replayPan = pan;
      replayFov = fov;
      replayPitch = pitch;
      ready = false;
    } : undefined,
    timings: () => ({ frames: [...frameTimes], submit: [...submitTimes], gpu: [...gpuTimes],
      fetch: [...stream.loads], mesh: [...stream.bakes], ...stream.memory() }),
    resetTimings: () => {
      for (const values of [frameTimes, submitTimes, gpuTimes]) values.length = 0;
      for (const pending of queries.splice(0)) gl.deleteQuery(pending);
    },
    renderer: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) } });
  session.schedule(frame);
}

if (gl) {
  const session = new PreviewSession();
  const listen = { signal: session.signal };
  window.addEventListener('pagehide', (event) => { if (!event.persisted) session.dispose(); }, listen);
  canvas.addEventListener('webglcontextlost', () => {
    session.dispose();
    status.value = 'WebGL context lost. Reload to reopen the preview.';
  }, listen);
  try {
    await start(gl, session);
  } catch (error) {
    if (!session.signal.aborted) {
      session.dispose();
      status.value = String(error);
      console.error(error);
    }
  }
} else status.value = 'WebGL 2 is required for this pilot.';
