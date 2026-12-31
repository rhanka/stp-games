import { expect, it, vi } from "vitest";
import { LIT_VERTEX, litFragment } from "../../gl3d/shaders";
import { garageShaders } from "./shaders";

vi.mock("../../gl3d/shaders", async () => {
  const shaders = await vi.importActual<typeof import("../../gl3d/shaders")>("../../gl3d/shaders");
  return {
    ...shaders,
    LIT_VERTEX: shaders.LIT_VERTEX.replace("gl_Position = projection * eP;", "gl_Position=projection*eP;"),
  };
});

it("keeps the atlas and the panel depth bias after shader compaction", () => {
  const [vertex, fragment] = garageShaders(LIT_VERTEX, litFragment({ taps: 0, reads: 0, fine: false, window: false }));
  expect(vertex).toMatch(/if \(within\.w < -0\.5\) vGrain\.y = -1\.0/);
  expect(vertex.match(/gl_Position\.z -=/g)).toHaveLength(2);
  expect(fragment).toContain("texture(modelAtlas, vLocal.xy)");
});
