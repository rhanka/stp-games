/** The race seen from above. The road ahead always goes up, so that left and right are those of the hands. */
import { Framed } from '../../gl/framed';
import type { Color, Renderer, RectOptions } from '../../gl/types';
import { marks, type Paint, was } from './paint';
import type { Eye } from './eye';
import { roster, type ShapeId } from './vehicles';
import { FIELD_HEIGHT, VIEW } from './layout';
import { type Palette, paletteOf, petals } from './palette';
import { type Kart, type PilotId, type Race } from './rules';
import type { Texts } from './texts';
import { type Decor, POSTS } from './track';

/** Units per metre. */
const SCALE = 9.5;
/** Height of the player on the screen. */
const CENTRE_Y = 330;
const BEHIND = (FIELD_HEIGHT - CENTRE_Y) / SCALE + 3;
const AHEAD = CENTRE_Y / SCALE + 5;
const TILE = 8;

export interface View {
  draw(r: Renderer, eye: Eye, cheer: number): void;
}

export function createView(race: Race, texts: Texts, paint: Paint = 'rouge'): View {
  const framed = new Framed();
  const { track } = race;
  const paletteFor = paletteOf(track.scenery, race.karts[0].pilot, paint);
  return {
    draw(r, eye, cheer) {
      const podium = race.phase === 'podium' || race.phase === 'over';
      if (!podium && r.width > VIEW.width) {
        const zoom = r.height / FIELD_HEIGHT;
        r = framed.on(r, { width: r.width / zoom, height: FIELD_HEIGHT, left: 0, top: 0, zoom });
      }
      const p = paletteFor(r.theme);
      if (podium) drawPodium(r, p, race, texts, cheer);
      else drawRace(r, p, race, eye);
    },
  };
}

/** Drawing in metres around a point that is turned with the view. */
class Pen {
  rotation = 0;
  scale = 1;
  private left = 0;
  private top = 0;
  private cos = 1;
  private sin = 0;
  private square: RectOptions | null = null;

  /** Goes to a point of the screen. */
  set(x: number, y: number, rotation: number, scale: number): this {
    this.left = x;
    this.top = y;
    this.rotation = rotation;
    this.scale = scale;
    this.cos = Math.cos(rotation);
    this.sin = Math.sin(rotation);
    this.square = null;
    return this;
  }
  /** Screen position of a point given to the right and in front of the origin. */
  x(right: number, front: number): number {
    return this.left + (right * this.cos + front * this.sin) * this.scale;
  }
  y(right: number, front: number): number {
    return this.top + (right * this.sin - front * this.cos) * this.scale;
  }
  /** Shared by the boxes without round corners, such as all the tiles of the ground. */
  get squareCorners(): RectOptions {
    if (this.square?.rotation !== this.rotation) this.square = { rotation: this.rotation, radius: 0 };
    return this.square;
  }
}

/** Used again on each frame: the one of the ground, then the one of the thing being drawn. */
const world = new Pen();
const local = new Pen();
/** Points of the polygon being drawn. The renderer reads them at once. */
const quad = [0, 0, 0, 0, 0, 0, 0, 0];
const triangle = [0, 0, 0, 0, 0, 0];
const visor = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const VISOR_ARC = [
  [-0.22, 0.11],
  [-0.27, 0.15],
  [-0.16, 0.27],
  [0, 0.31],
  [0.16, 0.27],
  [0.27, 0.15],
  [0.22, 0.11],
] as const;
const CLOSED = new Set<ShapeId>(roster.filter((s) => s.closed).map((s) => s.id));

const box = (r: Renderer, pen: Pen, right: number, front: number, width: number, length: number, color: Color, radius = 0) => {
  const w = width * pen.scale;
  const h = length * pen.scale;
  const options = radius === 0 ? pen.squareCorners : { rotation: pen.rotation, radius: radius * pen.scale };
  r.rect(pen.x(right, front) - w / 2, pen.y(right, front) - h / 2, w, h, color, options);
};
const disc = (r: Renderer, pen: Pen, right: number, front: number, radius: number, color: Color) =>
  r.circle(pen.x(right, front), pen.y(right, front), radius * pen.scale, color);
