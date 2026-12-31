import '@sentropic/design-system-themes/css/sent-tech.css';
import { followColorMode } from '../src/shell/colorMode';
import { createIsometricCamera, createPerspectiveCamera } from '../src/gl3d/camera';
import { VERTEX_FLOATS } from '../src/gl3d/geometry';
import { DAY, EVENING, type Mood } from '../src/gl3d/moods';
import { INSTANCE_FLOATS, MODEL_FLOATS, SceneRenderer, trianglesOf } from '../src/gl3d/renderer';
import { Scene } from '../src/gl3d/scene';
import { sceneStats } from '../src/gl3d/testing';
import type { Camera, Renderer3D, SceneLook } from '../src/gl3d/types';
import { readTheme } from '../src/gl/theme';
import { addCircuit } from '../src/games/degringolade/circuits';
import { createEye, createEyeCamera, FIELD, followKart } from '../src/games/degringolade/eye';
import { ACTIONS, ARCHITECTURES, drawWorkshopKart, MACHINE_IDS, MACHINES, type Action, type MachineId, type MachinePose } from '../src/games/degringolade/kartMachines';
import { CHAINS, drawWheel, LOOKS } from '../src/games/degringolade/karts3d';
import paris from '../src/games/degringolade/parts/paris';
import { createRace } from '../src/games/degringolade/rules';
import { createShow, drawKart, SIZE, stand } from '../src/games/degringolade/show';
import { hex } from '../src/games/degringolade/solid';
import { LEVELS, PILOTS, type PilotId } from '../src/games/degringolade/state';
import { buildTrack, slopeAt } from '../src/games/degringolade/track';
import { createWorld } from '../src/games/degringolade/world';

/** The debug turntable adds chains and flames to the workshop pose. */
function drawWorkshopPreview(r: Renderer3D, id: MachineId, pilot: PilotId, pose: MachinePose, fullWheels: boolean, effects = true) {
  const { action, clock } = pose;
  const machine = ARCHITECTURES[id];
  drawWorkshopKart(r, id, pilot, pose, fullWheels, effects ? (r, { steer, calm }) => {
    if (machine.chain) {
      const chain = CHAINS[pilot];
      const count = Math.min(chain.count, machine.chain.maxLinks ?? chain.count);
      const y = machine.chain.y ?? chain.y;
      const z = machine.chain.z ?? chain.z;
      r.material('cloth');
      for (let i = 0; i < count; i++) {
        const t = i / count;
        r.box(-steer * t * 0.21, y - t * (chain.drop + 0.18) + (calm ? 0 : Math.sin(clock * 13 - i) * t * 0.055),
          z + (i + 0.5) * chain.long, chain.wide, chain.tall, chain.long * 1.06, chain.colors[i % chain.colors.length], 0);
      }
    }
    if (action === 'boost') {
      r.material('matte');
      r.glow(2.2);
      for (const { x, y, z, tilt } of machine.flames) {
        const long = 0.32 + 0.23 * (calm ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 48 + x));
        r.push();
        r.translate(x, y, z);
        r.rotateX(tilt);
        r.cone(0, long / 2, 0, 0.071, long, hex(0x88ddff));
        r.pop();
      }
      r.glow(0);
    }
  } : undefined);
}


type View = 'rear' | 'three-quarter' | 'outline';
type Light = 'day' | 'night';
interface Frame {
  id: MachineId;
  pilot?: PilotId;
  action?: Action;
  time?: number;
  view?: View;
  light?: Light;
  calm?: boolean;
  width?: number;
  height?: number;
}

const pad = hex(0x5e626a);
const studioDay: Mood = {
  ...DAY, pool: undefined, vignette: 0.10,
  key: { direction: [-0.52, 0.70, 0.60], color: [2.55, 2.29, 1.97], soft: 0.07 },
  rim: { direction: [0.64, 0.47, -0.55], color: [0.76, 0.93, 1.27] },
  backdrop: { top: [0.23, 0.27, 0.34], middle: [0.42, 0.46, 0.49], bottom: [0.25, 0.28, 0.34], horizon: 0.52 },
};
const studioNight: Mood = {
  ...EVENING, pool: undefined, vignette: 0.16,
  key: { direction: [-0.46, 0.60, 0.68], color: [1.93, 1.54, 1.25], soft: 0.08 },
  rim: { direction: [0.63, 0.4, -0.65], color: [1.19, 1.93, 3.04] },
  backdrop: { top: [0.018, 0.027, 0.063], middle: [0.064, 0.095, 0.17], bottom: [0.035, 0.049, 0.08], horizon: 0.57 },
};
const outlineLook: SceneLook = {
  whole: true,
  backdrop: { top: [0, 1, 0], middle: [0, 1, 0], bottom: [0, 1, 0], horizon: 0.5 },
};

