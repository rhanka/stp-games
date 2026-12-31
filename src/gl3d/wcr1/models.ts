import { half } from "../bake";
import { materialIndex, type Material } from "../materials";
import { MODEL_FLOATS, type Model } from "../scene";
import type { Vec3 } from "../types";
import { MAX_MODEL_JOINTS } from "./atlasShaders";

export type Tier = 0 | 1 | 2;
export interface ModelPart { pivot: Vec3; model: Model }
const surfaces: readonly Material[] = ["satin", "matte", "rubber", "enamel", "steel", "glass", "ceramic"];

/** Convert the quantised file into the renderer's baked vertex format. */
export function decodeModel(buffer: ArrayBuffer, atlas?: ImageBitmap): ModelPart[] {
  const bytes = new Uint8Array(buffer);
  const data = new DataView(buffer);
  const header = bytes.length >= 8 ? data.getUint32(0) : 0;
  const extended = header === 0x57435232;
  if (!extended && header !== 0x57435231) throw new Error("Invalid model header");
  // WCR1 cars always have six slots. WCR2 keeps those slots and appends machine-specific parts.
  const slots = extended ? bytes[6] : 6;
  if (slots < 6 || slots > MAX_MODEL_JOINTS + 1) throw new Error("Invalid model slot count");
  const paletteSize = bytes[4];
  const mapped = bytes[5] === 1;
  const stride = mapped ? 14 : 10;
  const palette = [];
  let from = 8;
  for (let i = 0; i < paletteSize; i++, from += 8) {
    const surface = surfaces[bytes[from + 4]];
    if (!surface) throw new Error("Invalid model material");
    palette.push({
      color: bytes.subarray(from, from + 4),
      surface: half(materialIndex(surface)),
      glow: half(bytes[from + 5] / 64),
      mapped: (bytes[from + 6] & 1) !== 0,
      paint: (bytes[from + 6] & 2) !== 0,
      brake: bytes[from + 7] > 0,
    });
  }
  const parts: ModelPart[] = [];
  for (let part = 0; part < slots; part++) {
    if (from + 20 > bytes.length) throw new Error("Invalid model part");
    const pivot: Vec3 = [data.getFloat32(from, true), data.getFloat32(from + 4, true), data.getFloat32(from + 8, true)];
    const count = data.getUint32(from + 12, true);
    const elements = data.getUint32(from + 16, true);
    const small = count <= 65535;
    const indexSize = small ? 2 : 4;
    from += 20;
    if (from + count * stride + elements * indexSize > bytes.length || elements % 3 !== 0) throw new Error("Invalid model part");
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
      if (!material) throw new Error("Invalid model vertex");
      packed.set(material.color, v * 4 + 20);
      halves[v * 2 + 12] = material.surface;
      halves[v * 2 + 14] = material.glow;
      if (material.brake) packed[v * 4 + 19] = 127;
      if (mapped && material.mapped) {
        halves[v * 2 + 16] = half(data.getUint16(from + 10, true) / 65535);
        halves[v * 2 + 17] = half(data.getUint16(from + 12, true) / 65535);
        halves[v * 2 + 19] = half(material.paint ? -3 : -1);
      }
    }
    const indices = new Uint32Array(elements);
    for (let i = 0; i < elements; i++, from += indexSize) {
      const index = small ? data.getUint16(from, true) : data.getUint32(from, true);
      if (index >= count) throw new Error("Invalid model index");
      indices[i] = index;
    }
    parts.push({ pivot, model: { vertices, indices, atlas } });
  }
  if (from !== bytes.length) throw new Error("Unexpected model data");
  return parts;
}


export interface ModelFiles { mesh: string; atlas?: string }

const atlases = new Map<string, Promise<ImageBitmap>>();

function readAtlas(url: string, request: (url: string) => Promise<Response>) {
  const found = atlases.get(url);
  if (found) return found;
  const pending = request(url)
    .then(reply => reply.blob())
    .then(blob => createImageBitmap(blob, { premultiplyAlpha: "none" }))
    .catch(error => {
      if (atlases.get(url) === pending) atlases.delete(url);
      throw error;
    });
  atlases.set(url, pending);
  if (atlases.size > 4) atlases.delete(atlases.keys().next().value!);
  return pending;
}

async function downloadModel({ mesh, atlas: image }: ModelFiles): Promise<ModelPart[]> {
  const signal = AbortSignal.timeout(30_000);
  const request = async (url: string) => {
    const reply = await fetch(url, { signal });
    if (!reply.ok || !reply.body) throw new Error("Model download failed");
    return reply;
  };
  const [buffer, atlas] = await Promise.all([
    request(mesh).then((reply) => new Response(reply.body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()),
    image ? readAtlas(image, request) : undefined,
  ]);
  return decodeModel(buffer, atlas);
}

/** Share in-flight downloads and keep recent decoded tiers within a 24 MiB budget. */
const MAX_DECODED = 24 * 1024 * 1024;
const decoded = new Map<string, { parts: ModelPart[]; bytes: number }>();
const downloads = new Map<string, Promise<ModelPart[]>>();
let decodedBytes = 0;

function cached(key: string) {
  const model = decoded.get(key);
  if (model) {
    decoded.delete(key);
    decoded.set(key, model);
  }
  return model;
}

function load(file: ModelFiles, key: string) {
  let result = downloads.get(key);
  if (!result) {
    result = downloadModel(file).then((parts) => {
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

export function modelTiers(files: (tier: Tier) => ModelFiles, change = () => {}, downloaded = (_file: ModelFiles, _tier: Tier) => {}) {
  const loaded: (ModelPart[] | undefined)[] = [];
  const pending = new Set<Tier>();
  let disposed = false;
  return {
    want(tier: Tier) {
      if (disposed || loaded[tier] || pending.has(tier)) return;
      const file = files(tier);
      const key = JSON.stringify([file.mesh, file.atlas]);
      const show = (parts: ModelPart[]) => { if (!disposed) loaded[tier] = parts; };
      const model = cached(key);
      if (model) {
        show(model.parts);
        return;
      }
      pending.add(tier);
      void load(file, key).then((parts) => { downloaded(file, tier); show(parts); }, () => {}).finally(() => {
        pending.delete(tier);
        if (!disposed) change();
      });
    },
    best(tier: Tier, exact = false): ModelPart[] | undefined {
      if (exact) return loaded[tier];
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
