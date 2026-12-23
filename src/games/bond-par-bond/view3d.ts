/** The pond as a long toy on a table: painted drums on water of lacquer, brass hooks, and cards of thick wood in front. */
import { mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { project } from '../../gl3d/picking';
import { createRoomOf, type Room } from '../../gl3d/toys/paints';
import { createTableCamera, drawPlanks, drawToyShadow, type Laid, layOn } from '../../gl3d/toys/table';
import { drawToy } from '../../gl3d/toys/toy';
import type { MutableVec3, Renderer3D } from '../../gl3d/types';
import { berry, bricks, cart, daisy, duck, flagPole, hook, lily, pot, reed } from './art';
import { cardRect, STONE_GAP, STONE_X, VIEW, WATER_Y } from './layout';
import {
  beadAngle, beadPaint, BURST, cardPaint, DOTS, frogPose, isRaised, type Places, showsBerry, showsDots, type Shown, stonePaint, stoneSink,
} from './view';

/** The stone in the middle of the view, counted from the first one. */
const MIDDLE = (VIEW.width / 2 - STONE_X) / STONE_GAP;
const RADIUS = 0.42;
const DRUM = 0.6;
const BERRY_Y = 2.02;
/** The water and its frame, from the back to the front. */
const BACK = -1.75;
const FRONT = 1.12;
const TABLE = -0.42;
const CARD = 0.2;
const RAISE = 0.34;

interface Tones { room: Room; wave: Color; deep: Color; hollow: Color }

export interface View3D extends Places {
  draw(r3: Renderer3D): void;
}

export function createView3D(shown: Shown): View3D {
  const camera = createTableCamera(VIEW, { pitch: 38, fov: 26, x: VIEW.width / 2, y: WATER_Y, unit: STONE_GAP });
  const roomOf = createRoomOf(camera.distance);
  let theme: Theme | null = null;
  let tones: Tones;
  const spot: MutableVec3 = [0, 0, 0];
  /** Cards of a hand of each size, laid once. */
  const laid: Laid[][] = Array.from({ length: 8 }, (_, count) => Array.from({ length: count }, (_, card) => layOn(camera, cardRect(card, count), TABLE + CARD)));
  /** Place of a stone, for a camera that does not move: the pond slides. */
  const x = (stone: number) => stone - shown.scroll - MIDDLE;

  const drawPond = (r3: Renderer3D, still: boolean) => {
    const { room, wave, deep } = tones;
    const { paints } = room;
    const { length } = shown.round.state.crossing;
    const left = Math.max(-9, x(-2.6));
    const right = Math.min(9, x(length + 3));
    const wide = right - left;
    const middle = (left + right) / 2;
    const depth = FRONT - BACK;
    const z = (FRONT + BACK) / 2;
    r3.box(middle, TABLE / 2 - 0.04, z, wide, -TABLE - 0.04, depth, deep, 0);
    r3.box(middle, -0.03, z, wide, 0.06, depth, paints.water.face);
    for (let side = 0; side < 2; side++) r3.box(middle, TABLE / 2 + 0.1, side ? FRONT + 0.13 : BACK - 0.13, wide + 0.5, -TABLE + 0.2, 0.26, paints.wood.face, 0.07);
    r3.box(middle, 0.19, FRONT + 0.13, wide + 0.5, 0.03, 0.09, paints.brass.face);
    r3.shadow(middle + 0.2, TABLE + 0.004, FRONT + 0.4, wide + 0.8, 0.9);
    r3.shadow(middle, TABLE + 0.004, BACK - 0.2, wide + 1, 0.8);
    for (let i = Math.max(0, Math.floor(shown.scroll) - 3); i < Math.min(length, shown.scroll + 12); i++) {
      const drift = still ? 0 : Math.sin(shown.time * 0.8 + i * 1.7) * 0.1;
      r3.box(x(i + 0.5) + drift, 0.006, i % 2 ? 0.86 : -1.1, 0.5, 0.012, 0.05, wave);
      r3.box(x(i + 0.1) - drift, 0.006, i % 2 ? -0.62 : -1.5, 0.32, 0.012, 0.045, wave);
    }
    // Two banks of grass.
    const bank = x(-0.98);
    if (bank > -9) {
      r3.box(bank, 0.12, z, 2.9, 0.34, depth - 0.02, paints.leaf.face, 0.1);
      r3.box(bank - 0.04, 0.27, z, 2.82, 0.1, depth - 0.08, paints.green.face, 0.05);
    }
    const shore = x(length + 2);
    if (shore < 9) {
      r3.box(shore, 0.12, z, 2.5, 0.34, depth - 0.02, paints.leaf.face, 0.1);
      r3.box(shore + 0.04, 0.27, z, 2.42, 0.1, depth - 0.08, paints.green.face, 0.05);
    }
    for (let i = 0; i < 6; i++) {
      const at = x(i < 3 ? -1.75 + i * 0.62 : length + 1.2 + (i - 3) * 0.6);
      if (at < -6 || at > 6) continue;
      r3.push();
      r3.translate(at, 0.32, i % 2 ? 0.7 : -1.2 + i * 0.12);
      drawToy(r3, daisy, paints);
      r3.pop();
    }
    for (let i = 0; i * 1.7 < length + 0.4; i++) {
      const at = x(i * 1.7 + 0.5);
      if (at < -6 || at > 6) continue;
      r3.push();
      r3.translate(at, 0, i % 3 === 1 ? 0.84 : BACK + 0.3);
      if (i % 3 === 1) r3.scale(0.8);
      r3.rotateY(i * 1.3);
      drawToy(r3, i % 3 === 1 || i % 3 === 2 ? lily : reed, paints);
      r3.pop();
    }
    const swim = x(length * 0.62) + (still ? 0 : Math.sin(shown.time * 0.35) * 0.6);
    if (swim > -6 && swim < 6) {
      r3.shadow(swim + 0.05, 0.012, -1.02, 0.8, 0.5);
      r3.push();
      r3.translate(swim, still ? 0 : Math.sin(shown.time * 1.6) * 0.02, -1.08);
      r3.rotateZ(still ? 0 : Math.sin(shown.time * 1.6) * 0.05);
      drawToy(r3, duck, paints);
      r3.pop();
    }
  };

  const drawStones = (r3: Renderer3D, still: boolean) => {
    const { paints } = tones.room;
    const { length } = shown.round.state.crossing;
    for (let stone = Math.max(1, Math.floor(shown.scroll - 1)); stone <= Math.min(length, shown.scroll + 8); stone++) {
      const at = x(stone);
      const y = -stoneSink(shown, stone, still);
      const top = stonePaint(stone);
      drawToyShadow(r3, at, 0.008, 0, RADIUS * 2, RADIUS * 2);
      r3.cylinder(at, y + DRUM / 2 - 0.05, 0, RADIUS, DRUM - 0.1, paints.cream.face);
      r3.cylinder(at, y + DRUM - 0.055, 0, RADIUS + 0.025, 0.09, stone % 5 === 0 ? paints.brass.face : paints[top].shade);
      r3.cylinder(at, y + DRUM, 0, RADIUS - 0.03, 0.05, paints[top].face);
      r3.cylinder(at, y + 0.05, 0, RADIUS + 0.02, 0.07, paints[top].shade);
      if (showsBerry(shown, stone)) {
        r3.push();
        r3.translate(at, 0, -0.52);
        drawToy(r3, hook, paints);
        r3.rotateX(Math.PI / 2);
        r3.cylinder(0, 0.26, -2.24, 0.028, 0.52, paints.brass.face);
        r3.pop();
        r3.push();
        r3.translate(at, BERRY_Y, 0);
        if (!still) r3.rotateZ(Math.sin(shown.time * 1.8 + stone) * 0.12);
        drawToy(r3, berry, paints);
        r3.pop();
        r3.shadow(at + 0.1, DRUM + 0.03, 0.03, 0.5, 0.46);
      }
      if (stone === length) {
        r3.push();
        r3.translate(at + 0.3, 0.3, -0.36);
        drawToy(r3, flagPole, paints);
        for (let strip = 0; strip < 5; strip++) {
          const wave = still ? 0 : Math.sin(shown.time * 3.4 - strip * 0.9) * 0.05 * strip;
          r3.box(0.1 + strip * 0.15, 1.8, wave, 0.155, 0.56 - strip * 0.085, 0.05, strip % 2 ? paints.white.face : paints.red.face);
        }
        r3.pop();
      }
    }
    if (shown.mark === 'ripple') {
      const t = still ? 0.4 : shown.markTime;
      for (let ring = 0; ring < 18; ring++) {
        const angle = (ring / 18) * Math.PI * 2;
        const far = RADIUS + 0.12 + t * 0.4;
        r3.push();
        r3.translate(x(shown.markStone) + Math.sin(angle) * far, 0.03, Math.cos(angle) * far * 0.9);
        r3.rotateY(angle);
        r3.box(0, 0, 0, 0.18, 0.05, 0.05 * (1.2 - t), paints.white.face);
        r3.pop();
      }
    }
  };

  const drawFrog = (r3: Renderer3D, still: boolean) => {
    const { paints } = tones.room;
    const { at, lift, wide, tall, toy, lean } = frogPose(shown, still);
    const near = Math.round(at);
    // Between the bank and a stone, the floor changes in the middle of the hop.
    const floor = at < 0.5 ? 0.32 : DRUM + 0.025 - stoneSink(shown, near, still);
    r3.shadow(x(at) + 0.06 + lift * 0.3, floor + 0.008, 0.03 + lift * 0.12, 0.72, 0.66);
    r3.push();
    r3.translate(x(at) + lean * 0.4, floor + lift, 0.02);
    r3.rotateZ(-lean);
    r3.rotateY(0.42);
    r3.scale(wide * 1.18, tall * 1.18, wide * 1.18);
    drawToy(r3, toy, paints);
    r3.pop();
    if (shown.spark < 0 || still) return;
    const far = 0.35 + 0.85 * (1 - (1 - shown.spark) ** 2);
    for (let i = 0; i < BURST; i++) {
      r3.sphere(x(shown.sparkStone) + Math.cos(beadAngle(i)) * far, 1.35 + Math.sin(beadAngle(i)) * far - shown.spark * 0.3, 0.3, 0.11 * (1 - shown.spark) + 0.01, paints[beadPaint(i)].face);
    }
  };

  const drawCards = (r3: Renderer3D) => {
    const { room: { paints }, hollow } = tones;
    const { crossing: { hand }, played } = shown.round.state;
    const dots = showsDots(shown);
    for (let card = 0; card < hand.length; card++) {
      const { x: place, z, width, depth } = laid[hand.length][card];
      if (played.includes(card)) {
        r3.box(place, TABLE + 0.012, z, width * 0.86, 0.02, depth * 0.88, hollow, 0.01);
        continue;
      }
      const value = hand[card];
      const lift = isRaised(shown, card) ? RAISE : 0;
      const y = TABLE + lift;
      // A raised card looks larger: at the end of a hand of seven, it stays inside the picture.
      const side = (VIEW.width / 2 / cardRect(card, hand.length).width) * width * 0.985 - width / 2 - 0.12;
      const cx = lift > 0 ? Math.max(-side, Math.min(side, place)) : place;
      const { face, shade } = paints[cardPaint(value)];
      drawToyShadow(r3, cx, TABLE, z, width, depth, lift);
      r3.box(cx, y + CARD / 2 - 0.02, z, width, CARD - 0.04, depth, face, 0.07);
      r3.box(cx, y + CARD - 0.03, z, width - 0.16, 0.06, depth - 0.18, paints.cream.face, 0.025);
      if (lift > 0) {
        r3.box(cx, y + 0.03, z, width + 0.13, 0.06, depth + 0.13, paints.white.face, 0.03);
        r3.box(cx, y, z, width + 0.24, 0.05, depth + 0.24, paints.ink.face, 0.025);
      }
      if (!dots || value < 0) continue;
      const places = DOTS[value];
      for (let i = 0; i < places.length; i++) {
        const full = card === shown.chosen && i < shown.steps;
        const px = cx + places[i][0] * width * 0.24;
        const pz = z - depth * 0.12 + places[i][1] * depth * 0.19;
        r3.cylinder(px, y + CARD + 0.01, pz, 0.135, 0.03, paints.ink.face);
        // A dot that is counted stands up, full of gold.
        if (full) r3.sphere(px, y + CARD + 0.05, pz, 0.155, paints.yellow.face);
        else r3.cylinder(px, y + CARD + 0.02, pz, 0.105, 0.03, shade);
      }
    }
  };

  /** Toys left on the table, far behind the pond: they go by slowly. */
  const drawFar = (r3: Renderer3D) => {
    const { paints } = tones.room;
    for (let i = 0; i < 7; i++) {
      const at = i * 4.6 - 1.4 - shown.scroll - MIDDLE + 0.6;
      if (at < -7 || at > 7) continue;
      const toy = i % 3 === 0 ? pot : i % 3 === 1 ? cart : bricks;
      const z = -4.2 - (i % 2) * 0.7;
      drawToyShadow(r3, at, TABLE, z, 1.5, 0.9);
      r3.push();
      r3.translate(at, TABLE, z);
      r3.rotateY(i % 2 ? 0.35 : -0.3);
      drawToy(r3, toy, paints);
      r3.pop();
    }
  };

  return {
    cardLift: 11,
    cardRing: false,
    numberOf(state, stone, still, out) {
      project(camera, x(stone), DRUM * 0.44 - stoneSink(state, stone, still) / 2, RADIUS, spot);
      out.x = spot[0];
      out.y = spot[1];
    },
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        const room = roomOf(theme);
        tones = {
          room, wave: mix(room.paints.water.face, room.paints.white.face, 0.45), deep: mix(room.paints.water.face, room.ink, 0.4),
          hollow: mix(room.planks[0], room.ink, 0.28),
        };
      }
      const still = r3.reducedMotion;
      r3.begin(camera, tones.room.look);
      drawPlanks(r3, tones.room, -12, 7.5, TABLE, shown.scroll);
      drawFar(r3);
      drawPond(r3, still);
      drawStones(r3, still);
      drawFrog(r3, still);
      drawCards(r3);
    },
  };
}
