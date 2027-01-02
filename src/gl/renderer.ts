// The engine comes from @sentropic/scene; the site keeps its learnt-quality storage and its guard.
import { GLRenderer as EngineRenderer, type GLRendererInit as EngineInit } from '@sentropic/scene/canvas';
import type { SceneRenderer as EngineSceneRenderer } from '@sentropic/scene/renderer';
import { pageStore, QUALITY_KEY } from '../gl3d/quality';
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
    const store = pageStore();
    super(canvas, { ...init, scene: init.scene as EngineInit['scene'], memory: init.memory ?? (store ? { key: QUALITY_KEY, store } : undefined) } as EngineInit);
  }

  // The engine exposes its current scene at runtime for the frame counter.
  get #siteScene() {
    return (this as unknown as { scene: { readyToDraw?(now: number): boolean; interruptTiming?(): void } | null }).scene;
  }

  override ready() {
    return (this.#siteScene?.readyToDraw?.(performance.now()) ?? true) && super.ready();
  }

  interruptTiming() {
    this.#siteScene?.interruptTiming?.();
  }

  /** The drawings of the site, over the scene when there is one. */
  override frame(draw: (renderer: Renderer) => void, drawScene?: (renderer: Renderer3D) => void): boolean {
    return super.frame(
      draw as Parameters<EngineRenderer['frame']>[0],
      drawScene as Parameters<EngineRenderer['frame']>[1],
    );
  }
}
