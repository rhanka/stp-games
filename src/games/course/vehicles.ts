import type { Renderer3D } from '../../gl3d/types';
import { marks, type Finish, type Paint } from './paint';
import { Pen } from '../../gl3d/loft';
import { bake } from '../../gl3d/bake';
import type { Mesh } from '../../gl3d/shapes';

export const SHAPES = ['sprint', 'aileron', 'dune', 'bolide', 'derive'] as const;
export type ShapeId = (typeof SHAPES)[number];
type Role = 'body' | 'trim' | 'glass' | 'dark';
type DriverRole = 'body' | 'trim' | 'dark';
type Brush = Pen<Role>;
interface Shape {
  id: ShapeId;
  ride: number;
  knobby?: boolean;
  closed?: boolean;
  front: number;
  rear: number;
  track: number;
  frontW: number;
  rearW: number;
  frontZ: number;
  rearZ: number;
  seatY: number;
  seatZ: number;
  back: number;
  sculpt(p: Brush): void;
}

// Station coordinates from the five approved drawings. Forward is +z here.
const sides = [-1, 1];
const around = <T>(n: number, fn: (a: number, i: number) => T) => Array.from({ length: n }, (_, i) => fn((i * 2 * Math.PI) / n, i));

// Stations run aft to forward. Each gives z, half-beam, keel, crown and optionally
// an offset from the centreline. The lower chine is sharper than the shoulder.
function shell(p: Brush, paint: Role, stations: number[][]) {
  p.use(paint).loft(
    ...stations.map(([z, w, b, t, x = 0]) => {
      const h = t - b;
      return [
        [-0.76, 0],
        [0.76, 0],
        [0.99, 0.22],
        [1, 0.62],
        [0.66, 1],
        [-0.66, 1],
        [-1, 0.62],
        [-0.99, 0.22],
      ].map(([u, v]) => [x + u * w, b + v * h, z]);
    }),
  );
}

// A swept rail, wing, or crease. Stations run across the car, not along it.
function blade(p: Brush, paint: Role, stations: number[][]) {
  p.use(paint).loft(
    ...stations.map(([x, y, z, h, d]) => [
      [x, y - h, z - d],
      [x, y - h, z + d],
      [x, y + h, z + d],
      [x, y + h, z - d],
    ]),
  );
}

// One continuous wheelhouse. The sill rises into each wheel arch and the
// shoulders roll over into a contrasting outer lip. Index the paint by facet.
function fender(p: Brush, side: number, stations: number[][], lip = 0.078, bonnet = Infinity) {
  const rings = stations.map(([z, b, t, w, i]) =>
    [
      [i, b],
      [w - 0.045, b],
      [w, b + (t - b) * 0.18],
      [w, t - (t - b) * 0.4],
      [w - lip, t - 0.017],
      [w - lip - 0.068, t],
      [i, t - 0.055],
    ].map(([x, y]) => [side * x, y, z]),
  );
  const face = (...v: number[][]) => p.face(...(side < 0 ? v.reverse() : v));
  const roles: Role[] = ['dark', 'dark', 'dark', 'dark', 'body', 'body', 'body'];
  p.use('dark');
  face(...rings[0].toReversed());
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1],
      b = rings[i];
    a.forEach((q, j) => {
      const k = (j + 1) % a.length;
      p.use(stations[i][0] > bonnet ? 'dark' : roles[j]);
      face(q, a[k], b[k]);
      face(q, b[k], b[j]);
    });
  }
  p.use('dark');
  face(...rings.at(-1)!);
}

// Open at the back. Each station is an inclined frame of the curved screen.
function visor(p: Brush, h: number, depth: number, span: number, base: number, rise: number) {
  p.use('glass').loft(
    ...[-1, -0.88, -0.61, -0.32, 0, 0.32, 0.61, 0.88, 1].map((u) => {
      const x = u * span,
        z = h - depth * u * u,
        y = base + rise * (1 - u * u * 0.49);
      return [
        [x, base, z - 0.052],
        [x, base, z],
        [x, y, z - 0.16],
        [x, y, z - 0.207],
      ];
    }),
  );
}
function strut(p: Brush, paint: Role, a: number[], b: number[], r: number, n = 6, t = r) {
  const v = b.map((q, i) => q - a[i]),
    len = Math.hypot(...v);
  const [x, y, z] = v.map((q) => q / len),
    d = Math.hypot(x, z);
  const [u, w] = d ? [z / d, -x / d] : [1, 0];
  const ring = (o: number[], R: number) =>
    around(n, (angle) => {
      const c = R * Math.cos(angle),
        s = R * Math.sin(angle);
      return [o[0] + u * c + y * w * s, o[1] + d * s, o[2] + w * c - y * u * s];
    });
  p.use(paint).loft(ring(a, r), ring(b, t));
}

