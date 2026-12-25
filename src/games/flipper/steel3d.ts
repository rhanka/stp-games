/** The ball is a mirror: a piece of shader that this game adds to those of the 3D part, for its balls alone. */
import { FluidRenderer } from '../../gl3d/fluid';

/** The colour of the floor of each table, as the ball shows it: red, green and blue from 0 to 31. */
const FLOORS: Readonly<Record<string, readonly [number, number, number]>> = {
  'ile-au-tresor': [28, 24, 17], 'vingt-mille-lieues': [4, 11, 14], 'tour-du-monde': [23, 9, 8], odyssee: [27, 17, 10], 'neuf-mondes': [17, 24, 27],
};
/** Steel has no grain, so that its seed is free: it says that this is a ball, and what the floor is like. */
export const steelSeed = (table: string) => {
  const [r, g, b] = FLOORS[table] ?? [26, 24, 20];
  return 1024 * (32 + r) + 32 * g + b;
};

const MIRROR = `
if (vOwn.y > 32767.0) {
f0 = vec3(0.82);
vec3 ground = floor(mod(vOwn.yyy / vec3(1024.0, 32.0, 1.0), 32.0)) / 31.0;
float way = vWorld.y / max(-r.y, 0.03);
room = mix(ground * ground * (bounce + key * 0.5) * smoothstep(0.0, 1.3, way), sky * (0.2 + r.y), smoothstep(-0.12, 0.35, r.y));
vec2 glass = abs(vWorld.xz + r.xz / max(r.y, 0.05) * 9.0) / vec2(2.6, 9.0);
room += (sky * 1.3 + key * 0.2) * (1.0 - smoothstep(0.35, 1.3, length(glass * glass)));
#if READS > 0
for (int i = 1; i < 4; i++) {
vec3 at = vWorld + r * min(0.55 * float(i), way * 0.9);
vec2 place = (at.xz - heightBox.xy) * heightBox.z;
room *= 1.0 - 0.7 * smoothstep(0.1, 0.45, textureLod(heights, place, 2.0).r * heightRange + heightBox.w - at.y) * inside(place);
}
#endif
}
`;

/**
 * The room that a coat reflects, then that of the ball: a long soft lamp that hangs over the table, so that its light slides as the ball rolls, the sky, the floor where the line of the look meets it, dark at the foot of the
 * ball, and as dark shapes what stands on this line or lies over it.
 */
export const mirrored = (fragment: string) => fragment.replace(/vec3 room ?=[^;]*;/, (line) => line + MIRROR);

export class SteelRenderer extends FluidRenderer {
  protected override link(vertex: string, fragment: string) {
    return super.link(vertex, mirrored(fragment));
  }
}
