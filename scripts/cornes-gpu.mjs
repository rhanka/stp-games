/** Run with node scripts/cornes-gpu.mjs. Real WebGL2, real assets, no application server or saved profile. */
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const cacheDir = await mkdtemp(join(tmpdir(), 'cornes-gpu-'));
const server = await createServer({
  configFile: false, cacheDir, optimizeDeps: { noDiscovery: true, include: [] },
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.route('**/blank.html', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(server.resolvedUrls.local[0] + 'blank.html');
  console.table(await page.evaluate(check));
} finally {
  await browser?.close();
  await server.close();
  await rm(cacheDir, { recursive: true, force: true });
}

async function check() {
  const dir = '/src/games/par-les-cornes/';
  const { testTheme: theme } = await import('/src/core/testing.ts');
  const { RunRenderer } = await import(dir + 'descent/render.ts');
  const { createShow } = await import(dir + 'show.ts');
  const { retainRigs, loadRigs, createHorizon } = await import(dir + 'descent/rigs.ts');
  const { wardrobe } = await import(dir + 'descent/wardrobe.ts');
  const require = (ok, message) => { if (!ok) throw Error(message); };
  const width = 360, height = 360;
  const gl = Object.assign(document.createElement('canvas'), { width, height }).getContext('webgl2', { antialias: false });
  const caps = new Map(Object.entries({
    MAX_VERTEX_ATTRIBS: 16, MAX_VERTEX_UNIFORM_VECTORS: 256, MAX_FRAGMENT_UNIFORM_VECTORS: 224,
    MAX_VERTEX_OUTPUT_COMPONENTS: 64, MAX_FRAGMENT_INPUT_COMPONENTS: 60, MAX_VARYING_VECTORS: 15,
    MAX_VERTEX_TEXTURE_IMAGE_UNITS: 16, MAX_TEXTURE_IMAGE_UNITS: 16, MAX_COMBINED_TEXTURE_IMAGE_UNITS: 32,
    MAX_TEXTURE_SIZE: 2048, MAX_RENDERBUFFER_SIZE: 2048, MAX_DRAW_BUFFERS: 4, MAX_COLOR_ATTACHMENTS: 4, MAX_SAMPLES: 4,
  }).map(([key, n]) => [gl[key], n]));
  const get = gl.getParameter.bind(gl);
  gl.getParameter = name => caps.get(name) ?? get(name);
  gl.getExtension = () => null;
  const activate = gl.activeTexture.bind(gl);
  gl.activeTexture = unit => {
    require(unit - gl.TEXTURE0 < gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS), 'Texture unit overflow');
    activate(unit);
  };
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  for (const method of ['texImage2D', 'texStorage2D']) {
    const original = gl[method].bind(gl);
    gl[method] = (...args) => {
      const [w, h] = args.length === 6 ? [args[5].width, args[5].height] : args.slice(3, 5);
      require(w <= limit && h <= limit, 'Oversize texture ' + w + 'x' + h);
      return original(...args);
    };
  }
  const release = retainRigs();
  const horizon = createHorizon();
  for (let i = 0; i < 500 && (!loadRigs() || !horizon.horizon()); i++) await new Promise(r => setTimeout(r, 20));
  require(loadRigs() && horizon.horizon(), 'Missing models or panorama');

  // Check the actual VAO and both buffer ends, including the last indexed vertex and the last instance.
  const draw = gl.drawElementsInstanced.bind(gl);
  let checked = 0;
  gl.drawElementsInstanced = (mode, count, type, offset, instances) => {
    if (gl.getVertexAttrib(8, gl.VERTEX_ATTRIB_ARRAY_ENABLED)) {
      require(type === gl.UNSIGNED_INT && offset % 4 === 0 && count % 3 === 0, 'Bad indices');
      const indices = new Uint32Array(count);
      gl.getBufferSubData(gl.ELEMENT_ARRAY_BUFFER, offset, indices);
      const last = indices.reduce((a, b) => Math.max(a, b), 0);
      const prev = get(gl.ARRAY_BUFFER_BINDING);
      for (const [i, size, t, start] of [
        [0, 3, gl.FLOAT, 0], [1, 4, gl.BYTE, 12], [9, 4, gl.BYTE, 16], [6, 4, gl.UNSIGNED_BYTE, 20],
        [7, 4, gl.HALF_FLOAT, 24], [8, 4, gl.HALF_FLOAT, 32],
        [2, 4, gl.FLOAT, 0], [3, 4, gl.FLOAT, 16], [4, 4, gl.FLOAT, 32], [5, 4, gl.FLOAT, 48], [10, 4, gl.FLOAT, 80],
      ]) {
        const attr = key => gl.getVertexAttrib(i, gl['VERTEX_ATTRIB_ARRAY_' + key]);
        const step = i === 10 || (i >= 2 && i <= 5), stride = step ? 96 : 40;
        const bytes = t === gl.FLOAT ? 4 : t === gl.HALF_FLOAT ? 2 : 1;
        gl.bindBuffer(gl.ARRAY_BUFFER, attr('BUFFER_BINDING'));
        require(i < gl.getParameter(gl.MAX_VERTEX_ATTRIBS) && attr('ENABLED') && !attr('INTEGER') &&
          attr('TYPE') === t && attr('SIZE') === size && attr('NORMALIZED') === (bytes === 1) &&
          attr('DIVISOR') === +step && attr('STRIDE') === stride && stride % bytes === 0 &&
          gl.getVertexAttribOffset(i, gl.VERTEX_ATTRIB_ARRAY_POINTER) === start && start % bytes === 0 &&
          (step ? instances - 1 : last) * stride + start + size * bytes <= gl.getBufferParameter(gl.ARRAY_BUFFER, gl.BUFFER_SIZE),
        'Invalid model attribute ' + i);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, prev);
      checked++;
    }
    draw(mode, count, type, offset, instances);
  };

  // Merely declaring mediump often still runs in float32. Round the skinning, interpolants and
  // lighting in GLSL. Keep the long world and camera translations in their real highp path.
  const half = `
vec2 q16(vec2 v) { return unpackHalf2x16(packHalf2x16(v)); }
vec3 q16(vec3 v) { return vec3(q16(v.xy),q16(v.zz).x); }
vec4 q16(vec4 v) { return vec4(q16(v.xy),q16(v.zw)); }
mat3x4 q16(mat3x4 m) { return mat3x4(q16(m[0]),q16(m[1]),q16(m[2])); }
`;
  let rounded = false, stages = 0;
  const source = gl.shaderSource.bind(gl);
  gl.shaderSource = (shader, code) => {
    const vertex = gl.getShaderParameter(shader, gl.SHADER_TYPE) === gl.VERTEX_SHADER;
    // Upper bounds, one slot even for an isolated scalar. The compiler can pack more tightly.
    const slots = pattern => [...code.matchAll(pattern)].reduce((n, [, type, size]) =>
      n + (type.startsWith('mat') ? Number(type[3]) : 1) * Number(size ?? 1), 0);
    const uniforms = slots(/^uniform (\w+) \w+(?:\[(\d+)\])?;/gm);
    require(uniforms <= gl.getParameter(vertex ? gl.MAX_VERTEX_UNIFORM_VECTORS : gl.MAX_FRAGMENT_UNIFORM_VECTORS), 'Uniform overflow');
    const samplers = slots(/^uniform (\w*sampler\w+) \w+(?:\[(\d+)\])?;/gm);
    require(samplers <= gl.getParameter(vertex ? gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS : gl.MAX_TEXTURE_IMAGE_UNITS), 'Sampler overflow');
    if (code.includes('vec3 vUV;')) {
      const varyings = slots(/^(?:flat )?(?:in|out) (\w+) \w+(?:\[(\d+)\])?;/gm) - Number(!vertex);
      require(varyings <= gl.getParameter(gl.MAX_VARYING_VECTORS), 'Varying overflow');
      require(code.includes('precision highp float;'), 'World coordinates need highp');
      if (rounded) {
        code = code.replace('void main()', half + 'void main()');
        if (vertex) {
          code = code.replace('vUV = within.xyw;', 'vUV = q16(within.xyw);')
            .replace('mat3x4 m = joints[int(within.z)];', 'mat3x4 m = q16(joints[int(within.z)]);')
            .replace('m += (joints[int(within.x)] - m) * within.y;', 'm = q16(m + q16(q16(q16(joints[int(within.x)]) - m) * within.y));')
            .replace('vec4(p, 1.0) * m', 'q16(q16(vec4(p, 1.0)) * m)')
            .replace('vec4(n, 0.0) * m', 'q16(q16(vec4(n, 0.0)) * m)');
          require(code.includes('q16(m +') && code.includes('q16(vec4(n,') && code.includes('q16(vec4(p,'), 'Missing half skinning');
        } else {
          code = code.replace('round(vUV.z)', 'round(q16(vUV).z)').replaceAll('vUV.xy', 'q16(vUV.xy)')
            .replaceAll('vColor.rgb', 'q16(vColor.rgb)').replace('normalize(vNormal)', 'q16(normalize(q16(vNormal)))')
            .replace('dev(rgb)', 'q16(dev(q16(rgb)))')
            .replace('vec3 n = vNormal;', 'vec3 n = q16(vNormal);')
            .replace('vec4(rgb * vColor.a,', 'vec4(q16(rgb) * vColor.a,');
          require(code.includes('q16(vColor.rgb)') && code.includes('q16(vNormal)') && code.includes('q16(vUV).z'), 'Missing half varyings');
        }
        stages++;
      }
    }
    source(shader, code);
  };

  const clear = gl.clearColor.bind(gl);
  gl.clearColor = () => clear(0, 0, 0, 0);
  const picture = (renderer, texture) => {
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.activeTexture(gl.TEXTURE0);
    renderer.draw(width, height, performance.now(), { left: 0, top: 0, scale: 1 });
    const bytes = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    require(gl.getError() === gl.NO_ERROR, 'WebGL error');
    return bytes;
  };
  const atlas = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, atlas);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, horizon.horizon().atlas);
  gl.generateMipmap(gl.TEXTURE_2D);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
  const empty = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, empty);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.generateMipmap(gl.TEXTURE_2D);
  const results = [];
  for (const level of ['medium', 'low']) for (rounded of [false, true]) {
    const renderer = new RunRenderer(gl, { view: { width, height }, theme, reducedMotion: true, level });
    require(!renderer.failure && renderer.level === level, 'Unexpected shader fallback ' + renderer.failure);
    renderer.drawBackdrop = () => {};
    for (const [id, detail] of [['tuba', 'near'], ['tuba', 'middle'], ['tuba', 'far'], ['sacha', 'near']]) {
      const where = [level, rounded ? 'half' : 'native', id, detail].join(' ');
      while (!wardrobe.prepare([[id, detail]])) await new Promise(r => setTimeout(r, 1));
      const show = createShow({ prepare: () => true, copy: () => wardrobe.copy(id, detail) }, true);
      renderer.record(r => show.draw3d(r, { qui: id }, { angle: Math.PI + 2.5, place: 0, size: 1 }), theme, true);
      for (const batch of renderer.scene.batches) if (!batch.model?.joints) batch.count = 0;
      const pixels = picture(renderer, null);
      let visible = 0, bright = 0;
      const limbs = [0, 0, 0, 0];
      for (let i = 0; i < pixels.length; i += 4) {
        if (!pixels[i + 3]) continue;
        visible++;
        if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > 90) bright++;
        const x = i / 4 % width, y = Math.floor(i / 4 / width);
        if (y > 125 && y < 181 && Math.abs(x - 180) > 38) limbs[Number(x > 180)]++;
        if (y > 50 && y < 106 && Math.abs(x - 180) > 5) limbs[2 + Number(x > 180)]++;
      }
      results.push({ where, visible, bright, limbs: limbs.join('/') });
      require(visible > 5000 && bright > visible * .55, where + ' missing or black ' + visible + '/' + bright);
      // The smallest Tuba mesh covers over 230 pixels per hand and over 1100 per leg.
      if (id === 'tuba') require(limbs.every((n, i) => n > (i < 2 ? 150 : 700)), where + ' missing limb ' + limbs);
      for (const texture of [atlas, empty]) {
        const next = picture(renderer, texture);
        require(next.every((byte, i) => byte === pixels[i]), where + ' changed with atlas');
      }
      show.dispose();
    }
    renderer.dispose();
  }
  require(checked >= 48 && stages === 4, 'Missing draws or half-float probes');
  horizon.dispose();
  release();
  return results;
}