function cockpit(p: Brush, { seatY: y, seatZ: z, back: h }: Shape) {
  shell(p, 'dark', [
    [z - 0.24, 0.244, y - 0.09, y],
    [z + 0.08, 0.275, y - 0.1, y],
    [z + 0.26, 0.23, y - 0.055, y - 0.014],
  ]);
  // Reclined shell with a pinched neck, a padded headrest and wraparound shoulders.
  const back = (height: number, width: number, depth: number, front = 0) => {
    const l = z - 0.195 - height * 0.34 + front;
    return [
      [-width, y + height, l],
      [width, y + height, l],
      [width * 0.82, y + height, l - depth],
      [-width * 0.82, y + height, l - depth],
    ];
  };
  p.use('dark').loft(back(-0.045, 0.234, 0.08), back(h * 0.56, 0.298, 0.09), back(h * 0.76, 0.18, 0.08), back(h, 0.146, 0.081));
  p.use('glass').loft(back(0.012, 0.19, 0.04, 0.019), back(h * 0.55, 0.214, 0.04, 0.028), back(h * 0.72, 0.12, 0.04, 0.023));
  p.use('trim').loft(back(h * 0.79, 0.165, 0.098, 0.008), back(h * 0.86, 0.162, 0.097, 0.009));
  for (const s of sides) {
    const pad = (y1: number, w: number, a: number, d: number) =>
      [
        [0.215, a],
        [w, a - 0.05],
        [w - 0.012, d],
        [0.212, d],
      ].map(([x, l]) => [s * x, y + y1, z + l]);
    p.use('dark').loft(
      pad(-0.04, 0.294, 0.22, -0.211),
      pad(0.096, 0.3, 0.198, -0.227),
      pad(h * 0.59, 0.308, -0.115, -0.212 - h * 0.21),
    );
    strut(p, 'trim', [s * 0.115, y + h * 0.56, z - 0.168 - h * 0.19], [s * 0.096, y + 0.04, z - 0.195], 0.022, 4);
  }

  // A hollow, inclined, flat-bottom rim, three spokes and a sloping column.
  const at = (x: number, a: number, d = 0) => [x, y + 0.31 + 0.81 * a - 0.586 * d, z + 0.345 + 0.586 * a + 0.81 * d];
  const ring = around(14, (angle) =>
    around(4, (phi) => {
      const r = 0.162 + 0.021 * Math.cos(phi);
      return at(r * Math.sin(angle), r * Math.max(-0.84, Math.cos(angle)), 0.024 * Math.sin(phi));
    }),
  );
  for (const [i, arc] of ring.entries()) {
    const next = ring[(i + 1) % ring.length];
    arc.forEach((a, j) => {
      const k = (j + 1) % arc.length;
      p.use(i === 0 || i === 13 ? 'trim' : 'dark').face(a, arc[k], next[k], next[j]);
    });
  }
  strut(p, 'dark', at(0, 0, -0.025), at(0, -0.18, 0.34), 0.043, 8, 0.055);
  for (const x of [-1, 0, 1]) strut(p, 'glass', at(0, 0), at(x * 0.161, x ? 0.025 : -0.14), 0.028, 4, 0.02);
  strut(p, 'trim', at(0, 0, -0.05), at(0, 0, 0.005), 0.043, 8);
}