const stroke = (r: Renderer, pen: Pen, a: number, b: number, c: number, d: number, width: number, color: Color) =>
  r.line(pen.x(a, b), pen.y(a, b), pen.x(c, d), pen.y(c, d), width * pen.scale, color);

function drawRace(r: Renderer, p: Palette, race: Race, eye: Eye): void {
  const { track, karts } = race;
  world.set(r.width / 2, CENTRE_Y, eye.yaw, SCALE);
  // In the world, "right" is x and "front" is -z.
  const sx = (x: number, z: number) => world.x(x - eye.x, eye.z - z);
  const sy = (x: number, z: number) => world.y(x - eye.x, eye.z - z);
  const seen = (x: number, y: number, margin: number) => x > -margin && x < r.width + margin && y > -margin && y < FIELD_HEIGHT + margin;

  r.clear(p.ground[0]);
  const reach = Math.ceil(Math.hypot(r.width / 2, CENTRE_Y) / SCALE / TILE);
  const column = Math.floor(eye.x / TILE);
  const row = Math.floor(eye.z / TILE);
  for (let i = column - reach; i <= column + reach; i++) {
    for (let j = row - reach; j <= row + reach; j++) {
      if ((i + j) % 2 === 0) continue;
      const x = (i + 0.5) * TILE;
      const z = (j + 0.5) * TILE;
      if (seen(sx(x, z), sy(x, z), TILE * SCALE)) box(r, world, x - eye.x, eye.z - z, TILE, TILE, p.ground[1]);
    }
  }

  const { half, count } = track;
  const player = karts[0];
  /** Sets a corner of `quad`, `side` metres from the middle of the road at a sample. */
  const corner = (k: number, i: number, side: number) => {
    const x = track.x[i] + Math.cos(track.heading[i]) * side;
    const z = track.z[i] - Math.sin(track.heading[i]) * side;
    quad[k * 2] = sx(x, z);
    quad[k * 2 + 1] = sy(x, z);
  };
  // Pairs of samples counted from the start line, so that the pattern does not slide with the player.
  // On a bend another stretch of road may come into the side of the picture.
  const wide = r.width > VIEW.width;
  const visible = (i: number) => seen(sx(track.x[i], track.z[i]), sy(track.x[i], track.z[i]), (half + POSTS + 4) * SCALE);
  const first = wide ? 0 : Math.floor((player.at - BEHIND / track.spacing) / 2) * 2;
  const last = wide ? count : player.at + AHEAD / track.spacing;
  const at = (i: number) => ((i % count) + count) % count;
  for (let i = first; i < last; i += 2) {
    const a = at(i);
    if (wide && !visible(a)) continue;
    const b = at(i + 2);
    corner(0, a, -half);
    corner(1, a, half);
    corner(2, b, half);
    corner(3, b, -half);
    r.poly(quad, p.road);
  }
  for (let i = first; i < last; i += 2) {
    const a = at(i);
    if (wide && !visible(a)) continue;
    const b = at(i + 2);
    const kerb = p.kerb[(a >> 1) % 2];
    for (let hand = -1; hand <= 1; hand += 2) {
      corner(0, a, hand * half);
      corner(1, b, hand * half);
      r.line(quad[0], quad[1], quad[2], quad[3], 5, kerb);
    }
    corner(0, a, -half + 0.6);
    corner(1, a, half - 0.6);
    r.line(quad[0], quad[1], quad[2], quad[3], 1.5, p.seam);
    if (a % 4 !== 0) continue;
    for (let hand = -1; hand <= 1; hand += 2) {
      corner(0, a, hand * (half + POSTS));
      r.circle(quad[0], quad[1], 4, p.post);
    }
  }
  if (wide ? visible(0) : first <= 0 || last >= count) {
    const pen = local.set(sx(track.x[0], track.z[0]), sy(track.x[0], track.z[0]), eye.yaw - track.heading[0], SCALE);
    for (let i = 0; i < 16; i++) {
      const x = -half + ((i % 8) + 0.5) * (half / 4);
      box(r, pen, x, i < 8 ? 0.4 : -0.4, half / 4, 0.8, (i + (i >> 3)) % 2 === 0 ? p.bright : p.ink);
    }
  }

  for (const thing of track.decor) {
    const x = sx(thing.x, thing.z);
    const y = sy(thing.x, thing.z);
    if (seen(x, y, 40)) drawDecor(r, p, race, thing, local.set(x, y, eye.yaw + thing.turn, SCALE * thing.size));
  }
  for (const spring of race.springs) {
    const x = sx(spring.x, spring.z);
    const y = sy(spring.x, spring.z);
    if (!seen(x, y, 20)) continue;
    r.circle(x, y, 12, p.sea);
    r.circle(x, y, 8.5, p.bright);
    r.circle(x, y, 5, p.sea, { stroke: 2 });
  }
  for (const lantern of race.lanterns) {
    const x = sx(lantern.x, lantern.z);
    const y = sy(lantern.x, lantern.z);
    if (lantern.dark > 0 || !seen(x, y, 20)) continue;
    r.circle(x + 2, y + 4, 9, p.shadow);
    r.circle(x, y, 11, p.woodDark);
    r.circle(x, y, 9, p.sun);
    r.circle(x, y, 4, p.woodDark, { stroke: 1.5 });
  }
  // The leader on top, then those in the air.
  for (let layer = 0; layer < 2; layer++) {
    for (let i = race.order.length - 1; i >= 0; i--) {
      const index = race.order[i];
      const kart = karts[index];
      if ((kart.kite > 0 || kart.hop > 0) !== (layer === 1)) continue;
      const x = sx(kart.x, kart.z);
      const y = sy(kart.x, kart.z);
      if (seen(x, y, 40)) drawKart(r, p, race, kart, x, y, eye.yaw - kart.heading, index === 0);
    }
  }
}

