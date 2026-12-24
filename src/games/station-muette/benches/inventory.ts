/** The bench of the first chapter: its five objects, where the hand goes on each, and what their parts do. */
import type { BenchLook } from '../../../bench/bench';
import { drawMagneto, drawTelephone, drawToolbox } from './objects';
import { drawBench, LAMPLIGHT } from './shared';
import { drawSignal, drawTester, HALF } from './tester';

/** In the order of `places`. */
const PARTS = [
  'vis-gauche', 'vis-droite', 'couvercle', 'prendre-fusible', 'tourner', 'serrure', 'goupille', 'prendre-manivelle', 'rendre-manivelle',
  'trappe', 'mettre-fusible', 'mettre-manivelle', 'reprendre', 'globe', 'prendre-ampoule',
] as const;

export const look: BenchLook = {
  mood: LAMPLIGHT,
  things: {
    coffre: { size: [1.55, 1.6, 0.85], tilt: 0.42, at: { serrure: [0, 0.2, 0.86], etiquette: [0, 0.4, -0.82] } },
    testeur: {
      size: [HALF.x, HALF.y * 2 + 0.5, HALF.z],
      at: {
        cadran: [-0.72, 1.34, HALF.z], 'plaque-testeur': [1.28, 0.76, HALF.z], 'cote-testeur': [-HALF.x, 1.04, 0], 'dos-testeur': [0, 0.62, -HALF.z], 'vis-gauche': [1.18, 0.91, -HALF.z], 'vis-droite': [-1.18, 0.91, -HALF.z],
        couvercle: [0, 1.8, -HALF.z], 'prendre-fusible': [0, 1.08, -0.24],
      },
    },
    telephone: {
      size: [1.3, 1.9, 0.75],
      at: {
        'plaque-telephone': [0, 0.18, 0.66], decrocher: [0, 1.72, 0.1], goupille: [1.4, 0.92, 0], 'prendre-manivelle': [1.4, 0.36, 0.4], 'rendre-manivelle': [1.45, 0.6, 0],
        'dos-telephone': [0, 0.14, -0.66], 'cote-telephone': [-1.2, 0.26, 0],
      },
    },
    magneto: {
      size: [1.65, 2.45, 0.9],
      at: {
        'plaque-magneto': [0.95, 0.28, 0.86], 'mettre-manivelle': [1.35, 1.12, 0], tourner: [1.45, 0.88, 0.55], reprendre: [1.45, 1.3, 0], 'dos-magneto': [0.62, 0.28, -0.86],
        trappe: [-1.62, 0.88, 0.05], 'mettre-fusible': [-1.45, 0.88, 0],
      },
    },
    voyant: { size: [1.25, 1.1, 1.25], tilt: 0.6, at: { globe: [0, 0.95, -0.05], 'prendre-ampoule': [0, 0.86, -0.32], 'fusible-mort': [0, 0.68, 0.78], 'dos-voyant': [0, 0.36, -1.14] } },
  },
  places: (has) => PARTS.map((id) => Number(has(id))),
  draw(r3, thing, [left, right, cover, fuseOut, turns, lid, pin, crankOut, crankBack, hatch, fuseIn, crankIn, taken, globe, bulb]) {
    drawBench(r3);
    if (thing === 'coffre') drawToolbox(r3, lid);
    else if (thing === 'testeur') drawTester(r3, { screws: [left, right], cover, fuse: fuseOut, needle: turns });
    else if (thing === 'telephone') drawTelephone(r3, { pin, crank: crankOut, back: crankBack });
    else if (thing === 'magneto') drawMagneto(r3, { hatch, fuse: fuseIn, crank: crankIn, turns, taken });
    else drawSignal(r3, { globe, bulb });
  },
  // Inside what is opened, the light that the walls send back.
  lamps: (thing, [, , cover, , , lid, , , , hatch]) => (thing === 'testeur' && cover ? [{ at: [0.2, 1.75, -1], color: [1.1 * cover, 0.8 * cover, 0.5 * cover], reach: 2.2 }]
    : thing === 'coffre' && lid ? [{ at: [0, 1.5, 0.1], color: [0.9 * lid, 0.66 * lid, 0.42 * lid], reach: 2 }]
      : thing === 'magneto' && hatch ? [{ at: [-2, 1.2, 0], color: [0.7 * hatch, 0.52 * hatch, 0.34 * hatch], reach: 1.4 }] : []),
};