export const roster: Shape[] = [
  {
    id: 'sprint',
    ride: 0.15,
    front: 0.195,
    rear: 0.244,
    track: 0.75,
    frontW: 0.263,
    rearW: 0.36,
    frontZ: 0.921,
    rearZ: -1.154,
    seatY: 0.326,
    seatZ: -0.035,
    back: 0.48,
    sculpt(p) {
      const y = this.ride;
      shell(p, 'body', [
        [-1.27, 0.29, 0.204, 0.366],
        [-0.99, 0.373, y, 0.408],
        [-0.59, 0.305, y, 0.358],
        [-0.31, 0.372, y, 0.306],
        [0.185, 0.353, y, 0.284],
        [0.51, 0.228, y, 0.344],
        [0.94, 0.179, 0.159, 0.309],
        [1.34, 0.32, 0.19, 0.266],
      ]);
      shell(p, 'body', [
        [0.403, 0.213, 0.259, 0.553],
        [0.62, 0.225, 0.23, 0.516],
        [1.04, 0.16, 0.204, 0.336],
        [1.325, 0.28, 0.194, 0.265],
      ]);
      blade(p, 'dark', [
        [-0.318, 0.249, 1.339, 0.041, 0.044],
        [0.318, 0.249, 1.339, 0.041, 0.044],
      ]);
      shell(p, 'trim', [
        [0.413, 0.11, 0.514, 0.558],
        [0.62, 0.093, 0.49, 0.526],
        [1.085, 0.027, 0.312, 0.328],
      ]);
      blade(p, 'dark', [
        [-0.712, 0.198, 1.245, 0.049, 0.056],
        [-0.43, 0.182, 1.326, 0.032, 0.072],
        [0, 0.18, 1.34, 0.03, 0.075],
        [0.43, 0.182, 1.326, 0.032, 0.072],
        [0.712, 0.198, 1.245, 0.049, 0.056],
      ]);
      for (const s of sides) {
        blade(p, 'dark', [
          [s * 0.127, 0.243, 1.278, 0.038, 0.049],
          [s * 0.4, 0.239, 1.311, 0.048, 0.069],
          [s * 0.685, 0.26, 1.248, 0.058, 0.071],
        ]);
        shell(p, 'dark', [
          [-0.504, 0.145, 0.168, 0.244, s * 0.39],
          [-0.154, 0.201, 0.152, 0.304, s * 0.398],
          [0.407, 0.178, 0.17, 0.336, s * 0.38],
        ]);
        shell(p, 'body', [
          [-0.479, 0.101, 0.216, 0.308, s * 0.408],
          [-0.184, 0.165, 0.203, 0.361, s * 0.388],
          [0.234, 0.16, 0.207, 0.409, s * 0.385],
          [0.382, 0.119, 0.266, 0.367, s * 0.385],
        ]);
        shell(p, 'trim', [
          [-0.364, 0.015, 0.276, 0.317, s * 0.516],
          [0.235, 0.024, 0.31, 0.387, s * 0.522],
          [0.361, 0.02, 0.287, 0.357, s * 0.496],
        ]);
        shell(p, 'glass', [
          [0.343, 0.095, 0.257, 0.362, s * 0.38],
          [0.397, 0.07, 0.258, 0.326, s * 0.38],
        ]);
        for (const z of [-0.17, -0.078, 0.015]) {
          const h = 0.36 + (z + 0.184) * 0.115;
          blade(p, 'dark', [
            [s * 0.322, h, z, 0.012, 0.022],
            [s * 0.467, h + 0.009, z + 0.07, 0.009, 0.015],
          ]);
        }
        for (const z of [this.rearZ, this.frontZ])
          strut(p, 'glass', [s * 0.238, 0.237, z + (z > 0 ? -0.454 : 0.433)], [s * 0.529, z > 0 ? this.front : this.rear, z], 0.027);
      }
      shell(p, 'glass', [
        [-1.224, 0.297, 0.303, 0.458],
        [-0.974, 0.354, 0.313, 0.57],
        [-0.672, 0.25, 0.332, 0.493],
      ]);
      for (let j = 0; j < 4; j++) {
        const z = -1.118 + 0.086 * j,
          h = 0.563 - Math.abs(z + 0.97) * 0.42;
        blade(p, 'dark', [
          [-0.237, h, z, 0.028, 0.025],
          [0.237, h, z, 0.028, 0.025],
        ]);
      }
      shell(p, 'trim', [
        [-1.175, 0.082, 0.43, 0.551],
        [-0.964, 0.099, 0.44, 0.611],
        [-0.742, 0.079, 0.446, 0.543],
      ]);
      shell(p, 'dark', [
        [-1.415, 0.473, 0.163, 0.251],
        [-1.237, 0.498, 0.174, 0.284],
        [-1.13, 0.325, 0.181, 0.32],
      ]);
      for (const s of sides) {
        strut(p, 'dark', [s * 0.168, 0.336, -1.09], [s * 0.207, 0.352, -1.376], 0.063, 10, 0.087);
        strut(p, 'trim', [s * 0.203, 0.351, -1.334], [s * 0.21, 0.353, -1.39], 0.09, 10, 0.085);
        strut(p, 'glass', [s * 0.207, 0.352, -1.38], [s * 0.211, 0.354, -1.399], 0.068, 10);
        shell(p, 'dark', [
          [-1.385, 0.084, 0.221, 0.333, s * 0.388],
          [-1.238, 0.105, 0.199, 0.318, s * 0.386],
        ]);
        shell(p, 'glass', [
          [-1.4, 0.071, 0.253, 0.308, s * 0.388],
          [-1.36, 0.072, 0.247, 0.317, s * 0.388],
        ]);
      }
    },
  },
  {
    id: 'aileron',
    ride: 0.14,
    front: 0.282,
    rear: 0.348,
    track: 0.852,
    frontW: 0.222,
    rearW: 0.253,
    frontZ: 0.803,
    rearZ: -0.839,
    seatY: 0.37,
    seatZ: 0.039,
    back: 0.53,
    sculpt(p) {
      const y = this.ride;
      shell(p, 'body', [
        [-1.341, 0.13, 0.227, 0.41],
        [-0.917, 0.204, y, 0.524],
        [-0.58, 0.334, y, 0.566],
        [-0.25, 0.346, y, 0.32],
        [0.256, 0.305, 0.162, 0.342],
        [0.482, 0.25, 0.217, 0.562],
        [0.82, 0.139, 0.233, 0.468],
        [1.27, 0.079, 0.217, 0.324],
        [1.415, 0.06, 0.242, 0.275],
      ]);
      shell(p, 'body', [
        [-1.218, 0.074, 0.394, 0.498],
        [-0.873, 0.118, 0.402, 0.829],
        [-0.553, 0.202, 0.453, 1.144],
        [-0.409, 0.159, 0.516, 1.244],
        [-0.338, 0.119, 0.812, 1.236],
      ]);
      shell(p, 'dark', [
        [-0.54, 0.111, 1.039, 1.159],
        [-0.321, 0.112, 1.073, 1.225],
      ]);
      shell(p, 'trim', [
        [-1.113, 0.023, 0.411, 0.602],
        [-0.538, 0.033, 1.053, 1.169],
        [-0.401, 0.046, 1.154, 1.257],
      ]);
      shell(p, 'dark', [
        [-1.415, 0.343, 0.152, 0.326],
        [-1.249, 0.273, 0.145, 0.355],
        [-0.835, 0.206, 0.158, 0.295],
      ]);
      for (const s of sides) {
        shell(p, 'glass', [
          [-1.411, 0.047, 0.236, 0.34, s * 0.186],
          [-1.314, 0.055, 0.209, 0.36, s * 0.174],
        ]);
        shell(p, 'dark', [
          [-0.987, 0.086, 0.195, 0.299, s * 0.237],
          [-0.29, 0.212, y, 0.294, s * 0.384],
          [0.309, 0.195, 0.16, 0.41, s * 0.45],
        ]);
        shell(p, 'body', [
          [-0.938, 0.071, 0.228, 0.357, s * 0.193],
          [-0.616, 0.159, 0.188, 0.471, s * 0.291],
          [-0.121, 0.164, 0.218, 0.504, s * 0.414],
          [0.231, 0.173, 0.211, 0.558, s * 0.423],
          [0.345, 0.14, 0.286, 0.487, s * 0.438],
        ]);
        shell(p, 'glass', [
          [0.286, 0.136, 0.296, 0.473, s * 0.438],
          [0.358, 0.114, 0.31, 0.454, s * 0.438],
        ]);
        shell(p, 'trim', [
          [-0.617, 0.03, 0.335, 0.389, s * 0.416],
          [-0.119, 0.043, 0.396, 0.448, s * 0.536],
          [0.221, 0.032, 0.385, 0.47, s * 0.553],
        ]);
        strut(p, 'body', [s * 0.314, 0.281, -0.18], [s * 0.279, 0.435, 0.393], 0.049, 6, 0.042);
        for (const z of [-0.839, 0.803])
          for (const d of [-1, 1])
            strut(p, 'dark', [s * 0.128, z > 0 ? 0.351 : 0.373, z + d * 0.255], [s * 0.693, z > 0 ? 0.282 : 0.348, z], 0.021, 5);
        blade(p, 'trim', [
          [s * 0.257, 0.177, 1.377, 0.016, 0.028],
          [s * 0.559, 0.18, 1.346, 0.017, 0.047],
        ]);
        blade(p, 'dark', [
          [s * 0.022, 0.205, 1.293, 0.034, 0.096],
          [s * 0.418, 0.17, 1.28, 0.03, 0.118],
          [s * 0.92, 0.199, 1.235, 0.038, 0.091],
        ]);
        blade(p, 'dark', [
          [s * 0.129, 0.223, 1.229, 0.028, 0.044],
          [s * 0.471, 0.227, 1.203, 0.043, 0.038],
          [s * 0.881, 0.274, 1.193, 0.046, 0.042],
        ]);
        blade(p, 'dark', [
          [s * 0.869, 0.255, 1.252, 0.09, 0.132],
          [s * 0.932, 0.277, 1.243, 0.119, 0.127],
        ]);
        shell(p, 'dark', [
          [-1.353, 0.027, 0.967, 1.055, s * 0.198],
          [-1.154, 0.039, 0.942, 1.084, s * 0.19],
          [-1.073, 0.037, 0.748, 1.054, s * 0.184],
          [-0.872, 0.049, 0.394, 0.779, s * 0.159],
        ]);
        blade(p, 'dark', [
          [s * 0.853, 1.002, -1.241, 0.144, 0.168],
          [s * 0.928, 0.988, -1.259, 0.112, 0.15],
        ]);
        blade(p, 'trim', [
          [s * 0.823, 0.984, -1.245, 0.031, 0.115],
          [s * 0.934, 0.957, -1.253, 0.044, 0.152],
        ]);
      }
      blade(p, 'dark', [
        [-0.889, 0.966, -1.126, 0.052, 0.039],
        [0, 0.916, -1.062, 0.05, 0.03],
        [0.889, 0.966, -1.126, 0.052, 0.039],
      ]);
      blade(p, 'body', [
        [-0.899, 0.966, -1.254, 0.056, 0.145],
        [-0.532, 0.915, -1.221, 0.052, 0.13],
        [0, 0.916, -1.181, 0.047, 0.114],
        [0.532, 0.915, -1.221, 0.052, 0.13],
        [0.899, 0.966, -1.254, 0.056, 0.145],
      ]);
      blade(p, 'dark', [
        [-0.911, 1.041, -1.345, 0.03, 0.052],
        [0, 0.971, -1.314, 0.033, 0.068],
        [0.911, 1.041, -1.345, 0.03, 0.052],
      ]);
    },
  },
  {
    id: 'dune',
    ride: 0.33,
    knobby: true,
    front: 0.4,
    rear: 0.46,
    track: 0.777,
    frontW: 0.328,
    rearW: 0.375,
    frontZ: 0.884,
    rearZ: -0.898,
    seatY: 0.654,
    seatZ: -0.059,
    back: 0.596,
    sculpt(p) {
      const y = this.ride;
      shell(p, 'body', [
        [-1.37, 0.279, 0.584, 0.758],
        [-1.005, 0.388, 0.413, 0.873],
        [-0.53, 0.446, y, 0.844],
        [-0.264, 0.495, y, 0.623],
        [0.273, 0.455, y, 0.587],
        [0.521, 0.422, 0.349, 0.758],
        [0.821, 0.384, 0.371, 0.718],
        [1.285, 0.266, 0.501, 0.615],
      ]);
      shell(p, 'dark', [
        [0.695, 0.31, 0.34, 0.515],
        [1.024, 0.417, 0.39, 0.541],
        [1.415, 0.327, 0.532, 0.623],
      ]);
      shell(p, 'dark', [
        [-1.415, 0.377, 0.483, 0.635],
        [-1.184, 0.354, 0.431, 0.605],
        [-0.954, 0.241, 0.375, 0.542],
      ]);
      for (const s of sides) {
        shell(p, 'glass', [
          [-1.394, 0.084, 0.632, 0.733, s * 0.235],
          [-1.285, 0.106, 0.565, 0.737, s * 0.244],
        ]);
        shell(p, 'body', [
          [-0.412, 0.113, 0.413, 0.891, s * 0.422],
          [-0.163, 0.144, 0.377, 0.79, s * 0.451],
          [0.251, 0.102, 0.433, 0.691, s * 0.414],
          [0.405, 0.065, 0.552, 0.735, s * 0.395],
        ]);
        strut(p, 'dark', [s * 0.53, 0.42, -0.373], [s * 0.524, 0.493, 0.381], 0.053, 5);
        for (const [z, r] of [
          [0.884, 0.4],
          [-0.898, 0.46],
        ]) {
          for (const d of sides) strut(p, 'dark', [s * 0.302, 0.539, z + d * 0.264], [s * 0.544, r, z], 0.037, 5);
          strut(p, 'trim', [s * 0.534, r + 0.01, z], [s * 0.331, z > 0 ? 0.733 : 0.902, z * 0.833], 0.047, 6);
        }
        const a = [s * 0.426, 0.676, 0.562],
          b = [s * 0.388, 1.657, 0.157],
          c = [s * 0.407, 1.593, -0.379],
          d = [s * 0.383, 0.792, -1.045];
        strut(p, 'dark', a, b, 0.052);
        strut(p, 'dark', b, c, 0.06);
        strut(p, 'dark', c, d, 0.062);
        strut(p, 'dark', [s * 0.423, 0.702, -0.151], c, 0.049);
        strut(p, 'body', [s * 0.438, 0.721, 0.47], [s * 0.447, 0.977, -0.256], 0.044, 5);
        strut(p, 'trim', [s * 0.408, 1.529, -0.419], [-s * 0.412, 0.756, -0.257], 0.03, 5);
      }
      shell(p, 'dark', [
        [-0.421, 0.42, 1.537, 1.61],
        [-0.106, 0.464, 1.58, 1.689],
        [0.226, 0.461, 1.592, 1.699],
      ]);
      blade(p, 'body', [
        [-0.397, 1.658, 0.186, 0.024, 0.058],
        [0.397, 1.658, 0.186, 0.024, 0.058],
      ]);
      for (const x of [-0.294, -0.098, 0.098, 0.294]) {
        strut(p, 'dark', [x, 1.727, 0.015], [x, 1.781, 0.172], 0.081, 7, 0.096);
        strut(p, 'trim', [x, 1.774, 0.148], [x, 1.793, 0.194], 0.084, 7, 0.075);
      }
      const at = (d: number) => [0, 1.021 + 0.793 * d, -1.066 - 0.609 * d];
      strut(p, 'dark', at(-0.16), at(0.086), 0.363, 14);
      strut(p, 'dark', at(0.06), at(0.116), 0.36, 14, 0.309);
      strut(p, 'trim', at(0.103), at(0.133), 0.207, 12, 0.178);
      strut(p, 'glass', at(0.123), at(0.167), 0.136, 10);
      strut(p, 'trim', at(0.151), at(0.187), 0.062, 6);
    },
  },
  {
    id: 'bolide',
    ride: 0.14,
    front: 0.294,
    rear: 0.33,
    track: 0.776,
    frontW: 0.282,
    rearW: 0.327,
    frontZ: 0.855,
    rearZ: -0.913,
    seatY: 0.411,
    seatZ: 0.044,
    back: 0.536,
    sculpt(p) {
      const y = this.ride;
      shell(p, 'body', [
        [-1.386, 0.594, 0.453, 0.751],
        [-1.219, 0.558, 0.251, 0.71],
        [-0.921, 0.518, y, 0.742],
        [-0.46, 0.496, y, 0.711],
        [-0.209, 0.452, y, 0.375],
        [0.292, 0.488, y, 0.366],
        [0.609, 0.536, y, 0.588],
        [1.097, 0.538, 0.156, 0.492],
        [1.393, 0.637, 0.178, 0.349],
      ]);
      blade(p, 'dark', [
        [-0.982, 0.185, 1.288, 0.037, 0.062],
        [-0.556, 0.182, 1.316, 0.042, 0.099],
        [0.556, 0.182, 1.316, 0.042, 0.099],
        [0.982, 0.185, 1.288, 0.037, 0.062],
      ]);
      shell(p, 'dark', [
        [1.204, 0.39, 0.193, 0.335],
        [1.403, 0.48, 0.21, 0.302],
      ]);
      blade(p, 'dark', [
        [-0.959, 0.181, -1.357, 0.041, 0.041],
        [0, 0.177, -1.365, 0.037, 0.05],
        [0.959, 0.181, -1.357, 0.041, 0.041],
      ]);
      shell(p, 'dark', [
        [-1.394, 0.647, 0.452, 0.613],
        [-1.167, 0.507, 0.192, 0.55],
      ]);
      shell(p, 'dark', [
        [-1.409, 0.065, 0.197, 0.487],
        [-1.19, 0.125, 0.166, 0.417],
      ]);
      for (const s of sides) {
        fender(
          p,
          s,
          [
            [-1.381, 0.197, 0.726, 0.967, 0.42],
            [-1.322, 0.486, 0.797, 0.99, 0.45],
            [-1.185, 0.64, 0.786, 1, 0.43],
            [-0.928, 0.715, 0.838, 1, 0.4],
            [-0.657, 0.647, 0.784, 0.999, 0.408],
            [-0.483, 0.332, 0.639, 0.997, 0.438],
            [-0.391, 0.144, 0.549, 0.991, 0.337],
            [0.327, 0.144, 0.508, 0.99, 0.349],
            [0.436, 0.313, 0.584, 0.99, 0.434],
            [0.598, 0.551, 0.714, 1, 0.412],
            [0.855, 0.653, 0.78, 1, 0.409],
            [1.109, 0.541, 0.731, 0.996, 0.411],
            [1.274, 0.314, 0.567, 0.971, 0.437],
            [1.38, 0.179, 0.43, 0.909, 0.378],
          ],
          0.107,
        );
        blade(p, 'body', [
          [s * 0.738, 0.483, -1.368, 0.288, 0.021],
          [s * 0.875, 0.474, -1.322, 0.302, 0.053],
        ]);
        shell(p, 'glass', [
          [-1.409, 0.174, 0.615, 0.694, s * 0.625],
          [-1.312, 0.205, 0.619, 0.736, s * 0.635],
        ]);
        blade(p, 'trim', [
          [s * 0.438, 0.724, -1.375, 0.022, 0.017],
          [s * 0.836, 0.714, -1.369, 0.018, 0.029],
        ]);
        shell(p, 'glass', [
          [0.855, 0.223, 0.672, 0.812, s * 0.681],
          [1.056, 0.228, 0.626, 0.816, s * 0.67],
          [1.252, 0.187, 0.423, 0.698, s * 0.703],
          [1.356, 0.104, 0.374, 0.508, s * 0.696],
        ]);
        blade(p, 'trim', [
          [s * 0.577, 0.497, 1.321, 0.021, 0.051],
          [s * 0.774, 0.534, 1.315, 0.021, 0.044],
        ]);
        shell(p, 'dark', [
          [-0.422, 0.149, 0.391, 0.61, s * 0.692],
          [-0.205, 0.156, 0.342, 0.568, s * 0.718],
          [0.048, 0.136, 0.311, 0.536, s * 0.716],
        ]);
        shell(p, 'body', [
          [-0.455, 0.154, 0.562, 0.789, s * 0.411],
          [-0.115, 0.128, 0.347, 0.686, s * 0.404],
          [0.539, 0.178, 0.28, 0.602, s * 0.383],
        ]);
      }
      visor(p, 0.69, 0.663, 0.532, 0.528, 0.381);
      shell(p, 'body', [
        [-1.366, 0.039, 0.617, 0.834],
        [-1.135, 0.056, 0.661, 0.951],
        [-0.66, 0.092, 0.69, 1.138],
        [-0.497, 0.139, 0.601, 1.148],
        [-0.397, 0.167, 0.612, 0.791],
      ]);
      shell(p, 'dark', [
        [-1.375, 0.042, 0.809, 0.883],
        [-0.631, 0.09, 1.087, 1.186],
        [-0.486, 0.111, 1.046, 1.162],
      ]);
      for (const s of sides)
        for (const z of [-1.035, -0.924])
          blade(p, 'glass', [
            [s * 0.512, 0.793, z, 0.034, 0.029],
            [s * 0.819, 0.819, z + 0.049, 0.019, 0.023],
          ]);
    },
  },
  {
    id: 'derive',
    ride: 0.16,
    front: 0.225,
    rear: 0.251,
    track: 0.721,
    frontW: 0.238,
    rearW: 0.344,
    frontZ: 0.828,
    rearZ: -0.869,
    seatY: 0.369,
    seatZ: -0.147,
    back: 0.487,
    sculpt(p) {
      const y = this.ride;
      shell(p, 'body', [
        [-1.317, 0.536, 0.334, 0.611],
        [-1.054, 0.533, 0.239, 0.651],
        [-0.644, 0.502, 0.222, 0.614],
        [-0.392, 0.452, y, 0.386],
        [0.112, 0.414, y, 0.327],
        [0.386, 0.47, 0.19, 0.53],
        [0.787, 0.498, 0.185, 0.472],
        [1.164, 0.532, 0.191, 0.398],
        [1.354, 0.492, 0.231, 0.335],
      ]);
      shell(p, 'dark', [
        [1.068, 0.524, 0.181, 0.282],
        [1.226, 0.694, 0.17, 0.269],
        [1.415, 0.491, 0.164, 0.306],
      ]);
      shell(p, 'glass', [
        [1.187, 0.554, 0.242, 0.457],
        [1.403, 0.559, 0.201, 0.354],
      ]);
      visor(p, 0.581, 0.448, 0.465, 0.469, 0.38);
      shell(p, 'glass', [
        [-1.309, 0.508, 0.221, 0.413],
        [-1.244, 0.474, 0.241, 0.375],
      ]);
      shell(p, 'trim', [
        [-1.334, 0.085, 0.546, 0.694],
        [-1.114, 0.075, 0.602, 0.659],
        [-0.697, 0.029, 0.601, 0.627],
      ]);
      for (const s of sides) {
        fender(
          p,
          s,
          [
            [-1.307, 0.333, 0.598, 0.685, 0.437],
            [-1.179, 0.38, 0.668, 0.83, 0.434],
            [-1.044, 0.503, 0.641, 0.944, 0.417],
            [-0.847, 0.562, 0.657, 0.926, 0.403],
            [-0.625, 0.448, 0.588, 0.883, 0.422],
            [-0.526, 0.261, 0.532, 0.749, 0.378],
            [-0.36, 0.269, 0.526, 0.61, 0.311],
            [0.372, 0.227, 0.455, 0.623, 0.332],
            [0.55, 0.259, 0.469, 0.752, 0.392],
            [0.685, 0.465, 0.567, 0.812, 0.403],
            [0.824, 0.506, 0.581, 0.832, 0.402],
            [1.022, 0.424, 0.521, 0.812, 0.368],
            [1.132, 0.198, 0.45, 0.746, 0.38],
            [1.315, 0.208, 0.336, 0.66, 0.331],
          ],
          0.105,
          0.83,
        );
        shell(p, 'dark', [
          [-0.533, 0.084, 0.24, 0.315, s * 0.665],
          [-0.235, 0.091, 0.226, 0.31, s * 0.571],
          [0.394, 0.083, 0.226, 0.318, s * 0.587],
          [0.514, 0.072, 0.211, 0.319, s * 0.677],
        ]);
        blade(p, 'trim', [
          [s * 0.359, 0.311, 1.392, 0.019, 0.015],
          [s * 0.669, 0.36, 1.17, 0.024, 0.047],
        ]);
        blade(p, 'glass', [
          [s * 0.221, 0.485, -1.364, 0.058, 0.045],
          [s * 0.741, 0.487, -1.325, 0.056, 0.067],
        ]);
        blade(p, 'trim', [
          [s * 0.317, 0.502, -1.401, 0.015, 0.012],
          [s * 0.722, 0.509, -1.389, 0.017, 0.015],
        ]);
        shell(p, 'dark', [
          [0.398, 0.049, 0.484, 0.553, s * 0.326],
          [0.842, 0.111, 0.421, 0.497, s * 0.289],
          [1.053, 0.066, 0.384, 0.435, s * 0.206],
        ]);
        strut(p, 'dark', [s * 0.393, 0.476, 0.163], [s * 0.632, 0.674, 0.172], 0.028, 5);
        shell(p, 'dark', [
          [0.104, 0.125, 0.641, 0.731, s * 0.675],
          [0.268, 0.081, 0.657, 0.692, s * 0.639],
        ]);
        strut(p, 'trim', [s * 0.256, 0.306, -1.152], [s * 0.353, 0.338, -1.366], 0.064, 8, 0.082);
        strut(p, 'dark', [s * 0.346, 0.332, -1.334], [s * 0.359, 0.339, -1.379], 0.054, 8);
      }
      shell(p, 'body', [
        [-1.388, 0.836, 0.531, 0.714],
        [-1.245, 0.801, 0.438, 0.67],
        [-1.064, 0.632, 0.521, 0.634],
      ]);
      blade(p, 'dark', [
        [-0.89, 0.695, -1.353, 0.066, 0.062],
        [-0.461, 0.676, -1.35, 0.055, 0.062],
        [0.461, 0.676, -1.35, 0.055, 0.062],
        [0.89, 0.695, -1.353, 0.066, 0.062],
      ]);
      shell(p, 'dark', [
        [-1.404, 0.666, 0.16, 0.223],
        [-1.265, 0.659, 0.172, 0.289],
        [-1.103, 0.431, 0.214, 0.35],
      ]);
    },
  },
];

