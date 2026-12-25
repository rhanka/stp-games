/** Pictures that are drawn beside the canvas: the still one of fluid.ts, the small one of scaled.ts. */

/** Texture unit of these pictures: 0 is the 2D one, 1 to 3 belong to the lights. */
export const UNIT = 4;
const SAMPLES = 4;

/** Several samples for each pixel, which smooth edges need. `blitFramebuffer` makes a picture of them. */
export interface Store { color: WebGLRenderbuffer; depth: WebGLRenderbuffer; frame: WebGLFramebuffer }

export function createPicture(gl: WebGL2RenderingContext, format: GLenum, filter: GLenum, width: number, height: number): WebGLTexture {
  const made = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + UNIT);
  gl.bindTexture(gl.TEXTURE_2D, made);
  gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, filter);
  for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  return made;
}

/** Leaves the frame that is bound. When the device refuses it, calls `undo` and throws. */
export function checkFrame(gl: WebGL2RenderingContext, undo: () => void) {
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (status === gl.FRAMEBUFFER_COMPLETE || gl.isContextLost()) return;
  undo();
  throw new Error(`WebGL framebuffer: ${status}`);
}

export function createStore(gl: WebGL2RenderingContext, width: number, height: number): Store {
  const buffer = (format: GLenum) => {
    const made = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, made);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, format, width, height);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    return made;
  };
  const store = { color: buffer(gl.RGBA8), depth: buffer(gl.DEPTH_COMPONENT24), frame: gl.createFramebuffer() };
  gl.bindFramebuffer(gl.FRAMEBUFFER, store.frame);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, store.color);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, store.depth);
  checkFrame(gl, () => freeStore(gl, store));
  return store;
}

export function freeStore(gl: WebGL2RenderingContext, { color, depth, frame }: Store) {
  gl.deleteRenderbuffer(color);
  gl.deleteRenderbuffer(depth);
  gl.deleteFramebuffer(frame);
}

/** Copies the samples of a store in a picture of the same size, then forgets them. No frame is bound after it. */
export function resolve(gl: WebGL2RenderingContext, from: WebGLFramebuffer, to: WebGLFramebuffer, width: number, height: number, what: GLbitfield) {
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
  gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, what, gl.NEAREST);
  gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
}
