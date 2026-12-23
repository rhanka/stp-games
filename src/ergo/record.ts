import type { DrawCall } from '../core/testing';
import type { Renderer, Theme } from '../gl/types';
import type { Renderer3D } from '../gl3d/types';

export interface Recording {
  view: { width: number; height: number };
  theme: Theme;
  calls: DrawCall[];
}

/** The part of the `GLRenderer` class that the recorder needs. */
export interface FrameSource {
  prototype: { frame(draw: (renderer: Renderer) => void, drawScene?: (renderer: Renderer3D) => void): void };
}

/** Passes every call on to the real renderer, unchanged, and keeps a copy. */
export function recorder(target: Renderer): { renderer: Renderer; recording: Recording } {
  const calls: DrawCall[] = [];
  const renderer: Renderer = {
    get theme() { return target.theme; },
    get width() { return target.width; },
    get height() { return target.height; },
    get reducedMotion() { return target.reducedMotion; },
    get pixels() { return target.pixels; },
    opacity(...args) {
      calls.push({ method: 'opacity', args });
      target.opacity(...args);
    },
    clear(...args) {
      calls.push({ method: 'clear', args });
      target.clear(...args);
    },
    rect(...args) {
      calls.push({ method: 'rect', args });
      target.rect(...args);
    },
    circle(...args) {
      calls.push({ method: 'circle', args });
      target.circle(...args);
    },
    line(...args) {
      calls.push({ method: 'line', args });
      target.line(...args);
    },
    poly(...args) {
      calls.push({ method: 'poly', args: [[...args[0]], args[1]] });
      target.poly(...args);
    },
    text(...args) {
      calls.push({ method: 'text', args });
      target.text(...args);
    },
    measureText: (...args) => target.measureText(...args),
  };
  return { renderer, recording: { view: { width: target.width, height: target.height }, theme: target.theme, calls } };
}

/** Records every frame that a renderer class draws from now on, without its 3D scene. Returns the way to undo it. */
export function recordFrames(source: FrameSource, onFrame: (recording: Recording) => void): () => void {
  const { prototype } = source;
  const original = prototype.frame;
  prototype.frame = function (draw, drawScene) {
    original.call(this, (target) => {
      const { renderer, recording } = recorder(target);
      draw(renderer);
      onFrame(recording);
    }, drawScene);
  };
  return () => {
    prototype.frame = original;
  };
}