// One shared wheel per tread. X is the axle, the hub faces +x. Six spokes.
// Twelve sides leave room for the plinth even under the tallest shape.
function tyre(rough: boolean) {
  const p: Brush = new Pen();
  const profile = rough
    ? [
        [0.815, -0.5],
        [0.936, -0.365],
        [0.936, 0.365],
        [0.818, 0.5],
        [0.591, 0.54],
        [0.527, 0.54],
        [0.464, 0.4],
        [0.186, 0.51],
      ]
    : [
        [0.84, -0.5],
        [1, -0.365],
        [1, 0.365],
        [0.86, 0.5],
        [0.65, 0.51],
        [0.61, 0.55],
        [0.55, 0.55],
        [0.49, 0.37],
        [0.21, 0.43],
        [0.16, 0.51],
      ];
  const ring = profile.map(([r, x]) => around(12, (a) => [x, r * Math.cos(a), r * Math.sin(a)]));
  p.use('dark').face(...ring[0].toReversed());
  for (let j = 1; j < ring.length; j++) {
    const a = ring[j - 1],
      b = ring[j];
    a.forEach((v, i) => {
      const k = (i + 1) % a.length;
      const spoke = j === (rough ? 7 : 8) && i % 2 === 0;
      p.use(spoke || j === 5 || (!rough && (j === 6 || j === 9)) ? 'trim' : 'dark').face(v, a[k], b[k], b[i]);
    });
  }
  p.use('glass').face(...ring.at(-1)!);
  if (rough)
    for (const a of around(9, (a) => a)) {
      const lug = (x: number) =>
        [
          [0, 1],
          [-0.197, 0.876],
          [0.197, 0.876],
        ].map(([u, v]) => [x, u * Math.cos(a) + v * Math.sin(a), v * Math.cos(a) - u * Math.sin(a)]);
      p.use('dark').loft(lug(-0.428), lug(0.428));
    }
  return p.meshes();
}

