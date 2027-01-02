import { since, smooth } from '../motion';
import table from '../tables/momotaro';
import type { TableView } from './types';

export const COMPANIONS = ['dog', 'monkey', 'bird'] as const;
export const CUPS = COMPANIONS.map((id) => ({ id, ...table.parts[id] }));
export const GATE = table.parts.gate.p;
export const PEACH = table.parts.peach.at;
export const CHEST = table.parts.chest.at;

type Moment = Pick<TableView, 'step' | 'since' | 'told' | 'left'>;
export const peachOpen = (view: Moment) => smooth(since(view, 0) / 0.45);
export const gateDown = (view: Moment) => smooth(since(view, 2) / 0.32);
export const home = (view: Moment) => smooth(view.told / 0.7);
export const leafOpen = (view: Moment & Partial<Pick<TableView, 'reached'>>, id: typeof COMPANIONS[number]) => {
  if (!view.step || (view.step === 1 && view.left(id))) return 0;
  return smooth((view.reached?.(id) ?? Infinity) / 0.36);
};

/** The first dash is outside the cup; the last points along the physical release. */
export const RELEASES = CUPS.map(({ at: [x, z], out: [dx, dz], r }) => {
  const length = Math.hypot(dx, dz);
  return Array.from({ length: 3 }, (_, i) => {
    const at = (distance: number) => [x + (distance * dx) / length, z + (distance * dz) / length] as const;
    return [at(r + 0.11 + i * 0.21), at(r + 0.23 + i * 0.21)] as const;
  });
});
