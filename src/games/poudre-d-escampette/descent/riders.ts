import type { Color } from '../../../gl/types';
import foothills from './assets/alpine-near.webp';
import ridges from './assets/alpine-ridges.webp';
import boardFar from './assets/sacha-board-far.car';
import boardNear from './assets/sacha-board-near.car';
import skiFar from './assets/sacha-ski-far.car';
import skiNear from './assets/sacha-ski-near.car';

export const PANORAMA_ASSETS: readonly [string, string] = [ridges, foothills];

export type RiderId = 'sacha';

export interface RiderPalette {
  readonly pants: Color;
  readonly jacket: Color;
  readonly helmet: Color;
  readonly gear: Color;
}

export interface RiderAssets {
  readonly skis: { readonly near: string; readonly far: string };
  readonly board: { readonly near: string; readonly far: string };
}

/** A rider is one description and its asset files. Five more riders plug into this list later. */
export interface RiderSpec {
  readonly id: RiderId;
  readonly name: string;
  readonly style: 'freestyle' | 'racer' | 'retro' | 'minimal' | 'backcountry' | 'punk';
  readonly assets: RiderAssets;
  readonly palette: RiderPalette;
}

export const SACHA: RiderSpec = {
  id: 'sacha',
  name: 'Sacha',
  style: 'freestyle',
  assets: {
    skis: { near: skiNear, far: skiFar },
    board: { near: boardNear, far: boardFar },
  },
  palette: {
    pants: [0.13, 0.16, 0.26, 1],
    jacket: [0.88, 0.30, 0.39, 1],
    helmet: [0.30, 0.16, 0.31, 1],
    gear: [0.87, 0.96, 0.94, 1],
  },
};

export const RIDERS: readonly RiderSpec[] = [SACHA];

export const riderOf = (id?: string): RiderSpec => RIDERS.find((r) => r.id === id) ?? SACHA;