// Centre, slope and half extents of the painted panel on each nose.
const panels = {
  sprint: [0.82, 0.448, 0.43, 0.112, 0.21],
  aileron: [0.796, 0.488, 0.3, 0.085, 0.235],
  dune: [0.89, 0.719, 0.2, 0.215, 0.268],
  bolide: [0.986, 0.528, 0.2, 0.312, 0.25],
  derive: [0.885, 0.463, 0.18, 0.137, 0.23],
};
const decals = new Map<string, Mesh>();
export function decal(id: ShapeId, paint: Paint) {
  const key = id + paint;
  let mesh = decals.get(key);
  if (!mesh) {
    const [z, y, slope, w, d] = panels[id];
    const brush: Brush = new Pen();
    for (const path of marks[paint]) {
      const ring = [];
      for (let i = 0; i < path.length; i += 2) {
        const v = path[i + 1] * (paint === 'vert' ? Math.min(w, d) : d);
        ring.push([path[i] * w, y - slope * v, z + v]);
      }
      const [a, b, c] = ring;
      if ((b[0] - a[0]) * (c[2] - a[2]) > (c[0] - a[0]) * (b[2] - a[2])) ring.reverse();
      brush.use('trim').face(...ring);
    }
    mesh = brush.meshes()[0][1];
    decals.set(key, mesh);
  }
  return mesh;
}

