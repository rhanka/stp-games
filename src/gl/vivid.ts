import type { Color, Theme } from './types';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
const DAY = [0x4e79a7, 0xf28e2b, 0xe15759, 0x76b7b2, 0x59a14f, 0xedc948, 0xb07aa1, 0xff9da7].map(hex) as unknown as Theme['vivid'];
const EVENING = [0x5386ac, 0xe89b3e, 0xea6a68, 0x5abab9, 0x53af65, 0xe8c35a, 0xaa7bb5, 0xfa969f].map(hex) as unknown as Theme['vivid'];

const SKY = [hex(0xcbe4ee), hex(0x1d2e4b)] as const;

/** The air above a garden, a road or a maze: blue in both lights, where the paper of the pages is brown in the evening. */
export const skyOf = (dark: boolean): Color => SKY[dark ? 1 : 0];

/** The colours of the things of a scene: lighter than those of the pieces, which have to stand out on ivory. */
export const vividOf = (dark: boolean): Theme['vivid'] => (dark ? EVENING : DAY);
