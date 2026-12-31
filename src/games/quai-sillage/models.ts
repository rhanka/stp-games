import type { Renderer3D } from "../../gl3d/types";
import { modelTiers, type ModelPart, type Tier } from "../../gl3d/wcr1/models";

export { decodeModel as decodeCar, type Tier } from "../../gl3d/wcr1/models";

const roadCredit = { author: "vinish.dev", source: "https://vinish.dev/free-3d-models/", class: "road" } as const;

export const cars = {
  ternik: { name: "Ternik", title: "Hot Hatchback", ...roadCredit },
  orvane: { name: "Orvane", title: "Sport Sedan", ...roadCredit },
  "cadrin-gt": { name: "Cadrin GT", title: "Grand Tourer", ...roadCredit },
  sorell: { name: "Sorell", title: "Executive Sedan", ...roadCredit },
  ioneve: { name: "Ioneve", title: "Electric Fastback", ...roadCredit },
  goblin: { name: "Goblin", title: "Fictional supercar - V12 Goblin", author: "ollitei", source: "https://sketchfab.com/3d-models/fictional-supercar-v12-goblin-0a20e49ad5774d778567cb5c3f345786", class: "prototype" },
  selva: { name: "Selva", title: "Selva Hypercar concept by Max Hordin 2019", author: "Max Hordin", source: "https://sketchfab.com/3d-models/selva-hypercar-concept-by-max-hordin-2019-e426a6e57b364b3fa6c29775c72cac05", class: "prototype" },
  "vacum-gt": { name: "Vacum GT", title: "vacum gt", author: "MZdesignart", source: "https://sketchfab.com/3d-models/vacum-gt-2b4231d8c4bf405893e3f7385e69e9be", class: "prototype" },
} as const;

export type Car = keyof typeof cars;
export const carIds = Object.keys(cars) as readonly Car[];
export const defaultCar: Car = "ternik";
const tierNames = ["low", "medium", "high"] as const;
export const CAR_DIRECTORY = "./race-cars/v3/";

export function carOf(choice: string | undefined): Car {
  return choice && Object.hasOwn(cars, choice) ? choice as Car : defaultCar;
}

export function rivalOf(car: Car, index = 0): Car {
  const sameClass = carIds.filter((id) => cars[id].class === cars[car].class);
  const same = (sameClass.indexOf(car) + 1 + index) % sameClass.length;
  if (index < sameClass.length - 1) return sameClass[same];
  return carIds.find((id) => cars[id].class !== cars[car].class)!;
}

export function carStem(car: Car, tier: Tier): string {
  const name = tier === 0 && (car === "goblin" || car === "vacum-gt") ? "light" : tierNames[tier];
  return car + "-" + name;
}

/** Light cars downloaded here, by address: named to the worker, which keeps them for offline play even when this page was not controlled yet. */
const downloadedCars = new Set<string>();
let carListener = false;

function keepDownloadedCars() {
  const workers = (globalThis.navigator as (Navigator & { serviceWorker?: ServiceWorkerContainer }) | undefined)?.serviceWorker;
  workers?.controller?.postMessage({ cars: [...downloadedCars] });
}

export function noteCarDownload(url: string) {
  if (downloadedCars.has(url)) return;
  downloadedCars.add(url);
  const workers = (globalThis.navigator as (Navigator & { serviceWorker?: ServiceWorkerContainer }) | undefined)?.serviceWorker;
  if (!carListener && workers?.addEventListener) {
    carListener = true;
    workers.addEventListener("controllerchange", keepDownloadedCars);
  }
  if (workers?.controller) keepDownloadedCars();
}

export function carModels(car: Car, change = () => {}) {
  return modelTiers((tier) => {
    const stem = CAR_DIRECTORY + carStem(car, tier);
    return { mesh: stem + ".car", atlas: car === "goblin" ? stem + ".webp" : undefined };
  }, change, ({ mesh, atlas }, tier) => {
    if (tier !== 0) return;
    try {
      const base = globalThis.location?.href;
      if (base) {
        noteCarDownload(new URL(mesh, base).href);
        if (atlas) noteCarDownload(new URL(atlas, base).href);
      }
    } catch {
      // Without an address to name, the worker keeps the car when it sees the download itself.
    }
  });
}

const prebuilt = () => {};

export function drawImported(r: Renderer3D, parts: readonly ModelPart[], slot: string, travel = 0, steer = 0, brake = false, mix = 0) {
  if (mix >= 0 && mix < 1) r.shadow(0, 0.044, 0, 2.58, 4.92);
  parts.forEach(({ pivot, model }, part) => {
    if (model.indices.length === 0) return;
    r.push();
    if (part >= 2) {
      r.translate(...pivot);
      if (part < 4) r.rotateY(-steer);
      r.rotateX(-travel / Math.max(0.2, pivot[1]));
    }
    // RaceRenderer reads the instance seed as a signed blend threshold and a brake flag.
    r.material("satin", mix + (brake && part === 0 ? 3 : 0));
    r.still(slot + part, () => model, prebuilt, model, part === 1);
    r.pop();
  });
}
