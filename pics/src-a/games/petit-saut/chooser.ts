/**
 * The camp, before the first hop: who plays, with which hat and which trail, then the path of rewards and the little house.
 * The first three pages are shelves: what is shown is taken at once when it is open. What is not open yet shows its shape in one dark
 * colour, and the sentence that says how to open it.
 */
import type { Color, Renderer, Theme } from '../../gl/types';
import type { Words } from '../../core/words';
import { Framed } from '../../gl/framed';
import { approach, createPerspectiveCamera } from '../../gl3d/camera';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { hatSize, isHat, wearing } from './art/hats';
import { drawModel, type Model, paint } from './art/model';
import { build, buildRig, type BuiltRig, createPose, drawRig, type Look, paintRig } from './art/twin';
import { CUBE, type Facing } from './art/voxels';
import { createGifts, drawFlatWake, drawWake } from './gifts';
import { HERO_IDS, type HeroId, UNLOCKS } from './heroes';
import { createHousePage } from './housePage';
import { BESIDE, FIELD_HEIGHT, inside, type Layout, missionAt, sceneIn, tabAt, TABS, TAKE, UPRIGHT, VIEW, within } from './layout';
import { SHOWN } from './missions';
import { type Moment, poseHero } from './motion';
import { HAT_IDS, type HatId, PATH, type RewardType, stepOf, stepsDone, THING_IDS, TRAIL_IDS, type TrailId } from './path';
import { createPathPage, drawPrint } from './pathPage';
import { advanceOf, isOpen, type ProgressStore } from './progress';
import type { Direction } from './rules';
import { nameOf, type Texts } from './texts';
import { createTones, type Tones } from './tones';
import { drawBar, drawPiece, LABEL, LABEL_LEFT, piecesOf, TITLE } from './pieces';
import { type createPortraits, drawPad, drawSprite } from './view';
import { areWorldsMissing } from './worlds/known';
import type { WorldData } from './worlds/world';

/** Radians per second. */
const SPIN = 1.1;
/** The first picture shows three quarters of the face. */
const FIRST_TURN = -0.8;
/** Metres between two heroes. */
const GAP = 1.5;
/** Metres that fit under the tabs. A taller hero, with its hat, is drawn smaller. */
const TALLEST = 1.3;
/** The same in the flat view, in units. */
const FLAT_TALLEST = 186;
const FACINGS: readonly Facing[] = ['down', 'right', 'up', 'left'];
/** Seconds of the shake of the head when something is not open yet. */
const REFUSAL = 0.4;
/** The flat view draws the hero in front last. */
const FLAT_ORDER = [-1, 1, 0] as const;
/** With two more in a wide box. */
const WIDE_ORDER = [-2, 2, ...FLAT_ORDER] as const;

export const PAGES = ['hero', 'hat', 'trail', 'path', 'house'] as const;
export type Page = (typeof PAGES)[number];

// Written once: an object made in the frame loop is one more for each picture.
const CARD = { x: 20, y: 8, width: VIEW.width - 40, height: 82 } as const;
const TRAY = { radius: 15 };
const TAB_BOXES = PAGES.map((_, i) => ({ x: (i * VIEW.width) / PAGES.length + 5, y: TABS.y + 2, width: VIEW.width / PAGES.length - 10, height: 44 }));
const BAR = { radius: 3.5 };
const SHOULDERS = { radius: 5 };
const shadows = [{ radius: 7 }, { radius: 15 }] as const;

/** What a page shows one at a time. `null` stands for no hat or no trail. */
interface Shelf {
  ids: readonly (string | null)[];
  cards: readonly Card[];
  index: number;
}
interface Card {
  open: boolean;
  name: string;
  line: string;
  share: number;
  advance: string;
}

export interface Chooser {
  readonly page: Page;
  /** What the status says of it. */
  readonly status: string;
  readonly hint: Words;
  /** A direction, a tap or the main key. Returns true when the player wants to play. */
  press(direction: Direction): boolean;
  tap(x: number, y: number): boolean;
  fit(layout: Layout): void;
  update(dt: number): void;
  draw3d(r3: Renderer3D): void;
  /** Buttons and texts over the scene, or the whole picture in the flat view. */
  draw(r: Renderer, pressed: Direction | null, flat: boolean): void;
}

