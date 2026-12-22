import { link } from '../gl/program';
import type { Theme } from '../gl/types';
import { VERTEX_FLOATS } from './geometry';
import { INSTANCE_FLOATS, Scene, type SceneInit, sharedGeometry } from './scene';
import type { EyeView, Renderer3D, Vec3 } from './types';

const ATTRIBUTES = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec4 row0; // placement: the rows of a 3 x 4 matrix
layout(location = 3) in vec4 row1;
layout(location = 4) in vec4 row2;
layout(location = 5) in vec4 size; // width, height, depth, corner radius
layout(location = 6) in vec4 color;
uniform mat4 view;
uniform mat4 projection;
uniform vec2 fog; // start, 1 / length
vec4 place(vec3 local) {
  vec4 point = vec4(local, 1.0);
  return view * vec4(dot(row0, point), dot(row1, point), dot(row2, point), 1.0);
}
float fogAt(vec4 eye) { return clamp((-eye.z - fog.x) * fog.y, 0.0, 1.0); }
`;

const SOLID_VERTEX = `${ATTRIBUTES}
out vec3 vNormal;
out float vFog;
flat out vec4 vColor;
void main() {
  vec4 eye = place(position * (size.xyz - 2.0 * size.w) + normal * size.w);
  // The normal of a rounded box does not depend on its size, because its corners are never stretched.
  vec3 n = size.w > 0.0 ? normal : normal / size.xyz;
  // Matrix of cofactors: right for any scale of the groups.
  vNormal = vec3(dot(cross(row1.xyz, row2.xyz), n), dot(cross(row2.xyz, row0.xyz), n), dot(cross(row0.xyz, row1.xyz), n));
  vFog = fogAt(eye);
  vColor = color;
  gl_Position = projection * eye;
}`;

// Soft light: it wraps around the shapes, a horizontal surface keeps the exact colour of the theme, and the faces turned
// away go to a slightly cool shade, never to black.
const SOLID_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vNormal;
in float vFog;
flat in vec4 vColor;
uniform vec3 light;
uniform float ambient;
uniform vec3 fogColor;
out vec4 result;
void main() {
  float lit = min((dot(normalize(vNormal), light) + 1.0) / (light.y + 1.0), 1.0);
  vec3 shade = ambient * vec3(0.93, 0.98, 1.1);
  vec3 rgb = mix(vColor.rgb * mix(shade, vec3(1.0), lit), fogColor, vFog);
  result = vec4(rgb * vColor.a, vColor.a);
}`;

const SHADOW_VERTEX = `${ATTRIBUTES}
out vec2 vPlane;
flat out vec2 vHalf;
flat out vec4 vColor;
void main() {
  vec4 eye = place(position * size.xyz);
  vPlane = position.xz * size.xz;
  vHalf = size.xz * 0.5;
  vColor = vec4(color.rgb, color.a * (1.0 - fogAt(eye)));
  gl_Position = projection * eye;
}`;

