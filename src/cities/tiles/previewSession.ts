/** Owns the lifetime of a mounted city preview, including queued frames and listeners. */
export class PreviewSession {
  private readonly controller = new AbortController();
  private frame?: number;
  private last?: number;
  get signal() { return this.controller.signal; }

  schedule(draw: FrameRequestCallback) {
    if (this.signal.aborted) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = undefined;
      if (!this.signal.aborted) draw(now);
    });
  }

  elapsed(now: number) {
    const elapsed = now - (this.last ?? now);
    this.last = now;
    return elapsed;
  }

  resetClock() { this.last = undefined; }

  dispose() {
    if (this.signal.aborted) return;
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.controller.abort();
  }
}

export function canvasAspect(width: number, height: number): number | undefined {
  return width > 0 && height > 0 ? width / height : undefined;
}
