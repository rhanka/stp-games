import { half } from "../../gl3d/bake";
import { materialIndex, type Material } from "../../gl3d/materials";
import { MODEL_FLOATS, type Model } from "../../gl3d/scene";
import type { Renderer3D, Vec3 } from "../../gl3d/types";

const roadCredit = { author: "vinish.dev", source: "https://vinish.dev/free-3d-models/realistic-cars", class: "road" } as const;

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

type Car = keyof typeof cars;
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

export function rivalOf(car: Car): Car {
  const sameClass = carIds.filter((id) => cars[id].class === cars[car].class);
  return sameClass[(sameClass.indexOf(car) + 1) % sameClass.length];
}

/** Convert the quantised file into the renderer's baked vertex format. */
export function decodeCar(buffer: ArrayBuffer, atlas?: HTMLImageElement): Part[] {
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

async function download(car: Car, tier: Tier, cancelled?: AbortSignal) {
  const url = CAR_DIRECTORY + car + "-" + tierNames[tier];
  const timeout = AbortSignal.timeout(30_000);
  const signal = cancelled ? AbortSignal.any([cancelled, timeout]) : timeout;
  const geometry = async () => {
    const reply = await fetch(url + ".car", { signal });
    if (!reply.ok || !reply.body) throw new Error("Car download failed");
    return new Response(reply.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  };
  const texture = async () => {
    if (car !== "goblin") return;
    const image = new Image();
    image.src = url + ".webp";
    const abort = () => image.removeAttribute("src");
    signal.addEventListener("abort", abort, { once: true });
    try {
      await image.decode();
    } finally {
      signal.removeEventListener("abort", abort);
    }
    return image;
  };
  const [buffer, atlas] = await Promise.all([geometry(), texture()]);
  return decodeCar(buffer, atlas);
}

/** The small models fit in the visit's memory and are shared by the garage and the track. */
const lightModels = new Map<Car, Promise<Part[]>>();
function light(car: Car) {
  let result = lightModels.get(car);
  if (!result) {
    result = download(car, 0).catch((error) => {
      lightModels.delete(car);
      throw error;
    });
    lightModels.set(car, result);
  }
  return result;
}

export function carModels(car: Car, change = () => {}) {
  const loaded: (Part[] | undefined)[] = [];
  const tried = new Set<Tier>();
  const pending = new Set<Tier>();
  const controller = new AbortController();
  let disposed = false;
  return {
    want(tier: Tier) {
      if (tried.has(tier)) return;
      tried.add(tier);
      pending.add(tier);
      const result = tier === 0 ? light(car) : download(car, tier, controller.signal);
      void result.then((parts) => { if (!disposed) loaded[tier] = parts; }, () => {}).finally(() => {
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
      controller.abort();
      loaded.length = 0;
    },
  };
}

const prebuilt = () => {};

export function drawImported(r: Renderer3D, parts: readonly Part[], slot: string, travel = 0, steer = 0) {
  r.shadow(0, 0.044, 0, 2.58, 4.92);
  parts.forEach(({ pivot, model }, part) => {
    if (model.indices.length === 0) return;
    r.push();
    if (part >= 2) {
      r.translate(...pivot);
      if (part < 4) r.rotateY(-steer);
      r.rotateX(-travel / Math.max(0.2, pivot[1]));
    }
    r.still(slot + part, () => model, prebuilt, model, part === 1);
    r.pop();
  });
}
