import { carIds, carModels, rivalOf, type Car } from "./models";
import { texts } from "./texts";

export function roadType(car: Car) {
  return Object.hasOwn(texts.roadTypes, car)
    ? texts.roadTypes[car as keyof typeof texts.roadTypes]
    : texts.prototypeType;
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
