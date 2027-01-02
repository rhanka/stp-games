import { QUALITIES, QualityMeter } from "@sentropic/scene/quality";
import type { RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { previewTravel, slotPose } from "../../carousel/pose";
import { GLRenderer } from "../../gl/renderer";
import { readTheme } from "../../gl/theme";
import type { Color } from "../../gl/types";
import { createPerspectiveCamera, type CameraRig } from "../../gl3d/camera";
import { SceneRenderer } from "../../gl3d/renderer";
import type { SceneInit } from "../../gl3d/scene";
import type { Renderer3D, SceneLook } from "../../gl3d/types";
import { showcaseFrames } from "../../shell/showcaseFrames";
import { drawCar } from "./car";
import { garageMeshes, garageModels, garageSlots } from "./garage";
import { carIds, cars, type Car } from "./models";
import { garageShaders, reflectedCar, wetFloor } from "./shaders";
import { texts } from "./texts";

const asphalt: Color = [0.111, 0.125, 0.148, 1];
const steel: Color = [0.11, 0.15, 0.19, 1];
const light: Color = [0.63, 0.82, 0.91, 1];
const amber: Color = [0.65, 0.41, 0.20, 1];

class GarageRenderer extends SceneRenderer {
  constructor(gl: WebGL2RenderingContext, init: SceneInit) {
    super(gl, init, undefined, new QualityMeter(null));
  }

  override get quality() { return QUALITIES.low; }

  protected override link(vertex: string, fragment: string) {
    return super.link(...garageShaders(vertex, fragment));
  }

  // The turntable has its own cadence. Its idle intervals are intentional.
  override measure() { return false; }
  override finish() {}
}

const look: SceneLook = {
  whole: true, shadows: 0, shadow: [0.012, 0.018, 0.03, 0],
  mood: {
    key: { direction: [0.55, 0.75, -0.36], color: [1.27, 1.30, 1.42], soft: 0.10 },
    sky: [0.52, 0.63, 0.74], bounce: [0.24, 0.24, 0.33], shadow: 0,
    occlusion: { radius: 0, strength: 0 },
    exposure: 1.16, saturation: 0.92, vignette: 0.23, shine: 0.06,
    rim: { direction: [-0.6, 0.45, 0.65], color: [0.73, 0.83, 1.1] },
    window: { direction: [0.25, 0.92, -0.32], outer: 0.67, inner: 0.91, color: [0, 0, 0] },
    backdrop: { top: [0.027, 0.038, 0.066], middle: [0.095, 0.137, 0.187],
      bottom: [0.032, 0.047, 0.065], horizon: 0.49,
      glow: { x: 0.60, y: 0.34, radius: 0.49, color: [0.10, 0.092, 0.085] } },
  },
};

function docks(r: Renderer3D) {
  r.material("satin", wetFloor);
  r.box(0, -0.083, 0, 47, 0.10, 31, asphalt);
  r.material("matte");
  for (const side of [-1, 1]) {
    for (let z = 1.5; z <= 9; z += 2.2) {
      r.box(side * 2.95, -0.028, z, 0.046, 0.009, 1.38, [0.23, 0.26, 0.27, 1]);
    }
  }
  for (let i = -6; i <= 6; i++) {
    const x = i * 2.2;
    const height = 1.65 + (i * i % 7) * 0.34;
    r.box(x, height / 2, -12, 1.98, height, 1, [0.068, 0.095, 0.133, 1]);
    const tower = 2.6 + ((i * i + 5) % 8) * 0.36;
    r.box(x + 0.65, tower / 2, -15.3, 1.25, tower, 1.4, [0.047, 0.066, 0.102, 1]);
    for (let floor = 0.98; floor < tower - 0.14; floor += 0.47) {
      if (Math.round(floor * 6 + i * i) % 4) r.box(x + 0.61, floor, -14.57, 0.12, 0.09, 0.03, [0.28, 0.39, 0.52, 1]);
    }
    for (let floor = 0.8; floor < height - 0.26; floor += 0.64) {
      const lit = Math.round((floor + i * i) * 8) % 3;
      r.glow(0.28);
      r.box(x - 0.41, floor, -11.48, 0.30, 0.115, 0.03, lit ? light : amber);
      if (lit) r.box(x + 0.38, floor, -11.48, 0.24, 0.115, 0.03, amber);
      r.glow(0);
    }
  }
  r.box(0, 0.18, -7, 44, 0.49, 0.16, steel);
  r.box(0, 3.67, -5.2, 34, 0.185, 0.23, steel);
  for (let x = -10; x <= 10; x += 5) {
    r.box(x, 1.75, -5.2, 0.16, 3.7, 0.28, steel);
    r.box(x + 1.2, 3.56, -5.18, 2.32, 0.08, 0.10, light);

  }
  for (let x = -9.6; x <= 9.6; x += 4.8) {
    r.glow(0.7);
    r.box(x, 3.65, -0.92, 3.34, 0.045, 0.24, light);
    r.glow(0);
  }
  for (let x = -11.4; x <= 11.4; x += 5.7) {
    r.glow(0.48);
    r.box(x, 3.65, 2.35, 3.76, 0.06, 0.095, amber);
    r.glow(0);
  }
}

const reflectionPaint: Record<Car, readonly [number, number, number]> = {
  ternik: [0.83, 0.29, 0.16],
  orvane: [0.33, 0.50, 0.73],
  "cadrin-gt": [0.60, 0.20, 0.31],
  sorell: [0.63, 0.65, 0.54],
  ioneve: [0.20, 0.64, 0.60],
  goblin: [0.47, 0.52, 0.60],
  selva: [0.91, 0.60, 0.19],
  "vacum-gt": [0.32, 0.60, 0.53],
};

export function GarageStage({ index, position, wake, flat, fallback }: {
  index: number;
  position: RefObject<number>;
  wake: RefObject<() => void>;
  flat: boolean;
  fallback(): void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fail = useRef(fallback);
  fail.current = fallback;

  useLayoutEffect(() => {
    if (flat) return;
    const stage = canvas.current!;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    let renderer: GLRenderer;
    let camera: CameraRig;
    let span = 1, direction = 1;
    const travel = previewTravel();
    let lastPaint = -Infinity, lastPosition = NaN, dirty = true, angle = 0;
    let slots = garageSlots(position.current);
    let centre = Math.round(position.current);
    const meshes = garageMeshes();
    let models: ReturnType<typeof garageModels>;
    let parts: ReturnType<typeof models.show>;
    const frames = showcaseFrames(requestAnimationFrame, cancelAnimationFrame, () => {
      const width = stage.clientWidth, height = stage.clientHeight;
      if (!width || !height) return false;
      direction = getComputedStyle(stage).direction === "rtl" ? -1 : 1;
      span = Math.max(5.35, 3.12 * width / height);
      const view = { width, height };
      renderer.setView(view);
      // Cap the drawing buffer while keeping multisampling on the body seams.
      const pixelBudget = width < 700 ? 165_000 : 320_000;
      renderer.resize(width, height, Math.min(devicePixelRatio || 1, 960 / width, 620 / height,
        Math.sqrt(pixelBudget / (width * height))));
      camera = createPerspectiveCamera(view, {
        target: [0, 0.43, 0], distance: 11, pitch: 0.27, near: 5.8, far: 36,
        fov: 2 * Math.atan(span * height / width / 22),
      });
      dirty = true;
      return true;
    }, now => {
      const calm = preference.matches;
      const { place: at } = travel(position.current, now, calm);
      const moved = at !== lastPosition;
      // Follow every swipe frame. Idle rotation needs at most 30 paints per second.
      if (!moved && !dirty && now - lastPaint < 32) return !calm;
      if (!calm) angle = (angle + Math.min(now - lastPaint, 50) * 0.00058) % (Math.PI * 2);
      renderer.reducedMotion = calm;
      lastPaint = now;
      if (moved) {
        slots = garageSlots(at);
        lastPosition = at;
      }
      const nextCentre = Math.round(at);
      const changed = nextCentre !== centre || dirty;
      centre = nextCentre;
      if (changed) parts = models.show(slots.map(slot => slot.car));
      dirty = false;
      renderer.frame(() => {}, r => {
        r.begin(camera, look);
        if (changed) meshes.keep(r, slots, parts);
        docks(r);
        for (const { car, offset } of slots) {
          const edge = Math.min(1, Math.abs(offset));
          r.push();
          const yaw = 2.19 + (calm ? 0 : Math.sin(angle) * 0.52 * (1 - edge));
          const { angle: heading, place, size } = slotPose(offset, span * 0.72 * direction, yaw, 0.3, 0.25);
          r.translate(place, 0, -edge * 1.16);
          r.scale(size, size, size);
          r.material("satin", wetFloor);
          r.cylinder(0, -0.021, 0, 2.44, 0.032, [0.115, 0.144, 0.167, 1]);
          r.rotateY(heading);
          r.material("satin", reflectedCar);
          if (edge < 1) {
            const [red, green, blue] = reflectionPaint[car];
            r.box(0, -0.001, 0, 5.3, 0.002, 10, [red, green, blue, 0.99 * (1 - edge)]);
          }
          if (!meshes.draw(r, car)) drawCar(r, [0.28, 0.36, 0.41, 1], false, false, false);
          r.pop();
        }
      });
      return !calm;
    }, () => fail.current());
    const redraw = () => { dirty = true; frames.ask(); };
    try {
      renderer = new GLRenderer(stage, { theme: readTheme(true), view: { width: 1, height: 1 },
        reducedMotion: preference.matches, scene: GarageRenderer,
        onSimple: () => fail.current(),
        onLost: frames.onLost, onRestore: frames.onRestore });
    } catch {
      fail.current();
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
