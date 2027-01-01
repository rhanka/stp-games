import { effect } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { previewTravel, slotPose } from '../../carousel/pose';
import type { RefObject } from 'preact';
import { GLRenderer } from '../../gl/renderer';
import { readTheme } from '../../gl/theme';
import { createPerspectiveCamera, type CameraRig } from '../../gl3d/camera';
import { DAY, type Mood } from '../../gl3d/moods';
import { ScaledRenderer } from '../../gl3d/scaled';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { showcaseFrames } from '../../shell/showcaseFrames';
import { drawRaceMachine, type Motion } from './kartMachines';
import { type KartId, type PilotId } from './state';
import { hex } from './solid';
import { KART_MODELS } from './ways';

export type Pair = { kart: KartId; pilot: PilotId };
export type Show = { kind: 'vehicle' | 'driver'; at: number };
const drive = { spin: 0, steer: 0, bounce: () => 0 };
const paddock: Mood = {
  ...DAY,
  key: { direction: [-0.46, 0.72, 0.52], color: [2.3, 1.94, 1.42], soft: 0.14 },
  rim: { direction: [0.55, 0.38, -0.7], color: [0.85, 0.91, 1.05] },
  sky: [0.60, 0.72, 0.85], bounce: [0.48, 0.38, 0.26],
  exposure: 0.87, saturation: 1.12, vignette: 0,
  backdrop: { top: [0.09, 0.43, 0.73], middle: [0.52, 0.82, 0.91], bottom: [0.93, 0.88, 0.67], horizon: 0.52,
    glow: { x: 0.16, y: 0.13, radius: 0.56, color: [0.66, 0.44, 0.19] } },
};
const pitLook: SceneLook = { whole: true, mood: paddock, background: hex(0x9ad8ec), shadow: [0.15, 0.1, 0.08, 0.73] };
const cream = hex(0xffefc9);
const teal = hex(0x16869a);
const red = hex(0xe65434);
const asphalt = hex(0xb99f85);

function pitLane(r: Renderer3D) {
  r.material('matte');
  r.box(0, -0.4, 0, 36, 0.18, 19, asphalt);
  r.box(0, -0.3, -4, 32, 0.035, 0.11, cream);
  for (let x = -9; x <= 9; x += 1.2) r.box(x, -0.29, -5.15, 0.61, 0.05, 0.23, cream);
  for (const x of [-1.58, 1.58]) r.box(x, -0.3, 4, 0.065, 0.025, 5, cream);
  for (const x of [-6, 0, 6]) {
    r.box(x, 0.38, -7.4, 5.8, 0.35, 0.28, cream);
    r.box(x, 0.67, -7.4, 5.8, 0.24, 0.3, teal);
    for (const side of [-1, 1]) {
      r.box(x + side * 2.5, 0.7, -8, 0.16, 2.1, 0.2, cream);
    }
    for (let i = 0; i < 8; i++) {
      const stripe = i % 2 ? cream : red;
      r.box(x + (i - 3.5) * 0.69, 1.77, -7.55, 0.69, 0.1, 2.55, stripe);
      r.box(x + (i - 3.5) * 0.69, 1.69, -6.3, 0.69, 0.23, 0.08, stripe);
    }
  }
}

function celebration(r: Renderer3D, kart: KartId, age: number) {
  if (kart !== 'comete' && kart !== 'lame') return;
  const grill = kart === 'comete';
  for (let i = 0; i < 5; i++) {
    const drift = age * (0.5 + i * 0.15);
    r.halo((i - 2) * 0.125 + drift * 0.22, 0.95 + drift, 0.76, 0.19 + drift * 0.31,
      grill ? [0.86, 0.82, 0.73, 0.55 - age * 0.32] : [0.51, 0.8, 1, 0.65 - age * 0.37], grill ? 'mist' : 'spray');
  }
  if (grill) {
    r.material('satin');
    for (const side of [-1, 1]) {
      r.push();
      r.translate(side * (0.2 + age * 0.35), 0.93 + 0.54 * Math.sin(Math.PI * Math.min(1, age / 0.82)), 0.74);
      r.rotateZ(side * (1.4 + age * 3));
      r.cylinder(0, 0, 0, 0.065, 0.39, hex(0xbe5535));
      r.pop();
    }
  }
}

const silhouettes: Record<KartId, string> = {
  lame: 'M22 49h57V15H34v34m34-17a11 11 0 1 0-22 0 11 11 0 0 0 22 0Z',
  frelon: 'M23 47h58V34H41v13m6-14L33 12l-6 5 12 18m29-1 15-22 7 5-14 21',
  bulldog: 'M22 48h57V32H34v16m-20-29h74m-67-9v18m58-18v18m-46 0 8 13m23-13-7 12',
  comete: 'M23 48h58m-48-23h39c0 20-11 23-20 23s-19-6-19-23Zm0-7 37-9',
};

function Silhouette({ kart }: { kart: KartId }) {
  return <svg viewBox="0 0 100 65" class="kart-silhouette">
    <ellipse cx="50" cy="59" rx="37" ry="4" fill="#0f1321" />
    <path d={silhouettes[kart]} fill="#374761" stroke="#e8ba72" stroke-width="3" stroke-linejoin="round" />
    <circle cx="26" cy="50" r="9" fill="#172033" stroke="#97a5b9" stroke-width="3" />
    <circle cx="76" cy="50" r="9" fill="#172033" stroke="#97a5b9" stroke-width="3" />
  </svg>;
}