/** Height above the road, in metres. Under reduced motion, a hop stays near the ground. */
export function liftOf(kart: Kart, hopTime: number, kiteTime: number, reducedMotion: boolean): number {
  if (kart.kite > 0) {
    if (reducedMotion) return 1.4;
    return 1.9 * Math.min(1, kart.kite / 0.5, (kiteTime - kart.kite) / 0.4 + 0.1);
  }
  if (kart.hop > 0) return reducedMotion ? 0.4 : Math.sin((Math.PI * kart.hop) / hopTime) * 1.5;
  return 0;
}

function drawKart(r: Renderer, p: Palette, race: Race, kart: Kart, x: number, y: number, rotation: number, player: boolean): void {
  const lift = kart.kite > 0 ? 1 : kart.hop > 0 ? 0.6 : 0;
  const still = r.reducedMotion;
  const sway = kart.dance > 0 && !still ? Math.sin(race.clock * 14) * 0.3 : 0;
  const slip = kart.drift ? kart.drift.hand * 0.3 : 0;
  const pen = local.set(x, y - lift * 9, rotation + slip + sway, 12.5 * (1 + lift * 0.18));
  r.circle(x + 3, y + 5 + lift * 5, 12, p.shadow);

  if (kart.drift) {
    const number = petals(kart.drift.charge);
    for (let i = 0; i < number; i++) drawPetal(r, p, pen.x((i - (number - 1) / 2) * 0.75, -1.75), pen.y((i - (number - 1) / 2) * 0.75, -1.75));
  }
  if (kart.dash > 0 || kart.wind > 0) for (let side = -0.5; side <= 0.5; side += 0.5) stroke(r, pen, side, -1.5, side, -2.2 - Math.abs(side), 0.14, p.bright);
  drawVehicle(r, p, kart.pilot, pen, kart.square > 0, kart.steer, kart.drift ? kart.drift.hand : kart.steer);
  if (kart.wind > 0) {
    stroke(r, pen, -1.1, -0.5, 1.1, -0.5, 0.2, p.woodDark);
    r.poly([pen.x(-1.1, -0.5), pen.y(-1.1, -0.5), pen.x(0, 0.5), pen.y(0, 0.5), pen.x(1.1, -0.5), pen.y(1.1, -0.5)], p.bright);
  }
  if (kart.kite > 0) {
    stroke(r, pen, 0, 0.3, 0, 2, 0.08, p.ink);
    r.poly([pen.x(0, 3.4), pen.y(0, 3.4), pen.x(0.9, 2.4), pen.y(0.9, 2.4), pen.x(0, 1.6), pen.y(0, 1.6), pen.x(-0.9, 2.4), pen.y(-0.9, 2.4)], p.pilots[kart.pilot].body);
  }
  if (kart.dance > 0) {
    for (let side = -1; side <= 1; side += 2) {
      const nx = x + side * 17;
      const ny = y - 14 + side * 4;
      r.circle(nx, ny, 3, p.ink);
      r.line(nx + 2.2, ny, nx + 2.2, ny - 9, 1.6, p.ink);
      r.line(nx + 2.2, ny - 9, nx + 6, ny - 7, 1.6, p.ink);
    }
  }
  if (!player) return;
  triangle[0] = x;
  triangle[1] = y - 24 - lift * 12;
  triangle[2] = x - 7;
  triangle[4] = x + 7;
  triangle[3] = triangle[5] = y - 34 - lift * 12;
  r.poly(triangle, r.theme.accent);
}

