// Surface coverage is interpolated independently of the physical snow boundaries.
// The shared tiling grain (RGB noise with mipmaps) supplies directional relief at three scales.
const snow = `
  if (page == 2.0) {
    highp vec2 p = vWorld.xz;
    highp float snowDepth = 1.0 / gl_FragCoord.w;
    float nearDetail = 1.0 - smoothstep(20.0, 70.0, snowDepth);
    vec3 wind = snowGrain(p * vec2(0.065, 0.035));
    vec3 drift = snowGrain(p * vec2(0.30, 0.12) + wind.rg * 0.28);
    #if DESCENT_DETAIL
      vec3 crystal = snowGrain(p * 2.45);
    #else
      vec3 crystal = vec3(.5);
    #endif
    vec3 vSnow = vec3(vUV.xy, vCrust);
    vec3 cover = vSnow * smoothstep(vec3(0.03), vec3(0.75), vSnow + (wind.r - 0.5) * 0.17);
    float ice = cover.y;
    float crust = cover.z;
    float groom = clamp(1.0 - cover.x - ice - crust, 0.0, 1.0);

    highp float furrow = 6.283185 * (p.x * 8.5 + wind.g * .65 + p.y * .13);
    float cord = (1.0 - smoothstep(0.35, 3.1, fwidth(furrow))) * groom;
    highp float ripple = p.x * 1.23 + p.y * 2.61 + 4.8 * wind.r;
    float plate = smoothstep(0.39, 0.57, drift.b + wind.b * 0.14) * crust;
    vec2 bump = (wind.gb - 0.5) * vec2(.34, .26)
      + (drift.gr - .5) * vec2(.31, .23)
      + cos(snowPhase(ripple)) * vec2(.104, .079)
      + (crystal.rg - 0.5) * (.18 + plate * .31) * nearDetail;
    bump.x += cos(snowPhase(furrow)) * cord * .26;
    vec3 normal = normalize(n + vec3(bump.x, 0.0, bump.y) * (1.0 - ice * 0.89));

    float crack = 0.0;
    if (ice > 0.001 && nearDetail > 0.0) {
      highp vec2 warp = p * vec2(.68, .42) + wind.rg * .44;
      float crackA = abs(snowSin(warp.x + snowSin(warp.y * 1.73) * .71));
      float crackB = abs(snowSin(warp.y * 1.27 + snowSin(warp.x * 1.57) * .82));
      crack = (1.0 - smoothstep(.017, .077, min(crackA, crackB))) * ice * nearDetail * smoothstep(.26, .52, drift.g);
    }
    vec3 white = vec3(.77, .86, .96) * (.89 + .18 * wind.b + .14 * drift.b - .11 * plate + .045 * snowSin(furrow) * cord);
    vec3 glacier = vec3(.41, .59, .74) * (.94 + .12 * wind.g + .07 * drift.g);
    vec3 surface = mix(white, glacier, ice) * (1.0 - crack * .28);
    float side = max(dot(normal, keyDir), 0.0);
    float night = smoothstep(0.0, 0.14, keyColor.b - keyColor.r);
    float flood = mix(1.0, .58 + .52 * (.5 + .5 * cos(p.y * .19635)) * (1.0 - smoothstep(9.0, 24.0, abs(p.x))), night);
    vec3 dayAmb = mix(vec3(.28, .39, .57), vec3(.57, .66, .77), side);
    vec3 nightAmb = mix(vec3(.11, .18, .33), vec3(.34, .44, .62), side);
    vec3 ambient = mix(dayAmb, nightAmb, night);
    float grazing = 1.0 - clamp(dot(normal, v), 0.0, 1.0);
    float reflection = grazing * grazing * grazing * grazing * ice;
    #if DESCENT_DETAIL
      float glint = pow(max(dot(normalize(normal + vec3(crystal.r - .5, 0.0, crystal.g - .5) * .85), normalize(keyDir + v)), 1e-4), 38.0)
        * smoothstep(.64, .87, crystal.b) * nearDetail * (1.0 - ice);
    #else
      float glint = 0.0;
    #endif
    vec3 litSnow = surface * (ambient + keyColor * side * .68) * flood
      + reflection * mix(vec3(.13, .26, .37), vec3(.40, .52, .66), smoothstep(.25, .80, wind.b))
      + glint * vec3(.75, .86, .96) * flood;
    litSnow *= mix(vec3(1.0), vec3(.40, .57, .77), vSpruceShadow);
    vec3 fogColor = mix(vec3(.45, .58, .71), vec3(.05, .09, .20), night);
    vec3 fogged = mix(litSnow, fogColor, min(.78, 1.0 - exp(-max(snowDepth - 37.0, 0.0) * .006)));
    vec3 stone = base * (.55 + .38 * side);
    res = vec4(dev(mix(fogged, stone, vStone)), 1.0);
    return;
  }
`;

export function snowShaders(vertex: string, fragment: string, detail: boolean): [string, string] {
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
    .replace(/float gls\s*=/, `
#define DESCENT_DETAIL ${Number(detail)}
` + snow + '  float gls =');
  return [vertex, fragment];
}
