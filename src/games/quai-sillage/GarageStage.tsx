import type { RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { GLRenderer } from "../../gl/renderer";
import { readTheme } from "../../gl/theme";
import type { Color } from "../../gl/types";
import { createPerspectiveCamera, type CameraRig } from "../../gl3d/camera";
import type { Renderer3D, SceneLook } from "../../gl3d/types";
import { showcaseFrames } from "../../shell/showcaseFrames";
import { drawCar } from "./car";
import { garageModels, garageSlots } from "./garage";
import { carIds, cars, drawImported } from "./models";
import { RaceRenderer } from "./scene";
import { texts } from "./texts";

const asphalt: Color = [0.055, 0.076, 0.105, 1];
const steel: Color = [0.11, 0.15, 0.19, 1];
const light: Color = [0.63, 0.82, 0.91, 1];
const amber: Color = [0.65, 0.41, 0.20, 1];

const look: SceneLook = {
  whole: true, shadows: 0, shadow: [0.012, 0.018, 0.03, 0.82],
  mood: {
    key: { direction: [0.55, 0.75, -0.36], color: [1.27, 1.30, 1.42], soft: 0.10 },
    sky: [0.52, 0.63, 0.74], bounce: [0.24, 0.24, 0.33], shadow: 0,
    occlusion: { radius: 0, strength: 0 },
    exposure: 1, saturation: 0.63, vignette: 0.16, shine: 0.19,
    window: { direction: [0.25, 0.92, -0.32], outer: 0.67, inner: 0.91, color: [1.25, 1.36, 1.45] },
    rim: { direction: [-0.6, 0.45, 0.65], color: [0.73, 0.83, 1.1] },
    backdrop: { top: [0.029, 0.046, 0.070], middle: [0.085, 0.138, 0.19],
      bottom: [0.032, 0.047, 0.065], horizon: 0.5 },
  },
};

function docks(r: Renderer3D) {
  r.material("satin");
  r.box(0, -0.19, 0, 47, 0.10, 31, asphalt);
  r.material("matte");
  for (const side of [-1, 1]) {
    for (let z = 1.5; z <= 9; z += 2.2) {
      r.box(side * 2.95, -0.133, z, 0.046, 0.009, 1.38, [0.23, 0.26, 0.27, 1]);
    }
  }
  for (let i = -6; i <= 6; i++) {
    const x = i * 2.2;
    const height = 1.85 + (i * i % 5) * 0.51;
    r.box(x, height / 2, -12, 1.98, height, 1, [0.068, 0.095, 0.133, 1]);
    for (let floor = 0.8; floor < height - 0.26; floor += 0.64) {
      const lit = Math.round((floor + i * i) * 8) % 3;
      r.box(x - 0.34, floor, -11.48, 0.29, 0.115, 0.03, lit ? light : amber);
      if (lit) r.box(x + 0.37, floor, -11.48, 0.21, 0.115, 0.03, amber);
    }
  }
  r.box(0, 0.18, -7, 44, 0.49, 0.16, steel);
  r.box(0, 3.67, -5.2, 34, 0.185, 0.23, steel);
  for (let x = -10; x <= 10; x += 5) {
    r.box(x, 1.75, -5.2, 0.16, 3.7, 0.28, steel);
    r.box(x + 1.2, 3.56, -5.18, 2.32, 0.08, 0.10, light);
    r.halo(x + 1.2, -0.129, -2.5, 0.7, [0.25, 0.44, 0.59, 0.28], "puddle", 5.5);
  }
  r.halo(-1.7, -0.128, 3.5, 0.66, [0.65, 0.39, 0.23, 0.34], true, 6.7);
  r.halo(-1.7, -0.127, 3.5, 0.48, [0.63, 0.40, 0.25, 0.28], "puddle", 5.5);
  r.halo(1.7, -0.128, 4.1, 0.78, [0.37, 0.58, 0.76, 0.42], true, 7.5);
  r.halo(1.7, -0.127, 4.1, 0.56, [0.37, 0.58, 0.76, 0.27], "puddle", 6.4);
}

export function GarageStage({ index, position, wake }: {
  index: number;
  position: RefObject<number>;
  wake: RefObject<() => void>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [flat, setFlat] = useState(false);

  useLayoutEffect(() => {
    if (flat) return;
    const stage = canvas.current!;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    let renderer: GLRenderer;
    let camera: CameraRig;
    let span = 1, direction = 1;
    let lastPaint = -Infinity, lastPosition = NaN, dirty = true, angle = 0;
    let slots = garageSlots(position.current);
    let sceneLook = look;
    let models: ReturnType<typeof garageModels>;
    let parts: ReturnType<typeof models.show>;
    const frames = showcaseFrames(requestAnimationFrame, cancelAnimationFrame, () => {
      const width = stage.clientWidth, height = stage.clientHeight;
      if (!width || !height) return false;
      direction = getComputedStyle(stage).direction === "rtl" ? -1 : 1;
      span = Math.max(5.4, 3.12 * width / height);
      const view = { width, height };
      renderer.setView(view);
      renderer.resize(width, height, Math.min(1.35, devicePixelRatio || 1, 900 / width, 660 / height));
      camera = createPerspectiveCamera(view, {
        target: [0, 0.46, 0], distance: 11, pitch: 0.23,
        fov: 2 * Math.atan(span * height / width / 22),
      });
      dirty = true;
      return true;
    }, now => {
      const at = position.current;
      const calm = preference.matches;
      const moved = at !== lastPosition;
      // Follow every swipe frame. Idle rotation needs at most 30 paints per second.
      if (!moved && !dirty && now - lastPaint < 32) return !calm;
      if (!calm) angle = (angle + Math.min(now - lastPaint, 50) * 0.00058) % (Math.PI * 2);
      renderer.reducedMotion = calm;
      lastPaint = now;
      if (moved) {
        slots = garageSlots(at);
        if (sceneLook.set !== slots[2].car) sceneLook = { ...look, set: slots[2].car };
        lastPosition = at;
      }
      if (moved || dirty) parts = models.show(slots.map(slot => slot.car));
      dirty = false;
      renderer.frame(() => {}, r => {
        // Scene sets release baked batches when the visible group changes.
        r.begin(camera, sceneLook);
        docks(r);
        for (const [i, { offset }] of slots.entries()) {
          const edge = Math.min(1, Math.abs(offset));
          r.push();
          r.translate(offset * span * 0.72 * direction, 0, -edge * 1.16);
          const scale = 1 - edge * 0.25;
          r.scale(scale, scale, scale);
          r.material("matte");
          r.cylinder(0, -0.081, 0, 2.45, 0.11, steel);
          r.material("satin");
          r.cylinder(0, -0.026, 0, 2.39, 0.055, asphalt);
          r.rotateY(2.19 - offset * 0.3 + (calm ? 0 : Math.sin(angle) * 0.52 * (1 - edge)));
          const model = parts[i];
          if (model) drawImported(r, model, `garage-${i}-`);
          else drawCar(r, [0.28, 0.36, 0.41, 1], false, false, false);
          r.pop();
        }
      });
      return !calm;
    }, () => setFlat(true));
    const redraw = () => { dirty = true; frames.ask(); };
    try {
      renderer = new GLRenderer(stage, { theme: readTheme(true), view: { width: 1, height: 1 },
        reducedMotion: preference.matches, scene: RaceRenderer,
        onLost: frames.onLost, onRestore: frames.onRestore });
    } catch {
      setFlat(true);
      return;
    }
    models = garageModels(redraw);
    wake.current = frames.ask;
    const resize = new ResizeObserver(frames.resize);
    resize.observe(stage);
    const visible = () => frames.visible(!document.hidden);
    visible();
    document.addEventListener("visibilitychange", visible);
    preference.addEventListener("change", redraw);
    return () => {
      frames.visible(false);
      resize.disconnect();
      document.removeEventListener("visibilitychange", visible);
      preference.removeEventListener("change", redraw);
      wake.current = () => {};
      models.dispose();
      renderer.dispose();
    };
  }, [flat, position, wake]);

  return flat ? <div class="wake-flat">
    <span>{cars[carIds[index]].name}</span>
    <small>{texts.modelUnavailable}</small>
  </div> : <canvas ref={canvas} class="wake-turntable" />;
}
