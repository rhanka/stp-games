import { hex } from '../../gl/color';
import type { Age } from '../../core/ages';
import type { Material } from '../../gl3d/materials';

export const VESSELS = [
  'hero', 'skiff', 'dinghy', 'punt', 'launch', 'canoe', 'rib',
  'barge', 'trawler', 'cruiser_sail', 'river_cruiser',
] as const;
export type Vessel = typeof VESSELS[number];

export interface BoatLook {
  id: string;
  name: string;
  ages: readonly Age[];
  proportions: { length: number; beam: number; sheer: number; gunwale: number; ribs: number };
  finish: Material;
  child: boolean;
  stone: readonly [number, number];
  coping: number;
  sea: readonly [day: number, night: number];
  basin: readonly [day: number, night: number];
  hull: Record<Vessel, number>;
  trim: { cream: number; timber: number; darkWood: number; brass: number; sail: number; glass: number; rubber: number };
}

export const PLAISANCE = {
  id: 'plaisance', name: 'Port de plaisance', child: false,
  stone: [0xa89f93, 0xc8baa6], coping: 0x495843,
  sea: [0x28667b, 0x102b46], basin: [0x307d85, 0x173c53],
  ages: ['11-14', '15'],
  proportions: { length: 1, beam: 1, sheer: 1, gunwale: 0.032, ribs: 5 },
  finish: 'enamel',
  hull: {
    hero: 0xd93124, skiff: 0x284b61, dinghy: 0xe2ded0, punt: 0x486956, launch: 0x542d23,
    canoe: 0xa96334, rib: 0x53636d, barge: 0x314743, trawler: 0x234866,
    cruiser_sail: 0xebeadf, river_cruiser: 0xe2ddca,
  },
  trim: { cream: 0xefe6d2, timber: 0xba8852, darkWood: 0x704532, brass: 0xc89d46, sail: 0xf3ecd9, glass: 0x304952, rubber: 0x303a40 },
} satisfies BoatLook;

export const PETIT_PORT = {
  id: 'petit', name: 'Petit port', child: true,
  stone: [0xe3cba4, 0xffe8c4], coping: 0xbd9167,
  sea: [0x339bb5, 0x1c4160], basin: [0x59bed1, 0x2c6881],
  ages: ['3-6', '7-10'],
  proportions: { length: 0.94, beam: 1.08, sheer: 1.06, gunwale: 0.055, ribs: 2 },
  finish: 'satin',
  hull: {
    hero: 0xef3b2d, skiff: 0x2a6fdb, dinghy: 0xfffaf0, punt: 0x22a884, launch: 0x83542f,
    canoe: 0xd8914c, rib: 0xf07c31, barge: 0x288769, trawler: 0x337abf,
    cruiser_sail: 0xfffaf0, river_cruiser: 0xffebc9,
  },
  trim: { cream: 0xfffaf0, timber: 0xd8914c, darkWood: 0xa36538, brass: 0xffca3a, sail: 0xfff6df, glass: 0x3c6886, rubber: 0x496578 },
} satisfies BoatLook;

export const PAINT = {
  cream: hex(PLAISANCE.trim.cream),
  timber: hex(PLAISANCE.trim.timber),
  darkWood: hex(PLAISANCE.trim.darkWood),
  brass: hex(PLAISANCE.trim.brass),
  sail: hex(PLAISANCE.trim.sail),
  glass: hex(PLAISANCE.trim.glass),
  rubber: hex(PLAISANCE.trim.rubber),
};
