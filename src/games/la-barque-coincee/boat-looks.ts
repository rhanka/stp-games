import { hex } from '../../gl/color';
import type { Material } from '../../gl3d/materials';

export const VESSELS = [
  'hero', 'skiff', 'dinghy', 'punt', 'launch', 'canoe', 'rib',
  'barge', 'trawler', 'cruiser_sail', 'river_cruiser',
] as const;
export type Vessel = typeof VESSELS[number];

interface BoatLook {
  name: string;
  ages: readonly string[];
  proportions: { length: number; beam: number; sheer: number; gunwale: number; fitting: number; ribs: number };
  finish: Material;
  hull: Record<Vessel, number>;
  trim: { cream: number; timber: number; darkWood: number; brass: number; sail: number; glass: number; rubber: number };
}

export const PLAISANCE = {
  name: 'Port de plaisance',
  ages: ['11-14', '15'],
  proportions: { length: 1, beam: 1, sheer: 1, gunwale: 0.032, fitting: 1, ribs: 5 },
  finish: 'enamel',
  hull: {
    hero: 0xc82e21, skiff: 0x284b61, dinghy: 0xe2ded0, punt: 0x486956, launch: 0x542d23,
    canoe: 0xa96334, rib: 0x53636d, barge: 0x314743, trawler: 0x234866,
    cruiser_sail: 0xebeadf, river_cruiser: 0xe2ddca,
  },
  trim: { cream: 0xefe6d2, timber: 0xba8852, darkWood: 0x704532, brass: 0xc89d46, sail: 0xf3ecd9, glass: 0x304952, rubber: 0x303a40 },
} satisfies BoatLook;

export const PETIT_PORT = {
  name: 'Petit port',
  ages: ['3-6', '7-10'],
  proportions: { length: 0.94, beam: 1.12, sheer: 1.18, gunwale: 0.055, fitting: 1.15, ribs: 2 },
  finish: 'satin',
  hull: {
    hero: 0xef3b2d, skiff: 0x2a6fdb, dinghy: 0xfffaf0, punt: 0x22a884, launch: 0xaa583b,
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
