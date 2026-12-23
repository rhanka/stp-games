/**
 * Drawing options written again at each call, so that a frame makes no object. A renderer reads them at once and never keeps them:
 * give them straight to a call, never to a variable.
 */
import type { RectOptions, TextOptions } from '../../gl/types';

const filled: RectOptions = { radius: 0 };
const turned: RectOptions = { radius: 0, rotation: 0 };
const outlined: RectOptions = { radius: 0, stroke: 0 };
const circled = { stroke: 0 };

export const rounded = (radius: number): RectOptions => {
  filled.radius = radius;
  return filled;
};
export const rotated = (radius: number, rotation: number): RectOptions => {
  turned.radius = radius;
  turned.rotation = rotation;
  return turned;
};
export const outline = (radius: number, stroke: number): RectOptions => {
  outlined.radius = radius;
  outlined.stroke = stroke;
  return outlined;
};
export const ring = (stroke: number): { stroke: number } => {
  circled.stroke = stroke;
  return circled;
};

export const BOLD: TextOptions = { weight: 'bold' };
export const BOLD_LEFT: TextOptions = { weight: 'bold', align: 'left' };
export const LEFT: TextOptions = { align: 'left' };
