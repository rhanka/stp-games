/**
 * The world with real volumes. One column or one row is one metre: x is the column, row n lies at z = -n.
 * The camera follows from behind, so the directions on the screen are those of the 2D view.
 */
import { mix } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { multiply } from '../../gl3d/matrix';
import { project, projectWith } from '../../gl3d/picking';
import type { Mesh } from '../../gl3d/shapes';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { hatSize, wearing } from './art/hats';
import { drawModel, type Model, paint, weightOf } from './art/model';
import { crowned } from './art/hats';
import { buildKite, drawKite, RARE_PAINT, SEED } from './art/rare';
import type { Seen } from './art/voxels';
import { build, buildFar, buildPlain, buildRig, type BuiltRig, createPose, drawRig, type Look, paintRig, resetPose, weighRig } from './art/twin';
import { drawSpeck, isTrail, weighShock } from './effects';
import { chapterAt, gateOf } from './chapters';
import type { HeroId } from './heroes';
import { FIELD_HEIGHT, type Layout, SIDES, UPRIGHT, VIEW } from './layout';
import { BANK, fogIn, halfWidth, LONG_FOV, MIDDLE, nearSight, rowsIn, type Sight, SLANT, uprightSight, wideSight } from './sight';
import type { HatId, TrailId } from './path';
import { drawTrail3D } from './trails';
import { flyAway, poseGiant, poseHero, type Toss, TOSS_TIME } from './motion';
import {
  CART_SIZES, COLUMNS, cueOf, depthOf, type Direction, DIVE, type Gift, type Item, headingOf, isMarked, itemX, type Kind, type Lane, LOG_SIZES, type Meadow, rowAt, type Thrown, untilDive, type World,
} from './rules';
import { aloftIn, BEAM, DIVE_DEPTH, HEIGHTS, LAMP, RIM, SKY, type Stage } from './stage';
import type { Texts } from './texts';
import type { Solid, SolidItem } from './obstacles/obstacle';
import { isWalled, type TrapKind } from './traps';
import { createTones, type GroundTones, type Tones } from './tones';
import { LABEL, piecesOf } from './pieces';
import { drawControls, drawLabel, drawMark, drawRecord, LABEL_SIZE, scatter, TOOLS } from './view';
import { LANTERN } from './worlds/shared';
import type { PlayWorld, Prop, WorldData } from './worlds/world';

/** Rows drawn in front of the camera target and behind it. */
const ROWS_AHEAD = 10.6;
/** The longer lens shows less far. */
const LONG_AHEAD = 9.3;
const ROWS_BEHIND = 7;
/** Of the upright picture: its target is ahead of the hero, which leaves more room for what comes. A little more when it runs. */
const BASE = uprightSight(VIEW.width, FIELD_HEIGHT);
/** For the big pixels. */
const LONG = uprightSight(VIEW.width, FIELD_HEIGHT, LONG_FOV);
const { lead: LEAD } = BASE;
const RUSH = 0.7;
/** The whole screen of a phone: rows ahead of the target and behind it, metres of ground on each side, part of the way to the side. */
const NEAR = { sight: nearSight(VIEW.width, FIELD_HEIGHT), ahead: 12, behind: 8.5, side: 9, aside: 0.8 } as const;
/** Part of the way to the side that the camera follows. */
const ASIDE = 0.09;
/** Under a kite the camera goes up with the hero, looks further ahead and more from above. */
const HIGH = { y: 5, lead: 1.2, pitch: 0.12, rows: 2, fog: 6 } as const;
/** Ground shown on each side of the columns. */
const EDGE = 4;
/** Metres in view on each side of the middle, on a row that is `ahead` of the target. The margin covers its near edge. */
export const sightAt = (ahead: number, { distance, pitch, spread }: Sight = LONG) => (distance + ahead * Math.cos(pitch)) * spread + 0.5 + ASIDE * MIDDLE;

/** Rows beyond the target of the camera where the lightest models begin: already half in the haze. */
const DISTANT = 3.5;
/** Triangles left to the things on the rows, and to a giant. The ground with its usual marks, the hero, the air and the effects take less than 20,000 more. */
const LOAD = 33_000;

/** Triangles of the things of one row, above which a slow device draws them plain on a full screen. */
export const CROWDED = 620;

const BOTTOM = -0.6;
/** Milestones stand beside the first column, above the carts, and lean back to face the camera. */
const SIGN_X = -1;
const SIGN_Y = 1.05;
const SIGN_BACK = 0.47;
const SIGN_TEXT = 0.42;
/** Heights in the box of the game, in units, between which a milestone comes out of the ground: over the box, the message of the page would hide it. */
const SIGN_RISE = { from: 10, to: 34 } as const;
/** The same in a wide box, whose message is in the corner. */
const WIDE_RISE = { from: -4, to: 14 } as const;

/** Triangles of the marks on the ground of a lane, at most and in the widest row. The others stay under `USUAL`. */
export const MARKS: Readonly<Partial<Record<GroundTones['pattern'], number>>> = { prints: 66, glass: 108, planks: 84, returns: 58 };
/** What every lane has: it is in the part of the picture that is not counted. */
export const USUAL = 50;
/** Toys in the air that keep their details. */
const NEWEST = 6;
/** Rows behind the middle of the picture where the toys are out of it. */
const TOYS_BEHIND = 5;

/** Top of the land on both sides of the path in a wide box, higher than all that moves, and of the openings that it has for them. */
const LAND = 1.5;
const OPENING = 1.36;
/** Metres between two things that stand on it. */
const SPACED = 1.35;

/** A giant is seen from a little higher too: this part of the height of a flight. */
const TALL = 0.3;
/** The sides of the big pixels are darker, so that their tops stand out. */
const DEEPER = 0.07;
/** Three CSS pixels at most. */
const PUSH = 0.075;

const CLOUD: Color = [1, 1, 1, 1];
const BLACK: Color = [0, 0, 0, 1];
/** Under the hero. */
const PALE: Color = [0.42, 0.42, 0.38, 0.42];

/** Fog of a veiled chapter, in metres from the eye: the hero and three rows ahead stay clear, eight rows ahead are gone. */
const VEIL = { near: 19.8, far: 25 } as const;

/** Radians to turn a model that looks along +x. */
export const TURN: Record<Direction, number> = { up: Math.PI / 2, left: Math.PI, down: -Math.PI / 2, right: 0 };

type Scenery = 'all' | 'half' | 'edge';

export interface Built {
  model: Model;
  /** The big pixels, when it flies: it turns over, and shows the cubes that nobody sees on the ground. */
  toy: Model | null;
  /** For a crowded row of a full screen on a slow device: without its small spots. An obstacle keeps them all: they can be what one reads. A hedge or a fence is known by its shape. */
  plain: Model | null;
  /** For the far rows, then for all of them under a flight. */
  lean: Model;
  high: Model;
  /** Triangles of these three models. */
  weights: readonly [number, number, number];
  shade: Prop['shade'];
  glow: number;
}

/** The things of one world. Only their colours change, with the theme. */
interface Things {
  blocks: Record<Kind, Built>;
  carts: Map<number, Built>;
  floats: Map<number, Built>;
  decor: Built[];
  sides: Built[];
  behind: Built[];
  far: Built[];
  spring: Built;
  traps: Partial<Record<TrapKind, Built>>;
  wall: Built | null;
  lantern: Built;
  /** All of the above. */
  all: Built[];
  /** The theme whose colours they have. */
  painted: Theme | null;
}

/** With the bodies of the round. */
interface Models extends Things {
  flyer: BuiltRig;
  hero: BuiltRig;
  kite: Model;
  seed: Model;
  /** Made for the first time when it is met, or at the start of a round of giants. */
  giant: BuiltRig | null;
}

const cartKey = (size: number, kind: Kind, belt: boolean) => size * 100 + kind * 2 + (belt ? 1 : 0);
const floatKey = (size: number, dives: boolean) => size * 100 + (dives ? 1 : 0);
const KIND_LIST: readonly Kind[] = [1, 2, 3];

/** `full`: the round can fill the screen of a phone. */
function buildThings(data: WorldData, look: Look, full: boolean): Things {
  /** The camera stands in front of the things, and above them. Only what goes both ways is turned around. */
  const make = (prop: Prop, seen: Seen = 'front', flies = false, spare = full): Built => {
    const model = build(prop, look, seen);
    const lean = buildFar(prop, look, model);
    const high = buildFar(prop, look, model, true);
    const toy = flies && look === 'pixels' ? build(prop, look) : null;
    const plain = spare ? buildPlain(prop, seen) : null;
    return { model, toy, plain, lean, high, weights: [weightOf(model), weightOf(lean), weightOf(high)], shade: prop.shade, glow: prop.glow ?? 0 };
  };
  const carts = new Map<number, Built>();
  const floats = new Map<number, Built>();
  for (const belt of data.course.belts ? [false, true] : [false]) {
    for (const size of CART_SIZES) for (const kind of KIND_LIST) carts.set(cartKey(size, kind, belt), make(data.cart(size, kind, belt), 'above', true));
  }
  for (const dives of data.course.dives ? [false, true] : [false]) {
    for (const size of LOG_SIZES) floats.set(floatKey(size, dives), make(data.float(size, dives), 'above'));
  }
  const things = {
    blocks: { 1: make(data.blocks[1], 'front', true), 2: make(data.blocks[2], 'front', true), 3: make(data.blocks[3], 'front', true) },
    carts,
    floats,
    decor: data.decor.map((prop) => make(prop)),
    sides: data.sides.map((prop) => make(prop)),
    behind: data.behind.map((prop) => make(prop)),
    far: data.far.map((prop) => make(prop)),
    spring: make(data.spring),
    traps: Object.fromEntries(Object.entries(data.traps).map(([kind, prop]) => [kind, make(prop, 'all', false, false)])),
    wall: data.wall ? make(data.wall) : null,
    lantern: make(LANTERN),
  };
  const { blocks, decor, sides, behind, far, spring, traps, wall, lantern } = things;
  const all = [...Object.values(blocks), ...carts.values(), ...floats.values(), ...decor, ...sides, ...behind, ...far, lantern, spring, ...Object.values(traps), ...(wall ? [wall] : [])];
  return { ...things, all, painted: null };
}