const shells = new Map<ShapeId, [Role, Mesh][]>();
const tyres = new Map<boolean, [Role, Mesh][]>();

/** The same parts for the showroom and the road. Each axle has its own width and rolling radius. */
export function vehicle(id: ShapeId) {
  const spec = roster.find((s) => s.id === id)!;
  let body = shells.get(id);
  if (!body) {
    const p: Brush = new Pen();
    spec.sculpt(p);
    cockpit(p, spec);
    for (const [z, r] of [
      [spec.frontZ, spec.front],
      [spec.rearZ, spec.rear],
    ])
      strut(p, 'dark', [-spec.track, r, z], [spec.track, r, z], 0.041);
    shells.set(id, (body = p.meshes()));
  }
  const rough = !!spec.knobby;
  let wheel = tyres.get(rough);
  if (!wheel) tyres.set(rough, (wheel = tyre(rough)));
  return { spec, body, wheel };
}

const NECK_Z = -0.075;
let pilot: { torso: [DriverRole, Mesh][]; head: [DriverRole, Mesh][] } | null = null;

export function driverMesh() {
  if (!pilot) {
    const torso = new Pen<DriverRole>();
    const head = new Pen<DriverRole>();
    const hex = (y: number, w: number, z0: number, z1: number) => {
      const z = (z0 + z1) / 2,
        d = (z1 - z0) / 2;
      return [
        [0, y, z1],
        [w, y, z + 0.52 * d],
        [w, y, z - 0.52 * d],
        [0, y, z0],
        [-w, y, z - 0.52 * d],
        [-w, y, z + 0.52 * d],
      ];
    };
    const ring = (n: number, y: number, w: number, z0: number, z1: number) => {
      const z = (z0 + z1) / 2,
        d = (z1 - z0) / 2;
      return around(n, (a) => [w * Math.sin(a), y, z + d * Math.cos(a)]);
    };
    const limb = (x: number, y: number, z: number, rx: number, ry: number) => [
      [x + rx, y, z],
      [x, y + ry, z],
      [x - rx, y, z],
      [x, y - ry, z],
    ];
    torso.use('body').loft(
      hex(0.022, 0.155, -0.135, 0.135),
      hex(0.26, 0.186, -0.175, 0.062),
      hex(0.435, 0.226, -0.18, 0.022),
      hex(0.495, 0.088, -0.154, -0.002),
    );
    torso.use('trim').loft(ring(5, 0.486, 0.106, -0.17, 0.02), ring(5, 0.526, 0.088, -0.154, 0.004));
    for (const s of sides) {
      torso.use('body').loft(
        limb(s * 0.178, 0.412, -0.065, 0.048, 0.052),
        limb(s * 0.186, 0.295, 0.115, 0.041, 0.043),
        limb(s * 0.162, 0.326, 0.254, 0.031, 0.033),
      );
      torso.use('dark').loft(limb(s * 0.162, 0.325, 0.25, 0.034, 0.035), limb(s * 0.158, 0.342, 0.308, 0.035, 0.034));
    }
    head.use('body').loft(
      ring(8, 0.524, 0.092, -0.165, 0.056),
      ring(8, 0.568, 0.114, -0.196, 0.064),
      ring(8, 0.632, 0.106, -0.184, 0.048),
      ring(8, 0.678, 0.05, -0.128, -0.02),
    );
    head.use('dark').loft(
      ...[-1.16, -0.58, 0, 0.58, 1.16].map((a) => {
        const s = Math.sin(a),
          c = Math.cos(a),
          t = a * a * 0.005;
        return [
          [0.05 * s, 0.592, -0.068 + 0.05 * c],
          [0.126 * s, 0.565 + t, -0.068 + 0.14 * c],
          [0.124 * s, 0.621 - t, -0.068 + 0.136 * c],
        ];
      }),
    );
    const crest = (x: number) => [
      [x, 0.585, -0.075],
      [x, 0.634, 0.054],
      [x, 0.685, -0.03],
      [x, 0.683, -0.126],
      [x, 0.578, -0.204],
    ];
    head.use('trim').loft(crest(-0.021), crest(0.021));
    pilot = { torso: torso.meshes(), head: head.meshes() };
  }
  return pilot;
}

