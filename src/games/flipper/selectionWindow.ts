import { READY } from './tables/ready';

export const tableIndex = (id: string | undefined) => Math.max(0, READY.findIndex(({ value }) => value === id));

/** Neighbours first so that the centre is drawn over them. There is no wrap. */
export function tableSlots(position: number) {
  const middle = Math.round(position);
  return [middle - 1, middle + 1, middle].filter(index => index >= 0 && index < READY.length);
}

/** Drop the chooser's references when a table leaves, even if its file is still coming. */
export function previewWindow<T>(read: (index: number) => T | undefined, load: (index: number) => Promise<T | undefined>, wake: () => void) {
  const visible = new Map<number, { value?: T }>();
  return {
    keep(indices: readonly number[]) {
      for (const index of visible.keys()) if (!indices.includes(index)) visible.delete(index);
      // Give the table in the middle first claim on the loader.
      for (const index of [...indices].reverse()) {
        if (visible.has(index)) continue;
        const entry = { value: read(index) };
        visible.set(index, entry);
        if (entry.value === undefined) void load(index).then(value => {
          if (visible.get(index) !== entry) return;
          entry.value = value;
          wake();
        }, () => {});
      }
    },
    get: (index: number) => visible.get(index)?.value,
    dispose: () => visible.clear(),
  };
}