/** The things of the last two rounds that were not alike: to play again does not make them again. */
const kept: { data: WorldData; look: Look; full: boolean; things: Things }[] = [];

function thingsOf(data: WorldData, look: Look, full: boolean): Things {
  const at = kept.findIndex((one) => one.data === data && one.look === look && one.full === full);
  const one = at < 0 ? { data, look, full, things: buildThings(data, look, full) } : kept.splice(at, 1)[0];
  kept.unshift(one);
  kept.length = Math.min(kept.length, 2);
  return one.things;
}

/** Before the round, so that no picture is late while it goes on. The giant alone waits until it is met. */
function buildBodies(data: WorldData, look: Look, hero: HeroId, hat: HatId | null): Omit<Models, keyof Things> {
  return {
    flyer: buildRig(data.flyer.rig, look),
    hero: buildRig(wearing(hero, hat).rig, look),
    kite: buildKite(look),
    seed: build(SEED, look),
    giant: null,
  };
}

export interface View3D {
  /** The box has another shape: the camera frames the path again. */
  fit(layout: Layout): void;
  /** Outline of the path in the box, between its two banks, from one row behind the hero to the last one ahead. */
  field(): readonly number[];
  /** Column drawn at `x` on the row of the hero, seen from its usual place. */
  columnAt(x: number): number;
  /** A drag as it would be if the way ahead went straight up the screen. */
  unslant(dx: number, dy: number): readonly [dx: number, dy: number];
  /** Moves the camera, once per step of the rules and after the stage. */
  follow(dt: number): void;
  draw(r3: Renderer3D): void;
  /** Triangles of a row, as the view counts them when it shares its budget out. For the tests. */
  weigh(index: number, level: 0 | 1 | 2): number;
  /** Texts and buttons over the scene. */
  drawOver(r: Renderer, pressed: Direction | null): void;
  /** Takes another hero, before the first hop. */
  setHero(hero: HeroId, hat: HatId | null): void;
}

export interface ViewInit {
  data: PlayWorld;
  look: Look;
  hero: HeroId;
  hat: HatId | null;
  trail: () => TrailId | null;
  stage: Stage;
  texts: Texts;
  /** Furthest row of the other rounds in this world, or 0. */
  record: number;
  /** From 1 on a beat that is heard to 0 before the next one; 0 without music. For the drawing only. */
  pulse?: () => number;
  /** Default: `SLANT`. */
  slant?: number;
}

/** The upper face of a flat thing, one metre wide and deep, from its outline. */
const faceOf = (outline: readonly (readonly [x: number, z: number])[]): Mesh => ({
  vertices: new Float32Array(outline.flatMap(([x, z]) => [x, 0, z, 0, 1, 0])),
  indices: new Uint16Array(outline.slice(2).flatMap((_, i) => [0, i + 1, i + 2])),
  size: [1, 1, 1], centre: [0, 0, 0], rounds: [], parts: [],
});
const SHEET = faceOf([[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]]);
/** As round as a cylinder of the renderer. */
const DISC = faceOf(Array.from({ length: 16 }, (_, i) => [Math.sin((i * Math.PI) / 8) / 2, Math.cos((i * Math.PI) / 8) / 2]));

