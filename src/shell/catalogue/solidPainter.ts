// Draws the boxes that the games have made themselves, with one WebGL context for all of them. A script apart, with the painter of the 2D views: a shelf where every box is painted never asks for it.
import { link } from '../../gl/program';
import { drawPrint } from './painter';
import { contextRestored } from './queue';
import { ASPECT, eyeMatrix, FLOATS, lightMatrix, linear, meshOf, placeOf, roomMesh, type Solid, type SolidMesh, SUN } from './solid';
import { FRAGMENT, LIGHT_FRAGMENT, LIGHT_VERTEX, VERTEX } from './solidShaders';

export { paint } from './painter';

const MAP = 1024;
/** Pixels of a print for its width. */
const PRINT = 256;
/** Size of the things of a figure, for those of its box. */
const ALONE = 0.92;

function start(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL2 is not available');
  const programs = [link(gl, LIGHT_VERTEX, LIGHT_FRAGMENT), link(gl, VERTEX, FRAGMENT)] as const;
  /** A browser keeps these places by name once the program is linked. */
  const at = programs.map((program) => (name: string) => gl.getUniformLocation(program, name));
  const maps = [0, 1].map(() => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, MAP, MAP);
    // The rest is what WebGL gives by itself: smooth when near, and lit when not farther than the map says.
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    return { texture, frame };
  });
  // A box without a print samples what is left here: a map of depth would be refused, and the box would stay empty.
  gl.bindTexture(gl.TEXTURE_2D, null);
  const load = ({ vertices, indices }: SolidMesh) => {
    const [array, ...buffers] = [gl.createVertexArray(), gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    for (let i = 0; i < FLOATS / 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, FLOATS * 4, i * 12);
    }
    return {
      draw() {
        gl.bindVertexArray(array);
        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      },
      free() {
        gl.deleteVertexArray(array);
        for (const buffer of buffers) gl.deleteBuffer(buffer);
      },
    };
  };
  const room = load(roomMesh());
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  return { gl, programs, at, maps, load, room };
}

const source = document.createElement('canvas');
let shared: ReturnType<typeof start> | null | undefined;
source.addEventListener('webglcontextlost', (event) => event.preventDefault());
source.addEventListener('webglcontextrestored', () => {
  shared = undefined;
  contextRestored.value++;
});

/** Draws a box on `target`, `width` pixels wide. `alone`: its things and their shadow, on nothing. False when the device cannot: the plain ground of the box stays. */
export function paintSolid(solid: Solid, target: HTMLCanvasElement, width: number, alone = false): boolean {
  if (shared === undefined) {
    try {
      shared = start(source);
    } catch (error) {
      console.error(error);
      shared = null;
    }
  }
  if (!shared || shared.gl.isContextLost()) return false;
  const frees: (() => void)[] = [];
  try {
    draw(shared, alone ? { ...solid, parts: solid.parts.filter((_, k) => !solid.behind?.includes(k)) } : solid, target, width, alone, frees);
    return !shared.gl.isContextLost();
  } catch (error) {
    // A faulty box must not hold back those that wait behind it.
    console.error(error);
    return false;
  } finally {
    for (const free of frees) free();
  }
}

/** Puts in `frees` what gives back the memory of each thing, as soon as the thing is made. */
function draw({ gl, programs, at, maps, load, room }: ReturnType<typeof start>, solid: Solid, target: HTMLCanvasElement, width: number, alone: boolean, frees: (() => void)[]) {
  const height = Math.round(width / ASPECT);
  const meshes = solid.shapes.map((shape) => {
    const mesh = load(meshOf(shape));
    frees.push(mesh.free);
    return mesh;
  });
  const places = solid.parts.map(placeOf);
  gl.activeTexture(gl.TEXTURE0); // a box that failed may have left another one
  const prints = solid.prints.map((print) => {
    const drawn = drawPrint(print, PRINT);
    const texture = gl.createTexture();
    frees.push(() => gl.deleteTexture(texture));
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (!drawn) return texture; // the thing keeps a plain dark side
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawn);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  });

  const lights = [lightMatrix(SUN), lightMatrix([0, 1, 0])];
  gl.useProgram(programs[0]);
  gl.viewport(0, 0, MAP, MAP);
  lights.forEach((light, i) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, maps[i].frame);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(at[0]('seen'), false, light);
    solid.parts.forEach((part, k) => {
      if (part[3] > 0.5) return; // what gives light casts no shadow
      gl.uniformMatrix4fv(at[0]('place'), false, places[k]);
      meshes[part[0]].draw();
    });
  });

  source.width = width;
  source.height = height;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, width, height);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(programs[1]);
  const to = at[1];
  const [near, far, night, ...eye] = solid.room;
  // Alone, a little smaller: what a box cuts at its sides is whole.
  gl.uniformMatrix4fv(to('seen'), false, eyeMatrix(solid.room).map((value, i) => (alone && i % 4 < 2 ? value * ALONE : value)));
  gl.uniformMatrix4fv(to('sun'), false, lights[0]);
  gl.uniformMatrix4fv(to('sky'), false, lights[1]);
  gl.uniform3fv(to('eye'), eye.slice(0, 3));
  gl.uniform3fv(to('near'), linear(near));
  gl.uniform3fv(to('far'), linear(far));
  gl.uniform1f(to('night'), night);
  // The print of each thing has the first place, which is that of a sampler that nobody has set.
  ['sunMap', 'skyMap'].forEach((name, i) => {
    gl.uniform1i(to(name), i + 1);
    gl.activeTexture(gl.TEXTURE1 + i);
    gl.bindTexture(gl.TEXTURE_2D, maps[i].texture);
  });
  gl.activeTexture(gl.TEXTURE0);
  gl.uniformMatrix4fv(to('place'), false, placeOf([]));
  gl.uniform4f(to('look'), 0, 0, 0, alone ? 4 : 3);
  room.draw();
  solid.parts.forEach((part, k) => {
    const [shape, color, gloss, glow, print] = part;
    gl.uniformMatrix4fv(to('place'), false, places[k]);
    gl.uniform3fv(to('color'), linear(color));
    gl.uniform4f(to('look'), gloss < 0 ? -1 - gloss : gloss, gloss < 0 ? 1 : 0, glow, print > 0 ? 1 : print < 0 ? 2 : 0);
    if (print !== 0) gl.bindTexture(gl.TEXTURE_2D, prints[Math.abs(print) - 1]);
    meshes[shape].draw();
  });
  target.width = width;
  target.height = height;
  // Before the browser clears the WebGL canvas, which it does between two frames.
  target.getContext('2d')!.drawImage(source, 0, 0);
}
