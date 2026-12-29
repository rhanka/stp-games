// The engine comes from @sentropic/scene; the site keeps its native-pixels measure.
import { ScaledRenderer as EngineScaled } from '@sentropic/scene/scaled';

export * from '@sentropic/scene/scaled';

export class ScaledRenderer extends EngineScaled {
  /** The canvas at the size the device allows at most, in full. */
  protected nativePixels(cssWidth: number, cssHeight: number, device: number): number {
    const limit = this.gl.getParameter(this.gl.MAX_RENDERBUFFER_SIZE) as number;
    (this as unknown as { share: number }).share = 1;
    return Math.min(device, limit / Math.max(1, cssWidth, cssHeight));
  }
}