function drawPetal(r: Renderer, p: Palette, x: number, y: number): void {
  r.circle(x - 2.2, y, 2, p.soft);
  r.circle(x + 2.2, y, 2, p.soft);
  r.circle(x, y - 2.2, 2, p.soft);
  r.circle(x, y + 2.2, 2, p.soft);
  r.circle(x, y, 1.6, p.sun);
}

/** From above, the front towards the top of the pen. Each vehicle has an outline of its own. */
function drawVehicle(r: Renderer, p: Palette, pilot: PilotId, pen: Pen, square = false, steer = 0, look = steer): void {
  const c = p.pilots[pilot];
  const id = was[pilot];
  const tall = id === 'dune', wide = id === 'bolide', flared = id === 'derive';
  for (const side of [-1, 1]) for (const z of [-0.88, 0.86]) {
    const size = square ? 0.56 : tall ? 0.43 : 0.34;
    const turning = pen.rotation;
    if (z > 0) pen.rotation += steer * 0.4;
    box(r, pen, side * 0.78, z, size, square ? size : tall ? 0.84 : 0.59, c.dark, square ? 0 : 0.12);
    pen.rotation = turning;
  }
  box(r, pen, 0, 0, wide ? 1.9 : 1.14, 2.5, c.dark, 0.22);
  box(r, pen, 0, -0.1, wide ? 1.72 : 1.03, 2.13, c.body, 0.23);
  if (flared || wide) box(r, pen, 0, -0.8, 1.8, 0.89, c.body, 0.26);
  if (id === 'aileron') {
    box(r, pen, 0, -1.22, 1.92, 0.34, c.body);
    box(r, pen, 0, 1.22, 1.82, 0.25, c.dark);
    stroke(r, pen, 0, 0.33, 0, 1.43, 0.26, c.body);
  } else if (tall) {
    disc(r, pen, 0, -1.1, 0.42, c.dark);
    disc(r, pen, 0, -1.1, 0.2, c.trim);
  } else if (id === 'sprint') {
    for (const z of [-1.05, -0.84, -0.63]) box(r, pen, 0, z, 0.63, 0.1, c.dark);
  }
  disc(r, pen, 0, 0, wide ? 0.48 : 0.41, c.dark);
  box(r, pen, 0, 0.34, wide ? 0.62 : 0.52, 0.14, c.glass, 0.07);
  if (!CLOSED.has(id)) {
    const turn = look * 0.22;
    const sin = Math.sin(turn);
    const cos = Math.cos(turn);
    disc(r, pen, 0, 0, 0.33, c.body);
    for (let i = 0; i < VISOR_ARC.length; i++) {
      const [vx, vz] = VISOR_ARC[i];
      const rx = vx * cos + vz * sin;
      const fz = -vx * sin + vz * cos;
      visor[i * 2] = pen.x(rx, fz);
      visor[i * 2 + 1] = pen.y(rx, fz);
    }
    r.poly(visor, c.dark);
    stroke(r, pen, -0.24 * sin, -0.24 * cos, 0.07 * sin, 0.07 * cos, 0.1, c.trim);
  }
  for (const path of marks[c.paint]) {
    const points = [];
    for (let i = 0; i < path.length; i += 2) {
      const x = path[i] * 0.4, z = 0.8 + path[i + 1] * 0.34;
      points.push(pen.x(x, z), pen.y(x, z));
    }
    r.poly(points, c.trim);
  }
}