export function SelectionStage({ listKey, pairs, index, position, show, wake, flat, fallback }: {
  listKey: string;
  pairs: readonly Pair[];
  index: number;
  position: RefObject<number>;
  show: RefObject<Show | null>;
  wake: RefObject<() => void>;
  flat: boolean;
  fallback(): void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const items = useRef({ listKey, pairs });
  items.current = { listKey, pairs };
  const fail = useRef(fallback);
  fail.current = fallback;
  const settled = useRef(index);
  settled.current = index;

  useLayoutEffect(() => {
    if (flat) return;
    const stage = canvas.current!;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const theme = readTheme(true);
    let renderer: GLRenderer;
    let camera: CameraRig;
    let span = 1;
    let portrait = true;
    const travel = previewTravel();
    let list = items.current.listKey;
    const frames = showcaseFrames(requestAnimationFrame, cancelAnimationFrame, () => {
      const view = { width: stage.clientWidth, height: stage.clientHeight };
      if (!view.width || !view.height) return false;
      portrait = view.width < view.height;
      span = Math.max(3.2, view.width / view.height * 2.65);
      renderer.setView(view);
      renderer.resize(view.width, view.height, Math.min(2, devicePixelRatio || 1));
      camera = createPerspectiveCamera(view, {
        target: [0, 0.65, 0], distance: 13, pitch: 0.31,
        fov: 2 * Math.atan(span * view.height / view.width / 26),
      });
      return true;
    }, now => {
      const calm = preference.matches;
      renderer.reducedMotion = calm;
      const { listKey, pairs: fleet } = items.current;
      const confirmed = show.current;
      const positionOfChoice = confirmed ? settled.current : fleet.length === 1 ? 0 : position.current;
      const { place: at, moving } = travel(positionOfChoice, now, calm || !!confirmed || list !== listKey);
      list = listKey;
      const center = Math.round(at);
      const shown = new Set<number>();
      const direction = getComputedStyle(stage).direction === 'rtl' ? -1 : 1;
      renderer.frame(() => {}, r => {
        r.begin(camera, pitLook);
        pitLane(r);
        const positions = fleet.length === 1 ? [center] : [center - 1, center + 1, center];
        for (const slot of positions) {
          const i = ((slot % fleet.length) + fleet.length) % fleet.length;
          if (shown.has(i)) continue;
          shown.add(i);
          const { kart, pilot } = fleet[i];
          const delta = slot - at;
          const edge = Math.min(1, Math.abs(delta));
          const selected = slot === center ? confirmed : null;
          const age = selected ? Math.max(0, (now - selected.at) / 1000) : 0;
          const greeting = selected?.kind === 'driver';
          const nod = greeting ? Math.sin(Math.min(age / 0.46, 1) * Math.PI) * 0.3 : 0;
          const imported = KART_MODELS.peek()?.preview(r, kart, pilot, slot === center && i === settled.current && Math.abs(delta) < 0.035);
          const pose: Motion = { calm, action: selected && !greeting ? 'podium' : 'rest', age,
            clock: age, stage: 0, charge: 0, steer: 0, speed: 0, greeting: calm ? 0 : nod };
          r.push();
          const yaw = 2.72;
          const { angle, place, size } = slotPose(delta, span * 0.74 * direction, yaw, 0.54, 0.22);
          r.translate(place, 0, -edge * 0.55);
          r.scale(size, size, size);
          r.material('matte');
          r.shadow(0, -0.305, 0, 4, 4);
          r.cylinder(0, -0.23, 0, 1.62, 0.19, teal);
          r.cylinder(0, -0.10, 0, 1.60, 0.095, red);
          r.cylinder(0, -0.04, 0, 1.53, 0.08, cream);
          r.rotateY(angle);
          const zoom = portrait ? 1 + (kart === 'lame' ? 0.24 : 0.14) * (1 - edge) : 1;
          r.scale(zoom, zoom, zoom);
          r.shadow(0, 0.012, 0, 2.05, 2.75);
          drawRaceMachine(r, kart, pilot, pose, drive, false,
            { drop: 0, lean: 0, dive: greeting && !imported ? nod * 0.4 : 0 },
            selected && !calm && !greeting ? into => celebration(into, kart, age) : undefined,
            imported);
          r.pop();
        }
      });
      return !calm && (moving || !!confirmed);
    }, () => fail.current());
    try {
      renderer = new GLRenderer(stage, { theme, view: { width: 1, height: 1 }, reducedMotion: preference.matches,
        scene: ScaledRenderer, onLost: frames.onLost, onRestore: frames.onRestore });
    } catch {
      fail.current();
      return;
    }
    wake.current = frames.ask;
    const stop = effect(() => {
      const models = KART_MODELS.value;
      frames.ask();
      return models?.watch(frames.ask);
    });
    const resize = new ResizeObserver(frames.resize);
    resize.observe(stage);
    preference.addEventListener('change', frames.ask);
    const visible = () => frames.visible(!document.hidden);
    visible();
    document.addEventListener('visibilitychange', visible);
    return () => {
      stop();
      frames.visible(false);
      resize.disconnect();
      preference.removeEventListener('change', frames.ask);
      document.removeEventListener('visibilitychange', visible);
      wake.current = () => {};
      renderer.dispose();
    };
  }, [flat, position, show, wake]);

  useLayoutEffect(() => wake.current?.(), [index, pairs]);
  return flat ? <Silhouette kart={pairs[index].kart} /> : <canvas ref={canvas} class="kart-turntable" />;
}
