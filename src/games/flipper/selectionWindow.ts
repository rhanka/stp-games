import { READY } from './tables/ready';

export const tableIndex = (id: string | undefined) => Math.max(0, READY.findIndex(({ value }) => value === id));

/** Neighbours first so that the centre is drawn over them. There is no wrap. */
export function tableSlots(position: number) {
  const middle = Math.round(position);
  return [middle - 1, middle + 1, middle].filter(index => index >= 0 && index < READY.length);
}

/** Drop the chooser's references when a table leaves, even if its file is still coming. */
export function previewWindow<T>(read: (index: number) => T | undefined, load: (index: number) => Promise<T | undefined>,
  wake: () => void, reload = load) {
  const visible = new Map<number, { value?: T }>();
  function request(index: number, ask: typeof load) {
    const entry = { value: read(index) };
    visible.set(index, entry);
    if (entry.value !== undefined) return;
    void ask(index).then(value => {
      if (visible.get(index) !== entry) return;
      entry.value = value;
      if (value !== undefined) wake();
    }, () => {});
  }
  return {
    keep(indices: readonly number[]) {
      for (const index of visible.keys()) if (!indices.includes(index)) visible.delete(index);
      // Give the table in the middle first claim on the loader.
      for (const index of [...indices].reverse()) {
        if (!visible.has(index)) request(index, load);
      }
    },
    get(index: number) {
      const entry = visible.get(index);
      return entry && (entry.value ??= read(index));
    },
    retry() {
      for (const [index, entry] of visible) if (entry.value === undefined) request(index, reload);
      wake();
    },
    dispose: () => visible.clear(),
  };
}
