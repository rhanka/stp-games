/** The page of the house: a room open on one side, that fills up along the path. What is not there yet shows its shape in its place. */
import type { Color, Renderer, Theme } from '../../gl/types';
import { createPerspectiveCamera } from '../../gl3d/camera';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { furniture } from './art/furniture';
import { drawModel, type Model, paint, readPaint } from './art/model';
import { build, type Look } from './art/twin';
import { type Layout, ROOM, sceneIn, UPRIGHT, VIEW } from './layout';
import { THING_IDS, type ThingId } from './path';
import { piecesOf } from './pieces';
import { createTones, type Tones } from './tones';
import { drawSprite, type Painted, pictureOf } from './view';
import type { WorldData } from './worlds/world';

const rgb = (hex: number): Color => readPaint([{ c: hex }], 'c');
/** By lamplight in the dark theme. */
const DAY = { floor: rgb(0xc9925c), seam: rgb(0xb67f4c), wall: rgb(0xf6dfb8), foot: rgb(0xe08f62), out: rgb(0xa9d8d2), edge: rgb(0x8a5a3c) };
const EVENING = { floor: rgb(0x8c6347), seam: rgb(0x7a543c), wall: rgb(0x9a8478), foot: rgb(0x9a5f4c), out: rgb(0x2c3350), edge: rgb(0x55392e) };
/** From the back wall to the front, for the flat view. */
const deep = ({ things }: NonNullable<typeof furniture.art>): readonly ThingId[] => [...THING_IDS].sort((a, b) => things[a].at[2] - things[b].at[2]);
/** Units for one metre in the flat view. */
const SCALE = 78;

export interface HousePage {
  fit(layout: Layout): void;
  draw3d(r3: Renderer3D, open: readonly ThingId[], shown: ThingId, since: number, drawHero: (r3: Renderer3D, size: number) => void): void;
  drawFlat(r: Renderer, open: readonly ThingId[], shown: ThingId, since: number, drawHero: (x: number, y: number, cube: number) => void): void;
}

