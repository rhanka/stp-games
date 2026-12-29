// The engine comes from @sentropic/scene; the site keeps its learnt-quality storage and its guard.
import { GLRenderer as EngineRenderer, type GLRendererInit } from '@sentropic/scene/canvas';
import { pageStore, QUALITY_KEY } from '../gl3d/quality';

export * from '@sentropic/scene/canvas';

/** As before: the learnt quality of the device is kept, one entry for the device. */
export class GLRenderer extends EngineRenderer {
  constructor(canvas: HTMLCanvasElement, init: GLRendererInit) {
    const store = pageStore();
    super(canvas, { ...init, memory: init.memory ?? (store ? { key: QUALITY_KEY, store } : undefined) });
  }
}
