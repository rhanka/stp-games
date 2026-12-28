import { half } from "../../gl3d/bake";
import { materialIndex, type Material } from "../../gl3d/materials";
import { MODEL_FLOATS, type Model } from "../../gl3d/scene";
import type { Renderer3D, Vec3 } from "../../gl3d/types";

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
export type Tier = 0 | 1 | 2;
interface Part { pivot: Vec3; model: Model }
const tierNames = ["low", "medium", "high"] as const;
const surfaces: readonly Material[] = ["satin", "matte", "rubber", "enamel", "steel", "glass", "ceramic"];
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

/** Convert the quantised file into the renderer's baked vertex format. */
export function decodeCar(buffer: ArrayBuffer, atlas?: ImageBitmap): Part[] {
  const bytes = new Uint8Array(buffer);
  const data = new DataView(buffer);
  if (bytes.length < 8 || data.getUint32(0) !== 0x57435231) throw new Error("Invalid car header");
  const paletteSize = bytes[4];
  const mapped = bytes[5] === 1;
  const stride = mapped ? 14 : 10;
  const palette = [];
  let from = 8;
  for (let i = 0; i < paletteSize; i++, from += 8) {
    const surface = surfaces[bytes[from + 4]];
    if (!surface) throw new Error("Invalid car material");
    palette.push({
      color: bytes.subarray(from, from + 4),
      surface: half(materialIndex(surface)),
      glow: half(bytes[from + 5] / 64),
      mapped: bytes[from + 6] > 0,
      brake: bytes[from + 7] > 0,
    });
  }
  const parts: Part[] = [];
  for (let part = 0; part < 6; part++) {
    const pivot: Vec3 = [data.getFloat32(from, true), data.getFloat32(from + 4, true), data.getFloat32(from + 8, true)];
    const count = data.getUint32(from + 12, true);
    const elements = data.getUint32(from + 16, true);
    const small = count <= 65535;
    const indexSize = small ? 2 : 4;
    from += 20;
    if (from + count * stride + elements * indexSize > bytes.length || elements % 3 !== 0) throw new Error("Invalid car part");
    const vertices = new Float32Array(count * MODEL_FLOATS);
    const packed = new Uint8Array(vertices.buffer);
    const halves = new Uint16Array(vertices.buffer);
    for (let i = 0; i < count; i++, from += stride) {
      const v = i * MODEL_FLOATS;
      for (let axis = 0; axis < 3; axis++) {
        vertices[v + axis] = data.getInt16(from + axis * 2, true) / 8192;
        packed[v * 4 + 12 + axis] = packed[v * 4 + 16 + axis] = bytes[from + 6 + axis];
      }
      const material = palette[bytes[from + 9]];
      if (!material) throw new Error("Invalid car vertex");
      packed.set(material.color, v * 4 + 20);
      halves[v * 2 + 12] = material.surface;
      halves[v * 2 + 14] = material.glow;
      if (material.brake) packed[v * 4 + 19] = 127;
      if (mapped && material.mapped) {
        halves[v * 2 + 16] = half(data.getUint16(from + 10, true) / 65535);
        halves[v * 2 + 17] = half(data.getUint16(from + 12, true) / 65535);
        halves[v * 2 + 19] = half(-1);
      }
    }
    const indices = new Uint32Array(elements);
    for (let i = 0; i < elements; i++, from += indexSize) {
      const index = small ? data.getUint16(from, true) : data.getUint32(from, true);
      if (index >= count) throw new Error("Invalid car index");
      indices[i] = index;
    }
    parts.push({ pivot, model: { vertices, indices, atlas } });
  }
  if (from !== bytes.length) throw new Error("Unexpected car data");
  return parts;
}

async function readAtlas(reply: Response) {
  return createImageBitmap(await reply.blob(), { premultiplyAlpha: "none" });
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

async function download(car: Car, tier: Tier): Promise<Part[]> {
  const stem = CAR_DIRECTORY + carStem(car, tier);
  const signal = AbortSignal.timeout(30_000);
  const request = async (suffix: string) => {
    const reply = await fetch(stem + suffix, { signal });
    if (!reply.ok || !reply.body) throw new Error("Car download failed");
    return reply;
  };
  const [buffer, atlas] = await Promise.all([
    request(".car").then((reply) => new Response(reply.body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()),
    car === "goblin" ? request(".webp").then(readAtlas) : undefined,
  ]);
  const parts = decodeCar(buffer, atlas);
  if (tier === 0) {
    try {
      const base = globalThis.location?.href;
      if (base) {
        noteCarDownload(new URL(stem + ".car", base).href);
        if (car === "goblin") noteCarDownload(new URL(stem + ".webp", base).href);
      }
    } catch {
      // Without an address to name, the worker keeps the car when it sees the download itself.
    }
  }
  return parts;
}

/** Share in-flight downloads and keep recent decoded tiers within a 24 MiB budget. */
const MAX_DECODED = 24 * 1024 * 1024;
const decoded = new Map<string, { parts: Part[]; bytes: number }>();
const downloads = new Map<string, Promise<Part[]>>();
let decodedBytes = 0;

function cached(key: string) {
  const model = decoded.get(key);
  if (model) {
    decoded.delete(key);
    decoded.set(key, model);
  }
  return model;
}

function load(car: Car, tier: Tier, key: string) {
  let result = downloads.get(key);
  if (!result) {
    result = download(car, tier).then((parts) => {
      const atlas = parts[0].model.atlas;
      const initial = (atlas ? atlas.width * atlas.height * 4 : 0);
      const bytes = parts.reduce((size, { model }) => size + model.vertices.byteLength + model.indices.byteLength, initial);
      const model = { parts, bytes };
      decoded.set(key, model);
      decodedBytes += bytes;
      for (const [oldest, model] of decoded) {
        if (decodedBytes <= MAX_DECODED) break;
        decoded.delete(oldest);
        decodedBytes -= model.bytes;
      }
      return parts;
    }).finally(() => downloads.delete(key));
    downloads.set(key, result);
  }
  return result;
}

export function carModels(car: Car, change = () => {}) {
  const loaded: (Part[] | undefined)[] = [];
  const tried = new Set<Tier>();
  const pending = new Set<Tier>();
  let disposed = false;
  return {
    want(tier: Tier) {
      if (disposed || tried.has(tier)) return;
      tried.add(tier);
      const key = car + ":" + tier;
      const show = (parts: Part[]) => { if (!disposed) loaded[tier] = parts; };
      const model = cached(key);
      if (model) {
        show(model.parts);
        return;
      }
      pending.add(tier);
      void load(car, tier, key).then(show, () => {}).finally(() => {
        pending.delete(tier);
        if (!disposed) change();
      });
    },
    best(tier: Tier): Part[] | undefined {
      for (let i = tier; i >= 0; i--) if (loaded[i]) return loaded[i];
      return undefined;
    },
    pending(tier: Tier) { return pending.has(tier); },
    dispose() {
      disposed = true;
      loaded.length = 0;
    },
  };
}

const prebuilt = () => {};

export function drawImported(r: Renderer3D, parts: readonly Part[], slot: string, travel = 0, steer = 0, brake = false, mix = 0) {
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
