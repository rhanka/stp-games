import type { Color } from "../../gl/types";
import { approach } from "../../gl3d/camera";
import { orbit, perspective } from "../../gl3d/matrix";
import type { Mood } from "../../gl3d/moods";
import { QUALITIES, type ImageChoice, type Quality } from "../../gl3d/quality";
import { MODEL_ATLAS_UNIT } from "../../gl3d/renderer";
import { ScaledRenderer } from "../../gl3d/scaled";
import type { Batch, SceneInit } from "../../gl3d/scene";
import type { EyeView, MutableVec3, Renderer3D, SceneLook } from "../../gl3d/types";
import { drawCar } from "./car";
import { street } from "./city";
import { drawImported, rivalOf, type Car, type carModels, type Tier } from "./models";
import { BOOST_SPEED, type Race } from "./rules";
import { raceShaders } from "./shaders";
import { curvature, road, TUNNEL, wrap } from "./track";

const NIGHT: Color = [0.19, 0.24, 0.39, 1];
const PLAYER: Color = [0.23, 0.66, 0.74, 1];
const RIVALS: readonly Color[] = [[0.86, 0.42, 0.21, 1], [0.31, 0.53, 0.83, 1], [0.79, 0.72, 0.57, 1]];
const mood: Mood = {
  key: { direction: [0.58, 0.68, 0.45], color: [1.05, 1.08, 1.26], soft: 0.1 },
  sky: [0.59, 0.65, 0.83], bounce: [0.25, 0.27, 0.39], shadow: 0,
  rim: { direction: [-0.48, 0.35, -0.59], color: [0.35, 0.52, 0.80] },
  window: { direction: [0.28, 0.63, 0.66], outer: 0.83, inner: 0.96, color: [0.83, 1.25, 1.72] },
  occlusion: { radius: 0.32, strength: 0.26 },
  exposure: 1.09, saturation: 1.15, vignette: 0.12, shine: 0.16,
  backdrop: {
    top: [0.036, 0.058, 0.16], middle: [0.13, 0.16, 0.32], bottom: [0.18, 0.23, 0.36], horizon: 0.57,
    glow: { x: 0.65, y: 0.45, radius: 0.48, color: [0.25, 0.10, 0.125] },
  },
};

const QUALITIES_WITHOUT_MAPS = {
  ...QUALITIES,
  high: { ...QUALITIES.high, taps: 0, reads: 0 },
  medium: { ...QUALITIES.medium, taps: 0, reads: 0 },
} satisfies Record<keyof typeof QUALITIES, Quality>;

/** Contact shadows do the work on this flat road, leaving the frame budget for the moving view. */
export class RaceRenderer extends ScaledRenderer {
  private readonly choice: string | undefined;
  private readonly atlases = new Map<ImageBitmap, WebGLTexture>();
  private boundAtlas?: ImageBitmap;

  constructor(gl: WebGL2RenderingContext, init: SceneInit) {
    const choice = init.options?.qualite;
    super(gl, { ...init, image: raceImage(choice, init.image) });
    this.choice = choice;
  }

  override setImage(image: ImageChoice | undefined) {
    return super.setImage(raceImage(this.choice, image));
  }

  override pixelRatioFor(width: number, height: number, device: number) {
    if (qualityTier(this.choice, this.level) === 2 && this.meter.ratio === 1 && this.choice !== undefined) {
      return this.nativePixels(width, height, device);
    }
    return super.pixelRatioFor(width, height, device);
  }

  override get quality(): Quality {
    return QUALITIES_WITHOUT_MAPS[this.level];
  }

  protected override link(vertex: string, fragment: string) {
    return super.link(...raceShaders(vertex, fragment));
  }

  override setup() {
    // During construction the atlas cache has not been initialised yet.
    this.atlases?.clear();
    this.boundAtlas = undefined;
    super.setup();
  }

  override dispose() {
    super.dispose();
    for (const texture of this.atlases.values()) this.gl.deleteTexture(texture);
    this.atlases.clear();
  }

