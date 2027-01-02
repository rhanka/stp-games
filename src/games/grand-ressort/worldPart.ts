/** Preview-only world part contract and strict narrowing (not imported by the published classic game). */
import type { Renderer } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import type { Level, State } from '../../platform';
import type { WorldId } from './manifest';
import type { ToyLevel } from './toy';

/** Horizontal camera reveal bounds in world tiles, used for wide/upright parity. */
export type RevealBounds = readonly [left: number, right: number];

/** Localised copy carried inside a world part (extracted per language by the build once promoted to parts/). */
export interface WorldTexts {
  readonly world: string;
  readonly courses: Readonly<Record<string, string>>;
  readonly beats: readonly [entry: string, mid: string, end: string];
}

export interface WorldSlot {
  readonly slot: number;
  readonly id: string;
  readonly revision: number;
  readonly level: () => ToyLevel;
}

/** Typed world part descriptor: carries no mutable global registration. */
export interface WorldPart {
  readonly id: WorldId;
  readonly revision: number;
  readonly slots: readonly WorldSlot[];
  readonly texts: WorldTexts;
  readonly flat?: (r: Renderer, level: Level, state: State, px: (x: number) => number, py: (y: number) => number, tile: number, bounds?: RevealBounds) => void;
  readonly solid?: (r: Renderer3D, level: Level, state: State, eye: number, half: number, bounds?: RevealBounds) => void;
}

/** Narrows an untrusted `ctx.part` against the expected world id and revision. Returns null on mismatch. */
export function narrowPart(part: unknown, id: WorldId, revision: number): WorldPart | null {
  if (!part || typeof part !== 'object') return null;
  const candidate = part as Partial<WorldPart>;
  if (candidate.id !== id || candidate.revision !== revision || !Array.isArray(candidate.slots) || !candidate.texts) return null;
  return candidate as WorldPart;
}
