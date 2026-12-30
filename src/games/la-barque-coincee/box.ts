import type { BoxKit } from '../../core/box';
import type { Point2 } from '../../gl3d/shapes';
import { PLAISANCE } from './boat-looks';
import type { Station } from './boat-model';
import { vesselModel } from './boats';

const paint = (value: number) => `#${value.toString(16).padStart(6, '0')}`;

/** The box cutter makes horizontal slices from the same plan as each vessel. */
function outline(stations: readonly Station[], edge: 1 | 2, inset = 1): Point2[] {
  return [
    ...stations.map((station): Point2 => [station[0] * inset, station[edge] * inset]),
    ...[...stations].reverse().map((station): Point2 => [station[0] * inset, -station[edge] * inset]),
  ];
}

export function drawBox({ room, cut, rod, group, block }: BoxKit) {
  const { basin, sea, trim, hull } = PLAISANCE;
  const cream = paint(trim.cream), timber = paint(trim.timber), brass = paint(trim.brass);
  room({ ground: paint(basin[0]), far: paint(sea[1]), eye: [1.1, 3.6, 4.8], at: [0, 0.42, -0.23] });

  const slice = (y: number, shape: readonly Point2[], depth: number, color: string, bevel: number) => {
    group({ at: [0, y, 0], turn: [90, 0, 0] }, () => cut([0, 0, 0], shape, depth, color, bevel));
  };

  group({ at: [0.48, 0, -1.46], turn: [0, 36, 0], scale: 0.85 }, () => {
    const skiff = vesselModel('skiff');
    slice(0.08, outline(skiff.stations, 2), 0.16, paint(hull.skiff), 0.06);
    slice(0.17, outline(skiff.stations, 1), 0.1, paint(hull.skiff), 0.035);
    slice(0.224, outline(skiff.stations, 1, 0.86), 0.019, paint(trim.darkWood), 0.006);
    for (const x of [-0.51, -0.02, 0.45]) {
      block([x, 0.25, 0], [0.115, 0.029, 2 * skiff.at(x)[1] - 0.09], timber, 0.01);
    }
    for (const side of [-1, 1]) {
      rod([-0.65, 0.28, side * 0.2], [0.59, 0.33, side * 0.075], 0.019, timber);
      block([-0.56, 0.28, side * 0.2], [0.22, 0.03, 0.09], timber, 0.011);
    }
  });

  group({ at: [0.12, 0, 0.28], turn: [0, -13, 0], scale: 1.13 }, () => {
    const { stations } = vesselModel('hero');
    slice(0.09, outline(stations, 2), 0.18, paint(hull.hero), 0.067);
    slice(0.195, outline(stations, 1), 0.11, paint(hull.hero), 0.038);
    slice(0.25, outline(stations, 1, 0.88), 0.027, cream, 0.009);
    rod([0.62, 0.25, 0], [0.98, 0.31, 0], 0.031, paint(trim.darkWood));
    group({ at: [0, 0, 0.09], turn: [0, 14, 0] }, () => {
      rod([0.28, 0.23, 0], [0.15, 1.27, 0], 0.029, timber);
      cut([0, 0, 0], [[0.24,0.35],[-0.79,0.37],[-0.44,1.21],[0.17,1.02]], 0.039, paint(trim.sail), 0.012);
      rod([-0.79, 0.37, 0], [0.24, 0.35, 0], 0.021, timber);
      rod([-0.44, 1.21, 0], [0.17, 1.02, 0], 0.018, timber);
      cut([0, 0, 0], [[0.15,1.28],[-0.32,1.28],[0.17,1.16]], 0.026, brass, 0.008);
    });
  });
}