const motion: readonly (readonly [number, Action])[] = [
  [0, 'speed'], [0.65, 'slide 1'], [1.08, 'slide 2'], [1.55, 'slide 3'], [2.17, 'boost'],
  [3.1, 'jump'], [3.61, 'landing'], [4.39, 'hit'], [5.22, 'speed'],
];
function racingPose(clock: number, delay: number) {
  const time = Math.max(0, clock - delay);
  const [start, action] = motion.findLast(([at]) => time >= at)!;
  return { action, age: time - start, clock, speed: 1, side: -1 as const };
}

const jumpOf = ({ action, age }: ReturnType<typeof racingPose>) =>
  action === 'jump' ? Math.sin(Math.PI * Math.min(age / 0.51, 1)) * 0.64 : 0;

/** A visible sample of road objects, sharing the same geometry batches as the karts. */
function roadObjects(r: Renderer3D, time: number, s: number, track: ReturnType<typeof buildTrack>) {
  for (let i = 0; i < 5; i++) {
    r.push();
    stand(r, track, s + 25, (i - 2) * 2.7, 1.1);
    r.rotateY(time * 1.6 + i * 0.31);
    r.rotateX(0.54);
    r.rotateZ(0.76);
    r.material('enamel');
    r.box(0, 0, 0, 0.86, 0.86, 0.86, hex(0xdb513c), 0);
    r.glow(0.9);
    for (let j = 0; j < 3; j++) {
      r.rotateY(Math.PI / 2);
      r.box(0, 0, 0.431, 0.13, 0.47, 0.018, hex(0xf1d3a5), 0);
    }
    r.glow(0);
    r.pop();
  }
  for (const [along, lane] of [[15, -4.5], [18, 4.2], [39, -3.3]]) {
    r.push();
    stand(r, track, s + along, lane, 0.54);
    r.rotateX(-time * 4.5);
    r.scale(0.41, 0.54, 0.54);
    drawWheel(r, r.level !== 'high' && r.level !== 'medium');
    r.pop();
  }
}

/** Measure the rendered vertices in local metres, before applying the race's visual scale. */
function widthOf(scene: Scene) {
  let min = Infinity, max = -Infinity;
  for (const batch of scene.batches) {
    if (!batch.count) continue;
    const { vertices, indices, first, count } = trianglesOf(batch);
    const stride = batch.model ? MODEL_FLOATS : VERTEX_FLOATS;
    const { data } = batch;
    for (let i = 0; i < batch.count * INSTANCE_FLOATS; i += INSTANCE_FLOATS) {
      const [a, b, c, x] = data.subarray(i, i + 4);
      for (let j = first; j < first + count; j++) {
        const v = indices[j] * stride;
        const px = x + a * vertices[v] * data[i + 12] + b * vertices[v + 1] * data[i + 13] + c * vertices[v + 2] * data[i + 14];
        min = Math.min(min, px);
        max = Math.max(max, px);
      }
    }
  }
  return max - min;
}