const SHADOW_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vPlane;
flat in vec2 vHalf;
flat in vec4 vColor;
out vec4 result;
void main() {
  float radius = min(vHalf.x, vHalf.y);
  float d = length(max(abs(vPlane) - vHalf + radius, 0.0)) / radius;
  float alpha = vColor.a * (1.0 - smoothstep(0.3, 1.0, d));
  result = vec4(vColor.rgb * alpha, alpha);
}`;

const DEFAULT_LIGHT: Vec3 = [-0.45, 0.8, 0.4];
const DEFAULT_AMBIENT = 0.55;
const INSTANCE_LAYOUT = [4, 4, 4, 4, 4];

const UNIFORMS = ['view', 'projection', 'fog', 'light', 'ambient', 'fogColor'] as const;
interface Program {
  program: WebGLProgram;
  at: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
}

/** Draws a `Scene` on the context of the 2D renderer, which then restores its own program and buffers. */
export class SceneRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly scene: Scene;
  private solid!: Program;
  private shadow!: Program;
  /** In the order of `scene.batches`. */
  private buffers: { vertexArray: WebGLVertexArrayObject; instances: WebGLBuffer }[] = [];

  /** The context needs a depth buffer. */
  constructor(gl: WebGL2RenderingContext, init: SceneInit) {
    this.gl = gl;
    this.scene = new Scene(init);
    this.setup();
  }

  /** Changes the logical size of the areas of the cameras. */
  setView(view: { width: number; height: number }) {
    this.scene.width = view.width;
    this.scene.height = view.height;
  }

  /** Creates every GL object, or none when it throws. Called again after a restored context. */
  setup() {
    const { gl } = this;
    this.solid = this.link(SOLID_VERTEX, SOLID_FRAGMENT);
    try {
      this.shadow = this.link(SHADOW_VERTEX, SHADOW_FRAGMENT);
    } catch (error) {
      gl.deleteProgram(this.solid.program);
      throw error;
    }
    const { vertices, indices } = sharedGeometry();
    const meshes = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, meshes);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    // An index buffer is bound inside a vertex array only, so that the 2D one stays as it is.
    const elements = gl.createBuffer();
    this.buffers = this.scene.batches.map((_, i) => {
      const vertexArray = gl.createVertexArray();
      gl.bindVertexArray(vertexArray);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
      if (i === 0) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, meshes);
      for (const location of [0, 1]) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 3, gl.FLOAT, false, VERTEX_FLOATS * 4, location * 12);
      }
      const instances = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      let offset = 0;
      INSTANCE_LAYOUT.forEach((size, index) => {
        gl.enableVertexAttribArray(index + 2);
        gl.vertexAttribPointer(index + 2, size, gl.FLOAT, false, INSTANCE_FLOATS * 4, offset * 4);
        gl.vertexAttribDivisor(index + 2, 1);
        offset += size;
      });
      return { vertexArray, instances };
    });
    gl.bindVertexArray(null);
  }

  /** Clears the canvas and draws what `draw` asks for. `width` and `height` are the size of the drawing buffer. */
  frame(draw: (renderer: Renderer3D) => void, theme: Theme, reducedMotion: boolean, width: number, height: number) {
    const { gl, scene, buffers } = this;
    scene.theme = theme;
    scene.reducedMotion = reducedMotion;
    scene.reset();
    draw(scene);

    const { batches, camera, look } = scene;
    const background = look?.background ?? theme.background;
    gl.clearColor(background[0], background[1], background[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!camera) return;

    for (let i = 0; i < batches.length; i++) {
      const { data, count } = batches[i];
      if (count === 0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i].instances);
      // A new store each time: the card may still be reading the one of the last frame.
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW, 0, count * INSTANCE_FLOATS);
    }

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    for (let i = 0; i < camera.views.length; i++) this.drawView(camera.views[i], width, height);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
  }

  private drawView(eye: EyeView, width: number, height: number) {
    const { gl, scene, buffers } = this;
    const { area } = eye;
    const left = Math.round((area.x / scene.width) * width);
    const right = Math.round(((area.x + area.width) / scene.width) * width);
    const top = Math.round((area.y / scene.height) * height);
    const bottom = Math.round(((area.y + area.height) / scene.height) * height);
    gl.viewport(left, height - bottom, right - left, bottom - top);
    this.setUniforms(this.shadow, eye);
    this.setUniforms(this.solid, eye);

    const { ranges } = sharedGeometry();
    let current: 'solid' | 'shadow' | 'glass' = 'solid';
    gl.disable(gl.BLEND);
    for (let i = 0; i < scene.batches.length; i++) {
      const { shape, translucent, count } = scene.batches[i];
      if (count === 0) continue;
      const kind = shape === 'shadow' ? 'shadow' : translucent ? 'glass' : 'solid';
      if (kind !== current) {
        // Blended shapes are hidden by the opaque ones, but hide nothing themselves.
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        if (kind === 'shadow') {
          gl.useProgram(this.shadow.program);
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.polygonOffset(-1, -2); // a shadow lies exactly on its surface
        } else {
          gl.useProgram(this.solid.program);
          gl.disable(gl.POLYGON_OFFSET_FILL);
        }
        current = kind;
      }
      gl.bindVertexArray(buffers[i].vertexArray);
      gl.drawElementsInstanced(gl.TRIANGLES, ranges[shape].count, gl.UNSIGNED_SHORT, ranges[shape].first * 2, count);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.enable(gl.BLEND);
    gl.depthMask(true);
  }

  private setUniforms({ program, at }: Program, eye: EyeView) {
    const { gl } = this;
    const { look, theme } = this.scene;
    const light = look?.light ?? DEFAULT_LIGHT;
    const length = Math.hypot(light[0], light[1], light[2]);
    const fog = look?.fog;
    const fogColor = fog?.color ?? look?.background ?? theme.background;
    gl.useProgram(program);
    gl.uniformMatrix4fv(at.view, false, eye.view);
    gl.uniformMatrix4fv(at.projection, false, eye.projection);
    gl.uniform2f(at.fog, fog ? fog.near : 0, fog ? 1 / (fog.far - fog.near) : 0);
    gl.uniform3f(at.light, light[0] / length, light[1] / length, light[2] / length);
    gl.uniform1f(at.ambient, look?.ambient ?? DEFAULT_AMBIENT);
    gl.uniform3f(at.fogColor, fogColor[0], fogColor[1], fogColor[2]);
  }

  private link(vertex: string, fragment: string): Program {
    const program = link(this.gl, vertex, fragment);
    const at = {} as Program['at'];
    for (const name of UNIFORMS) at[name] = this.gl.getUniformLocation(program, name);
    return { program, at };
  }
}
