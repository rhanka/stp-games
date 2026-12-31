// Le Grand Ressort wire format. This layout is independent of published courses and gear totals.
const prefix = 'R2.';
const paces = ['calme', 'normal', 'vif'];
// The v1 pilot slot is readable, but only the other four slots belong in a rollback projection.
const classic = ['etabli', 'horloge', 'train', 'boite'];
const records = 64 * 3;
const flags = records * 4;
const bytes = flags + 3;
const maxSteps = 2_160_000;
const timeMask = 0xff_ffff;

function json(raw: string) {
  try {
    return JSON.parse(raw) as { version?: unknown; best?: Record<string, unknown> } | null;
  } catch {
    return null;
  }
}

export const isRessortR2 = (raw?: string) => raw?.startsWith(prefix) ?? false;

export function newerRessortProgress(raw: string): boolean {
  if (Number(/^R(\d+)\./.exec(raw)?.[1]) > 2) return true;
  const version = /^\s*\{/.test(raw) ? json(raw)?.version : undefined;
  return typeof version === 'number' && Number.isInteger(version) && version > 1;
}

function read(raw: string): DataView | undefined {
  if (isRessortR2(raw)) {
    const payload = raw.slice(prefix.length);
    if (payload.length !== bytes / 3 * 4 || /[^A-Za-z0-9+/]/.test(payload)) return;
    const data = new DataView(Uint8Array.from(atob(payload), char => char.charCodeAt(0)).buffer);
    for (let offset = 0; offset < flags; offset += 4) {
      const steps = data.getUint32(offset, true) & timeMask;
      if (steps < 1 || steps > maxSteps) data.setUint32(offset, 0, true);
    }
    return data;
  }

  const parsed = json(raw);
  const best = parsed?.best;
  if (parsed?.version !== 1 || !best || typeof best !== 'object') return;
  const data = new DataView(new ArrayBuffer(bytes));
  function take(id: string, slot: number) {
    paces.forEach((pace, index) => {
      const entry = best?.[id + '/' + pace];
      if (!Array.isArray(entry) || entry.length !== 2) return;
      const [steps, gears] = entry;
      if (!Number.isInteger(steps) || steps < 1 || steps > maxSteps ||
          !Number.isInteger(gears) || gears < 0 || gears > 255) return;
      data.setUint32((slot * 3 + index) * 4, steps | (gears << 24), true);
    });
  }
  take('billet', 0);
  classic.forEach((id, index) => take(id, index * 2 + 1));
  return data;
}

const binary = (data: DataView) => prefix + btoa(String.fromCharCode(...new Uint8Array(data.buffer)));

function legacy(data: DataView): string | undefined {
  const best: Record<string, [number, number]> = {};
  classic.forEach((id, index) => {
    paces.forEach((pace, p) => {
      const entry = data.getUint32(((index * 2 + 1) * 3 + p) * 4, true);
      if (entry) best[id + '/' + pace] = [entry & timeMask, entry >>> 24];
    });
  });
  return Object.keys(best).length ? JSON.stringify({ version: 1, best }) : undefined;
}

export function ressortLegacyProgress(raw: string): string | undefined {
  const data = read(raw);
  return data && legacy(data);
}

export function ressortR2(raw: string): string | undefined {
  const data = read(raw);
  return data && (isRessortR2(raw) ? raw : binary(data));
}

/** Inputs with an unknown version stay in their own storage entry. Merge the readable records here. */
export function mergeRessortProgress(first: string, second: string): string | undefined {
  if (first === second) return first;
  const a = read(first), b = read(second);
  if (!a || !b) return a ? first : b ? second : undefined;
  for (let offset = 0; offset < flags; offset += 4) {
    const one = a.getUint32(offset, true), two = b.getUint32(offset, true);
    if (!one || !two) {
      a.setUint32(offset, one || two, true);
    } else {
      const steps = Math.min(one & timeMask, two & timeMask);
      const gears = Math.max(one >>> 24, two >>> 24);
      a.setUint32(offset, steps | (gears << 24), true);
    }
  }
  for (let offset = flags; offset < bytes; offset++) a.setUint8(offset, a.getUint8(offset) | b.getUint8(offset));
  // The shipping classic game still reads v1. Keep that shape while only classic v1 records exist.
  return isRessortR2(first) || isRessortR2(second) || a.getUint32(0) || a.getUint32(4) || a.getUint32(8) ? binary(a) : legacy(a);
}