export function createView3D(world: World, init: ViewInit): View3D {
  const { data, look, stage, texts, record, trail } = init;
  let { hero, hat } = init;
  const cubes = look === 'pixels';
  /** The lively pace on the full screen of a phone. */
  const full = cubes && world.pace === 'vif';
  const slant = ((init.slant ?? SLANT) * Math.PI) / 180;
  /** Of an upright box. In a wide one, the path of the long lens hardly gets narrower far away: it leaves a little more room to the buttons. */
  const base = cubes ? LONG : BASE;
  let sight = full ? NEAR.sight : base;
  /** The world goes on to the edges of the screen, under the buttons too. */
  const filled = () => full && !layout.wide;
  const yaw = () => (filled() ? slant : 0);
  let layout = UPRIGHT;
  /** Metres of ground beside the path. */
  const landWidth = () => (filled() ? NEAR.side : EDGE);
  let landSide = landWidth();
  /** On the ground, from the hero to the target: what this box takes from the upright one. */
  let nearer = LEAD - sight.lead;
  /** The whole box over the field above the buttons, for a world that goes on under them: the renderer stops a scene where its area ends. */
  const taller = () => (filled() ? VIEW.height / FIELD_HEIGHT : 1);
  /** The field keeps its place: what is more is below. */
  const lift = () => {
    camera.views[0].projection[9] = 1 / taller() - 1;
  };
  const cameraFor = () => createPerspectiveCamera(layout, {
    area: { x: 0, y: 0, width: layout.width, height: layout.wide ? layout.height : FIELD_HEIGHT * taller() },
    target: [MIDDLE, 0, -sight.lead],
    distance: sight.distance,
    pitch: sight.pitch,
    yaw: yaw(),
    fov: 2 * Math.atan(Math.tan(sight.fov / 2) * taller()),
    near: sight.distance * 0.4,
    far: sight.distance + (full ? 40 : 24),
    speed: 7,
  });
  let camera = cameraFor();
  lift();
  const things = thingsOf(data, look, full);
  const models: Models = { ...things, ...buildBodies(data, look, hero, hat) };
  const pose = createPose();
  const wings = createPose();
  const { sun } = data.light;
  /** Where the shadow of a thing one metre high ends. */
  const castX = -sun[0] / sun[1];
  const castZ = -sun[2] / sun[1];
  let theme: Theme | null = null;
  let tones: Tones;
  /** Inside of the land. */
  let dark: Color;
  /** Every other row of a lawn, in the big pixels. */
  let bands: Record<'meadow' | 'special', Color>;
  let scene: SceneLook;
  /** Written again for each picture: the sky of now, and how far one sees. */
  const sky: [number, number, number, number] = [0, 0, 0, 1];
  /** Without a colour, so that the far rows melt into the soft gradient behind them and leave no edge. */
  const fog = { near: 0, far: 0 };
  const point: MutableVec3 = [0, 0, 0];

  const goalX = () => MIDDLE + (world.hog.x - MIDDLE) * (filled() ? NEAR.aside : ASIDE) - sight.lead * Math.sin(yaw());
  /** How high the camera stands, from 0 to 1. */
  const heightNow = () => Math.max(aloftIn(world), TALL * stage.grown);
  const goalY = () => HIGH.y * heightNow();
  const goalZ = (rush: number) => {
    const aloft = heightNow();
    return -((world.flight?.row ?? world.hog.row) + sight.lead + HIGH.lead * aloft + RUSH * rush);
  };
  /** Row at the target of the camera of an upright box: how far things are drawn, and with which details, never depends on the box. */
  const middleRow = () => nearer - camera.target[2];
  const firstRow = () => Math.floor(middleRow() - (filled() ? NEAR.behind : ROWS_BEHIND));
  const lastRow = () => Math.min(world.rows.length - 1, Math.ceil(middleRow() + (filled() ? NEAR.ahead : cubes ? LONG_AHEAD : ROWS_AHEAD) + (filled() ? 2 : 1) * HIGH.rows * heightNow()));

  const paintHero = () => paintRig(models.hero, tones.heroColor(wearing(hero, hat).paint));
  const { creature } = data;
  /** With the hat of the hero: it is still the same one. */
  const giantArt = () => crowned(creature, creature.crown, hat);
  /** Triangles of the creature with its hat, measured on its models. */
  let giantWeight = 0;
  const shock = weighShock(cubes);
  const giantRig = (): BuiltRig => {
    if (!models.giant) {
      models.giant = buildRig(giantArt().rig, look);
      giantWeight = weighRig(models.giant);
      paintRig(models.giant, tones.heroColor(giantArt().paint));
    }
    return models.giant;
  };
  const inTheAir = ({ toy, lean, high }: Built, near: boolean): Model => toy ?? (near ? lean : high);
  const useTheme = (next: Theme) => {
    theme = next;
    tones = createTones(data, next, cubes);
    dark = mix(tones.bank, BLACK, 0.62);
    const { meadow, special } = tones.ground;
    bands = { meadow: mix(meadow.base, meadow.other, 1.8), special: mix(special.base, special.other, 1.8) };
    scene = {
      background: sky, light: sun, ambient: data.light.ambient - (cubes ? DEEPER : 0), shadow: tones.shadow, fog, sharp: cubes, whole: layout.wide || full,
    };
    things.painted = next;
    for (const { model, toy, plain, lean, high } of things.all) {
      paint(model, tones.colorOf);
      if (toy) paint(toy, tones.colorOf);
      if (plain) paint(plain, tones.colorOf);
      if (lean !== model) paint(lean, tones.colorOf);
      if (high !== model) paint(high, tones.colorOf);
    }
    paintRig(models.flyer, tones.colorOf);
    paint(models.kite, tones.heroColor(RARE_PAINT));
    paint(models.seed, tones.heroColor(RARE_PAINT));
    if (models.giant) paintRig(models.giant, tones.heroColor(giantArt().paint));
    paintHero();
  };

  const drawVeil = () => {
    const { veil } = stage;
    for (let i = 0; i < 3; i++) sky[i] = tones.sky[i] + (tones.veil[i] - tones.sky[i]) * veil;
    const { near, far } = data.light.fog;
    // The eye of a flight is further from the ground.
    const further = HIGH.fog * heightNow();
    // Nothing fades on a screen that the world fills, but in the mist of a chapter.
    const clear = filled() ? 40 * (1 - veil) : 0;
    fog.near = fogIn(sight, BASE, near + (VEIL.near - near) * veil + further) + clear;
    fog.far = fogIn(sight, BASE, far + (VEIL.far - far) * veil + further) + clear;
  };

  /** Last row with its small decor and details: further away they are a few pixels wide. */
  let detailed = 0;
  /** From there on, the lightest models. */
  let distant = 0;
  /** High enough for the lightest models: the change is made while everything moves, where it does not show. */
  let above = false;

  /** Of the screen, in the units of the box: from its left, its top, to its right and its bottom. */
  const edges = { left: 0, top: 0, right: 0, bottom: 0 };
  const toScreen = new Float64Array(16);
  /** Units for one metre near the hero. */
  const UNIT = VIEW.width / 2 / halfWidth(NEAR.sight, 0);
  const frame = ({ free }: Renderer3D) => {
    // The bar of the page and the margins of the stage are around what is free.
    edges.left = free.x - 20;
    edges.right = free.x + free.width + 20;
    edges.top = free.y - 140;
    edges.bottom = Math.max(free.y + free.height, VIEW.height) + 110;
    const [{ projection, view }] = camera.views;
    multiply(toScreen, projection, view);
  };
  /** Something `wide` and `tall` metres large is on the screen there: what is not costs nothing. */
  const shows = (x: number, z: number, wide = 1, tall = 0): boolean => {
    if (!filled()) return true;
    projectWith(toScreen, camera.views[0].area, x, 0, z, point);
    // A thing can be a little larger than its foot.
    const reach = (wide / 2 + 0.3) * UNIT;
    // Its shadow goes to the right, as far as `cast` says: on the left, it can be seen without its thing. Above the top, what stands goes on upwards.
    // The same on all devices: nothing goes away at the edges when one gets slower during a round.
    const left = reach + 0.48 * castX * tall * UNIT;
    const over = (Math.max(1, wide) / 2 + 0.1) * UNIT;
    return point[0] > edges.left - left && point[0] < edges.right + reach && point[1] > edges.top - over && point[1] < edges.bottom + reach + tall * UNIT * 0.55;
  };

  /** Shadow of a thing on the surface at `y`: longer when it is tall, always to the lower right. That of the big pixels stays close to them. */
  const cast = (r3: Renderer3D, x: number, y: number, z: number, width: number, depth: number, height: number) => {
    const dx = castX * height * (cubes ? 0.6 : 1);
    const dz = castZ * height * (cubes ? 0.6 : 1);
    if (filled()) lay(r3, x + dx * 0.4, y + 0.012, z + dz * 0.4, width * 0.94 + dx * 0.8, 0.008, depth * 0.94 + dz * 0.8, tones.shadow);
    else r3.shadow(x + dx * 0.4, y + 0.004, z + dz * 0.4, width * 1.14 + dx * 0.8, depth * 1.14 + dz * 0.8);
  };

  /** Something flat on the ground: its upper face alone, for nobody ever sees the others. */
  const lay = (r3: Renderer3D, x: number, y: number, z: number, width: number, height: number, depth: number, color: Color, face = SHEET) => {
    r3.push();
    r3.translate(x, y + height / 2, z);
    r3.scale(width, 1, depth);
    r3.mesh(face, 0, 0, 0, color);
    r3.pop();
  };

  /** What lies under a thing: its shadow, and the light of a lamp. */
  const drawFoot = (r3: Renderer3D, shade: Built['shade'], glow: number, x: number, y: number, z: number) => {
    if (shade[0] > 0) cast(r3, x, y, z, shade[0], shade[1], shade[2]);
    if (glow <= 0) return;
    // A slow device draws squares of light, in big pixels: a disc has seven times more triangles.
    if (isSpare(-z)) {
      lay(r3, x, y + 0.01, z, glow * 1.7, 0.012, glow * 1.7, tones.glow);
      if (!isPlain(-z)) lay(r3, x, y + 0.02, z, glow * 0.94, 0.012, glow * 0.94, tones.glow);
      return;
    }
    lay(r3, x, y + 0.01, z, glow * 2, 0.012, glow * 2, tones.glow, DISC);
    lay(r3, x, y + 0.02, z, glow * 1.1, 0.012, glow * 1.1, tones.glow, DISC);
  };

  /**
   * On a full screen, a slow device draws the crowded rows without the small spots of their things. A row is judged once, alone and before it is seen: it never
   * changes under the eyes of the player.
   */
  const crowded = new Map<number, boolean>();
  const isSpare = (index: number) => filled() && sceneryOf(index) === 'edge';
  const isPlain = (index: number): boolean => {
    if (index < 0 || !isSpare(index)) return false;
    let plain = crowded.get(index);
    if (plain === undefined) crowded.set(index, (plain = weigh(index, 0) > CROWDED));
    return plain;
  };

  const put = (r3: Renderer3D, built: Built, x: number, y: number, z: number, turned = false, raised = 0) => {
    const { model, plain, lean, high, shade, glow } = built;
    if (!shows(x, z, Math.max(shade[0], 2 * glow), shade[2])) return;
    drawFoot(r3, shade, glow, x, y, z);
    r3.push();
    r3.translate(x, y + raised, z);
    if (turned) r3.rotateY(Math.PI);
    drawModel(r3, plain && isPlain(-z) ? plain : above || -z > distant ? high : -z > detailed ? lean : model, filled());
    r3.pop();
  };

  /** Metres of land to draw from the middle of the path: up to the side of the screen, which is a little further than that of the box. */
  const reachAt = (index: number) => halfWidth(sight, index - middleRow() + LEAD + 0.5) * (1 + 0.4 * heightNow()) * 1.03 + 0.6;
  /**
   * What the device can afford of the scenery at the sides of a wide box, which nobody plays with: all of it, one thing out of two, or only a few along the
   * path, without their shadows. The path itself is the same on all devices.
   */
  let scenery: Scenery = 'all';
  /** The beat that is heard, read once for each picture: from 1 on it to 0 before the next one. */
  let heard = 0;
  /** Of the rows already seen: nothing appears nor goes away before the eyes of the player when the device gets slower during a round. */
  const dressed = new Map<number, Scenery>();
  const sceneryOf = (index: number): Scenery => {
    const known = dressed.get(index);
    if (!known) dressed.set(index, scenery);
    return known ?? scenery;
  };
  /** What stands on the land beside a row, at this place from the path, if anything does. */
  const onLand = (index: number, side: number, slot: number): Built | null => {
    const kept = sceneryOf(index);
    if (kept === 'edge' ? slot > 0 || index % 2 !== 0 : kept === 'half' && (slot + index) % 2 !== 0) return null;
    const seed = scatter(index * 2 + side, slot + 40);
    if (seed % 5 > 2) return null;
    const list = slot > 0 && seed % 2 === 0 ? models.far : models.sides;
    return list[seed % list.length];
  };
  /** The same on a full screen, `step` metres beyond the plants that close the row. */
  const besides = (index: number, side: number, step: number): Built | null => {
    if (sceneryOf(index) === 'edge' && (step > 2 || index % 2 !== 0)) return null;
    const seed = scatter(index * 2 + side, step + 40);
    return seed % 3 === 0 ? models.sides[seed % models.sides.length] : null;
  };
  /** Every tenth row, up to the finish of a level. */
  const hasSign = (index: number) => index > 0 && index % 10 === 0 && (world.goal === null || index <= world.goal);
  /** The sides are not lanes: a hop never goes there. */
  const edgeOf = (index: number, side: number) => (rowAt(world, index).kind === 'meadow' || (side < 0 && hasSign(index)) ? COLUMNS / 2 + 1 : BANK);

  /** Never the richest models, which are for what is played: the lightest ones, but for the near things along the path. */
  const landModel = (index: number, slot: number) => (slot === 0 && !above && sceneryOf(index) !== 'edge' && index <= detailed ? 'lean' : 'high');

  const drawLand = (r3: Renderer3D, index: number) => {
    const z = -index;
    const { side: pale, otherSide } = tones.ground.meadow;
    const { kind } = rowAt(world, index);
    const reach = reachAt(index);
    for (let side = -1; side <= 1; side += 2) {
      const edge = edgeOf(index, side);
      const width = Math.max(1, reach - edge);
      const x = MIDDLE + side * (edge + width / 2);
      for (let slot = 0, from = edge + 0.75; from < reach; slot++, from += SPACED) {
        const built = onLand(index, side, slot);
        if (!built) continue;
        const x = MIDDLE + side * from;
        if (sceneryOf(index) !== 'edge') drawFoot(r3, built.shade, built.glow, x, LAND, z);
        r3.push();
        r3.translate(x, LAND, z);
        drawModel(r3, built[landModel(index, slot)]);
        r3.pop();
      }
      r3.box(x, LAND - 0.045, z, width, 0.09, 1, index % 2 === 0 ? pale : otherSide, 0);
      if (kind !== 'meadow') r3.box(MIDDLE + side * edge, (OPENING + BOTTOM) / 2, z, 0.05, OPENING - BOTTOM, 0.88, dark, 0);
      r3.box(x, (LAND - 0.09 + BOTTOM) / 2, z, width, LAND - 0.09 - BOTTOM, 1, tones.bank, 0);
    }
  };

  /** Triangles of the things of a row, whether they are in view or not, with one of the three models. */
  const weigh = (index: number, level: 0 | 1 | 2): number => {
    const row = rowAt(world, index);
    // The light under a lamp, as `drawFoot` draws it.
    const pool = isSpare(index) ? 4 : 28;
    const of = ({ weights, glow }: Built) => weights[level] + (glow > 0 ? pool : 0);
    let sum = 0;
    if (layout.wide) {
      const reach = reachAt(index);
      for (let side = -1; side <= 1; side += 2) for (let slot = 0, from = edgeOf(index, side) + 0.75; from < reach; slot++, from += SPACED) {
        const built = onLand(index, side, slot);
        if (built) sum += built.weights[landModel(index, slot) === 'high' ? 2 : 1] + (built.glow > 0 && sceneryOf(index) !== 'edge' ? pool : 0);
      }
    }
    if (row.kind === 'meadow') {
      if (index < 0) return of(models.behind[0]) * COLUMNS;
      for (let column = 0; column < COLUMNS; column++) {
        const block = row.blocks[column];
        if (block) sum += of(models.blocks[block]);
      }
      if (row.lantern >= 0) sum += of(models.lantern);
      sum += of(models.sides[0]) * 2;
      if (!filled()) return sum + of(models.far[0]);
      // About half of the land is on the screen.
      for (let side = -1; side <= 1; side += 2) for (let step = 1; step < NEAR.side; step++) {
        const built = besides(index, side, step);
        if (built) sum += of(built) / 2;
      }
      return sum;
    }
    const own = row.trap && models.traps[row.trap.kind];
    // The ice draws all its blocks itself, 13 boxes for each thin one, which can all crack at the same time, and 4 for a thick one.
    const icy = row.trap?.kind === 'cracks';
    if (icy) sum += 12 * (13 * row.items.length - 9 * row.trap!.cells.length);
    // A crate draws itself: at most 16 boxes with its rails and its drops, on the quay or on the water.
    else if (row.trap?.kind === 'crates') sum += row.trap.top ? 0 : 12 * 16 * row.trap.cells.length;
    // So does the sleeper: 22 boxes for its head, fewer for the rest.
    else if (row.trap?.kind === 'naps') sum += 12 * 22;
    // The beetle: 30 boxes with its stone, on the wall that comes after.
    else if (row.trap?.mime) sum += 12 * 30 + (models.wall ? of(models.wall) : 0) * COLUMNS;
    else if (row.trap?.kind === 'mimes') sum += 0;
    else if (row.trap) {
      // What gl3d/hazards.ts draws is counted at its most.
      sum += 14 * 12 * Math.max(1, row.trap.cells.length / 2) + (own ? of(own) : 0) * (row.trap.kind === 'sheets' ? 3 : row.trap.cells.length);
      if (row.trap.kind === 'gates' || (isWalled(row.trap) && row.trap.cells.length > 0)) sum += (models.wall ? of(models.wall) : 0) * COLUMNS;
    }
    for (let i = 0; i < row.items.length && !icy; i++) {
      const { size, cargo, dive } = row.items[i];
      const built = !cargo && own && row.trap?.kind !== 'leaps' ? own : cargo ? models.carts.get(cartKey(size, cargo, row.belt)) : models.floats.get(floatKey(size, dive !== null));
      if (built) sum += of(built) * (filled() && row.trap?.kind === 'bridges' ? 1.6 : 0.8); // a bridge has two leaves
    }
    return sum + Math.max(0, (MARKS[tones.ground[isMarked(row) ? 'special' : row.kind].pattern] ?? 0) - USUAL);
  };

  /** The toy that stands for a thing sent away. */
  const toyOf = ({ what, cargo, size, belt }: Thrown) => (what === 'block' ? models.blocks[cargo] : models.carts.get(cartKey(size, cargo, belt)));
  /** On its way, and not left behind by the giant. */
  const isFlying = ({ at, row }: Thrown) => world.time - at < TOSS_TIME && row > middleRow() - TOYS_BEHIND;
  /** What has just left is looked at: it keeps more of its details than what lies behind. */
  const isNew = (i: number) => world.thrown.length - i <= NEWEST;
  /** The creature, its puffs and all that flies. */
  const weighGiant = () => {
    giantRig();
    let sum = giantWeight + shock;
    for (let i = 0; i < world.thrown.length; i++) {
      const toy = isFlying(world.thrown[i]) ? toyOf(world.thrown[i]) : null;
      if (toy) sum += weightOf(inTheAir(toy, isNew(i)));
    }
    return sum;
  };

  /**
   * How far the detailed models go. A crowded place brings the others nearer, row by row and from the far end, the lightest ones
   * last, so that the whole picture stays inside the budget of a phone.
   */
  const share = () => {
    above = aloftIn(world) > 0.15;
    detailed = Math.floor(middleRow());
    distant = Math.floor(middleRow() + DISTANT);
    if (above) {
      detailed = distant = -Infinity;
      return;
    }
    const first = firstRow();
    const last = lastRow();
    let load = stage.grown > 0 ? weighGiant() : 0;
    for (let index = first; index <= last; index++) load += weigh(index, index > distant ? 2 : index > detailed ? 1 : 0);
    const most = filled() && scenery === 'edge' ? LOAD * 0.72 : LOAD;
    while (load > most && distant > detailed) load -= weigh(distant, 1) - weigh(distant--, 2);
    while (load > most && detailed > first) load -= weigh(detailed, 0) - weigh(detailed--, 1);
    while (load > most && distant > first) load -= weigh(distant, 1) - weigh(distant--, 2);
  };

  /** Every edge of the ground stays sharp: cut ones would draw a line between two rows, and round the big pixels. */
  const drawGround = (r3: Renderer3D, index: number, sight: number) => {
    const row = rowAt(world, index);
    const special = isMarked(row);
    const tone = tones.ground[special ? 'special' : row.kind];
    const top = HEIGHTS[row.kind];
    const z = -index;
    const width = COLUMNS + landSide * 2;
    if (index === world.goal) {
      const { gold, brassEdge, line, text } = piecesOf(r3.theme);
      r3.box(MIDDLE, top - 0.045, z, COLUMNS, 0.09, 1, gold, 0);
      for (let band = 0; band < 2; band++) {
        const bz = z - 0.17 + band * 0.34;
        for (let i = 0; i < COLUMNS * 2; i++) {
          lay(r3, i / 2 - 0.25, top + 0.004, bz, 0.5, 0.008, 0.34, (i + band) % 2 === 0 ? line : text);
        }
      }
      for (let side = -1; side <= 1; side += 2) {
        r3.box(MIDDLE + side * (COLUMNS / 2 + landSide / 2), top - 0.045, z, landSide, 0.09, 1, index % 2 === 0 ? tone.side : tone.otherSide, 0);
      }
      r3.box(MIDDLE, (top - 0.09 + BOTTOM) / 2, z, width, top - 0.09 - BOTTOM, 1, brassEdge, 0);
      return;
    }
    drawPattern(r3, tone, row.kind === 'meadow' ? null : row, index, top, sight);
    // The big pixels have broad bands in place of a chequered lawn.
    if (row.kind === 'meadow') r3.box(MIDDLE, top - 0.045, z, COLUMNS, 0.09, 1, cubes && index % 2 !== 0 ? bands[special ? 'special' : 'meadow'] : tone.base, 0);
    else r3.box(MIDDLE, (top + BOTTOM) / 2, z, COLUMNS, top - BOTTOM, 1, tone.base, 0);
    // Darker where no hop can go.
    for (let side = -1; side <= 1; side += 2) {
      const height = row.kind === 'meadow' ? 0.09 : top - BOTTOM;
      r3.box(MIDDLE + side * (COLUMNS / 2 + landSide / 2), top - height / 2, z, landSide, height, 1, index % 2 === 0 ? tone.side : tone.otherSide, 0);
    }
    // The bank of earth under a thick lawn.
    if (row.kind === 'meadow') r3.box(MIDDLE, (top - 0.09 + BOTTOM) / 2, z, width, top - 0.09 - BOTTOM, 1, tones.bank, 0);
  };

  const drawPattern = (r3: Renderer3D, tone: GroundTones, lane: Lane | null, index: number, y: number, sight: number) => {
    const z = -index;
    const { pattern, mark, other } = tone;
    if (pattern === 'patches') {
      if (cubes) return;
      for (let column = index % 2 === 0 ? 0 : 1; column < COLUMNS; column += 2) lay(r3, column, y, z, 1, 0.008, 1, other);
    } else if (pattern === 'ruts') {
      for (let side = -1; side <= 1; side += 2) lay(r3, MIDDLE, y, z + side * 0.3, COLUMNS + landSide * 2, 0.012, cubes ? 0.125 : 0.1, mark);
      for (let column = 0; column < COLUMNS && !cubes; column++) {
        const seed = scatter(index, column);
        if (seed % 4 === 0) lay(r3, column + (seed % 9) / 10 - 0.4, y, z + ((seed % 5) - 2) * 0.07, 0.125, 0.03, 0.125, other);
      }
    } else if (pattern === 'cobbles' || pattern === 'returns') {
      const arrows = pattern === 'returns';
      for (let column = -1; column <= COLUMNS; column++) {
        if (!shows(column, z)) continue;
        const seed = scatter(index, column);
        lay(r3, column - 0.22 + (seed % 5) * 0.05, y, z - 0.26, 0.34, 0.016, 0.22, seed % 3 === 0 ? mark : arrows ? tone.side : other);
        if (arrows || cubes) continue;
        lay(r3, column + 0.2 - (seed % 4) * 0.05, y, z + 0.24, 0.4, 0.016, 0.22, seed % 3 === 1 ? mark : other);
      }
      if (arrows) {
        // Pairs of arrows, back to back: what comes here goes both ways.
        for (let x = 1; x < COLUMNS; x += 3) {
          for (let side = -1; side <= 1; side += 2) for (let step = 0; step < 3; step++) lay(r3, x + side * (0.24 + step * 0.11), y + 0.012, z, 0.12, 0.014, 0.5 - step * 0.19, other);
        }
      }
    } else if (pattern === 'prints') {
      for (let column = -1; column <= COLUMNS; column++) {
        if (!shows(column, z)) continue;
        const seed = scatter(index, column);
        if (seed % 3 === 2) continue;
        const px = column + (seed % 7) / 12 - 0.25;
        const pz = z + ((seed % 5) - 2) * 0.13;
        lay(r3, px, y, pz, 0.25, 0.014, 0.2, mark);
        for (let toe = -1; toe <= 1; toe++) lay(r3, px + 0.18, y, pz + toe * 0.1, 0.09, 0.014, 0.06, mark);
      }
    } else if (pattern === 'glass') {
      // Slanted glints: ice is known by its marks, not by its colour alone.
      for (let column = 0; column < COLUMNS; column++) {
        const seed = scatter(index, column);
        const x = column - 0.2 + (seed % 4) * 0.08;
        for (let line = 0; line < 2; line++) {
          const steps = line === 0 ? 4 : 2;
          for (let step = 0; step < steps; step++) {
            lay(r3, x + line * 0.25 + step * 0.125, y, z + 0.22 - step * 0.125, 0.125, 0.012, 0.125, line === 0 ? mark : other);
          }
        }
      }
    } else if (pattern === 'planks') {
      // The seams of a belt move with it.
      const drift = lane?.belt ? (((lane.velocity * world.time) % 0.5) + 0.5) % 0.5 : 0;
      for (let x = MIDDLE - Math.min(sight, COLUMNS / 2 + landSide) + drift; x < MIDDLE + sight; x += 0.5) if (shows(x, z, 0)) lay(r3, x, y, z, 0.05, 0.012, 0.98, mark);
      if (lane?.belt) {
        for (let side = -1; side <= 1; side += 2) r3.box(MIDDLE, y + 0.03, z + side * 0.46, COLUMNS + landSide * 2, 0.1, 0.07, other);
        const forward = lane.velocity > 0 ? 1 : -1;
        const arrows = (((lane.velocity * world.time) % 3) + 3) % 3;
        for (let x = MIDDLE - COLUMNS / 2 - 3 + arrows; x < MIDDLE + sight; x += 3) {
          if (Math.abs(x - MIDDLE) > sight || !shows(x, z)) continue;
          for (let step = 0; step < 3; step++) {
            lay(r3, x + forward * (step * 0.11), y + 0.008, z, 0.12, 0.014, 0.5 - step * 0.19, other);
          }
        }
      }
    } else if (lane) {
      // Ripples drift with the current.
      const drift = (((lane.velocity * world.time) % 3) + 3) % 3;
      const thin = cubes ? 0.125 : 0.05;
      for (let x = MIDDLE - COLUMNS / 2 - landSide + drift; x < MIDDLE + COLUMNS / 2 + landSide; x += 3) {
        if (!shows(x + 1, z, 3)) continue;
        lay(r3, x, y, z - 0.37, 0.5, 0.012, thin, mark);
        lay(r3, x + 0.95, y, z + 0.36, 0.375, 0.012, thin, mark);
        lay(r3, x + 1.9, y, z - 0.05, 0.25, 0.012, thin, other);
        lay(r3, x + 1.2, y, z - 0.3, 0.125, 0.012, thin, mark);
      }
    }
  };

  const drawMeadow = (r3: Renderer3D, meadow: Meadow, index: number, sight: number, still: boolean) => {
    const y = HEIGHTS.meadow;
    const z = -index;
    if (index < 0) {
      // Behind the start, nothing but the plants that close the way.
      const { behind } = models;
      for (let column = -1; column <= COLUMNS; column++) put(r3, behind[(column + 1 - index) % behind.length], column, y, z);
      return;
    }
    for (let column = 0; column < COLUMNS; column++) {
      const block = meadow.blocks[column];
      if (block) {
        put(r3, models.blocks[block], column, y, z);
        continue;
      }
      if (index === world.goal || column === meadow.spring || column === meadow.lantern || column === meadow.gift?.column || index > detailed || isPlain(index)) continue;
      const seed = scatter(index, column);
      if (seed % 3 !== 0) continue;
      const { model } = models.decor[seed % models.decor.length];
      r3.push();
      r3.translate(column - 0.25 + ((seed % 5) * 0.5) / 4, y, z - 0.25);
      drawModel(r3, model, filled());
      r3.pop();
    }
    if (meadow.spring >= 0) {
      // It bends under the hero, then swings back.
      const { hop } = world.hog;
      const thrown = hop && hop.fromRow === index && hop.toRow === index + 2 && !still ? Math.min(1, hop.elapsed / hop.time) : 1;
      const tall = 1 + 0.35 * Math.sin(thrown * Math.PI * 5) * (1 - thrown);
      cast(r3, meadow.spring, y, z, models.spring.shade[0], models.spring.shade[1], models.spring.shade[2]);
      r3.push();
      r3.translate(meadow.spring, y, z);
      r3.scale(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
      drawModel(r3, models.spring.model, filled());
      r3.pop();
    }
    if (meadow.lantern >= 0 && !world.gathered.has(index)) {
      const sway = still ? 0 : Math.sin(stage.clock * 2.2 + index);
      cast(r3, meadow.lantern, y, z, 0.4, 0.4, 0.4);
      const wide = isSpare(index) ? 0.85 : 1;
      lay(r3, meadow.lantern, y + 0.01, z, wide, 0.012, wide, tones.glow, wide < 1 ? SHEET : DISC);
      r3.push();
      r3.translate(meadow.lantern, y + 0.12 + 0.05 * sway, z);
      // The cubes stay on their grid.
      if (!cubes) r3.rotateY(0.35 * sway);
      drawModel(r3, above ? models.lantern.high : models.lantern.model, filled());
      r3.pop();
    }
    if (meadow.gift) drawGift(r3, meadow.gift.kind, meadow.gift.column, y, z, still);
    // Both sides are closed. The milestone takes the place of a bush.
    const { sides, far } = models;
    if (!hasSign(index)) put(r3, sides[scatter(index, 21) % sides.length], -1, y, z);
    put(r3, sides[scatter(index, 34) % sides.length], COLUMNS, y, z);
    // Taller things stand further out, and only the far rows are wide enough to show them.
    const out = COLUMNS / 2 + 1.9;
    if (filled()) {
      // The land on both sides, a thing here and there.
      for (let side = -1; side <= 1; side += 2) for (let step = 1; step < NEAR.side && !isPlain(index); step++) {
        const built = besides(index, side, step);
        if (built) put(r3, built, MIDDLE + side * (COLUMNS / 2 + step + 0.5), y, z);
      }
      return;
    }
    if (sight > out + 0.1) {
      if (scatter(index, 55) % 3 !== 0) put(r3, far[scatter(index, 13) % far.length], MIDDLE - out - 0.2, y, z);
      if (scatter(index, 89) % 3 !== 0) put(r3, far[scatter(index, 8) % far.length], MIDDLE + out + 0.2, y, z);
    }
  };

  /** It floats over its cell inside a ring of light: seen from ten rows away. */
  const drawGift = (r3: Renderer3D, kind: Gift['kind'], x: number, y: number, z: number, still: boolean) => {
    const sway = still ? 0 : stage.clock * 2;
    cast(r3, x, y, z, 0.8, 0.4, 0.8);
    lay(r3, x, y + 0.01, z, 1.24, 0.012, 1.24, tones.glow, DISC);
    lay(r3, x, y + 0.02, z, 0.84, 0.012, 0.84, tones.specks.star, DISC);
    if (kind === 'seed') {
      r3.push();
      r3.translate(x, y + 0.16 + 0.05 * Math.sin(sway), z);
      if (!cubes) r3.rotateY(sway * 0.4);
      const tall = 1 + 0.05 * Math.sin(sway * 1.5);
      r3.scale(1 / tall, tall, 1 / tall);
      drawModel(r3, models.seed);
      r3.pop();
      return;
    }
    r3.push();
    r3.translate(x, y + 1.05 + 0.06 * Math.sin(sway), z);
    r3.rotateX(-0.5);
    r3.rotateZ(0.12 * Math.sin(sway * 0.7));
    r3.scale(0.72);
    drawKite(r3, models.kite, look, sway);
    r3.pop();
  };

  /** The lanterns in the sky, the kite over the hero, and the cell where it comes down. */
  const drawFlight = (r3: Renderer3D, still: boolean) => {
    const { flight } = world;
    if (!flight) return;
    const { place } = stage;
    const sway = still ? 0 : stage.clock * 5;
    for (let i = 0; i < flight.lanterns.length; i++) {
      const lantern = flight.lanterns[i];
      if (lantern.taken || lantern.row < flight.row - 1) continue;
      r3.push();
      r3.translate(lantern.x, HEIGHTS.meadow + SKY + 0.1 + (still ? 0 : 0.06 * Math.sin(stage.clock * 2.2 + i)), -lantern.row);
      r3.scale(1.15);
      drawModel(r3, lantern.row > flight.row + 6 ? models.lantern.high : models.lantern.model);
      r3.pop();
    }
    const y = place.ground + place.lift;
    const z = -place.row;
    const lean = Math.max(-1, Math.min(1, flight.aim - flight.x)) * 0.3;
    r3.push();
    // Well in front of the hero on the screen, which stays in view with its cell.
    r3.translate(place.x, y + 0.7, z);
    r3.rotateX(-0.75);
    r3.rotateZ(-lean + (still ? 0 : 0.05 * Math.sin(stage.clock * 2.6)));
    for (let side = -1; side <= 1; side += 2) r3.box(side * 0.1, 0.45, 0, 0.03, 0.9, 0.03, tones.specks.star);
    r3.translate(0, 1.72, 0);
    r3.scale(1.25);
    drawKite(r3, models.kite, look, sway);
    r3.pop();
    // Small clouds below give the height.
    const high = aloftIn(world);
    for (let i = 0; i < 4 && high > 0.5; i++) {
      const row = flight.fromRow + 2 + i * 4.2;
      if (Math.abs(row - flight.toRow) < 2.6) continue; // the cell where it lands stays in sight
      const x = MIDDLE + ((scatter(flight.fromRow, i) % 9) - 4) * 1.1 + (still ? 0 : stage.clock * 0.25 - 1);
      for (let puff = -1; puff <= 1; puff++) r3.box(x + puff * 0.5, 2.6 + (puff === 0 ? 0.08 : 0), -row, 0.62, puff === 0 ? 0.42 : 0.28, 0.5, CLOUD, cubes ? 0 : 0.14);
    }
    if (!flight.landing) return;
    // Four corners, and the arrow of `drawOver`: known by its shape, not by its colour alone.
    const { rim } = piecesOf(r3.theme);
    const ground = HEIGHTS.meadow;
    lay(r3, flight.aim, ground + 0.02, -flight.toRow, 1.2, 0.012, 1.2, tones.specks.star, DISC);
    for (let i = 0; i < 4; i++) {
      const sx = i % 2 === 0 ? -1 : 1;
      const sz = i < 2 ? -1 : 1;
      r3.box(flight.aim + sx * 0.36, ground + 0.05, -flight.toRow + sz * 0.5, 0.34, 0.07, 0.1, rim);
      r3.box(flight.aim + sx * 0.5, ground + 0.05, -flight.toRow + sz * 0.36, 0.1, 0.07, 0.34, rim);
    }
  };

  /** Metres in view on each side of that row. */
  let inSight = 0;

  const drawLane = (r3: Renderer3D, lane: Lane, index: number, sight: number, still: boolean) => {
    const { trap } = lane;
    const obstacle = trap && data.obstacles[trap.kind];
    if (!obstacle) {
      drawItems(r3, lane, index, sight, still);
      return;
    }
    inSight = sight;
    line.r3 = r3;
    line.tones = tones;
    line.lane = lane;
    line.trap = trap;
    line.index = index;
    line.still = still;
    line.y = HEIGHTS[lane.kind];
    line.z = -index;
    line.built = models.traps[trap.kind]!;
    line.wall = models.wall!;
    line.filled = filled();
    line.beyond = line.filled ? landSide : 1;
    obstacle.solid(line);
  };

  const drawItems = (r3: Renderer3D, lane: Lane, index: number, sight: number, still: boolean, draw?: SolidItem, over?: SolidItem) => {
    const z = -index;
    const y = HEIGHTS[lane.kind];
    const backwards = lane.velocity < 0;
    const cue = cueOf(lane, world.time);
    /** Where the carts go now: some of them come back. */
    const way = headingOf(lane, world.time);
    const { gait = 0 } = data;
    const { items, trap } = lane;
    // A beam goes further than the middle of a disc.
    const around = tones.beam ? LAMP.ahead + LAMP.radius : 0.35;
    const own = trap && trap.kind !== 'leaps' ? models.traps[trap.kind] : undefined;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const built = item.cargo
        ? models.carts.get(cartKey(item.size, item.cargo, lane.belt))
        : own ?? models.floats.get(floatKey(item.size, item.dive !== null));
      // An obstacle that draws all of it needs no model.
      if (!built && !draw) continue;
      // The far rows are wider than the course, so an item can show again one loop further.
      for (let turn = -1; turn <= 1; turn++) {
        const x = itemX(lane, item, world.time) + turn * lane.loop;
        if (Math.abs(x - MIDDLE) > sight + item.size / 2 + around) continue;
        if (item.cargo) {
          // Animals walk with heavy steps, each at its own moment.
          const step = still ? 0 : gait * Math.abs(Math.sin(stage.clock * 7 + i * 1.9 + index));
          put(r3, built!, x, y, z, backwards, step);
          drawCue(r3, item, x, y, z, cue);
          drawLamp(r3, item, x, y, z, way, 1);
        } else {
          if (draw) draw(line, built!, item, x, i, way);
          else drawFloat(r3, built!, item, x, z, way, still, i);
          drawCue(r3, item, x, y, z, cue);
          over?.(line, built!, item, x, i, way);
        }
      }
    }
  };

  /** The light on the side where it is about to go. */
  const drawCue = (r3: Renderer3D, item: Item, x: number, y: number, z: number, cue: number) => {
    if (cue !== 0) lay(r3, x + Math.sign(cue) * (item.size / 2 + 0.42), y + 0.03, z, 2 * (0.1 + 0.26 * Math.abs(cue)), 0.014, 2 * (0.1 + 0.26 * Math.abs(cue)), tones.specks.star, DISC);
  };

  const drawLamp = (r3: Renderer3D, item: Item, x: number, y: number, z: number, way: 1 | -1, size: number) => {
    if (stage.veil <= LAMP.veil) return;
    const { beam } = tones;
    if (!beam) {
      lay(r3, x + way * (item.size / 2 + LAMP.ahead), y + 0.02, z, 2 * LAMP.radius * size, 0.012, 2 * LAMP.radius * size, tones.glow, DISC);
      return;
    }
    if (size <= 0) return;
    for (const { at, long, wide } of BEAM) {
      const middle = x + way * (item.size / 2 + at * size);
      lay(r3, middle, y + 0.012, z, 2 * (long + RIM) * size, 0.012, 2 * (wide + RIM) * size, beam.rim);
      lay(r3, middle, y + 0.02, z, 2 * long * size, 0.012, 2 * wide * size, beam.body);
    }
  };

  const drawFloat = (r3: Renderer3D, built: Built, item: Item, x: number, z: number, way: 1 | -1, still: boolean, i: number) => {
    const depth = depthOf(item, world.time);
    if (depth < 1) {
      const { hog } = world;
      const ridden = !hog.hop && -z === hog.row && Math.abs(hog.x - x) < item.size / 2 + 0.2 && !world.end;
      const bob = still ? 0 : Math.sin(stage.clock * 1.8 + i * 1.7 - z) * 0.012 - (ridden ? 0.05 * Math.max(0, 1 - stage.moment.landed * 3) : 0);
      put(r3, built, x, bob - depth * DIVE_DEPTH, z, way < 0);
      // It goes out with a back that dives.
      drawLamp(r3, item, x, HEIGHTS.stream, z, way, 1 - depth);
    }
    drawBubbles(r3, item, x, z);
  };

  const drawBubbles = (r3: Renderer3D, item: Item, x: number, z: number) => {
    if (!item.dive) return;
    // Bubbles all around before it goes: seen without colours, and long enough to leave.
    const left = untilDive(item, world.time);
    if (left > DIVE.warn || left < -DIVE.under + DIVE.rise) return;
    for (let bubble = 0; bubble < 6; bubble++) {
      const phase = (world.time * 2.4 + bubble * 0.37) % 1;
      const side = bubble % 2 === 0 ? 1 : -1;
      const size = 0.05 + 0.1 * phase;
      r3.box(x + ((bubble - 2.5) * item.size) / 6, 0.03 + phase * 0.12, z + side * 0.4, size, size, size, tones.specks.drop, cubes ? 0 : size / 2.2);
    }
  };

  /** From 0, under the ground, to 1. */
  const risen = (index: number) => {
    project(camera, SIGN_X, SIGN_Y, -index - SIGN_BACK, point);
    const { from, to } = layout.wide ? WIDE_RISE : SIGN_RISE;
    return Math.max(0, Math.min(1, (point[1] - from) / (to - from)));
  };

  const drawSign = (r3: Renderer3D, index: number) => {
    const up = risen(index);
    if (up === 0 || filled()) return;
    const wood = tones.bank;
    r3.push();
    r3.translate(0, (up - 1) * (SIGN_Y + 0.4), 0);
    r3.box(SIGN_X, SIGN_Y / 2, -index - SIGN_BACK, 0.1, SIGN_Y, 0.08, wood);
    r3.push();
    r3.translate(SIGN_X, SIGN_Y, -index - SIGN_BACK);
    r3.rotateX(-sight.pitch);
    r3.box(0, 0, 0, 0.96, 0.58, 0.07, wood, cubes ? 0 : 0.03);
    r3.box(0, 0, 0.02, 0.84, 0.46, 0.07, piecesOf(r3.theme).plain);
    r3.pop();
    r3.pop();
  };

  /** Two posts and a string of pennants where an effort begins: the hero walks under it. */
  const drawGate = (r3: Renderer3D, index: number) => {
    const z = -index - 0.44;
    for (let side = -1; side <= 1; side += 2) {
      const x = MIDDLE + side * (COLUMNS / 2 + 0.02);
      r3.box(x, 0.9, z, 0.09, 1.5, 0.09, tones.bank);
      r3.box(x, 1.68, z, 0.16, 0.16, 0.16, tones.specks.star);
    }
    r3.box(MIDDLE, 1.6, z, COLUMNS, 0.035, 0.035, tones.bank);
    for (let i = 0; i < COLUMNS * 2 - 1; i++) {
      const color = i % 3 === 0 ? r3.theme.vivid[2] : i % 3 === 1 ? tones.specks.star : r3.theme.vivid[3];
      r3.box(i / 2 - 0.0, 1.5, z, 0.26, 0.16, 0.03, color);
      r3.box(i / 2 - 0.0, 1.38, z, 0.12, 0.1, 0.03, color);
    }
  };

  /** A tall gold and checkered arch at the finish of a level, unmistakable from a chapter gate. */
  const drawFinish = (r3: Renderer3D, index: number) => {
    const { gold, brassEdge, line, text } = piecesOf(r3.theme);
    const z = -index - 0.44;
    for (let side = -1; side <= 1; side += 2) {
      const x = MIDDLE + side * (COLUMNS / 2 + 0.02);
      r3.box(x, 0.35, z, 0.38, 0.2, 0.38, brassEdge);
      r3.box(x, 1.35, z, 0.24, 2.0, 0.24, gold);
      r3.box(x, 2.4, z, 0.34, 0.14, 0.34, brassEdge);
      r3.box(x, 2.6, z, 0.24, 0.24, 0.24, tones.specks.star);
    }
    r3.box(MIDDLE, 2.34, z, COLUMNS + 0.26, 0.1, 0.18, gold);
    r3.box(MIDDLE, 1.76, z, COLUMNS + 0.26, 0.1, 0.18, gold);
    for (let band = 0; band < 2; band++) {
      const y = 1.92 + band * 0.26;
      for (let i = 0; i < COLUMNS * 2; i++) {
        r3.box(i / 2 - 0.25, y, z, 0.5, 0.26, 0.11, (i + band) % 2 === 0 ? line : text);
      }
    }
    r3.box(MIDDLE, 2.62, z, 0.88, 0.46, 0.16, brassEdge);
    r3.box(MIDDLE, 2.62, z, 0.72, 0.32, 0.2, gold);
    r3.box(MIDDLE, 2.62, z, 0.44, 0.11, 0.24, tones.specks.star);
    r3.box(MIDDLE, 2.62, z, 0.11, 0.44, 0.24, tones.specks.star);
  };

  /** Static golden ring and arc of stars around the hero on a goal win when motion is reduced. */
  const drawStillWin = (r3: Renderer3D) => {
    const { gold, brassEdge } = piecesOf(r3.theme);
    const x = world.hog.x;
    const y = HEIGHTS.meadow;
    const z = -world.hog.row;
    const reach = 0.72;
    const bar = 0.08;
    for (let side = -1; side <= 1; side += 2) {
      r3.box(x, y + 0.025, z + side * reach, reach * 2, 0.016, bar, gold);
      r3.box(x + side * reach, y + 0.025, z, bar, 0.016, reach * 2 - bar, gold);
    }
    for (const [dx, dy, size] of STILL_STARS_3D) {
      r3.push();
      r3.translate(x + dx, y + dy, z);
      r3.rotateX(-0.6);
      r3.box(0, 0, 0, size * 2.2, size * 0.65, size * 0.24, brassEdge);
      r3.box(0, 0, 0, size * 0.65, size * 2.2, size * 0.24, brassEdge);
      r3.box(0, 0, 0.04, size * 1.8, size * 0.42, size * 0.26, tones.specks.star);
      r3.box(0, 0, 0.04, size * 0.42, size * 1.8, size * 0.26, tones.specks.star);
      r3.pop();
    }
  };

  /** A ribbon of two tones on the ground behind the best row, with a small flag at both ends. */
  const drawRibbon = (r3: Renderer3D) => {
    const z = -(record + 0.5);
    const y = Math.max(HEIGHTS[rowAt(world, record).kind], HEIGHTS[rowAt(world, record + 1).kind]);
    for (let i = 0; i < COLUMNS * 2; i++) r3.box(i / 2 - 0.25, y + 0.012, z, 0.5, 0.02, 0.125, i % 2 === 0 ? tones.specks.star : tones.bank);
    for (let side = -1; side <= 1; side += 2) {
      const x = MIDDLE + side * (COLUMNS / 2 + 0.05);
      r3.box(x, y + 0.45, z, 0.06, 0.9, 0.06, tones.bank);
      r3.box(x + 0.2, y + 0.75, z, 0.36, 0.26, 0.04, tones.specks.star);
    }
  };

  const toss: Toss = { way: 0, lift: 0, turn: 0, size: 1 };
  /** Toys on their way: they fly, turn over, bounce, and stand on their wheels again before they go. */
  const drawThrown = (r3: Renderer3D, still: boolean) => {
    const { thrown } = world;
    for (let i = 0; i < thrown.length; i++) {
      const { row, x, reach, at, backwards } = thrown[i];
      const age = world.time - at;
      if (!isFlying(thrown[i])) continue;
      const built = toyOf(thrown[i]);
      if (!built) continue;
      flyAway(toss, age, reach > 0 ? -1 : 1, still);
      const px = x + reach * toss.way;
      const pz = -row + (((i * 5) % 7) / 7 - 0.4) * toss.way;
      const y = layout.wide && Math.abs(px - MIDDLE) > BANK ? LAND : HEIGHTS[rowAt(world, row).kind];
      if (toss.size < 0.03) continue;
      cast(r3, px, y, pz, built.shade[0] * toss.size, built.shade[1] * toss.size, 0.2);
      r3.push();
      r3.translate(px, y + toss.lift + 0.35 * toss.size, pz);
      r3.rotateZ(toss.turn);
      if (backwards) r3.rotateY(Math.PI);
      r3.scale(toss.size);
      r3.translate(0, -0.35, 0);
      drawModel(r3, inTheAir(built, isNew(i)));
      r3.pop();
    }
  };

  const drawGiant = (r3: Renderer3D, still: boolean) => {
    const { place, moment, grown } = stage;
    const { facing } = world.hog;
    const big = creature.size * (still ? 1 : 0.5 + 0.5 * grown);
    const spread = big * (0.95 - 0.12 * place.lift);
    cast(r3, place.x + castX * place.lift * 0.5, place.under, -place.row, spread, spread * 0.9, 0.9);
    poseGiant(pose, moment, still ? 0 : stage.clock);
    if (hat) pose.top.size = creature.crown.size;
    r3.push();
    r3.translate(place.x, place.ground + place.lift, -place.row);
    r3.rotateY(TURN[facing]);
    r3.scale(big);
    drawRig(r3, giantRig(), pose);
    r3.pop();
  };

  const drawHero = (r3: Renderer3D, still: boolean) => {
    stage.look(still);
    if (still ? world.giant : stage.grown > 0.5) {
      drawGiant(r3, still);
      return;
    }
    const { place, moment } = stage;
    const { facing } = world.hog;
    const z = -place.row;
    if (moment.water) {
      const size = 0.5 + 0.25 * moment.end;
      lay(r3, place.x, 0.012, z, 2 * size, 0.012, 2 * size, tones.specks.ring, DISC);
      lay(r3, place.x, 0.02, z, 2 * size * 0.72, 0.012, 2 * size * 0.72, tones.specks.ring, DISC);
    } else {
      // A paler ground under it: it is found at once, before a crate of its own colour too.
      if (cubes) r3.box(place.x, place.under + 0.015, z, 0.96, 0.008, 0.96, PALE);
      // Smaller in the air, and on a log, whose top is narrow.
      const spread = Math.max(0.25, 0.68 - place.lift * 0.25);
      cast(r3, place.x + castX * place.lift * 0.5, place.under, z, spread, spread * 0.85, 0.35);
    }
    poseHero(pose, hero, moment);
    if (hat) pose.top.size = hatSize(hero);
    r3.push();
    r3.translate(place.x, place.ground + place.lift, z);
    // Once the round is over, the face is turned to the camera.
    r3.rotateY(moment.end >= 0 ? TURN[facing] + (END_TURN[facing] - TURN[facing]) * Math.min(1, moment.end * 2) : TURN[facing]);
    if (stage.grown > 0 && !still) r3.scale(1 + stage.grown);
    drawRig(r3, models.hero, pose);
    r3.pop();
  };

  const drawAir = (r3: Renderer3D) => {
    const { count, size, fall, drift, long = size } = data.air;
    const { clock } = stage;
    const near = middleRow() - 4;
    // A wide box has as much in the air, on all its width.
    const span13 = layout.wide ? 22 : 13;
    const many = layout.wide ? Math.round(count * 1.6) : count;
    for (let i = 0; i < many; i++) {
      const seed = scatter(i, 3) / 97;
      // Each one goes round a box that follows the camera, without a jump: the box moves by whole turns.
      const high = 3.2;
      const y = high - ((((clock * fall + seed * high * 7) % high) + high) % high);
      const across = MIDDLE + ((((clock * drift + i * 1.37) % span13) + span13) % span13) - span13 / 2;
      const along = near + ((((i * 2.71 - near) % 13) + 13) % 13);
      const sway = Math.sin(clock * 1.1 + i * 2.4) * 0.3;
      r3.box(across + sway, y + 0.3, -along, size, long, size, tones.air);
    }
    const { height, speed, flap, size: grown } = data.flyer;
    const span = 26;
    const x = ((clock * speed + 4) % span) - 8;
    if (x > 14) return;
    const row = Math.floor((clock * speed + 4) / span) * 5;
    const z = -(middleRow() + ((row * 3) % 8) - 2 + Math.sin(clock * 0.7));
    resetPose(wings);
    wings.limb.roll = -0.75 * Math.sin(clock * flap);
    cast(r3, x + castX * height * 0.6, HEIGHTS.meadow, z, 0.3 * grown, 0.4 * grown, 0.1);
    r3.push();
    r3.translate(x, height + Math.sin(clock * 1.7) * 0.2, z);
    r3.rotateY(0.25 * Math.cos(clock * 0.7));
    r3.scale(grown);
    drawRig(r3, models.flyer, wings);
    r3.pop();
  };

  // Kept: a closure made in the frame loop would be one more object for each picture.
  let brush: Renderer3D;
  const drawOne: Parameters<Stage['effects']['each']>[0] = (kind, x, y, z, size, left) => {
    if (isTrail(kind)) drawTrail3D(brush, trail() ?? 'etoiles', kind === 'wake', x, y, z, size * (0.4 + 0.6 * left), left * 5);
    else drawSpeck(brush, tones.specks, cubes, kind, x, y, z, size, left);
  };

  /** 0 once the camera stands as usual: it turns only for a flight. */
  let turned = 0;
  const turnCamera = () => {
    const aloft = heightNow();
    if (aloft === turned) return;
    turned = aloft;
    camera.turnTo(yaw(), sight.pitch + HIGH.pitch * aloft);
    lift();
  };

  /** The row of an obstacle that is being drawn, for ./obstacles: the same object each time, filled again. */
  const line = {
    world, stage, tools: TOOLS, put, cast, beat: () => heard,
    bubbles: drawBubbles, lamp: drawLamp,
    items: (draw, over) => drawItems(line.r3, line.lane, line.index, inSight, line.still, draw, over),
  } as Solid;

  return {
    weigh,
    fit(next) {
      layout = next;
      sight = next.wide ? wideSight(next.width, next.height, rowsIn(base).ahead, cubes ? SIDES + 10 : SIDES, base.fov) : full ? NEAR.sight : base;
      nearer = LEAD - sight.lead;
      landSide = landWidth();
      camera = cameraFor();
      lift();
      camera.moveTo(goalX(), goalY(), goalZ(stage.rush));
      turned = 0;
      turnCamera();
      dressed.clear();
      if (theme) useTheme(theme);
    },
    field() {
      const { ahead, behind } = rowsIn(sight);
      const { width, height } = layout;
      const [far, near] = [ahead, -behind].map((row) => ((BANK / halfWidth(sight, row)) * width) / 2);
      const middle = width / 2;
      return [middle - far, 0, middle + far, 0, middle + near, height, middle - near, height];
    },
    columnAt(x) {
      if (!filled()) return MIDDLE + ((2 * x) / layout.width - 1) * halfWidth(sight, 0);
      const at = (column: number) => {
        project(camera, column, HEIGHTS.meadow, -(world.flight?.row ?? world.hog.row), point);
        return point[0];
      };
      return ((x - at(0)) / (at(COLUMNS - 1) - at(0))) * (COLUMNS - 1);
    },
    unslant: (dx, dy) => [dx * Math.cos(yaw()) + dy * Math.sin(yaw()), dy * Math.cos(yaw()) - dx * Math.sin(yaw())],
    follow(dt) {
      camera.follow(goalX(), goalY(), goalZ(stage.rush), dt);
      turnCamera();
    },
    setHero(next, cap) {
      hero = next;
      hat = cap;
      models.hero = buildRig(wearing(hero, hat).rig, look);
      models.giant = null;
      if (theme) paintHero();
    },
    draw(r3) {
      if (r3.theme !== theme || things.painted !== theme) useTheme(r3.theme);
      const still = r3.reducedMotion;
      heard = init.pulse?.() ?? 0;
      if (still) camera.moveTo(goalX(), goalY(), goalZ(0));
      drawVeil();
      frame(r3);
      // The ground goes down by a hair under a giant, and comes back.
      const [tx, ty, tz] = camera.target;
      const push = still ? 0 : PUSH * Math.sin(Math.PI * stage.shake) * stage.grown;
      if (push > 0) camera.moveTo(tx, ty + push, tz);
      r3.begin(camera, scene);
      if (push > 0) camera.moveTo(tx, ty, tz);
      scenery = r3.level === 'high' ? 'all' : r3.level === 'medium' ? 'half' : 'edge';
      share();
      const { chapters } = world.outline;
      for (let at = chapterAt(world.outline, lastRow()); at > 0 && chapters[at].from > firstRow(); at--) {
        if (chapters[at].idea !== 'calm') {
          const first = rowAt(world, chapters[at].from);
          drawGate(r3, gateOf(chapters[at], first.kind === 'meadow' ? undefined : first.trap?.kind));
        }
      }
      if (world.goal !== null && world.goal >= firstRow() && world.goal <= lastRow()) drawFinish(r3, world.goal);
      for (let index = firstRow(), last = lastRow(); index <= last; index++) {
        const row = rowAt(world, index);
        // What moves stops being drawn once it is all inside the land.
        const seen = layout.wide ? BANK : full ? COLUMNS / 2 + landSide : sightAt(index - middleRow(), base);
        // From the near rows to the far ones, and in each of them what hides comes before what is hidden: a pixel is seldom painted twice.
        if (row.kind === 'meadow') drawMeadow(r3, row, index, seen, still);
        else drawLane(r3, row, index, seen, still);
        if (hasSign(index)) drawSign(r3, index);
        if (layout.wide) drawLand(r3, index);
        drawGround(r3, index, seen);
      }
      if (record > 0 && record >= firstRow() && record < lastRow()) drawRibbon(r3);
      drawHero(r3, still);
      drawFlight(r3, still);
      drawThrown(r3, still);
      if (still) {
        if (world.end?.cause === 'goal') drawStillWin(r3);
        return;
      }
      drawAir(r3);
      brush = r3;
      stage.effects.each(drawOne);
    },
    drawOver(r, pressed) {
      if (r.theme !== theme) useTheme(r.theme);
      for (let index = firstRow(), last = lastRow(); index <= last; index++) {
        if (!hasSign(index)) continue;
        const z = -index - SIGN_BACK;
        if (filled()) {
          // A label that slides along the edge: a number is whole or not there.
          project(camera, SIGN_X, 0.3, z, point);
          if (point[1] > edges.top + 168 && point[1] < FIELD_HEIGHT - 14) drawLabel(r, String(index), Math.min(VIEW.width - 24, Math.max(24, point[0])), point[1]);
          continue;
        }
        if (risen(index) < 1) continue;
        project(camera, SIGN_X + SIGN_TEXT, SIGN_Y, z, point);
        const right = point[0];
        // The letters follow the size of the board, near or far.
        // Half a board is still read: only one that is fully out has no number.
        if (project(camera, SIGN_X, SIGN_Y, z, point) || point[0] > -20) {
          r.text(String(index), point[0], point[1], Math.max(LABEL_SIZE, right - point[0]), piecesOf(r.theme).text, LABEL);
        }
      }
      if (record > 0 && project(camera, layout.wide ? COLUMNS + 1 : COLUMNS - 1, 0.3, -(record + 0.5), point)) drawRecord(r, texts, record, point[1], layout.wide ? point[0] : undefined);
      const { flight } = world;
      if (flight?.landing) {
        // Above the head of the hero when it comes down there.
        project(camera, flight.aim, HEIGHTS.meadow, -flight.toRow, point);
        const x = point[0];
        project(camera, flight.aim + 1, HEIGHTS.meadow, -flight.toRow, point);
        const cell = point[0] - x;
        project(camera, flight.aim, HEIGHTS.meadow + 1.1 + (r.reducedMotion ? 0 : 0.08 * Math.sin(stage.clock * 6)), -flight.toRow, point);
        drawMark(r, point[0], point[1], cell / 16, cubes);
      }
      drawControls(r, world, pressed, filled() ? null : tones.foot, layout);
    },
  };
}

/** Three quarters towards the camera. */
const END_TURN: Record<Direction, number> = { up: -0.9, down: -0.9, left: Math.PI + 0.9, right: -0.9 };
/** Static star offsets around the hero (dx, dy, size) for a goal win when motion is reduced. */
const STILL_STARS_3D: readonly (readonly [number, number, number])[] = [
  [-0.85, 0.75, 0.16], [-0.55, 1.25, 0.19], [0, 1.5, 0.23], [0.55, 1.25, 0.19], [0.85, 0.75, 0.16],
];
