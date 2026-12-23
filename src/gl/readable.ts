import type { Renderer } from './types';

/** `size` in logical units, or more when the screen makes it smaller than `least` CSS pixels: 12 for a text, 44 for what a thumb touches. */
export const readable = ({ pixels = 1 }: Pick<Renderer, 'pixels'>, size: number, least = 12): number => Math.max(size, least / pixels);
