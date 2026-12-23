/** The options of a rounded box. They are kept, so that a frame of the game makes no object: a drawing has a few sizes, always the same. */
const kept = new Map<number, { radius: number; stroke?: number }>();

export function roundOf(radius: number, stroke = 0): { radius: number; stroke?: number } {
  const key = radius * 1000 + stroke;
  let options = kept.get(key);
  if (!options) kept.set(key, (options = stroke ? { radius, stroke } : { radius }));
  return options;
}