export interface ChooserInit {
  data: WorldData;
  look: Look;
  texts: Texts;
  store: ProgressStore;
  portraits: ReturnType<typeof createPortraits>;
  /** Default: the upright box. */
  layout?: Layout;
}

export function createChooser({ data, look, texts, store, portraits, layout = UPRIGHT }: ChooserInit): Chooser {
  // Nothing opens while the camp is shown: only the clothes and the missions change.
  const progress = store.current;
  const step = (type: RewardType, id: string): Card => {
    const place = stepOf(type, id);
    const { reward, at } = PATH[place];
    const open = place < stepsDone(progress.prints)
      || (type === 'hat' ? progress.hats.includes(id as HatId) : type === 'trail' ? progress.trails.includes(id as TrailId) : progress.things.some((thing) => thing === id));
    const done = Math.min(at, progress.prints);
    return { open, name: nameOf(texts, reward), line: open ? texts.opened : texts.byStep(place + 1), share: done / at, advance: texts.advance(done, at) };
  };
  const bare = (name: string): Card => ({ open: true, name, line: texts.given, share: 1, advance: '' });
  const shelf = (ids: readonly (string | null)[], cards: readonly Card[], shown: string | null): Shelf => ({ ids, cards, index: Math.max(0, ids.indexOf(shown)) });
  const heroes = HERO_IDS.map((id): Card => {
    const unlock = UNLOCKS[id];
    const open = isOpen(progress, id);
    const place = stepOf('hero', id) + 1;
    const goal = unlock.by === 'given' ? texts.given : unlock.by === 'row' ? texts.byRow(unlock.goal, unlock.world, place) : texts.byLanterns(unlock.goal, place);
    const { done, goal: all } = advanceOf(progress, id);
    return { open, name: texts.heroes[id].name, line: open && unlock.by !== 'given' ? texts.opened : goal, share: done / all, advance: texts.advance(done, all) };
  });
  const things = THING_IDS.map((id) => step('thing', id));
  const nextThing = things.findIndex(({ open }) => !open);
  const shelves: Readonly<Record<Exclude<Page, 'path'>, Shelf>> = {
    hero: shelf(HERO_IDS, heroes, progress.hero),
    hat: shelf([null, ...HAT_IDS], [bare(texts.bare.hat), ...HAT_IDS.map((id) => step('hat', id))], progress.hat),
    trail: shelf([null, ...TRAIL_IDS], [bare(texts.bare.trail), ...TRAIL_IDS.map((id) => step('trail', id))], progress.trail),
    house: shelf(THING_IDS, things, THING_IDS[Math.max(0, nextThing)]),
  };
  let page = 0;
  let current: Shelf = shelves.hero;
  /** Follows the index without ever going round the long way. */
  let slide = 0;
  let turn = 0;
  let clock = 0;
  let refused = REFUSAL;
  const framed = new Framed();
  const cameraFor = () => createPerspectiveCamera(layout, { area: sceneIn(layout, { ...VIEW, x: 0, y: 0, height: FIELD_HEIGHT }), target: [0, 0.62, 0], distance: 9, pitch: 0.42, fov: 0.5 });
  let camera = cameraFor();
  const rigs = new Map<ReturnType<typeof wearing>, { rig: BuiltRig; fit: number }>();
  let decor: Model[] = [];
  const pose = createPose();
  const moment: Moment = { air: -1, landed: 9, waited: 0, end: -1, water: false, push: 1 };
  let theme: Theme | null = null;
  let tones: Tones;
  let scene: SceneLook;
  const gifts = createGifts(look);
  const path = createPathPage(look, texts, () => store.current, gifts);
  const house = createHousePage(data, look);
  const opened = progress.things;
  if (layout.wide) for (const other of [path, house]) other.fit(layout);
  const around = (offset: number) => (((current.index + offset) % current.ids.length) + current.ids.length) % current.ids.length;
  const cardAt = (offset: number) => current.cards[around(offset)];
  const heroAt = (offset: number): HeroId => (PAGES[page] === 'hero' ? HERO_IDS[around(offset)] : store.current.hero);
  const hatAt = (offset: number): HatId | null => (PAGES[page] === 'hat' ? (current.ids[around(offset)] as HatId | null) : store.current.hat);

  /** What is shown and open is what one plays with. */
  const wear = () => {
    if (!cardAt(0).open) return;
    const id = current.ids[current.index];
    if (PAGES[page] === 'hero') store.choose(id as HeroId);
    else if (PAGES[page] === 'hat') store.wear(id as HatId | null);
    else if (PAGES[page] === 'trail') store.follow(id as TrailId | null);
  };
  const move = (by: 1 | -1) => {
    turn = 0;
    if (PAGES[page] === 'path') {
      // One place more than the missions: there, the main key plays.
      path.focus = ((path.focus + 1 + by + SHOWN + 1) % (SHOWN + 1)) - 1;
      return;
    }
    current.index = around(by);
    slide += by;
    wear();
  };
  const show = (next: number) => {
    page = next;
    slide = 0;
    turn = 0;
    refused = REFUSAL;
    path.focus = -1;
    const name = PAGES[page];
    if (name !== 'path') current = shelves[name];
  };
  const change = (place: number) => {
    store.change(place);
    path.refresh();
  };
  /** The path and the house refuse nothing: one plays with what one wears. */
  const ready = () => PAGES[page] === 'path' || PAGES[page] === 'house' || cardAt(0).open;
  const take = (): boolean => {
    if (ready()) return true;
    refused = 0;
    return false;
  };

  const colorsOf = (hero: HeroId, hat: HatId | null): ((letter: string) => Color) => {
    if (!isOpen(progress, hero)) return () => tones.shade;
    const colorOf = tones.heroColor(wearing(hero, hat).paint);
    return hat && !shelves.hat.cards[HAT_IDS.indexOf(hat) + 1].open ? (letter) => (isHat(letter) ? tones.shade : colorOf(letter)) : colorOf;
  };
  /** Built and painted when it is first shown. */
  const rigOf = (hero: HeroId, hat: HatId | null) => {
    const art = wearing(hero, hat);
    let found = rigs.get(art);
    if (!found) {
      const rig = buildRig(art.rig, look);
      paintRig(rig, colorsOf(hero, hat));
      const { body, head, top } = art.rig;
      const cubes = Math.max(...[body, head, top].flatMap((part) => part?.cubes ?? []).map(([, , rows]) => rows.trim().split('\n').length));
      found = { rig, fit: Math.min(1, TALLEST / (cubes * CUBE)) };
      rigs.set(art, found);
    }
    return found;
  };
  const useTheme = (next: Theme) => {
    theme = next;
    tones = createTones(data, next, look === 'pixels');
    gifts.retone(tones);
    scene = { background: tones.sky, light: data.light.sun, ambient: data.light.ambient, shadow: tones.shadow, sharp: look === 'pixels', whole: layout.wide };
    decor = [data.blocks[1], data.decor[1], data.decor[0]].map((prop) => {
      const model = build(prop, look);
      paint(model, tones.colorOf);
      return model;
    });
    rigs.clear();
  };

  const drawBody = (r3: Renderer3D, hero: HeroId, hat: HatId | null, waited: number) => {
    moment.waited = waited;
    poseHero(pose, hero, moment);
    if (hat) pose.top.size = hatSize(hero);
    drawRig(r3, rigOf(hero, hat).rig, pose);
  };
  /** The one who plays, on a stone of the path or at home. */
  const drawSelf = (r3: Renderer3D, size: number) => {
    r3.rotateY(-1.05);
    r3.scale(size);
    drawBody(r3, store.current.hero, store.current.hat, r3.reducedMotion ? 0 : clock);
  };
  const flatSelf = { r: null as Renderer | null };
  const drawFlatSelf = (x: number, y: number, cube: number) =>
    drawSprite(flatSelf.r!, portraits(tones, theme!, store.current.hero, 'down', 'plain', store.current.hat), x, y, cube);

  const drawOne = (r3: Renderer3D, offset: number, x: number, still: boolean) => {
    const front = offset === 0;
    const { open } = cardAt(offset);
    // The nearest one comes forward.
    const near = Math.max(0, 1 - Math.abs(x) / GAP);
    const size = (0.72 + 0.48 * near) * rigOf(heroAt(offset), hatAt(offset)).fit;
    const trail = PAGES[page] === 'trail' ? (current.ids[around(offset)] as TrailId | null) : null;
    r3.push();
    r3.translate(x, near > 0 ? 0 : -0.19, -1.4 * (1 - near));
    if (trail) drawWake(r3, trail, front ? 1.35 : 0.9, still ? 0 : clock, open ? null : tones.shade);
    // On the page of the trails, one hero is enough.
    if (PAGES[page] !== 'trail' || front) {
      r3.shadow(0.08, 0.004, 0.04, 1.1 * size, 0.95 * size);
      const shake = still ? 0 : Math.sin((refused / REFUSAL) * Math.PI * 4) * (1 - refused / REFUSAL) * 0.35;
      r3.rotateY(FIRST_TURN + (front ? (still ? 0 : turn * SPIN) + shake : 0));
      r3.scale(size);
      drawBody(r3, heroAt(offset), hatAt(offset), front && !still && open ? clock : 0);
    }
    r3.pop();
  };

  const drawTabs = (r: Renderer) => {
    const pieces = piecesOf(r.theme);
    r.rect(TABS.x + 1, TABS.y - 1, TABS.width - 2, TABS.height + 1, pieces.wood, TRAY);
    for (let i = 0; i < PAGES.length; i++) {
      const box = TAB_BOXES[i];
      const x = box.x + box.width / 2;
      const on = i === page;
      // The page on show is of brass, pushed down, with a line under its name.
      const y = drawPiece(r, box, on ? 'brass' : 'ivory', on, 3, 11);
      drawIcon(r, PAGES[i], x, y - 9, pieces.text, on ? pieces.gold : pieces.plain);
      r.text(texts.pages[PAGES[i]], x, y + 9.5, 13.5, pieces.text, LABEL);
      if (on) r.rect(x - 14, y + 16.5, 28, 2, pieces.text, BAR);
    }
  };

  const drawFlatShelf = (r: Renderer) => {
    r.rect(0, 250, VIEW.width, FIELD_HEIGHT - 250, tones.ground.meadow.base);
    for (const offset of layout.wide ? WIDE_ORDER : FLAT_ORDER) {
      // It turns by quarters: the flat view has four pictures of each hero.
      const facing = offset === 0 && !r.reducedMotion ? FACINGS[Math.floor(turn / 0.9) % 4] : 'down';
      const { open } = cardAt(offset);
      const form = open || PAGES[page] === 'trail' ? 'plain' : PAGES[page] === 'hat' ? 'capless' : 'dark';
      const picture = portraits(tones, theme!, heroAt(offset), facing, form, hatAt(offset));
      const cube = offset === 0 ? Math.min(15, FLAT_TALLEST / picture.sprite.height) : 7;
      const x = VIEW.width / 2 + offset * 128;
      const y = offset === 0 ? 340 : 316;
      const trail = PAGES[page] === 'trail' ? (current.ids[around(offset)] as TrailId | null) : null;
      if (PAGES[page] !== 'trail' || offset === 0) {
        r.rect(x - cube * 4, y - cube, cube * 8, cube * 2.2, tones.shadow, shadows[offset === 0 ? 1 : 0]);
        drawSprite(r, picture, x, y, cube);
      }
      if (trail) drawFlatWake(r, trail, x, y, offset === 0 ? 150 : 62, r.reducedMotion ? 0 : clock, open ? null : tones.shade);
    }
  };

  const shownThing = () => THING_IDS[shelves.house.index];

  return {
    get page() {
      return PAGES[page];
    },
    get status() {
      if (PAGES[page] === 'path') {
        const done = stepsDone(progress.prints);
        return done < PATH.length ? texts.pathStatus(done + 1, PATH[done].at - progress.prints) : texts.pathDone;
      }
      if (PAGES[page] === 'house') return texts.houseStatus(opened.length, THING_IDS.length);
      const { name, open } = cardAt(0);
      return PAGES[page] === 'hero' ? texts.showing(name, open) : texts.wearing(name, open);
    },
    get hint() {
      return PAGES[page] !== 'path' ? texts.chooseHint : areWorldsMissing() ? texts.worldsMissing : texts.pathHint;
    },
    press(direction) {
      if (direction === 'left' || direction === 'right') move(direction === 'left' ? -1 : 1);
      else if (direction === 'down') show((page + 1) % PAGES.length);
      else if (PAGES[page] === 'path' && path.focus >= 0) change(path.focus);
      else return take();
      return false;
    },
    fit(next) {
      layout = next;
      camera = cameraFor();
      theme = null;
      for (const other of [path, house]) other.fit(next);
    },
    tap(atX, atY) {
      const { x, y } = within(layout.camp, atX, atY);
      if (y > FIELD_HEIGHT) return false;
      if (inside(TAKE, x, y)) return take();
      const tab = tabAt(x, y, PAGES.length);
      if (tab >= 0) {
        show(tab);
        return false;
      }
      if (y < TABS.y) return false;
      if (PAGES[page] === 'path') {
        const place = missionAt(x, y);
        if (place >= 0) change(place);
        return false;
      }
      if (x < BESIDE) move(-1);
      else if (x > VIEW.width - BESIDE) move(1);
      else if (PAGES[page] !== 'house') return take();
      return false;
    },
    update(dt) {
      clock += dt;
      turn += dt;
      refused = Math.min(REFUSAL, refused + dt);
      slide = Math.abs(slide) < 0.002 ? 0 : approach(slide, 0, 12, dt);
      if (PAGES[page] === 'path') path.update(dt);
    },
    draw3d(r3) {
      if (r3.theme !== theme) useTheme(r3.theme);
      if (PAGES[page] === 'path') {
        path.draw3d(r3, drawSelf);
        return;
      }
      if (PAGES[page] === 'house') {
        house.draw3d(r3, opened, shownThing(), turn, drawSelf);
        return;
      }
      const still = r3.reducedMotion;
      r3.begin(camera, scene);
      const { base, other, side } = tones.ground.meadow;
      // A turntable cut out of the ground of this world.
      const radius = look === 'pixels' ? 0 : 0.12;
      r3.box(0, -0.2, -0.3, layout.wide ? 24 : 12, 0.02, 9, side);
      r3.box(0, -0.13, 0, 1.9, 0.14, 1.9, tones.bank, radius / 2);
      r3.box(0, -0.035, 0, 1.96, 0.07, 1.96, base, radius / 4);
      for (let i = 0; i < 8; i++) r3.box(((i % 4) - 1.5) * 0.49, 0, (Math.floor(i / 4) * 2 + (i % 2) - 1.5) * 0.49, 0.49, 0.006, 0.49, other);
      r3.push();
      r3.translate(-0.72, 0, -0.7);
      r3.scale(0.55);
      drawModel(r3, decor[0]);
      r3.pop();
      r3.push();
      r3.translate(0.75, 0, 0.7);
      drawModel(r3, decor[1]);
      r3.translate(-1.45, 0, 0.05);
      drawModel(r3, decor[2]);
      r3.pop();
      const shift = still ? 0 : slide;
      const most = layout.wide ? 3 : 2;
      for (let offset = -most; offset <= most; offset++) {
        const x = (offset + shift) * GAP;
        if (Math.abs(x) < GAP * (most - 0.4)) drawOne(r3, offset, x, still);
      }
    },
    draw(box, pressed, flat) {
      const r = layout.wide ? framed.on(box, layout.camp) : box;
      const pieces = piecesOf(r.theme);
      if (r.theme !== theme) useTheme(r.theme);
      /** The path and the house lie on the table. */
      const onTable = PAGES[page] === 'path' || PAGES[page] === 'house';
      if (flat) {
        flatSelf.r = r;
        r.clear(tones.sky);
        if (PAGES[page] === 'path') path.drawFlat(r, clock, drawFlatSelf);
        else if (PAGES[page] === 'house') house.drawFlat(r, opened, shownThing(), turn, drawFlatSelf);
        else drawFlatShelf(r);
      }
      // A card with the name, then what is done or left to do.
      drawPiece(r, CARD, 'ivory', false, 4, 16);
      drawTabs(r);
      if (PAGES[page] === 'path') {
        path.drawOver(r);
      } else {
        const { open, name, line, share, advance } = cardAt(0);
        r.text(name, VIEW.width / 2, open ? 36 : 28, 24, pieces.text, TITLE);
        r.text(line, VIEW.width / 2, open ? 64 : 53, 15, pieces.soft);
        if (!open) {
          drawBar(r, 40, 68, 174, share);
          r.text(advance, 224, 72, 14.5, pieces.text, LABEL_LEFT);
          if (PAGES[page] !== 'hero') drawPrint(r, 322, 72, pieces.text);
        }
        // One counter for each: with a dot in it when it is open, of brass and larger for the one on show.
        const { cards, index } = current;
        for (let i = 0; i < cards.length; i++) {
          const x = VIEW.width / 2 + (i - (cards.length - 1) / 2) * 20;
          const on = i === index;
          r.circle(x, 398, on ? 8.5 : 6.5, pieces.text);
          r.circle(x, 398, on ? 6.5 : 4.8, on ? pieces.gold : pieces.plain);
          if (cards[i].open) r.circle(x, 398, on ? 3 : 2.2, pieces.text);
        }
      }
      const open = ready();
      const y = drawPiece(r, TAKE, open ? 'brass' : 'flat', false, 5, 23);
      const middle = TAKE.x + TAKE.width / 2;
      if (open) {
        const left = middle - (r.measureText(texts.take, 25, TITLE) + 28) / 2;
        r.poly([left, y - 9.5, left + 16, y, left, y + 9.5], pieces.text);
        r.text(texts.take, middle + 14, y, 25, pieces.text, TITLE);
      } else {
        r.text(texts.locked, middle, y, 19, pieces.pale, LABEL);
      }
      // One brass button on the screen: here, the one that plays.
      drawPad(box, pressed, onTable ? pieces.wood : flat ? tones.ground.meadow.base : tones.foot, false, layout);
    },
  };

  /** A sign for each page, above its name. `back` cuts the holes. */
  function drawIcon(r: Renderer, name: Page, x: number, y: number, color: Color, back: Color): void {
    if (name === 'hero') {
      r.circle(x, y - 3, 4.5, color);
      r.rect(x - 7, y + 2, 14, 7, color, SHOULDERS);
    } else if (name === 'hat') {
      r.rect(x - 6, y - 7, 12, 11, color, BAR);
      r.rect(x - 11, y + 2, 22, 5, color, BAR);
      r.rect(x - 6, y - 1, 12, 2, back);
    } else if (name === 'trail') {
      r.circle(x + 6, y - 3, 4.5, color);
      r.circle(x - 2, y + 2, 3.2, color);
      r.circle(x - 8, y + 5, 2, color);
    } else if (name === 'path') {
      drawPrint(r, x, y + 1, color);
    } else {
      r.poly(ROOF, color);
      r.rect(x - 6.5, y - 1, 13, 9, color);
      r.rect(x - 2, y + 2, 4, 6, back);
    }
  }
}

/** The roof of the last tab: a list of points written once. */
const ROOF = [(TABS.width * 4.5) / 5 - 10.5, TABS.y + 16.5, (TABS.width * 4.5) / 5, TABS.y + 7, (TABS.width * 4.5) / 5 + 10.5, TABS.y + 16.5];

/** The button that opens the camp, over the scene of a round that has not begun. */
export function drawChooseButton(r: Renderer, texts: Texts, { choose, wide }: Layout): void {
  const { text } = piecesOf(r.theme);
  const y = drawPiece(r, choose, 'ivory', false, 4, 23);
  const x = choose.x + 30;
  r.circle(x, y - 6, 6, text);
  r.rect(x - 9, y + 2, 18, 11, text, SHOULDERS);
  r.text(texts.choose, choose.x + 50, y, wide ? 20 : 19, text, LABEL_LEFT); // 12 px on a phone held flat
}
