import { effect } from '@preact/signals';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { GLRenderer } from '../../gl/renderer';
import { readTheme } from '../../gl/theme';
import { createPerspectiveCamera, type CameraRig } from '../../gl3d/camera';
import { ScaledRenderer } from '../../gl3d/scaled';
import type { Renderer3D } from '../../gl3d/types';
import { showcaseFrames } from '../../shell/showcaseFrames';
import { drawRaceMachine, type Motion } from './kartMachines';
import { type KartId, type PilotId } from './state';
import { hex } from './solid';
import { KART_MODELS } from './ways';

export type Pair = { kart: KartId; pilot: PilotId };
export type Show = { kind: 'vehicle' | 'driver'; at: number };
const drive = { spin: 0, steer: 0, bounce: () => 0 };
const backdrop = hex(0x171d30);
const steel = hex(0x35415e);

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

export function SelectionStage({ pairs, index, position, show, wake }: {
  pairs: readonly Pair[];
  index: number;
  position: RefObject<number>;
  show: RefObject<Show | null>;
  wake: RefObject<() => void>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const items = useRef(pairs);
  items.current = pairs;
  const [flat, setFlat] = useState(false);
  const settled = useRef(index);
  settled.current = index;

  useLayoutEffect(() => {
    if (flat) return;
    const stage = canvas.current!;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const theme = readTheme(true);
    let renderer: GLRenderer;
    let camera: CameraRig;
    let span = 1, previous = 0, last = 0, turn = 0;
    const frames = showcaseFrames(requestAnimationFrame, cancelAnimationFrame, () => {
      const view = { width: stage.clientWidth, height: stage.clientHeight };
      if (!view.width || !view.height) return false;
      span = Math.max(4.55, view.width / view.height * 3.05);
      renderer.setView(view);
      renderer.resize(view.width, view.height, Math.min(2, devicePixelRatio || 1));
      camera = createPerspectiveCamera(view, {
        target: [0, 0.8, 0], distance: 13, pitch: 0.28,
        fov: 2 * Math.atan(span * view.height / view.width / 26),
      });
      previous = position.current;
      return true;
    }, now => {
      const calm = preference.matches;
      renderer.reducedMotion = calm;
      const at = position.current;
      const moving = Math.abs(at - previous);
      turn = calm ? 0 : (turn + Math.min(now - (last || now), 50) * 0.00048 + Math.min(moving, 0.2) * 0.8) % (Math.PI * 2);
      last = now;
      previous = at;
      const center = Math.round(at);
      const fleet = items.current;
      const shown = new Set<number>();
      const direction = getComputedStyle(stage).direction === 'rtl' ? -1 : 1;
      renderer.frame(() => {}, r => {
        r.begin(camera, { whole: true, background: backdrop });
        const positions = fleet.length === 1 ? [center] : [center - 1, center + 1, center];
        for (const slot of positions) {
          const i = (slot + fleet.length) % fleet.length;
          if (shown.has(i)) continue;
          shown.add(i);
          const { kart, pilot } = fleet[i];
          const delta = slot - at;
          const edge = Math.min(1, Math.abs(delta));
          const selected = show.current && slot === center ? show.current : null;
          const age = selected ? Math.max(0, (now - selected.at) / 1000) : 0;
          const greeting = selected?.kind === 'driver';
          const nod = greeting ? Math.sin(Math.min(age / 0.46, 1) * Math.PI) * 0.3 : Math.sin(now / 1100) * 0.028;
          const imported = KART_MODELS.peek()?.preview(r, kart, pilot, slot === center && i === settled.current && Math.abs(delta) < 0.035);
          const pose: Motion = { calm, action: selected && !greeting ? 'podium' : 'rest', age,
            clock: now / 1000, stage: 0, charge: 0, steer: 0, speed: 0, greeting: calm ? 0 : nod };
          r.push();
          r.translate(delta * span * 0.59 * direction, 0, -edge * 0.55);
          const size = 1 - edge * 0.22;
          r.scale(size, size, size);
          r.material('matte');
          r.cylinder(0, -0.12, 0, 1.54, 0.18, steel);
          r.rotateY(0.84 + turn);
          r.shadow(0, 0, 0, 2.8, 3.4);
          drawRaceMachine(r, kart, pilot, pose, drive, false,
            { drop: 0, lean: 0, dive: greeting && !imported ? nod * 0.4 : 0 },
            selected && !calm && !greeting ? into => celebration(into, kart, age) : undefined,
            imported);
          r.pop();
        }
      });
      return !calm;
    }, () => setFlat(true));
    try {
      renderer = new GLRenderer(stage, { theme, view: { width: 1, height: 1 }, reducedMotion: preference.matches,
        scene: ScaledRenderer, onLost: frames.onLost, onRestore: frames.onRestore });
    } catch {
      setFlat(true);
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
    frames.visible(true);
    preference.addEventListener('change', frames.ask);
    const visible = () => frames.visible(!document.hidden);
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
