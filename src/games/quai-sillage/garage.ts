import { signal } from "@preact/signals";
import type { ShowcaseSpec, ShowcaseView } from "../../core/contract";
import { createPerspectiveCamera, type CameraRig } from "../../gl3d/camera";
import type { SceneLook } from "../../gl3d/types";
import { drawCar } from "./car";
import { carModels, carOf, cars, drawImported, rivalOf } from "./models";
import { texts } from "./texts";
import "./garage.css";

export const garage: ShowcaseSpec = { option: "voiture", rows: ["qualite", "niveau", "aide"], labelRows: true, spinRadPerSec: 0.3 };

const look: SceneLook = {
  set: "wake-garage", whole: true, shadows: 0, ambient: 0.78,
  mood: {
    key: { direction: [0.55, 0.75, -0.36], color: [1.03, 1.03, 1.09], soft: 0.10 },
    sky: [0.52, 0.63, 0.74], bounce: [0.24, 0.24, 0.33], shadow: 0,
    occlusion: { radius: 0, strength: 0 },
    exposure: 1, saturation: 1.04, vignette: 0.10, shine: 0.15,
    window: { direction: [0.25, 0.92, -0.32], outer: 0.67, inner: 0.91, color: [1.25, 1.36, 1.45] },
    rim: { direction: [-0.6, 0.45, 0.65], color: [0.49, 0.63, 0.95] },
    backdrop: { top: [0.025, 0.048, 0.092], middle: [0.075, 0.12, 0.19], bottom: [0.037, 0.067, 0.105], horizon: 0.61 },
  },
};

export function createGarage(): ShowcaseView {
  const changed = signal(0);
  let selected: ReturnType<typeof carOf> | undefined;
  let models: ReturnType<typeof carModels> | undefined;
  let camera: CameraRig | undefined;
  return {
    changed,
    describe(options) {
      const value = carOf(options.voiture);
      const credits = [[value, texts.player] as const,
        ...[0, 1, 2].map((index) => [rivalOf(value, index), `${texts.rival} ${index + 1}`] as const)];
      if (!credits.some(([id]) => id === "goblin")) credits.push(["goblin", texts.cover]);
      return { value, credits: credits.map(([id, role]) => ({
        ...cars[id], role, by: texts.by, licence: "https://creativecommons.org/licenses/by/4.0/", changes: texts.modified,
      })) };
    },
    draw3d(r, options, angle) {
      const value = carOf(options.voiture);
      if (selected !== value || !models) {
        selected = value;
        models?.dispose();
        models = carModels(value, () => changed.value++);
        models.want(0);
      }
      const { width, height } = r;
      if (camera?.views[0].area.width !== width || camera.views[0].area.height !== height) {
        // Fit the whole car across the turntable at phone and desktop widths.
        const span = Math.max(2.9, 6.6 * height / width);
        camera = createPerspectiveCamera({ width, height }, {
          pitch: 0.24, target: [0, 0.53, 0], distance: 10, fov: 2 * Math.atan(span / 20), yaw: Math.PI,
        });
      }
      r.begin(camera, look);
      r.material("matte");
      r.cylinder(0, -0.055, 0, 2.57, 0.1, [0.16, 0.22, 0.31, 1]);
      r.push();
      r.rotateY(angle);
      const model = models.best(0);
      if (model) drawImported(r, model, "garage");
      else drawCar(r, [0.28, 0.51, 0.62, 1], false, false, false);
      r.pop();
    },
    draw2d(r, options) {
      r.clear([0.075, 0.12, 0.19, 1]);
      r.text(cars[carOf(options.voiture)].name, r.width / 2, r.height / 2, 25, [0.95, 0.97, 1, 1]);
    },
    dispose() { models?.dispose(); },
  };
}