export function drawCar(r: Renderer3D, id: ShapeId, colors: Finish, travel = 0, steer = 0, square = false, occupied = false, look = steer) {
  const { spec, body, wheel } = vehicle(id);
  // Bake each car's static opaque shell once so the body, trim, dark and decal share one draw call.
  const key = `${r.theme.dark ? 1 : 0}:${colors.body[0]},${colors.body[1]},${colors.body[2]}`;
  r.still(`car:${id}:${colors.paint}`, bake, (s) => {
    for (const [role, mesh] of body) if (colors[role][3] === 1) s.mesh(mesh, 0, 0, 0, colors[role]);
    if (colors.trim[3] === 1) s.mesh(decal(id, colors.paint), 0, 0, 0, colors.trim);
  }, key);
  for (const [role, mesh] of body) if (colors[role][3] < 1) r.mesh(mesh, 0, 0, 0, colors[role]);
  if (colors.trim[3] < 1) r.mesh(decal(id, colors.paint), 0, 0, 0, colors.trim);
  if (occupied && !spec.closed) {
    const { torso, head } = driverMesh();
    r.push();
    r.translate(0, spec.seatY, spec.seatZ);
    for (const [role, mesh] of torso) r.mesh(mesh, 0, 0, 0, colors[role]);
    if (look) {
      r.translate(0, 0, NECK_Z);
      r.rotateY(-look * 0.22);
      r.translate(0, 0, -NECK_Z);
    }
    for (const [role, mesh] of head) r.mesh(mesh, 0, 0, 0, colors[role]);
    r.pop();
  }
  for (const sign of sides)
    for (const front of [true, false]) {
      const radius = front ? spec.front : spec.rear;
      r.push();
      r.translate(sign * spec.track, radius, front ? spec.frontZ : spec.rearZ);
      if (front) r.rotateY(-steer * 0.4);
      r.rotateX(travel / radius);
      if (sign < 0) r.rotateY(Math.PI);
      r.scale(front ? spec.frontW : spec.rearW, radius, radius);
      if (square) {
        r.box(0, 0, 0, 1, 1.85, 1.85, colors.dark, 0);
        r.box(0.51, 0, 0, 0.04, 0.9, 0.9, colors.trim, 0);
      } else for (const [role, mesh] of wheel) r.mesh(mesh, 0, 0, 0, colors[role]);
      r.pop();
    }
}