function drawDecor(r: Renderer, p: Palette, race: Race, { kind }: Decor, pen: Pen): void {
  const { scenery } = race.track;
  disc(r, pen, 0.2, -0.3, 1.3, p.shadow);
  if (scenery === 'garden') {
    if (kind === 0) {
      // Carrot tops
      disc(r, pen, 0, 0, 0.75, p.hot);
      for (let i = 0; i < 5; i++) stroke(r, pen, 0, 0, Math.cos(i * 1.26) * 1.3, Math.sin(i * 1.26) * 1.3, 0.3, p.leaf);
    } else if (kind === 1) {
      // Cabbage
      disc(r, pen, 0, 0, 1.4, p.leaf);
      disc(r, pen, 0.1, 0.1, 1, p.leafLight);
      disc(r, pen, 0, 0, 0.5, p.leaf);
    } else if (kind === 2) {
      // Sunflower
      for (let i = 0; i < 8; i++) disc(r, pen, Math.cos(i * 0.785), Math.sin(i * 0.785), 0.4, p.sun);
      disc(r, pen, 0, 0, 0.75, p.woodDark);
    } else {
      // Radish
      disc(r, pen, 0, 0, 1, p.red);
      disc(r, pen, 0, 0, 0.45, p.bright);
      stroke(r, pen, 0, 0, 0.9, 0.9, 0.35, p.leaf);
      stroke(r, pen, 0, 0, -0.9, 0.9, 0.35, p.leaf);
    }
  } else if (scenery === 'beach') {
    if (kind === 0) {
      // Parasol
      disc(r, pen, 0, 0, 1.7, p.bright);
      for (let i = 0; i < 3; i++) {
        const a = i * 2.094;
        r.poly([pen.x(0, 0), pen.y(0, 0), pen.x(Math.cos(a) * 1.65, Math.sin(a) * 1.65), pen.y(Math.cos(a) * 1.65, Math.sin(a) * 1.65),
          pen.x(Math.cos(a + 1.05) * 1.65, Math.sin(a + 1.05) * 1.65), pen.y(Math.cos(a + 1.05) * 1.65, Math.sin(a + 1.05) * 1.65)], p.hot);
      }
    } else if (kind === 1) {
      // Sand castle
      box(r, pen, 0, 0, 2, 2, p.post, 0.1);
      for (let i = 0; i < 4; i++) disc(r, pen, i % 2 ? 0.8 : -0.8, i < 2 ? -0.8 : 0.8, 0.45, p.wood);
    } else if (kind === 2) {
      // Palm
      for (let i = 0; i < 6; i++) stroke(r, pen, 0, 0, Math.cos(i * 1.047) * 1.8, Math.sin(i * 1.047) * 1.8, 0.45, i % 2 ? p.leaf : p.leafDark);
      disc(r, pen, 0, 0, 0.35, p.wood);
    } else {
      // Boat turned over
      r.poly([pen.x(0, 1.7), pen.y(0, 1.7), pen.x(0.8, 0.4), pen.y(0.8, 0.4), pen.x(0.7, -1.5), pen.y(0.7, -1.5), pen.x(-0.7, -1.5),
        pen.y(-0.7, -1.5), pen.x(-0.8, 0.4), pen.y(-0.8, 0.4)], p.sea);
      stroke(r, pen, 0, 1.5, 0, -1.4, 0.16, p.bright);
    }
  } else if (kind === 0 || kind === 1) {
    // Firs, with or without snow
    disc(r, pen, 0, 0, 1.6, p.leafDark);
    disc(r, pen, 0, 0, 1.05, kind === 0 ? p.leaf : p.snow);
    disc(r, pen, 0, 0, 0.45, p.leafDark);
  } else if (kind === 2) {
    // Boulder
    r.poly([pen.x(-1.2, -0.5), pen.y(-1.2, -0.5), pen.x(-0.5, 1), pen.y(-0.5, 1), pen.x(0.9, 0.9), pen.y(0.9, 0.9), pen.x(1.2, -0.6),
      pen.y(1.2, -0.6), pen.x(0, -1.2), pen.y(0, -1.2)], p.stone);
    disc(r, pen, 0, 0.1, 0.55, p.snow);
  } else {
    // Snow figure
    disc(r, pen, 0, 0, 1.05, p.snow);
    disc(r, pen, 0, 0.1, 0.6, p.bright);
    disc(r, pen, 0, 0.1, 0.4, p.ink);
    stroke(r, pen, 0, 0.6, 0, 1, 0.16, p.hot);
  }
}