  protected override drawBatch(batch: Batch) {
    const image = batch.model?.atlas;
    if (batch.count && image && image !== this.boundAtlas) {
      const { gl } = this;
      gl.activeTexture(gl.TEXTURE0 + MODEL_ATLAS_UNIT);
      let texture = this.atlases.get(image);
      if (texture) gl.bindTexture(gl.TEXTURE_2D, texture);
      else {
        texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.generateMipmap(gl.TEXTURE_2D);
        this.atlases.set(image, texture);
      }
      gl.activeTexture(gl.TEXTURE0);
      this.boundAtlas = image;
    }
    super.drawBatch(batch);
  }
}

function raceImage(choice: string | undefined, image: ImageChoice | undefined) {
  if (choice === "high") return "belle";
  if (choice === "low") return "fluide";
  return image;
}

type Cars = { player: ReturnType<typeof carModels>; rivals: readonly ReturnType<typeof carModels>[]; choice: Car };
type Connection = { saveData?: boolean; type?: string };
export function qualityTier(choice: string | undefined, level: Renderer3D["level"],
  connection = (globalThis.navigator as (Navigator & { connection?: Connection }) | undefined)?.connection,
  phone = globalThis.matchMedia?.("(pointer: coarse) and (max-width: 760px), (pointer: coarse) and (max-height: 540px)").matches ?? false): Tier {
  switch (choice) {
    case "low": return 0;
    case "medium": return 1;
    case "high": return 2;
    default:
      if (level === "high" && (!phone || connection) && !connection?.saveData && connection?.type !== "cellular") return 2;
      return level === "high" || level === "medium" ? 1 : 0;
  }
}

const lamps: Record<Car, readonly [x: number, y: number, z: number]> = {
  ternik: [0.68, 0.87, 1.92], orvane: [0.70, 0.86, 2.24], "cadrin-gt": [0.71, 0.71, 2.16],
  sorell: [0.70, 0.88, 2.43], ioneve: [0.77, 0.81, 2.15],
  goblin: [0.55, 0.71, 2.10], selva: [0.58, 0.76, 2.13], "vacum-gt": [0.58, 0.38, 2.19],
};

type Parts = ReturnType<ReturnType<typeof carModels>["best"]>;
const SWAP_SECONDS = 0.24;

function carDisplay() {
  let current: Parts;
  let previous: Parts;
  let remaining = 0;
  let initialized = false;
  let slot = 0;
  return {
    step(dt: number) { remaining = Math.max(0, remaining - dt); },
    show(model: Parts, onScreen: boolean, draw: (parts: Parts, slot: number, mix: number) => void) {
      if (!initialized || !onScreen) {
        current = model;
        remaining = 0;
        initialized = true;
      } else if (current !== model && remaining === 0) {
        previous = current;
        current = model;
        slot = 1 - slot;
        remaining = SWAP_SECONDS;
      }
      const mix = remaining / SWAP_SECONDS;
      if (mix > 0) draw(previous, 1 - slot, mix - 1);
      draw(current, slot, mix);

    },
  };
}

