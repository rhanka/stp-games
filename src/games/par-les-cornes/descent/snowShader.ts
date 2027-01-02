/** The snow of a run, its ice, its rock and its lines of dye: page 6 of the shader of the models. It holds the light of light.ts. */
const snow = `
  if (page == 6.0) {
    highp vec2 p = vec2(vCrust, vUV.y);
    highp float away = 1.0 / gl_FragCoord.w;
    float close = 1.0 - smoothstep(16.0, 85.0, away);
    vec3 broad = snowGrain(p * vec2(.065, .03125) + vSpruceShadow * .01);
    vec3 drift = snowGrain(p * vec2(.31, .125) + broad.rg * .28);
    float cover = vUV.x, ice = smoothstep(.12, .82, cover + (broad.r - .5) * .34), powder = clamp(-cover, 0.0, 1.0), deep = clamp(vOwn.z, 0.0, 1.0);
    vec3 crystal = vec3(.5);
    highp vec2 crystalUV = p * 2.5;
    // Gradients need neighbouring fragments even where the sample itself is skipped.
    highp vec2 cx = dFdx(crystalUV), cy = dFdy(crystalUV);
    if (close > 0.0 || deep > 0.0) crystal = textureGrad(grain, fract(crystalUV), cx, cy).rgb;
    // The two ways along the surface, from the screen.
    highp vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
    highp vec2 ux = dFdx(p), uy = dFdy(p);
    vec3 across = normalize(dx * uy.y - dy * ux.y + vec3(1e-6)), along = normalize(dy * ux.x - dx * uy.x + vec3(0.0, 0.0, 1e-6));
    if (dot(cross(along, across), n) < 0.0) along = -along;
    // Waves that cross the run: they pass under the board and give the speed.
    highp float beat = 6.283185 * (p.y * .625 + broad.g * 1.1 + p.x * .11), comb = 6.283185 * (p.y * 3.25 + p.x * .6 + drift.r * .5);
    float waves = (1.0 - smoothstep(.5, 2.6, fwidth(beat))) * (1.0 - ice), teeth = (1.0 - smoothstep(.4, 2.2, fwidth(comb))) * (1.0 - ice) * (1.0 - powder);
    vec2 bump = (broad.gb - .5) * .15 + (drift.gr - .5) * mix(.17, .2, ice) + (crystal.rg - .5) * (.30 + .25 * powder) * close;
    float crest = cos(snowPhase(beat)), tooth = cos(snowPhase(comb));
    bump.y += crest * .15 * waves + tooth * .11 * teeth;
    vec3 normal = normalize(n + (across * bump.x + along * bump.y) * (1.0 - ice * .78));
    float side = dot(normal, keyDir), sun = clamp(side, 0.0, 1.0) * (1.0 - vSpruceShadow);
    // Snow lets the light in: the edge of its shade is warm, its shade is violet.
    float wrap = clamp((side + .32) / 1.32, 0.0, 1.0) * (1.0 - vSpruceShadow * .86);
    vec3 shade = mix(vec3(.25, .27, .62), vec3(.46, .50, .86), .5 + .5 * normal.y);
    // The light comes from the side: waves that cross the run need a tone of their own to be seen.
    vec3 white = vec3(.92, .94, 1.0) * (.94 + .08 * drift.b + .06 * broad.b + .10 * crest * waves + .06 * tooth * teeth);
    vec3 lit = white * (shade * .74 + keyColor * vec3(.62, .58, .54) * sun + vec3(.50, .16, .15) * wrap * (1.0 - sun) * .55);
    // Ice: a pale blue, a mirror of the evening at a low angle, cracks that are only its shade.
    if (ice > 0.0) {
      float low = 1.0 - clamp(dot(normal, v), 0.0, 1.0), mirror = low * low * low;
      vec3 inside = mix(vec3(.30, .49, .72), vec3(.60, .76, .92), drift.g * .7 + broad.b * .5) * mix(1.0, .55, vSpruceShadow);
      vec3 glass = inside * (.62 + .55 * sun) + mirror * mix(vec3(1.25, .62, .52), vec3(.42, .40, .92), clamp(reflect(-v, normal).y * 1.6, 0.0, 1.0)) * .9;
      if (close > 0.0) {
        highp vec2 warp = p * vec2(.75, .375) + broad.rg * .6;
        float crack = min(abs(snowSin(warp.x * 3.1 + snowSin(warp.y * 3.9) * .9)), abs(snowSin(warp.y * 2.9 + snowSin(warp.x * 2.2) * 1.1)));
        glass *= 1.0 - vec3(.46, .34, .20) * (1.0 - smoothstep(.012, .085, crack)) * close * smoothstep(.3, .6, drift.b);
      }
      lit = mix(lit, glass, ice);
    }
    // A wall of ice has the grey blue of the snow in the shade, darker and darker far down: it is no water.
    if (deep > 0.0) lit = mix(lit, mix(vec3(.50, .56, .84), vec3(.07, .08, .25), smoothstep(.02, .75, deep)) * (.78 + .34 * broad.g + .22 * crystal.r + .6 * sun), smoothstep(0.0, .12, deep));
    if (close > 0.0 && crystal.b > .6) {
      float glint = pow(max(dot(normalize(normal + vec3(crystal.r - .5, crystal.b - .5, crystal.g - .5) * 1.1), normalize(keyDir + v)), 1e-4), 46.0) * smoothstep(.6, .85, crystal.b) * close * (1.0 - vSpruceShadow);
      lit += glint * vec3(1.5, 1.15, .85);
    }
    vec3 solid = base * ((shade * .8 + keyColor * .52 * sun) * (.82 + .36 * drift.g));
    lit = mix(lit, solid, vStone * (1.0 - .35 * smoothstep(.55, .8, drift.b) * step(vStone, .9)));
    if (away > 52.0) {
      float toSun = pow(clamp(dot(-v, normalize(vec3(-.35, .1, -1.0))), 0.0, 1.0), 3.0);
      vec3 mist = mix(vec3(.42, .36, .72), vec3(1.0, .56, .44), toSun);
      lit = mix(lit, mix(mist, vec3(.16, .15, .38), deep * .8), min(.86, 1.0 - exp(-(away - 52.0) * .0034)));
    }
    res = vec4(dev(lit), 1.0);
    return;
  }
`;