function workshop(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('The kart workshop needs WebGL 2.');
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const themes = { day: readTheme(false), night: readTheme(true) };
  const options = { view: canvas, theme: themes.day, reducedMotion: false, level: 'high' as const };
  const scene = new Scene(options);
  const renderer = new SceneRenderer(gl, options, scene);
  if (renderer.failure) throw renderer.failure;
  addCircuit(paris.circuit);
  const track = buildTrack(paris.circuit);
  const world = createWorld(paris, track);
  const race = createRace({ circuit: 'paris', level: 'normal', seed: 1, karts: [{ kart: 'frelon', pilot: 'croc' }] });
  const driver = race.karts[0];

  function render(width: number, height: number, light: Light, calm: boolean, draw: (r: Renderer3D) => void) {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      renderer.setView(canvas);
    }
    renderer.record(draw, themes[light], calm);
    renderer.draw(width, height, performance.now(), { left: 0, top: 0, scale: 1 });
  }

  function frame({ id, pilot = MACHINES[id].pilot, action = 'rest', time = 0, view = 'three-quarter', light = 'day',
    calm = false, width = 480, height = 290 }: Frame) {
    const size = { width, height };
    const rear = view === 'rear';
    const silhouette = view === 'outline';
    const camera = silhouette ? createIsometricCamera(size, { target: [0, 0.98, 0], yaw: 0, pitch: 0, show: { width: 2.145 * width / 40, height: 0.1, depth: 0 } })
      : createPerspectiveCamera(size, {
        target: [0, rear ? 0.98 : 0.87, 0], yaw: rear ? 0 : 0.98, pitch: rear ? 0.104 : 0.31,
        distance: rear ? 20 : 6.4, fov: rear ? 2 * Math.atan(Math.tan(FIELD.wide / 2) * height / 720) : 0.53, far: 130,
      });
    const look: SceneLook = silhouette ? outlineLook : {
      whole: true, mood: light === 'day' ? studioDay : studioNight, set: 'workshop',
      stage: { min: [-2.4, -0.1, -2.4], max: [2.4, 2.4, 2.4] }, shadows: rear ? 0 : 1,
    };
    render(width, height, light, calm, (r) => {
      r.begin(camera, look);
      if (!silhouette) {
        // A neutral test lane, with the same ground contact under every machine.
        r.material('matte');
        r.box(0, -0.038, 0, 3.45, 0.07, 5.6, pad, 0);
        for (const x of [-1.51, 1.51]) r.box(x, 0, 0, 0.026, 0.008, 5.6, hex(0xaf9c78), 0);
        r.shadow(0, 0.004, 0, 2.82, 3.7);
      }
      const jump = action === 'jump' ? Math.sin(Math.PI * Math.min(time / 0.6, 1)) * 0.40 : 0;
      r.push();
      r.translate(0, jump, 0);
      drawWorkshopPreview(r, id, pilot, { action, age: time, clock: time }, true, !silhouette);
      r.pop();
    });
  }

  const raceLook: SceneLook = { mood: world.mood, whole: true, set: 'paris-race', shadows: 0 };
  const eyeCamera = createEyeCamera(canvas);
  function raceFrame(time: number, width = 1280, height = 720, start = 16, group = 0, calm = false) {
    const ids: MachineId[] = group === 2 ? ['comete', 'lame', 'bulldog', 'frelon']
      : group === 1 ? ['lame', 'frelon', 'comete', 'bulldog'] : ['frelon', 'bulldog', 'comete', 'lame'];
    const eye = createEye();
    for (let i = 18; i >= 0; i--) {
      const at = time - i / 60;
      const pose = racingPose(at, 0);
      const boost = pose.action === 'boost' ? Math.max(0, 0.84 - pose.age) : 0;
      Object.assign(driver, {
        s: start + at * (175 / 3.6), d: 0.58 * Math.sin(at * 1.04), vs: 175 / 3.6,
        slide: pose.action.startsWith('slide') ? -1 : 0, boost, power: boost > 0 ? 1.22 : 1,
        air: pose.action === 'jump', y: jumpOf(pose),
      });
      followKart(eye, track, driver, [], 0, 1 / 60);
    }
    const s = driver.s;
    eyeCamera.fit({ width, height });
    eyeCamera.look(eye, track, width / height, calm);
    render(width, height, 'day', calm, (r) => {
      r.begin(eyeCamera, raceLook);
      world.draw(r, eyeCamera.sight, s, false);
      roadObjects(r, time, s, track);
      ids.forEach((id, i) => {
        const pose = racingPose(time, i * 0.17);
        const along = s + [0, 4.8, 6.9, 12.2][i] + (i ? Math.sin(time * 1.2 + i) * 0.8 : 0);
        const lane = [driver.d, -3.05, 3.25, -0.78][i];
        const across = lane + (i ? Math.sin(time * 1.4 + i) * 0.38 : 0);
        const high = jumpOf(pose);
        r.push();
        stand(r, track, along, across, 0);
        r.rotateX(Math.atan(slopeAt(track, along, across)));
        r.shadow(0, 0.012, 0, 3.2, 4.3);
        r.translate(0, high, 0);
        r.rotateY(pose.action.startsWith('slide') ? 0.13 : 0);
        r.scale(SIZE);
        const pilot = MACHINES[id].pilot;
        const tail = hex(LOOKS[pilot].tail, 0.17);
        r.halo(0, 0.30, 1.27, 1.22, tail);
        drawWorkshopPreview(r, id, pilot, pose, true);
        r.pop();
      });
    });
  }

  function measure() {
    const levels = ['high', 'medium', 'low', 'plain'] as const;
    const result = levels.map(level => {
      const meter = new Scene({ ...options, level });
      const camera: Camera = createPerspectiveCamera({ width: 1280, height: 720 }, { distance: 10 });
      const each = MACHINE_IDS.map(id => {
        let peak = 0;
        for (const pilot of PILOTS) for (const action of ACTIONS) {
          meter.begin(camera, {});
          drawWorkshopPreview(meter, id, pilot, { action, age: 0.19, clock: 0.77 }, level === 'high' || level === 'medium');
          peak = Math.max(peak, sceneStats(meter).triangles);
        }
        return peak;
      });
      const crowd = (ids: readonly MachineId[]) => {
        const race = createRace({ circuit: 'paris', level: 'normal', seed: 1, karts: ids.map((kart, i) => ({
          kart, pilot: PILOTS[i % PILOTS.length],
        })) });
        const show = createShow(race, paris);
        meter.begin(camera, {});
        race.karts.forEach((kart, i) => {
          meter.push();
          meter.translate((i % 3 - 1) * 3.8, 0, -Math.floor(i / 3) * 4.1);
          meter.shadow(0, 0.005, 0, 3.6, 4.5);
          const pose = show.poses[i];
          Object.assign(kart, { vs: 40, boost: 1, power: 1.3, boosted: 'two' });
          Object.assign(pose, { action: 'boost', age: 0.19, flame: 1 });
          drawKart(meter, kart, pose, 0.77, false, LEVELS.normal.top, level !== 'high' && i !== 0);
          meter.pop();
        });
        const karts = sceneStats(meter);
        roadObjects(meter, 0.19, 0, track);
        return { karts, withObjects: sceneStats(meter) };
      };
      return { level, each, mixed: crowd([...MACHINE_IDS, ...MACHINE_IDS]), heavy: crowd([...Array<MachineId>(7).fill('frelon'), 'bulldog']) };
    });
    const widths = MACHINE_IDS.map(id => {
      const camera = createPerspectiveCamera({ width: 1280, height: 720 }, { distance: 10 });
      const ruler = new Scene(options);
      let width = 0, widestAction: Action = 'rest';
      for (const action of ACTIONS) for (const side of [-1, 1] as const) for (let i = 0; i <= 40; i++) {
        ruler.begin(camera);
        drawWorkshopPreview(ruler, id, MACHINES[id].pilot, { action, age: i / 24, clock: i / 24, side }, true);
        const sample = widthOf(ruler);
        if (sample > width) [width, widestAction] = [sample, action];
      }
      return { id, width: Number(width.toFixed(4)), widestAction };
    });
    return { ids: MACHINE_IDS, result, widths };
  }
  return { frame, raceFrame, measure };
}

