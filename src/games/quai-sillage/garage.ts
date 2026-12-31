import type { Model } from "../../gl3d/scene";
import type { ModelPart } from "../../gl3d/wcr1/models";
import type { Renderer3D } from "../../gl3d/types";
import { carIds, carModels, cars, drawImported, rivalOf, type Car } from "./models";
import { texts } from "./texts";

export function roadType(car: Car) {
  return Object.hasOwn(texts.roadTypes, car)
    ? texts.roadTypes[car as keyof typeof texts.roadTypes]
    : texts.prototypeType;
}

export const modelLicence = "https://creativecommons.org/licenses/by/4.0/";

export function modelCredits() {
  const sources = new Map<string, string[]>();
  for (const id of carIds) {
    const { title, author, source } = cars[id];
    const titles = sources.get(source) ?? [];
    titles.push(`“${title}” ${texts.by} ${author}`);
    sources.set(source, titles);
  }
  return [
    ...Array.from(sources, ([href, labels]) => ({ href, text: `${labels.join(" · ")} · ${texts.modified} · CC BY 4.0` })),
    { href: modelLicence, text: "CC BY 4.0" },
  ];
}

export function creditsFor(car: Car) {
  const roles = new Map<Car, string>([[car, texts.player]]);
  for (let index = 0; index < 3; index++) roles.set(rivalOf(car, index), `${texts.rival} ${index + 1}`);
  if (!roles.has("goblin")) roles.set("goblin", texts.cover);
  return [...new Set([...roles.keys(), ...carIds])].map(id => ({ id, role: roles.get(id) }));
}

/** Three slots around the moving centre, in draw order (the centre goes last). */
export function garageSlots(position: number) {
  const centre = Math.round(position);
  return [centre - 1, centre + 1, centre].map(slot => ({
    car: carIds[(slot + carIds.length) % carIds.length],
    offset: slot - position,
  }));
}

/** The loader shares a bounded decoded cache with the race. Only visible cars have live handles here. */
export function garageModels(wake: () => void, load = carModels) {
  const models = new Map<Car, ReturnType<typeof carModels>>();
  return {
    show(cars: readonly Car[]) {
      for (const [id, model] of models) {
        if (cars.includes(id)) continue;
        model.dispose();
        models.delete(id);
      }
      return cars.map(id => {
        let model = models.get(id);
        if (!model) {
          model = load(id, wake);
          models.set(id, model);
          model.want(0);
        }
        return model.best(0);
      });
    },
    dispose() {
      for (const model of models.values()) model.dispose();
      models.clear();
    },
  };
}

const emptyModel: Model = { vertices: new Float32Array(), indices: new Uint32Array() };
const noGeometry = () => {};
const emptyGeometry = () => emptyModel;

/** Replace only the stills that have left the visible window. The replacement carries no geometry. */
export function garageMeshes() {
  let visible = new Map<Car, readonly ModelPart[]>();
  const prefix = (car: Car) => "garage-" + car + "-";
  return {
    keep(r: Renderer3D, slots: readonly ReturnType<typeof garageSlots>[number][], parts: ReturnType<ReturnType<typeof garageModels>["show"]>) {
      const next = new Map<Car, readonly ModelPart[]>();
      slots.forEach(({ car }, i) => {
        const model = parts[i];
        if (model) next.set(car, model);
      });
      for (const [car, model] of visible) {
        if (next.has(car)) continue;
        model.forEach(({ model }, part) => {
          if (model.indices.length) r.still(prefix(car) + part, emptyGeometry, noGeometry, emptyModel, part === 1);
        });
      }
      visible = next;
    },
    draw(r: Renderer3D, car: Car) {
      const model = visible.get(car);
      if (model) drawImported(r, model, prefix(car));
      return model !== undefined;
    },
  };
}
