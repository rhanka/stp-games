// The engine comes from @sentropic/scene; the site keeps its learnt-quality storage and its guard.
import { GLRenderer as EngineRenderer, type GLRendererInit as EngineInit } from '@sentropic/scene/canvas';
import type { Store } from '@sentropic/scene/quality';
import type { SceneRenderer as EngineSceneRenderer } from '@sentropic/scene/renderer';
import { deviceKey, localStore } from '../core/storage';
import type { SceneRenderer } from '../gl3d/renderer';
import type { Renderer3D } from '../gl3d/types';
import type { Renderer, Theme } from './types';

export * from '@sentropic/scene/canvas';

/** As at the creation of the canvas: the 3D renderer of the package or ours, which sets the model atlas unit. */
export interface GLRendererInit extends Omit<EngineInit, 'scene' | 'theme'> {
  theme: Theme;
  scene?: typeof SceneRenderer | typeof EngineSceneRenderer;
  /** The current round's options, for renderers with game-specific settings. */
  options?: Readonly<Record<string, string>>;
}

/** As before: the learnt quality of the device is kept, one entry for the device. */
export class GLRenderer extends EngineRenderer {
  declare theme: Theme;

  constructor(canvas: HTMLCanvasElement, init: GLRendererInit) {
    // The guarded page store, as in gl3d/quality: importing it here would pull the 3D part into the page.
    let store: Store | null = null;
    try {
      store = localStore() ?? null;
    } catch {
      store = null; // refused by the browser
    }
    super(canvas, { ...init, scene: init.scene as EngineInit['scene'], memory: init.memory ?? (store ? { key: deviceKey('3d-quality'), store } : undefined) } as EngineInit);
  }

  /** The drawings of the site, over the scene when there is one. */
  override frame(draw: (renderer: Renderer) => void, drawScene?: (renderer: Renderer3D) => void): boolean {
    return super.frame(
      draw as Parameters<EngineRenderer['frame']>[0],
      drawScene as Parameters<EngineRenderer['frame']>[1],
    );
  }
}
