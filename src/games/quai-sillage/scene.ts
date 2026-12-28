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
import { drawImported, type carModels, type Tier } from "./models";
import { START, type Race } from "./rules";
import { clamp, road } from "./track";

const NIGHT: Color = [0.058, 0.082, 0.15, 1];
const PLAYER: Color = [0.23, 0.66, 0.74, 1];
const RIVAL: Color = [0.84, 0.43, 0.20, 1];
const mood: Mood = {
  key: { direction: [0.58, 0.68, 0.45], color: [0.81, 0.88, 1.14], soft: 0.1 },
  sky: [0.40, 0.48, 0.63], bounce: [0.13, 0.17, 0.26], shadow: 0,
  rim: { direction: [-0.48, 0.35, -0.59], color: [0.35, 0.52, 0.80] },
  window: { direction: [0.28, 0.63, 0.66], outer: 0.83, inner: 0.96, color: [0.83, 1.25, 1.72] },
  occlusion: { radius: 0.32, strength: 0.26 },
  exposure: 0.97, saturation: 1.11, vignette: 0.18, shine: 0.16,
  backdrop: {
    top: [0.012, 0.020, 0.050], middle: [0.050, 0.068, 0.136], bottom: [0.082, 0.10, 0.177], horizon: 0.57,
    glow: { x: 0.65, y: 0.45, radius: 0.48, color: [0.095, 0.056, 0.092] },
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
  private readonly atlases = new Map<HTMLImageElement, WebGLTexture>();
  private boundAtlas?: HTMLImageElement;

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

type Cars = { player: ReturnType<typeof carModels>; rival: ReturnType<typeof carModels> };
export function qualityTier(choice: string | undefined, level: Renderer3D["level"]): Tier {
  switch (choice) {
    case "low": return 0;
    case "medium": return 1;
    case "high": return 2;
    default: return level === "high" ? 2 : level === "medium" ? 1 : 0;
  }
}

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
    ambient: 0.63, background: NIGHT, fog: { near: 32, far: 116, color: NIGHT },
    shadow: [0.01, 0.022, 0.039, 0.88],
    lamps: [
      { at: lampAt, color: [0.42, 0.66, 1.08], reach: 7 },
      { at: keyAt, color: [0.72, 0.87, 1.04], reach: 5 },
    ],
  };
  let lane = 1.5;
  let aim = 0;
  let rush = 0;
  const smoothAngle = (from: number, to: number, dt: number) =>
    approach(from, from + Math.atan2(Math.sin(to - from), Math.cos(to - from)), 8, dt);

  return {
    get rush() { return rush; },
    ready: true,
    loading: false,
    missing: false,
    step(race: Race, dt: number) {
      lane = approach(lane, race.player.lane, 10, dt);
      const ahead = clamp(race.player.speed * 0.14, 0, 5);
      aim = smoothAngle(aim, road(race.player.s + ahead).yaw, dt);
      rush = approach(rush, Number(race.boosting), race.boosting ? 6 : 3.5, dt);
    },
    draw(r: Renderer3D, race: Race, quality: string | undefined, brake: boolean, steer = 0) {
      const tier = qualityTier(quality, r.level);
      const measured = r.settled !== false;
      const wanted = measured || quality !== "auto" ? tier : 0;
      const { player, rival } = race;
      const near = Math.abs(player.s - rival.s) < 30;
      const rivalTier = wanted === 2 && near ? 1 : 0;
      cars?.player.want(0);
      cars?.player.want(wanted);
      cars?.rival.want(0);
      cars?.rival.want(rivalTier);
      const selected = cars?.player.best(wanted);
      const opponent = cars?.rival.best(rivalTier);
      const playerPending = cars?.player.pending(0) || cars?.player.pending(wanted);
      const rivalPending = cars?.rival.pending(0) || cars?.rival.pending(rivalTier);
      this.loading = !!(playerPending || rivalPending);
      this.missing = !!cars && ((!playerPending && !selected) || (!rivalPending && !opponent));
      this.ready = measured && (!this.loading || race.time > -START);
      // An offline round can still run with Light scenery and its built-in cars.
      const sceneTier = this.missing && tier === 2 ? 0 : tier;
      const calm = r.reducedMotion;
      const portrait = r.width < r.height;
      const point = road(player.s, calm ? player.lane * 0.93 : lane * 0.93);
      const yaw = calm ? road(player.s).yaw : aim;
      const boost = calm ? 0 : rush;
      const back = (portrait ? 6.35 : 5.25) + boost * 0.61;
      eye[0] = point.x + Math.sin(yaw) * back;
      eye[1] = (portrait ? 2.19 : 1.93) - boost * 0.22;
      eye[2] = point.z + Math.cos(yaw) * back;
      view.area.width = r.width;
      view.area.height = r.height;
      perspective(view.projection, (portrait ? 1.13 : 0.99) + boost * 0.21, r.width / r.height, 0.24, 139);
      orbit(view.view, ...eye, yaw, 0.047 + (portrait ? 0.016 : 0) - boost * 0.016, 0);
      const lamp = road(player.s + 7, player.lane * 0.8);
      lampAt[0] = lamp.x; lampAt[1] = 0.91; lampAt[2] = lamp.z;
      keyAt[0] = point.x + 1.2; keyAt[1] = 4; keyAt[2] = point.z + 1.5;
      r.begin(camera, look);
      street(r, player.s, sceneTier, eye);
      for (const [car, other] of [[player, false], [rival, true]] as const) {
        if (other && Math.abs(car.s - player.s) > 113) continue;
        const p = road(car.s, car.lane);
        r.push();
        r.translate(p.x, 0.053, p.z);
        r.rotateY(p.yaw - Math.atan2(car.lateral * 0.55, Math.max(9, car.speed)));
        const model = other ? opponent : selected;
        if (model) {
          drawImported(r, model, other ? "rival" : "player", car.s, other ? 0 : steer * 0.19);
          if (!other && brake) r.halo(0, 0.52, 2.25, 1.58, [1, 0.09, 0.15, 0.39]);
        } else if (sceneTier < 2 || !cars) {
          drawCar(r, other ? RIVAL : PLAYER, other, !other && brake, !other && race.boosting);
        }
        r.pop();
        r.push();
        r.translate(p.x, 0.035, p.z);
        r.rotateY(p.yaw);
        r.scale(0.49, 1, sceneTier > 0 ? 1.94 : 1.36);
        for (const side of [-1, 1]) r.halo(side * 1.32, 0, 1.55, 1.66, [1, 0.11, 0.20, !other && brake ? 0.56 : 0.31], true);
        r.pop();
      }
    },
  };
}
