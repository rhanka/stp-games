export const fields = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

export function decode(text?: string | null) {
  try {
    return fields(JSON.parse(text ?? ''));
  } catch {
    return {};
  }
}

export const newer = (version: unknown, supported: number) =>
  typeof version === 'number' && Number.isInteger(version) && version > supported;

export const profileOf = (root: ReturnType<typeof fields>) => fields(fields(root.profiles).default);
export const withProfile = (root: ReturnType<typeof fields>, data: ReturnType<typeof fields>) =>
  ({ ...root, profiles: { ...fields(root.profiles), default: { ...profileOf(root), ...data } } });

export function tryStorage<T>(use: () => T): T | undefined {
  try {
    return use();
  } catch {
    return undefined;
  }
}