/** Left to right on the podium: second, first, third. Then the two others beside it. */
export const PODIUM_X = [0, -1, 1, -1, 1] as const;
const STEP_HEIGHT = [118, 86, 62];

function drawPodium(r: Renderer, p: Palette, race: Race, texts: Texts, cheer: number): void {
  const { theme } = r;
  const ground = 372;
  r.clear(p.sky);
  r.rect(0, ground - 30, r.width, (r.width > VIEW.width ? r.height : FIELD_HEIGHT) - ground + 30, p.ground[0]);
  const time = r.reducedMotion ? 0 : race.elapsed;
  for (let i = 0; i < 26; i++) {
    const x = (i * 83 + 17) % r.width;
    const y = (((i * 131) % 330) + time * (28 + (i % 5) * 8)) % 330;
    const color = p.confetti[i % 4];
    if (i % 2) r.circle(x, y, 3.5, color);
    else r.rect(x - 3, y - 3, 7, 7, color, { rotation: i + time });
  }
  if (r.width === VIEW.width) r.text(texts.podium, r.width / 2, 34, 19, theme.text, { weight: 'bold' });
  race.order.forEach((index, place) => {
    const kart = race.karts[index];
    const front = place >= 3;
    const x = r.width / 2 + PODIUM_X[place] * (front ? 104 : 106);
    const height = front ? 0 : STEP_HEIGHT[place];
    const base = front ? 440 : ground;
    if (!front) {
      r.rect(x - 51, base - height, 102, height, place === 0 ? theme.accent : theme.raised, { radius: 8 });
      r.rect(x - 51, base - height, 102, height, theme.borderStrong, { radius: 8, stroke: 1.5 });
      r.text(String(place + 1), x, base - height + 28, 32, place === 0 ? theme.accentText : theme.text, { weight: 'bold' });
    }
    const jump = r.reducedMotion ? 0 : (front ? 0 : Math.abs(Math.sin(race.elapsed * 5 + place)) * 7) + Math.sin(Math.PI * cheer) * 16;
    drawVehicle(r, p, kart.pilot, local.set(x, base - height - 31 - jump, 0, front ? 17 : 21));
    if (index === 0) r.poly([x, base - height - 66 - jump, x - 9, base - height - 80 - jump, x + 9, base - height - 80 - jump], theme.accent);
  });
}