declare global {
  interface Window { kartMachines?: ReturnType<typeof workshop> }
}

function openKartMachines(place: HTMLElement) {
  const page = document.createElement('main');
  page.className = 'kart-workshop';
  page.style.cssText = 'max-width:1120px;margin:auto;padding:24px;color:var(--st-semantic-text-primary);font:16px system-ui';
  const panel = document.createElement('div');
  panel.style.cssText = 'display:flex;flex-wrap:wrap;align-items:end;gap:12px;margin-bottom:16px';
  const heading = document.createElement('h1');
  heading.textContent = 'Kart workshop';
  page.append(heading, panel);
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;max-height:74vh;object-fit:contain;background:#17202f';
  canvas.setAttribute('aria-label', 'Kart workshop preview');
  page.append(canvas);
  place.append(page);
  const preview = window.kartMachines = workshop(canvas);
  const select = <T extends string>(name: string, values: readonly T[], title: (value: T) => string = value => value) => {
    const label = document.createElement('label');
    label.style.display = 'grid';
    label.textContent = name;
    const control = document.createElement('select');
    for (const value of values) control.add(new Option(title(value), value));
    label.append(control);
    panel.append(label);
    return control;
  };
  const machine = select('Machine', MACHINE_IDS, id => MACHINES[id].fr);
  const pilot = select('Pilot', ['default', ...PILOTS]);
  const view = select('Camera', ['three-quarter', 'rear', 'race']);
  const light = select('Light', ['day', 'night']);
  const action = select('Motion', ACTIONS);
  const play = document.createElement('button');
  play.type = 'button';
  panel.append(play);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = false, since = 0, requested = 0, time = 0;
  const draw = (now: number) => {
    if (playing) time = ((now - since) / 1000) % (view.value === 'race' ? 6 : 2.4);
    const id = machine.value as MachineId;
    if (view.value === 'race') preview.raceFrame(time, 1120, 630, 16, id === 'comete' ? 2 : id === 'lame' ? 1 : 0, calm.matches);
    else preview.frame({ id, pilot: pilot.value === 'default' ? undefined : pilot.value as PilotId, view: view.value as View, light: light.value as Light,
      action: action.value as Action, time, calm: calm.matches, width: 1120, height: 630 });
    if (playing) requested = requestAnimationFrame(draw);
  };
  const refresh = () => {
    cancelAnimationFrame(requested);
    const now = performance.now();
    since = now - time * 1000;
    play.textContent = playing ? 'Pause' : 'Play';
    draw(now);
  };
  panel.addEventListener('change', () => {
    time = 0;
    playing = view.value === 'race' || action.value !== 'rest';
    refresh();
  });
  play.onclick = () => {
    playing = !playing;
    refresh();
  };
  refresh();
}

followColorMode();
openKartMachines(document.body);