const IN_VIEW = 111;
const LOOK_AHEAD = 0.34;
const angleGap = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function chase(cars?: Cars) {
  const eye: MutableVec3 = [0, 0, 0];
  const lampAt: MutableVec3 = [0, 0, 0];
  const keyAt: MutableVec3 = [0, 0, 0];
  const view = {
    projection: new Float32Array(16), view: new Float32Array(16),
    area: { x: 0, y: 0, width: 360, height: 600 },
  } satisfies EyeView;
  const camera = { views: [view] };
  const look: SceneLook = {
    set: "midnight-wake", mood, whole: true, sharp: false,
    ambient: 0.74, background: NIGHT, fog: { near: 52, far: 138, color: NIGHT },
    shadow: [0.02, 0.032, 0.065, 0.86],
    lamps: [
      { at: lampAt, color: [0.46, 0.74, 1.18], reach: 8 },
      { at: keyAt, color: [1.02, 0.77, 0.62], reach: 6 },
    ],
  };
  let lane = 1.75, aim = 0, rush = 0, speed = 0, roll = 0, dive = 0;
  /** Downloads asked for, one per frame, so their decoding and first drawing stay spread at the start. */
  const issued = new Set<string>();
  const playerDisplay = carDisplay();
  const rivalDisplays = Array.from({ length: 3 }, carDisplay);

  function framing(race: Race, portrait: boolean, calm: boolean) {
    const point = road(race.player.s, (calm ? race.player.lane : lane) * 0.91);
    const roadYaw = road(race.player.s).yaw;
    const yaw = calm ? roadYaw : aim;
    const pace = calm ? 0 : speed;
    const nitro = calm ? 0 : rush;
    const back = (portrait ? 6.15 : 6.0) + pace * 0.90 + nitro * 0.50;
    const previewYaw = road(race.player.s + race.player.speed * LOOK_AHEAD).yaw;
    const follow = calm ? yaw : yaw - 0.58 * angleGap(roadYaw, previewYaw);
    eye[0] = point.x + Math.sin(follow) * back;
    eye[1] = (portrait ? 2.53 : 2.50) + pace * 0.32 - nitro * 0.09;
    eye[2] = point.z + Math.cos(follow) * back;
    const fov = (portrait ? 1.12 : 0.97) + pace * 0.20 + nitro * 0.07;
    const pitch = (portrait ? 0.10 : 0.11) + pace * 0.026;
    return { point, yaw, fov, pitch };
  }

  return {
    get rush() { return rush; },
    step(race: Race, dt: number) {
      playerDisplay.step(dt);
      for (const display of rivalDisplays) display.step(dt);
      lane = approach(lane, race.player.lane, 12, dt);
      const yaw = road(race.player.s + race.player.speed * LOOK_AHEAD).yaw;
      aim = approach(aim, aim + angleGap(aim, yaw), 12, dt);
      roll = approach(roll, race.lateralForce * 0.10, 8, dt);
      dive = approach(dive, race.brake * 0.093, 9, dt);
      speed = approach(speed, race.player.speed / BOOST_SPEED, 4, dt);
      rush = approach(rush, Number(race.boosting), race.boosting ? 7 : 4, dt);
    },
    rivalInSight(race: Race, width: number, height: number) {
      const { yaw, fov, pitch } = framing(race, width < height, false);
      const tangent = Math.tan(fov / 2);
      return race.rivals.some((rival) => {
        const gap = rival.s - race.player.s;
        if (gap < -4.8 || gap > IN_VIEW || (curvature(race.player.s) && gap > 55)) return false;
        if (gap < 0 && Math.abs(rival.lane - race.player.lane) < 1.28) return false;
        const car = road(rival.s, rival.lane);
        const dx = car.x - eye[0], dz = car.z - eye[2], dy = 0.65 - eye[1];
        const forward = -Math.sin(yaw) * dx - Math.cos(yaw) * dz;
        const horizontal = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
        const depth = Math.cos(pitch) * forward - Math.sin(pitch) * dy;
        const vertical = Math.sin(pitch) * forward + Math.cos(pitch) * dy;
        return depth > 0 && Math.abs(horizontal) < depth * tangent * width / height && Math.abs(vertical) < depth * tangent;
      });
    },
    draw(r: Renderer3D, race: Race, quality: string | undefined, brake: boolean, steer = 0) {
      const tier = qualityTier(quality, r.level);
      const { player, rivals } = race;
      const nearest = rivals.reduce((best, car) =>
        Math.abs(car.s - player.s) < Math.abs(best.s - player.s) ? car : best);
      // One new download per frame, player first: the cars blend in over several frames instead of landing together.
      if (cars) {
        const candidates: readonly (readonly [ReturnType<typeof carModels>, string, Tier])[] = [
          [cars.player, "player", tier],
          ...(cars.rivals.map((models, index) => [models, `rival-${index}`, 0] as const)),
          ...(tier !== 0 ? [[cars.player, "player", 0] as const] : []),
          ...(tier === 2 ? [[cars.player, "player", 1] as const] : []),
          ...(tier === 2 && nearest && Math.abs(nearest.s - player.s) < 27
            ? [[cars.rivals[rivals.indexOf(nearest)], `rival-${rivals.indexOf(nearest)}`, 1] as const] : []),
        ];
        for (const [models, who, wanted] of candidates) {
          const key = `${who}:${wanted}`;
          if (issued.has(key)) continue;
          issued.add(key);
          models.want(wanted);
          break;
        }
      }

      const calm = r.reducedMotion;
      const { point, yaw, fov, pitch } = framing(race, r.width < r.height, calm);
      view.area.width = r.width;
      view.area.height = r.height;
      perspective(view.projection, fov, r.width / r.height, 0.24, 151);
      orbit(view.view, ...eye, yaw, pitch, 0);
      const lamp = road(player.s + 7, player.lane * 0.8);
      lampAt[0] = lamp.x; lampAt[1] = 1.03; lampAt[2] = lamp.z;
      const local = wrap(player.s);
      const covered = local > TUNNEL.start && local < TUNNEL.end;
      keyAt[0] = point.x + 1.2; keyAt[1] = covered ? 3.1 : 4.6; keyAt[2] = point.z + 1.5;
      r.begin(camera, look);
      street(r, player.s, tier, eye);
      const carsOnTrack = [player, ...rivals].sort((a, b) => b.s - a.s);
      for (const car of carsOnTrack) {
        const index = rivals.findIndex((rival) => rival === car);
        const other = index >= 0;
        const gap = car.s - player.s;
        if (other && (gap < -9 || gap > IN_VIEW)) continue;
        const models = other ? cars?.rivals[index] : cars?.player;
        const modelTier = other ? (tier === 2 && car === nearest && Math.abs(gap) < 27 ? 1 : 0) : tier;
        const model = !other || gap < 49 || car === nearest ? models?.best(modelTier) : undefined;
        const p = road(car.s, car.lane);
        const braking = other ? rivals[index].braking : brake;
        const display = other ? rivalDisplays[index] : playerDisplay;
        const id = cars ? (other ? rivalOf(cars.choice, index) : cars.choice) : undefined;

        r.push();
        r.translate(p.x, 0.053, p.z);
        r.rotateY(p.yaw + (other ? -Math.atan2(car.lateral * 0.88, Math.max(9, car.speed)) : player.heading));
        if (!other && !calm) {
          r.rotateZ(-roll);
          r.rotateX(-dive);
        }
        display.show(model, !other || (gap > -6 && gap < 52), (parts, slot, mix) => {
          if (parts) {
            drawImported(r, parts, `${index}-${slot}-`, car.s, other ? 0 : steer * 0.28, braking, mix);
          } else drawCar(r, other ? RIVALS[index] : PLAYER, other, braking, false, mix);
          if (id && parts && braking && mix >= 0) {
            const [x, y, z] = lamps[id];
            for (const side of [-1, 1]) r.halo(side * x, y, z + 0.055, 0.67, [1, 0.09, 0.14, 0.55 * (1 - mix)]);
          }
        });
        if (!other && race.boosting) boostGlow(r, id ? lamps[id][2] : 2.06, calm ? 0.65 : rush);
        r.pop();

        r.push();
        r.translate(p.x, 0.041, p.z);
        r.rotateY(p.yaw);
        r.scale(0.49, 1, tier > 0 ? 2.24 : 1.64);
        for (const side of [-1, 1]) r.halo(side * 1.32, 0, 1.22, 1.57, [1, 0.11, 0.20, braking ? 0.62 : 0.38], true);
        if (!other && race.boosting) r.halo(0, 0, 1.6, 2.3, [0.14, 0.56, 1, 0.58], true);
        r.pop();
      }
    },
  };
}

function boostGlow(r: Renderer3D, rear: number, strength: number) {
  r.material("ceramic");
  r.glow(2.4);
  for (const x of [-0.65, 0.65]) {
    r.push();
    r.translate(x, 0.29, rear + 0.28);
    r.rotateX(Math.PI / 2);
    r.cone(0, 0, 0, 0.11, 0.56 + strength * 0.46, [0.29, 0.79, 1, 1]);
    r.pop();
    r.halo(x, 0.35, rear + 0.38, 0.86, [0.19, 0.59, 1, 0.48]);
  }
  r.glow(0);
}
