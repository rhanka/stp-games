/**
 * The choice of the hero, before the first hop: it turns on a small piece of the world, between its two neighbours. A hero
 * that is not open yet shows its shape in one dark colour, and the sentence that says how to open it.
 */
import type { Color, Renderer, Theme } from '../../gl/types';
import { approach, createPerspectiveCamera } from '../../gl3d/camera';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { HERO_ART } from './art/heroes';
import { drawModel, type Model, paint } from './art/model';
import { build, buildRig, type BuiltRig, createPose, drawRig, type Look, paintRig } from './art/twin';
import type { Facing } from './art/voxels';
import { HERO_IDS, type HeroId, UNLOCKS } from './heroes';
import { BESIDE, CHOOSE, FIELD_HEIGHT, inside, TAKE, VIEW } from './layout';
import { type Moment, poseHero } from './motion';
import { advanceOf, isOpen, type Progress } from './progress';
import type { Direction } from './rules';
import type { Texts } from './texts';
import { createTones, type Tones } from './tones';
import { BOLD, type createPortraits, drawButton, drawPad, drawSprite } from './view';
import type { WorldData } from './worlds/world';

/** Radians per second. */
const SPIN = 1.1;
/** The first picture shows three quarters of the face. */
const FIRST_TURN = -0.8;
/** Metres between two heroes. */
const GAP = 1.5;
const FACINGS: readonly Facing[] = ['down', 'right', 'up', 'left'];
/** Seconds of the shake of the head when a hero is not open yet. */
const REFUSAL = 0.4;
/** The flat view draws the hero in front last. */
const FLAT_ORDER = [-1, 1, 0] as const;

// Written once: an object made in the frame loop is one more for each picture.
const BOLD_LEFT = { weight: 'bold', align: 'left' } as const;
const CARD = { radius: 18 };
const CARD_EDGE = { radius: 18, stroke: 1.5 };
const BAR = { radius: 3.5 };
const RING = { stroke: 1.5 };
const SHOULDERS = { radius: 5 };

export type Answer = { take: HeroId } | null;

export interface Chooser {
  readonly shown: HeroId;
  /** A direction, a tap or the main key. Returns the hero once it is taken. */
  press(direction: Direction): Answer;
  tap(x: number, y: number): Answer;
  update(dt: number): void;
  draw3d(r3: Renderer3D): void;
  /** Buttons and texts over the scene, or the whole picture in the flat view. */
  draw(r: Renderer, pressed: Direction | null, flat: boolean): void;
}

export interface ChooserInit {
  data: WorldData;
  look: Look;
  texts: Texts;
  progress: Progress;
  portraits: ReturnType<typeof createPortraits>;
}

