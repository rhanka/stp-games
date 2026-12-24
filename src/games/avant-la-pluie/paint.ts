/** The colours of the garden, by day and in the evening. */
import { hex, mix } from '../../gl/color';
import type { Color } from '../../gl/types';

export const NIGHT = hex(0x1d2f4a);
export const toneOf = (dark: boolean) => (color: Color): Color => (dark ? mix(color, NIGHT, 0.42) : color);
export type Tone = ReturnType<typeof toneOf>;

export const GRASS = hex(0xa5cf6b);
export const ROW = hex(0xbfe08a);
/** Of a row under a full cloud. */
export const SHADE = hex(0x54783f);
export const TUFT = hex(0x7fb04d);
export const LEAF = hex(0x4f8a3c);
export const TRUNK = hex(0x8a5a38);
export const WHITE = hex(0xfdfcf7);
/** Of a full cloud. */
export const SLATE = hex(0x5b6b8a);
export const DROP = hex(0x1c6fc4);
export const EMPTY = hex(0xe9eef5);
export const WOOD = hex(0xc8935a);
export const PLANK = hex(0xb27f49);
export const INK = hex(0x2a211c);
export const SIGNAL = hex(0x66c2ff);
export const GOLD = hex(0xffc93c);
export const RED = hex(0xe0463c);
export const BLUE = hex(0x3a78c9);
export const CREAM = hex(0xfff3d6);
export const BROWN = hex(0x9a6440);
export const PINK = hex(0xf49ab5);
export const RAINBOW = [0xe5483f, 0xf5932e, 0xffd23f, 0x4fae52, 0x3a86d9, 0x8456b8].map(hex);
export const PETALS = [WHITE, GOLD, PINK];

/** Coat, then what is lighter: rabbit, bear, cat, duck. */
export const HELPERS = [[hex(0xefe6da), hex(0xf6b7c2)], [hex(0x8d5a36), hex(0xe2b98a)], [hex(0xf0943a), CREAM], [hex(0xffd84a), hex(0xf07f24)]] as const;
/** Their raincoats: each has its own too. */
export const COATS = [RED, BLUE, hex(0x7a4fb0), hex(0x2f8f5b)] as const;

export const cloudOf = (drops: number, full: number): Color => mix(WHITE, SLATE, Math.min(1, drops / full) * 0.95);
/** How much of a bead of a cloud is blue: a drop that the wind brings shows half its size one turn before. */
export const filledOf = (drops: number, bead: number, windy: boolean): number => Math.max(windy && Math.ceil(drops) === bead ? 0.5 : 0, Math.min(1, drops - bead));
export const rowColor = (row: number, drops: number, full: number): Color => mix(row % 2 ? ROW : mix(ROW, GRASS, 0.55), SHADE, Math.min(1, drops / full) * 0.62);