// Fade contrast after the first bend. The last low-detail strip can end as
// close as 224 m. Let its grain and the objects on it disappear together.
const shade = `
  float away = max(-eP.z, 0.0);
  float mist = 1.0 - exp(-max(away - 46.0, 0.0) * .0034);
  vFog = min(.58, mist * .72);
  if (vUV.z == 6.0) {
    vFog = mix(mist, .72, smoothstep(128.0, 216.0, away));
    float sun = max(dot(vNormal, keyDir), 0.0) * (1.0 - own.y);
    vec3 white = mix(vec3(.53,.56,.83), vec3(1.0,.88,.91), smoothstep(-.12,.68,sun));
    vec3 ice = vec3(.52,.73,.94) * (.75 + .4 * sun);
    vec3 lit = mix(white, ice, smoothstep(.12,.82,vUV.x));
    lit = mix(lit, vColor.rgb * (.67 + .54 * sun), own.w);
    lit = mix(lit, vec3(.23,.28,.54), smoothstep(.0,.75,own.z));
    vColor.rgb = lit;
  }`;

// The horizon, tracks and discs have already returned. Remaining models use
// vertex colours. Keep a cool fill and a warm edge without the general material shader.
const light = `
  vec3 mist = vec3(.75,.67,.87);
  if (page == 6.0) {
    vec3 g = texture(grain, vec2(vCrust * .31, vUV.y * .125)).rgb;
    vec3 crust = vColor.rgb * (1.0 + dot(g - .5, vec3(.15,.17,.08)));
    res = vec4(mix(crust, mist, vFog), 1.0);
    return;
  }
  vec3 n = vNormal;
  n *= inversesqrt(max(dot(n, n), 1e-6));
  vec3 fill = vec3(.60,.62,.74) + .11 * n.y;
  vec3 rgb = vColor.rgb * (fill + .5 * keyColor * max(dot(n, keyDir), 0.0));
  rgb += vec3(.11,.08,.12) * max(dot(n, rimDir), 0.0);
  rgb = mix(rgb, mist, vFog);
  res = vec4(rgb * vColor.a, vColor.a);
}`;

export function snowShaders(vertex: string, fragment: string, low: boolean): [string, string] {
  if (low) {
    vertex = vertex.replace('out vec3 vUV;', 'out vec3 vUV;\nout float vCrust;\nuniform vec3 keyDir;')
      .replace(/vFog\s*=\s*fgA\(eP\);/, '')
      .replace(/gl_Position\s*=/, 'vCrust = within.z;' + shade + '\n  gl_Position =');
    fragment = fragment.replace('in vec3 vUV;', 'in vec3 vUV;\nin float vCrust;')
      .replace('uniform vec3 light;', `uniform vec3 keyDir;
uniform vec3 keyColor;
uniform vec3 rimDir;
uniform sampler2D grain;`)
      .replace(/vec3 texel\s*=[\s\S]*$/, light);
    return [vertex, fragment];
  }
  if (!fragment.includes('vec3 base')) return [vertex, fragment];
  vertex = vertex.replace('out vec3 vUV;', 'out vec3 vUV;\nout float vCrust;\nout float vSpruceShadow;\nout float vStone;')
    .replace(/vUV\s*=\s*within\.xyw;/, 'vUV = within.xyw; vCrust = within.z; vSpruceShadow = own.y; vStone = own.w;');
  fragment = fragment.replace('in vec3 vUV;', `in vec3 vUV;
in float vCrust;
in float vSpruceShadow;
in float vStone;
highp float snowPhase(highp float phase) { return mod(phase, 6.2831853); }
float snowSin(highp float phase) { return sin(snowPhase(phase)); }
vec3 snowGrain(highp vec2 uv) { return textureGrad(grain, fract(uv), dFdx(uv), dFdy(uv)).rgb; }`)
    .replace(/float gls\s*=/, snow + '  float gls =');
  return [vertex, fragment];
}