export function createChooser({ data, look, texts, progress, portraits }: ChooserInit): Chooser {
  const count = HERO_IDS.length;
  let index = HERO_IDS.indexOf(progress.hero);
  /** Follows `index` without ever going round the long way. */
  let slide = 0;
  let turn = 0;
  let clock = 0;
  let refused = REFUSAL;
  const area = { x: 0, y: 0, width: VIEW.width, height: FIELD_HEIGHT };
  const camera = createPerspectiveCamera(VIEW, { area, target: [0, 0.5, 0], distance: 9, pitch: 0.42, fov: 0.5 });
  const rigs = new Map<HeroId, BuiltRig>();
  let decor: Model[] = [];
  const pose = createPose();
  const moment: Moment = { air: -1, landed: 9, waited: 0, end: -1, water: false, push: 1 };
  let theme: Theme | null = null;
  let tones: Tones;
  let scene: SceneLook;
  /** All that the card says of each hero. Nothing opens while the heroes are shown. */
  const cards = HERO_IDS.map((id) => {
    const unlock = UNLOCKS[id];
    const open = isOpen(progress, id);
    const goal = unlock.by === 'given' ? texts.given : unlock.by === 'row' ? texts.byRow(unlock.goal, unlock.world) : texts.byLanterns(unlock.goal);
    const { done, goal: all } = advanceOf(progress, id);
    return { open, name: texts.heroes[id].name, line: open && unlock.by !== 'given' ? texts.opened : goal, share: done / all, advance: texts.advance(done, all) };
  });
  const cardAt = (offset: number) => cards[(((index + offset) % count) + count) % count];
  const shadows = [{ radius: 7 }, { radius: 15 }] as const;
  const heroAt = (offset: number): HeroId => HERO_IDS[(((index + offset) % count) + count) % count];

  const move = (step: 1 | -1): Answer => {
    index = (index + step + count) % count;
    slide += step;
    turn = 0;
    return null;
  };
  const take = (): Answer => {
    const shown = heroAt(0);
    if (isOpen(progress, shown)) return { take: shown };
    refused = 0;
    return null;
  };

  /** Built and painted when it is first shown. */
  const rigOf = (id: HeroId): BuiltRig => {
    let rig = rigs.get(id);
    if (!rig) {
      rig = buildRig(HERO_ART[id].rig, look);
      paintRig(rig, colorsOf(id));
      rigs.set(id, rig);
    }
    return rig;
  };
  const colorsOf = (id: HeroId): ((letter: string) => Color) => {
    if (isOpen(progress, id)) return tones.heroColor(HERO_ART[id].paint);
    return () => tones.shade;
  };
  const useTheme = (next: Theme) => {
    theme = next;
    tones = createTones(data, next);
    scene = { background: tones.sky, light: data.light.sun, ambient: data.light.ambient, shadow: tones.shadow };
    decor = [data.blocks[1], data.decor[1], data.decor[0]].map((prop) => {
      const model = build(prop, look);
      paint(model, tones.colorOf);
      return model;
    });
    for (const [id, rig] of rigs) paintRig(rig, colorsOf(id));
  };

  const drawHero = (r3: Renderer3D, offset: number, x: number, still: boolean) => {
    const id = heroAt(offset);
    const front = offset === 0;
    // The nearest one comes forward.
    const near = Math.max(0, 1 - Math.abs(x) / GAP);
    const size = 0.72 + 0.48 * near;
    moment.waited = front && !still && cardAt(0).open ? clock : 0;
    poseHero(pose, id, moment);
    r3.push();
    r3.translate(x, near > 0 ? 0 : -0.19, -1.4 * (1 - near));
    r3.shadow(0.08, 0.004, 0.04, 1.1 * size, 0.95 * size);
    const shake = still ? 0 : Math.sin((refused / REFUSAL) * Math.PI * 4) * (1 - refused / REFUSAL) * 0.35;
    r3.rotateY(FIRST_TURN + (front ? (still ? 0 : turn * SPIN) + shake : 0));
    r3.scale(size);
    drawRig(r3, rigOf(id), pose);
    r3.pop();
  };

  return {
    get shown() {
      return heroAt(0);
    },
    press(direction) {
      if (direction === 'left') return move(-1);
      if (direction === 'right') return move(1);
      return direction === 'up' ? take() : null;
    },
    tap(x, y) {
      if (y > FIELD_HEIGHT) return null;
      if (inside(TAKE, x, y)) return take();
      if (x < BESIDE) return move(-1);
      return x > VIEW.width - BESIDE ? move(1) : take();
    },
    update(dt) {
      clock += dt;
      turn += dt;
      refused = Math.min(REFUSAL, refused + dt);
      slide = Math.abs(slide) < 0.002 ? 0 : approach(slide, 0, 12, dt);
    },
    draw3d(r3) {
      if (r3.theme !== theme) useTheme(r3.theme);
      const still = r3.reducedMotion;
      r3.begin(camera, scene);
      const { base, other, side } = tones.ground.meadow;
      // A turntable cut out of the ground of this world.
      const radius = look === 'pixels' ? 0 : 0.12;
      r3.box(0, -0.2, -0.3, 12, 0.02, 9, side);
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
      for (let offset = -2; offset <= 2; offset++) {
        const x = (offset + shift) * GAP;
        if (Math.abs(x) < GAP * 1.6) drawHero(r3, offset, x, still);
      }
    },
    draw(r, pressed, flat) {
      const { theme: colors } = r;
      if (flat) {
        if (colors !== theme) useTheme(colors);
        r.clear(tones.sky);
        r.rect(0, 250, VIEW.width, FIELD_HEIGHT - 250, tones.ground.meadow.base);
        for (const offset of FLAT_ORDER) {
          const id = heroAt(offset);
          // It turns by quarters: the flat view has four pictures of each hero.
          const facing = offset === 0 && !r.reducedMotion ? FACINGS[Math.floor(turn / 0.9) % 4] : 'down';
          const picture = portraits(tones, colors, id, facing, cardAt(offset).open ? 'plain' : 'dark');
          const cube = offset === 0 ? 15 : 7;
          const x = VIEW.width / 2 + offset * 128;
          r.rect(x - cube * 4, 300 - cube, cube * 8, cube * 2.2, tones.shadow, shadows[offset === 0 ? 1 : 0]);
          drawSprite(r, picture, x, 300, cube);
        }
      }
      const { open, name, line, share, advance } = cardAt(0);
      // A card with the name, then what is done or left to do.
      r.rect(20, 12, VIEW.width - 40, 78, colors.raised, CARD);
      r.rect(20, 12, VIEW.width - 40, 78, colors.borderStrong, CARD_EDGE);
      r.text(name, VIEW.width / 2, 34, 24, colors.text, BOLD);
      r.text(line, VIEW.width / 2, open ? 64 : 58, 15, colors.textSecondary);
      if (!open) {
        r.rect(44, 74, 180, 7, colors.border, BAR);
        r.rect(44, 74, Math.max(7, 180 * share), 7, colors.accent, BAR);
        r.text(advance, 236, 77, 14, colors.text, BOLD_LEFT);
      }
      // One dot for each hero: a ring when it is not open.
      for (let i = 0; i < count; i++) {
        const x = VIEW.width / 2 + (i - (count - 1) / 2) * 20;
        const on = i === index;
        r.circle(x, 396, on ? 7.5 : 6, colors.raised);
        r.circle(x, 396, on ? 6 : 4.5, colors.text, cards[i].open ? undefined : RING);
      }
      const y = drawButton(r, TAKE, open, false);
      r.text(open ? texts.take : texts.locked, TAKE.x + TAKE.width / 2, y, 20, open ? colors.accentText : colors.text, BOLD);
      drawPad(r, pressed);
    },
  };
}

/** The button that opens the choice, over the scene of a round that has not begun. */
export function drawChooseButton(r: Renderer, texts: Texts): void {
  const y = drawButton(r, CHOOSE, false, false);
  const x = CHOOSE.x + 26;
  r.circle(x, y - 6, 6, r.theme.text);
  r.rect(x - 9, y + 2, 18, 11, r.theme.text, SHOULDERS);
  r.text(texts.choose, CHOOSE.x + 44, y, 18, r.theme.text, BOLD_LEFT);
}
