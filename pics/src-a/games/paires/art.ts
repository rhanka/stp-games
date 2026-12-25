import { mix } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { getFace } from './rules';

/** The colours that a face takes. */
export type FaceTheme = Pick<Theme, 'pieces' | 'text' | 'background'>;
/** The 2D renderer, or the print of a card of the 3D view. */
type Pen = Pick<Renderer, 'circle' | 'rect' | 'line' | 'poly'> & { readonly theme: FaceTheme };

/**
 * Face artwork drawn with renderer primitives only (circles, rectangles,
 * lines and convex polygons). Each drawing is centred on (cx, cy) and fits
 * roughly within +/-0.72u so the caller can scale all faces uniformly.
 * Shapes differ by silhouette as well as colour; the name is drawn by the
 * caller under the shape.
 */
export function drawFace(r: Pen, faceId: string, cx: number, cy: number, u: number): void {
  const theme = r.theme;
  const def = getFace(faceId);
  const main = theme.pieces[def.colorIndex];
  const dark = mix(main, theme.text, 0.3);
  const pale = mix(main, theme.background, 0.45);
  const green = theme.pieces[4];
  const trunk = mix(theme.pieces[1], theme.text, 0.45);
  const ink = theme.text;

  const X = (dx: number) => cx + dx * u;
  const Y = (dy: number) => cy + dy * u;
  const circ = (dx: number, dy: number, rad: number, color: Color, stroke?: number) =>
    r.circle(X(dx), Y(dy), rad * u, color, stroke === undefined ? undefined : { stroke: stroke * u });
  const rectC = (dx: number, dy: number, w: number, h: number, color: Color, rotation = 0) =>
    r.rect(X(dx - w / 2), Y(dy - h / 2), w * u, h * u, color, {
      rotation,
      radius: Math.min(w, h) * u * 0.22,
    });
  const poly = (pts: readonly (readonly [number, number])[], color: Color) =>
    r.poly(pts.flatMap(([px, py]) => [X(px), Y(py)]), color);
  const path = (pts: readonly (readonly [number, number])[], width: number, color: Color) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      r.line(X(pts[i][0]), Y(pts[i][1]), X(pts[i + 1][0]), Y(pts[i + 1][1]), width * u, color);
    }
  };
  const eye = (dx: number, dy: number) => circ(dx, dy, 0.05, ink);
  const leaf = (pts: readonly (readonly [number, number])[]) => poly(pts, green);

  switch (def.id) {
    case 'pomme': {
      path([[0, -0.3], [-0.07, -0.56]], 0.08, trunk);
      leaf([[0.02, -0.48], [0.36, -0.62], [0.42, -0.4], [0.12, -0.32]]);
      circ(0, 0.14, 0.48, main);
      circ(-0.18, 0.0, 0.11, pale);
      break;
    }
    case 'poire': {
      path([[0.02, -0.34], [0.1, -0.58]], 0.08, trunk);
      leaf([[0.1, -0.52], [0.42, -0.6], [0.4, -0.38], [0.14, -0.38]]);
      circ(0, 0.26, 0.42, main);
      circ(0, -0.12, 0.28, main);
      circ(-0.14, 0.12, 0.09, pale);
      break;
    }
    case 'fleur': {
      path([[0, 0.12], [0, 0.64]], 0.08, green);
      leaf([[0, 0.4], [0.32, 0.28], [0.34, 0.5], [0.04, 0.56]]);
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2 - Math.PI / 2;
        circ(Math.cos(angle) * 0.34, -0.14 + Math.sin(angle) * 0.34, 0.23, main);
      }
      circ(0, -0.14, 0.2, theme.pieces[5]);
      break;
    }
    case 'arbre': {
      rectC(0, 0.34, 0.18, 0.5, trunk);
      path([[0, 0.2], [-0.24, -0.12]], 0.07, trunk);
      path([[0, 0.16], [0.26, -0.16]], 0.07, trunk);
      circ(-0.28, -0.18, 0.3, main);
      circ(0.28, -0.18, 0.3, main);
      circ(0, -0.42, 0.36, main);
      circ(0, -0.04, 0.34, main);
      circ(-0.2, -0.3, 0.06, theme.pieces[2]);
      circ(0.16, -0.48, 0.06, theme.pieces[2]);
      circ(0.26, -0.08, 0.06, theme.pieces[2]);
      circ(-0.08, -0.02, 0.06, theme.pieces[2]);
      break;
    }
    case 'feuille': {
      poly(
        [[-0.55, 0.35], [-0.3, -0.26], [0.14, -0.62], [0.55, -0.35], [0.3, 0.26], [-0.14, 0.62]],
        main,
      );
      path([[-0.4, 0.4], [0.4, -0.4]], 0.06, pale);
      path([[-0.4, 0.4], [-0.56, 0.56]], 0.07, trunk);
      break;
    }
    case 'raisin': {
      path([[0, -0.28], [0.06, -0.56]], 0.08, trunk);
      leaf([[0.06, -0.52], [0.38, -0.62], [0.32, -0.38], [0.08, -0.4]]);
      const rows: readonly (readonly number[])[] = [
        [-0.13, 0.13],
        [-0.26, 0, 0.26],
        [-0.13, 0.13],
        [0],
      ];
      rows.forEach((xs, row) => {
        for (const dx of xs) circ(dx, -0.16 + row * 0.24, 0.17, main);
      });
      circ(-0.3, 0.02, 0.05, pale);
      circ(0.08, 0.28, 0.05, pale);
      break;
    }
    case 'chat': {
      poly([[-0.48, -0.26], [-0.44, -0.62], [-0.1, -0.4]], main);
      poly([[0.48, -0.26], [0.44, -0.62], [0.1, -0.4]], main);
      poly([[-0.4, -0.36], [-0.38, -0.52], [-0.2, -0.42]], theme.pieces[7]);
      poly([[0.4, -0.36], [0.38, -0.52], [0.2, -0.42]], theme.pieces[7]);
      circ(0, 0.06, 0.5, main);
      circ(0, 0.24, 0.23, pale);
      eye(-0.18, -0.04);
      eye(0.18, -0.04);
      poly([[-0.07, 0.14], [0.07, 0.14], [0, 0.25]], theme.pieces[2]);
      path([[0, 0.25], [0, 0.33], [-0.11, 0.4]], 0.04, ink);
      path([[0, 0.33], [0.11, 0.4]], 0.04, ink);
      path([[-0.52, 0.08], [-0.24, 0.14]], 0.035, ink);
      path([[-0.52, 0.24], [-0.26, 0.24]], 0.035, ink);
      path([[0.52, 0.08], [0.24, 0.14]], 0.035, ink);
      path([[0.52, 0.24], [0.26, 0.24]], 0.035, ink);
      break;
    }
    case 'chien': {
      rectC(-0.46, -0.04, 0.24, 0.56, dark, -0.16);
      rectC(0.46, -0.04, 0.24, 0.56, dark, 0.16);
      circ(0, 0.0, 0.48, main);
      circ(0, 0.24, 0.27, pale);
      rectC(0, 0.46, 0.17, 0.18, theme.pieces[7]);
      circ(0, 0.16, 0.1, ink);
      eye(-0.19, -0.14);
      eye(0.19, -0.14);
      path([[0, 0.26], [0, 0.34]], 0.04, ink);
      break;
    }
    case 'oiseau': {
      poly([[-0.32, 0.12], [-0.64, 0.3], [-0.58, -0.02]], dark);
      circ(0, 0.06, 0.46, main);
      circ(0.1, 0.2, 0.27, pale);
      circ(-0.14, 0.08, 0.23, dark);
      path([[0.04, -0.38], [0.1, -0.62]], 0.06, main);
      path([[0.18, -0.36], [0.32, -0.54]], 0.06, main);
      poly([[0.36, -0.1], [0.64, 0.02], [0.36, 0.16]], theme.pieces[1]);
      eye(0.18, -0.16);
      path([[-0.1, 0.48], [-0.12, 0.64]], 0.05, theme.pieces[1]);
      path([[0.12, 0.48], [0.12, 0.64]], 0.05, theme.pieces[1]);
      break;
    }
    case 'poisson': {
      poly([[-0.36, 0], [-0.66, -0.32], [-0.66, 0.32]], dark);
      poly(
        [[0.6, 0], [0.26, -0.36], [-0.3, -0.36], [-0.52, 0], [-0.3, 0.36], [0.26, 0.36]],
        main,
      );
      poly([[-0.06, -0.3], [0.12, -0.58], [0.3, -0.28]], dark);
      path([[0.02, -0.3], [-0.02, 0.3]], 0.07, pale);
      eye(0.34, -0.1);
      path([[0.52, 0.05], [0.42, 0.1]], 0.045, ink);
      circ(0.44, -0.48, 0.07, theme.pieces[0], 0.035);
      circ(0.64, -0.32, 0.05, theme.pieces[0], 0.03);
      break;
    }
    case 'lapin': {
      rectC(-0.23, -0.44, 0.2, 0.64, main, -0.12);
      rectC(0.23, -0.44, 0.2, 0.64, main, 0.12);
      rectC(-0.25, -0.46, 0.1, 0.42, dark, -0.12);
      rectC(0.25, -0.46, 0.1, 0.42, dark, 0.12);
      circ(0, 0.14, 0.45, main);
      eye(-0.17, 0.04);
      eye(0.17, 0.04);
      poly([[-0.07, 0.16], [0.07, 0.16], [0, 0.26]], theme.pieces[2]);
      rectC(0, 0.34, 0.13, 0.15, pale);
      path([[0, 0.28], [0, 0.41]], 0.035, ink);
      circ(-0.3, 0.2, 0.07, dark);
      circ(0.3, 0.2, 0.07, dark);
      break;
    }
    case 'papillon': {
      circ(-0.32, -0.22, 0.29, main);
      circ(0.32, -0.22, 0.29, main);
      circ(-0.36, 0.24, 0.25, dark);
      circ(0.36, 0.24, 0.25, dark);
      circ(-0.34, -0.26, 0.09, pale);
      circ(0.34, -0.26, 0.09, pale);
      circ(-0.38, 0.26, 0.07, pale);
      circ(0.38, 0.26, 0.07, pale);
      path([[0, -0.32], [0, 0.44]], 0.12, ink);
      circ(0, -0.42, 0.13, ink);
      path([[-0.04, -0.52], [-0.26, -0.7]], 0.045, ink);
      path([[0.04, -0.52], [0.26, -0.7]], 0.045, ink);
      circ(-0.28, -0.72, 0.05, ink);
      circ(0.28, -0.72, 0.05, ink);
      break;
    }
    case 'maison': {
      rectC(0.3, -0.4, 0.14, 0.3, trunk);
      rectC(0, 0.2, 0.74, 0.64, main);
      poly([[-0.54, -0.1], [0, -0.56], [0.54, -0.1]], theme.pieces[2]);
      rectC(-0.23, 0.02, 0.17, 0.2, theme.pieces[5]);
      rectC(0.23, 0.02, 0.17, 0.2, theme.pieces[5]);
      rectC(0, 0.3, 0.2, 0.38, dark);
      circ(0.05, 0.32, 0.03, pale);
      path([[-0.52, 0.56], [0.52, 0.56]], 0.06, green);
      break;
    }
    case 'bateau': {
      poly([[0, -0.58], [0, 0.08], [-0.44, 0.08]], theme.pieces[5]);
      poly([[0.05, -0.44], [0.05, 0.08], [0.36, 0.08]], theme.pieces[2]);
      path([[0, -0.64], [0, 0.2]], 0.06, trunk);
      poly([[0, -0.64], [0.22, -0.57], [0, -0.5]], theme.pieces[2]);
      poly([[-0.54, 0.14], [0.54, 0.14], [0.37, 0.46], [-0.37, 0.46]], main);
      path([[-0.52, 0.6], [-0.18, 0.6]], 0.06, theme.pieces[0]);
      path([[0.08, 0.6], [0.44, 0.6]], 0.06, theme.pieces[0]);
      break;
    }
    case 'cle': {
      circ(-0.28, -0.28, 0.24, main, 0.11);
      path([[-0.12, -0.12], [0.44, 0.44]], 0.13, main);
      path([[0.28, 0.28], [0.5, 0.16]], 0.1, main);
      path([[0.44, 0.44], [0.66, 0.32]], 0.1, main);
      circ(-0.34, -0.36, 0.05, pale);
      break;
    }
    case 'etoile': {
      const points: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const radius = i % 2 === 0 ? 0.6 : 0.27;
        points.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
      }
      for (let i = 0; i < 10; i++) {
        poly([[0, 0], points[i], points[(i + 1) % 10]], main);
      }
      break;
    }
    case 'ballon': {
      circ(0, -0.16, 0.43, main);
      poly([[-0.09, 0.24], [0.09, 0.24], [0, 0.38]], dark);
      path([[0, 0.38], [-0.13, 0.5], [0.09, 0.6], [-0.04, 0.7]], 0.04, ink);
      circ(-0.16, -0.3, 0.1, pale);
      break;
    }
    case 'parapluie': {
      const canopy: [number, number][] = [];
      for (let i = 0; i <= 8; i++) {
        const angle = Math.PI - (i / 8) * Math.PI;
        canopy.push([Math.cos(angle) * 0.6, 0.02 - Math.sin(angle) * 0.5]);
      }
      poly(canopy, main);
      circ(-0.3, -0.22, 0.07, pale);
      circ(0.05, -0.34, 0.07, pale);
      circ(0.36, -0.18, 0.07, pale);
      path([[0, -0.48], [0, -0.64]], 0.06, ink);
      path([[0, -0.06], [0, 0.44], [0, 0.58], [0.15, 0.64], [0.26, 0.56]], 0.06, ink);
      break;
    }
  }
}