export function createHousePage(data: WorldData, look: Look): HousePage {
  const cameraFor = (layout: Layout) => createPerspectiveCamera(layout, { area: sceneIn(layout, ROOM), target: [0, 0.78, -0.2], distance: 6.9, pitch: 0.46, fov: 0.5 });
  let camera = cameraFor(UPRIGHT);
  let whole = false;
  let theme: Theme | null = null;
  let tones: Tones;
  let scene: SceneLook = {};
  let room = DAY;
  const models = new Map<ThingId, { plain: Model; dark: Model }>();
  const pictures = new Map<ThingId, { plain: Painted; dark: Painted }>();
  const colorOf = (letter: string) => tones.heroColor(furniture.art!.paint)(letter);
  const useTheme = (now: Theme) => {
    theme = now;
    tones = createTones(data, now, look === 'pixels');
    room = now.dark ? EVENING : DAY;
    models.clear();
    pictures.clear();
    scene = { background: room.out, light: [-0.45, 0.85, 0.35], ambient: 0.62, shadow: tones.shadow, sharp: look === 'pixels', whole };
  };
  const modelOf = (id: ThingId) => {
    let found = models.get(id);
    if (!found) {
      found = { plain: build(furniture.art!.things[id], look), dark: build(furniture.art!.things[id], look) };
      paint(found.plain, colorOf);
      paint(found.dark, () => tones.shade);
      models.set(id, found);
    }
    return found;
  };
  const pictureFor = (id: ThingId) => {
    let found = pictures.get(id);
    if (!found) {
      found = { plain: pictureOf(furniture.art!.things[id], 'right', colorOf, tones.shade), dark: pictureOf(furniture.art!.things[id], 'right', () => tones.shade, tones.shade) };
      pictures.set(id, found);
    }
    return found;
  };
  /** A small jump when a thing is pointed at. */
  const hopOf = (since: number) => (since < 0.45 ? Math.sin((since / 0.45) * Math.PI) * 0.16 : 0);

  return {
    fit(layout) {
      camera = cameraFor(layout);
      whole = layout.wide;
      theme = null;
    },
    draw3d(r3, open, shown, since, drawHero) {
      if (theme !== r3.theme) useTheme(r3.theme);
      r3.begin(camera, scene);
      r3.box(0, -0.1, 0, 4.3, 0.2, 3.1, room.floor);
      r3.box(0, -0.3, 0, 4.5, 0.22, 3.3, room.edge);
      for (let i = 0; i < 7; i++) r3.box(0, 0.002, -1.32 + i * 0.44, 4.3, 0.004, 0.03, room.seam);
      r3.box(0, 1.1, -1.6, 4.5, 2.4, 0.14, room.wall);
      r3.box(0, 2.34, -1.6, 4.6, 0.1, 0.24, room.edge);
      r3.box(0, 0.16, -1.51, 4.3, 0.32, 0.06, room.foot);
      // The side walls stay low, to leave the view free.
      for (let side = -1; side <= 1; side += 2) {
        r3.box(side * 2.2, 0.35, -0.05, 0.12, 0.9, 3.05, room.foot);
        r3.box(side * 2.2, 0.83, -0.05, 0.18, 0.07, 3.1, room.edge);
      }
      const hop = r3.reducedMotion ? 0 : hopOf(since);
      for (const id of furniture.art ? THING_IDS : []) {
        const has = open.includes(id);
        if (!has && id !== shown) continue;
        const { at, shade } = furniture.art!.things[id];
        if (shade[0] > 0) r3.shadow(at[0] + 0.05, at[1] + 0.012, at[2] + 0.03, shade[0], shade[1]);
        r3.push();
        r3.translate(at[0], at[1] + (id === shown ? hop : 0), at[2]);
        drawModel(r3, has ? modelOf(id).plain : modelOf(id).dark);
        r3.pop();
        if (id === shown) {
          // A marker above it: small things are easy to miss.
          r3.push();
          r3.translate(at[0], Math.min(2.25, at[1] + Math.max(0.34, shade[2]) + 0.42 + hop), at[2] + 0.1);
          r3.rotateX(Math.PI);
          r3.cone(0, 0, 0, 0.12, 0.22, piecesOf(r3.theme).gold);
          r3.pop();
        }
      }
      r3.push();
      r3.translate(-0.25, 0, 1.12);
      r3.shadow(0.04, 0.012, 0.03, 0.62, 0.54);
      drawHero(r3, 0.62);
      r3.pop();
    },
    drawFlat(r, open, shown, since, drawHero) {
      if (theme !== r.theme) useTheme(r.theme);
      const floor = ROOM.y + 168;
      r.rect(0, ROOM.y, VIEW.width, 474 - ROOM.y, room.out);
      r.rect(8, ROOM.y + 4, VIEW.width - 16, floor - ROOM.y, room.wall);
      r.rect(8, ROOM.y + 4, VIEW.width - 16, 7, room.edge);
      r.rect(8, floor - 14, VIEW.width - 16, 14, room.foot);
      r.rect(8, floor, VIEW.width - 16, 84, room.floor);
      for (let i = 1; i < 6; i++) r.rect(8, floor + i * 14, VIEW.width - 16, 1.5, room.seam);
      const hop = r.reducedMotion ? 0 : hopOf(since);
      for (const id of furniture.art ? deep(furniture.art) : []) {
        const has = open.includes(id);
        if (!has && id !== shown) continue;
        const [x, y, z] = furniture.art!.things[id].at;
        const { plain, dark } = pictureFor(id);
        const px = VIEW.width / 2 + x * SCALE;
        const py = floor + (z + 1.4) * 27 - (y + (id === shown ? hop : 0)) * SCALE;
        drawSprite(r, has ? plain : dark, px, py, SCALE / 8);
        if (id === shown) r.circle(px, py - plain.sprite.height * (SCALE / 8) - 9, 5, piecesOf(r.theme).gold);
      }
      drawHero(VIEW.width / 2 - 26, floor + 76, 5.4);
    },
  };
}
