/** Photo for the owner on ?debug=gpu. Only the race calls this, once per drawn frame. */
export function gpuReadout(gl: WebGL2RenderingContext, renderer: string) {
  const panel = document.createElement('div');
  Object.assign(panel.style, {
    position: 'fixed', top: '4%', left: '3%', maxWidth: '94%', zIndex: '1000', padding: '.5em',
    pointerEvents: 'none', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
    font: 'bold clamp(16px, 3.6vmin, 32px)/1.2 monospace', color: 'white', background: '#07132bef',
  });
  document.body.append(panel);
  const precision = (stage: GLenum, type: GLenum) => {
    const p = gl.getShaderPrecisionFormat(stage, type);
    return p ? `${p.precision} (−${p.rangeMin}/+${p.rangeMax})` : '?';
  };
  const formats = (stage: GLenum) => `med ${precision(stage, gl.MEDIUM_FLOAT)}  high ${precision(stage, gl.HIGH_FLOAT)}`;
  const limit = (key: GLenum) => gl.getParameter(key);
  const lines = [
    renderer || limit(gl.RENDERER),
    `Texture ${limit(gl.MAX_TEXTURE_SIZE)}  MSAA ${limit(gl.SAMPLES)}/${limit(gl.MAX_SAMPLES)}  MRT ${limit(gl.MAX_DRAW_BUFFERS)}`,
    `Attrib ${limit(gl.MAX_VERTEX_ATTRIBS)}  Vars ${limit(gl.MAX_VARYING_VECTORS)}  Unif V/F ${limit(gl.MAX_VERTEX_UNIFORM_VECTORS)}/${limit(gl.MAX_FRAGMENT_UNIFORM_VECTORS)}`,
    `V  ${formats(gl.VERTEX_SHADER)}`,
    `F  ${formats(gl.FRAGMENT_SHADER)}`,
  ].join('\n');
  let start = 0, count = 0;
  return {
    frame(now: number, level: string) {
      const elapsed = now - start;
      count++;
      if (start && elapsed < 1000) return;
      const rate = start && elapsed > 0 ? (1000 * count / elapsed).toFixed(1) : '…';
      panel.textContent = `${lines}\n${gl.drawingBufferWidth} × ${gl.drawingBufferHeight}  ${level}  ${rate} img/s`;
      start = now;
      count = 0;
    },
    dispose() { panel.remove(); },
  };
}
