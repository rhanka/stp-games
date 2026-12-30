// Loaded by the artwork browser on the runner. This module is outside the published site.
import '@sentropic/design-system-themes/css/sent-tech.css';
import '../theme/games.css';
import { drawMachine, drawWheel, WHEELS } from '../../games/degringolade/karts3d';
import { BALLS, flipper, hex, Pen } from '../../games/flipper/kit';
import { BALL } from '../../games/flipper/steel3d';
import { C } from '../../games/la-barque-coincee/view2d';
import { vessel } from '../../games/la-barque-coincee/view3d';
import { GLRenderer } from '../../gl/renderer';
import { readTheme } from '../../gl/theme';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { type Placement, type Recorded, SceneRenderer } from '../../gl3d/renderer';
import type { Renderer3D, Vec3 } from '../../gl3d/types';

/** Draw with the game's lights and materials onto a transparent launcher foreground. */
class IconRenderer extends SceneRenderer {
  protected override paint(width: number, height: number, place: Placement, { camera, batches }: Recorded = this.scene) {
    const { gl } = this;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (camera) this.drawBatches(width, height, place, batches, camera.views);
  }
}

const ICONS: Record<string, {
  distance: number; yaw: number; pitch: number; target: Vec3; draw(r: Renderer3D): void;
}> = {
  flipper: {
    distance: 7.3, yaw: -0.16, pitch: 0.93, target: [0.98, 0.18, 0],
    draw(r) {
      r.material('varnish', 3);
      r.box(0.98, -0.17, 0, 4.35, 0.32, 3.24, hex('4a2b1e'), 0.12);
      r.material('wood', 2);
      r.box(0.98, -0.045, 0, 4.16, 0.09, 3.07, hex('a07a55'), 0.06);
      r.shadow(1.31, 0.003, -0.69, 1.46, 1.46);
      r.push();
      r.translate(-0.37, 0, 0.61);
      r.rotateY(0.16);
      r.scale(1.15);
      flipper(new Pen(r), 2.35, hex('db4732'), hex('f1bd62'), hex('f5d788'));
      r.pop();
      r.push();
      r.translate(1.31, 0.73, -0.69);
      r.scale(0.73);
      r.material('steel');
      r.mesh(BALLS[0], 0, 0, 0, hex(BALL));
      r.pop();
    },
  },
  degringolade: {
    distance: 7, yaw: 1.42, pitch: 0.22, target: [0, 0.68, 0.08],
    draw(r) {
      drawMachine(r, 'lame', 'nox');
      for (const { x, z, r: radius, wide } of WHEELS) {
        r.push();
        r.translate(x, radius, z);
        r.scale(wide, radius, radius);
        drawWheel(r);
        r.pop();
      }
    },
  },
  'la-barque-coincee': {
    distance: 4.5, yaw: -0.18, pitch: 0.48, target: [0, 0.35, 0],
    draw: (r) => vessel(r, {
      x: 0, y: 0, length: 2, hero: true, paint: C.red,
      vertical: false, selected: false, wake: 0, ring: 0,
    }, 0),
  },
};

export function icon(id: string): string {
  const model = ICONS[id];
  if (!model) throw new Error(`No artwork camera for ${id}`);
  const size = 1024;
  const view = { width: size, height: size };
  const canvas = document.createElement('canvas');
  // The renderer reuses the context, so choose an alpha channel before it opens it.
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true });
  if (!gl) throw new Error('WebGL2 is required to render the icon');
  const renderer = new GLRenderer(canvas, {
    view, theme: readTheme(false), scene: IconRenderer, reducedMotion: true,
    onLost: () => {}, onRestore: () => {},
  });
  renderer.resize(size, size, 1);
  const camera = createPerspectiveCamera(view, model);
  if (!renderer.frame(() => {}, (r) => {
    r.begin(camera, { whole: true });
    model.draw(r);
  })) throw new Error(`Could not draw ${id}`);
  const png = canvas.toDataURL('image/png');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return png;
}
