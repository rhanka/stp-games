import { arch, smooth } from '../motion';
import table from '../tables/magicien-d-oz';
import type { TableView } from './types';

export const EYES = [table.parts.p1, table.parts.p2, table.parts.p3];
export const direction = (view: Pick<TableView, 'on'>) => view.on('wind1') ? 1 : view.on('dew1') ? -1 : 0;
export const heel = (told: number) => told < 0 ? 0 : told >= 0.9 ? 1 : arch((told % 0.3) / 0.3);
export const wheat = (told: number) => Math.min(3, Math.floor(Math.max(0, told) / 0.3 + 0.00001));
export const arrived = (told: number) => smooth((told - 0.58) / 0.32);

export const country = ({ step, told }: Pick<TableView, 'step' | 'told'>) =>
  step === 0 || arrived(told) === 1 ? 0 : step === 3 ? 2 : 1;
