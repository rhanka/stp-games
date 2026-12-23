import { FluidMeter, type Step } from './fluidMeter';
import type { Level } from './quality';
import { SceneRenderer } from './renderer';
import type { Scene, SceneInit } from './scene';

/** What fluid.ts and scaled.ts share: the pixels and the lights follow a list of steps, and the step is kept for each game. */
export class SteppedRenderer extends SceneRenderer {
  declare protected readonly meter: FluidMeter;
  /** The level of the current shaders. Set by `setupSolid`, which the constructor of the parent calls: no first value here. */
  declare protected linked: Level;

  constructor(gl: WebGL2RenderingContext, init: SceneInit, scene?: Scene, steps?: readonly Step[]) {
    super(gl, init, scene, new FluidMeter(init.name, init.level, undefined, steps));
  }

  override setImage(image: SceneInit['image']): boolean {
    this.meter.image = image;
    return this.changeSolid();
  }

  protected override setupSolid() {
    this.linked = this.level;
    super.setupSolid();
  }

  /** Without new shaders when only the number of pixels changes. */
  protected override changeSolid(): boolean {
    if (this.failure === undefined && this.linked !== this.level) return super.changeSolid();
    this.shown = null;
    return true;
  }
}
