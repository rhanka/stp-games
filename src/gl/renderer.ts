// The engine comes from @sentropic/scene; the site keeps its learnt-quality storage and its guard.
import { GLRenderer as EngineRenderer, type GLRendererInit } from '@sentropic/scene/canvas';
import type { Store } from '@sentropic/scene/quality';
import { deviceKey, localStore } from '../core/storage';

export * from '@sentropic/scene/canvas';

/** As before: the learnt quality of the device is kept, one entry for the device. */
export class GLRenderer extends EngineRenderer {
  constructor(canvas: HTMLCanvasElement, init: GLRendererInit) {
    // The guarded page store, as in gl3d/quality: importing it here would pull the 3D part into the page.
    let store: Store | null = null;
    try {
      store = localStore() ?? null;
    } catch {
      store = null; // refused by the browser
    }
    super(canvas, { ...init, memory: init.memory ?? (store ? { key: deviceKey('3d-quality'), store } : undefined) });
  }
}
