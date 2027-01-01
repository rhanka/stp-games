import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { previewTravel, slotPose } from '../../carousel/pose';
import { GLRenderer } from '../../gl/renderer';
import { readTheme } from '../../gl/theme';
import { bake } from '../../gl3d/bake';
import { createPerspectiveCamera, type CameraRig } from '../../gl3d/camera';
import { NEUTRAL, type Mood } from '../../gl3d/moods';
import { ScaledRenderer } from '../../gl3d/scaled';
import type { Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import { imageOf } from '../../shell/image';
import { showcaseFrames } from '../../shell/showcaseFrames';
import { createMachine, porthole } from './cabinet';
import { blend, hex, lerp, Pen } from './kit';
import { ENDED, smooth } from './motion';
import type { TablePart } from './part';
import { compile } from './physics';
import { createRound, leftOf, middle } from './rules';
import type { TableView } from './scenes/types';
import { previewWindow, tableSlots } from './selectionWindow';

const floor = hex('1e2534');
const floorY = -3.74;
const steel = hex('475161');
const noDraw = () => {};
const DURATION = 1550;
const ROOM_SETTLE = 520;
type Room = { wall: Vec3; mood: Mood };
const neutralRoom: Room = { wall: [floor[0], floor[1], floor[2]], mood: NEUTRAL };
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const clear = { color: [0, 0, 0], density: 0, start: 0, most: 0, sun: [0, 0, 0] } as const;
const unpooled = { full: 0, end: 1, rest: 1 };
const tint = ([r, g, b]: Vec3, gain: number) => [gain * Math.sqrt(r), gain * Math.sqrt(g), gain * Math.sqrt(b), 1] as const;

function mixMood(a: Mood, b: Mood, t: number): Mood {
  const n = (from: number, to: number) => lerp(from, to, t);
  const v = (from: Vec3, to: Vec3) => mix(from, to, t);
  const light = (from: Mood['rim'], to: Mood['rim']) => ({
    direction: v(from.direction, to.direction), color: v(from.color, to.color),
  });
  const ah = a.haze ?? { ...(b.haze ?? clear), density: 0 };
  const bh = b.haze ?? { ...(a.haze ?? clear), density: 0 };
  const ap = a.pool ?? { ...(b.pool ?? unpooled), rest: 1 };
  const bp = b.pool ?? { ...(a.pool ?? unpooled), rest: 1 };
  return {
    key: { ...light(a.key, b.key), soft: n(a.key.soft, b.key.soft) },
    rim: light(a.rim, b.rim),
    window: { ...light(a.window, b.window), inner: n(a.window.inner, b.window.inner), outer: n(a.window.outer, b.window.outer) },
    sky: v(a.sky, b.sky), bounce: v(a.bounce, b.bounce), shadow: n(a.shadow, b.shadow),
    occlusion: { radius: n(a.occlusion.radius, b.occlusion.radius), strength: n(a.occlusion.strength, b.occlusion.strength) },
    pool: { full: n(ap.full, bp.full), end: n(ap.end, bp.end), rest: n(ap.rest, bp.rest) },
    haze: { color: v(ah.color, bh.color), density: n(ah.density, bh.density), start: n(ah.start, bh.start),
      most: n(ah.most, bh.most), sun: v(ah.sun, bh.sun) },
    exposure: n(a.exposure, b.exposure), saturation: n(a.saturation, b.saturation),
    vignette: n(a.vignette, b.vignette), shine: n(a.shine, b.shine),
  };
}

function palette(mood: Mood): Room {
  const { backdrop, ...light } = mood;
  const hue = backdrop?.middle ?? mood.sky;
  const [r, g, b] = tint(hue, 0.28);
  return { wall: [r, g, b], mood: light };
}

function cabinetBase(r: Renderer3D, body: ReturnType<typeof hex>, trim: ReturnType<typeof hex>) {
  r.material('matte');
  r.box(-0.35, -0.93, 10.8, 10.8, 1.28, 21.8, body);
  r.box(-0.35, -0.48, 21.74, 10.45, 0.13, 0.12, trim);
  for (const x of [-4.6, 3.9]) for (const z of [2, 21.05]) {
    r.box(x, -2.34, z, 0.47, 2.65, 0.55, steel);
    r.box(x, floorY + 0.075, z, 0.78, 0.15, 0.84, steel);
  }
}

function tableModel(part: TablePart) {
  const world = compile(part.table, 'classic');
  const round = createRound(world);
  const { sim } = round;
  const scene = part.scene(world);
  const view: TableView = {
    time: 0, pace: world.level.pace, ball: () => undefined, balls: [], step: 0, since: ENDED, told: -1, dark: true, arcade: true,
    on: id => sim.on[world.byId[id].index],
    up: id => Number(sim.on[world.byId[id].index]),
    age: () => ENDED, reached: () => ENDED, turns: () => 0, riding: () => undefined, left: goal => leftOf(round, goal),
  };
  const room = palette(scene.moodAt?.(view) ?? scene.mood);
  const machine = createMachine(world, sim.flippers, scene);
  const icon = porthole(scene, view);
  const lit = part.table.story.flatMap(({ goals }) => goals.map(({ id, by }) => by ?? id));
  const bulbs = [...new Set(lit)].filter(id => !world.byId[id].def.floor).map(id => middle(world, id));
  const still = (r: Renderer3D) => {
    cabinetBase(r, scene.colors.wood, scene.colors.brass);
    machine.still(new Pen(r), false);
  };

  // The round's named stills assume one table. Give each visible table its own names.
  const prefix = `chooser-${part.table.id}-`;
  let scoped: Renderer3D | undefined;
  const methods = new Map<PropertyKey, unknown>();
  return {
    room,
    litAt: -Infinity,
    draw(r: Renderer3D, age: number) {
      scoped ??= new Proxy(r, {
        get(target, key) {
          if (methods.has(key)) return methods.get(key);
          if (key === 'still') return (name: string, ...args: [bake: typeof bake, draw: (r: Renderer3D) => void, state?: unknown, translucent?: boolean]) => {
            target.still(prefix + name, ...args);
          };
          const value = Reflect.get(target, key, target);
          if (typeof value !== 'function') return value;
          const bound = value.bind(target);
          methods.set(key, bound);
          return bound;
        },
      });
      scoped.still('cabinet', bake, still, r.level);
      machine.draw(scoped, view, 0);
      icon(scoped);
      scene.draw(scoped, view);
      const pulse = smooth(Math.min(age, DURATION - age) / 180);
      for (const { x, z } of bulbs) {
        const wave = age / DURATION * 27 - (22 - z);
        const lamp = 0.14 + 0.86 * pulse * smooth(1 - Math.abs(wave) / 4);
        r.push();
        r.material('matte');
        r.glow(lamp);
        r.cylinder(x, 0.11, z, 0.19, 0.04, scene.trail);
        r.pop();
        if (lamp > 0.3) r.halo(x, 0.17, z, 1.12, [scene.trail[0], scene.trail[1], scene.trail[2], (lamp - 0.3) * 0.46], true);
      }
    },
  };
}

interface PreviewFrame {
  at: number;
  settled: number;
  now: number;
  camera: CameraRig;
  spacing: number;
  direction: number;
  yaw: number;
}

export function tablePreviews(read: (index: number) => TablePart | undefined) {
  const models = new Map<number, ReturnType<typeof tableModel>>();
  let active: ReturnType<typeof tableModel> | undefined;
  let room: Room | undefined;
  let from: Room | undefined;
  let target: Room | undefined;
  let settleAt = 0;
  let look: SceneLook | undefined;
  let plainLook: SceneLook | undefined;
  let floorColor = floor;
  let roomAt = -Infinity;
  let fading = false;
  return (r: Renderer3D, { at, settled, now, camera, spacing, direction, yaw }: PreviewFrame) => {
    const slots = tableSlots(at);
    for (const index of models.keys()) if (!slots.includes(index)) models.delete(index);
    let added = false;
    let more = false;
    // Bake the centre first and spread new models over frames on a slow device.
    for (const index of [...slots].reverse()) {
      const part = read(index);
      if (!part || models.has(index)) continue;
      if (added) more = true;
      else {
        models.set(index, tableModel(part));
        added = true;
      }
    }
    const current = models.get(Math.round(at));
    const settledModel = Math.abs(at - settled) < 0.02 ? current : undefined;
    if (active !== settledModel) {
      active = settledModel;
      if (active && now - active.litAt >= DURATION) active.litAt = now;
    }
    // A quality change can record the same frame twice.
    if (now !== roomAt || r.reducedMotion) {
      roomAt = now;
      const wanted = current?.room ?? target ?? neutralRoom;
      if (wanted !== target) {
        from = room;
        target = wanted;
        settleAt = now;
      }
      const t = !from || r.reducedMotion ? 1 : smooth((now - settleAt) / ROOM_SETTLE);
      fading = t < 1;
      const next = t === 1 ? wanted : t === 0 ? from! : {
        wall: mix(from!.wall, wanted.wall, t), mood: mixMood(from!.mood, wanted.mood, t),
      };
      // The window key releases the named stills and their GPU storage.
      const set = slots.join();
      if (!look || look.set !== set || room !== next) {
        room = next;
        const { wall, mood } = room;
        // Share the screen tint between the lit and plain renderers.
        const background = [...wall, 1] as const;
        look = { set, whole: true, background, mood, shadow: [0.025, 0.025, 0.04, 0.46] };
        const haze = mood.haze;
        plainLook = haze && haze.density > 0 ? {
          ...look,
          fog: { near: haze.start, far: haze.start + 2 / haze.density, color: tint(haze.color, 0.8) },
        } : look;
        floorColor = blend(floor, background, 0.28);
      }
    }
    more ||= fading;
    r.begin(camera, r.level === 'plain' ? plainLook : look);
    r.material('matte');
    r.box(0, floorY - 0.3, -2, 200, 0.6, 135, floorColor);
    r.box(0, -2.75, -20, 170, 0.12, 0.24, steel);
    for (let x = -48; x <= 48; x += 12) r.box(x, 3, -20, 0.13, 11.6, 0.28, floorColor);
    for (const index of slots) {
      const offset = (index - at) * direction;
      const edge = Math.min(1, Math.abs(offset));
      const { angle, place, size } = slotPose(offset, spacing, yaw, 0.24, 0.17);
      r.push();
      r.translate(place, floorY * (1 - size), -3.7 * edge);
      r.scale(size);
      r.rotateY(angle);
      r.shadow(-0.35, floorY + 0.01, 0.5, 12, 22);
      r.translate(0, 0, -10.3);
      const model = models.get(index);
      if (model) {
        if (r.reducedMotion) model.litAt = -Infinity;
        const age = Math.min(DURATION, now - model.litAt);
        model.draw(r, age);
        more ||= age < DURATION;
      }
      else {
        cabinetBase(r, floor, steel);
        r.box(-0.35, -0.1, 10.8, 10.9, 0.36, 21.9, steel);
        r.box(-0.35, 0.1, 10.8, 10.2, 0.12, 21.1, floor);
      }
      r.pop();
    }
    return more;
  };
}

export function SelectionStage({ position, settled, wake, read, load, reload, fallback }: {
  position: RefObject<number>;
  settled: number;
  wake: RefObject<() => void>;
  read(index: number): TablePart | undefined;
  load(index: number): Promise<TablePart | undefined>;
  reload(index: number): Promise<TablePart | undefined>;
  fallback(): void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ settled, fallback });
  latest.current = { settled, fallback };

  useLayoutEffect(() => {
    const stage = canvas.current!;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const image = imageOf('flipper').choice.peek();
    let renderer: GLRenderer;
    let camera: CameraRig;
    let spacing = 12;
    let yaw = 0;
    let direction = 1;
    const files = previewWindow(read, load, () => frames.ask(), reload);
    const draw = tablePreviews(files.get);
    const travel = previewTravel();
    const frames = showcaseFrames(requestAnimationFrame, cancelAnimationFrame, () => {
      const { clientWidth: width, clientHeight: height } = stage;
      if (!width || !height) return false;
      direction = getComputedStyle(stage).direction === 'rtl' ? -1 : 1;
      const compact = width > height && height < 300;
      const portrait = width < height;
      const span = Math.max(19.2, (compact ? 21.6 : 24) * width / height);
      spacing = 3.7 + span * (width > height ? 0.46 : 0.53);
      yaw = compact ? -0.42 : -0.22;
      const view = { width, height };
      renderer.setView(view);
      renderer.resize(width, height, Math.min(1.35, devicePixelRatio || 1));
      camera = createPerspectiveCamera(view, {
        target: [compact ? -1.65 : -1.05, portrait || compact ? -1.42 : -0.72, 0.4], distance: 40, pitch: compact ? 0.58 : portrait ? 0.53 : 0.65, fov: 2 * Math.atan(span * height / width / 80),
      });
      return true;
    }, now => {
      const { settled } = latest.current;
      const { place: at, moving } = travel(motion.matches ? settled : position.current, now, motion.matches);
      const slots = tableSlots(at);
      files.keep(slots);
      renderer.reducedMotion = motion.matches;
      try {
        let more = false;
        renderer.frame(noDraw, r => {
          more = draw(r, { at, settled, now, camera, spacing, direction, yaw });
        });
        return more || moving;
      } catch (error) {
        console.warn('Pinball table preview could not be drawn.', error);
        latest.current.fallback();
        return false;
      }
    }, () => latest.current.fallback());
    try {
      renderer = new GLRenderer(stage, {
        theme: readTheme(true), view: { width: 1, height: 1 }, reducedMotion: motion.matches,
        scene: ScaledRenderer, image,
        // Calibrate this short preview without saving a quality measurement for a round.
        memory: { key: 'flipper-preview', store: { getItem: () => null, setItem: noDraw } },
        onLost: frames.onLost, onRestore: frames.onRestore,
      });
    } catch {
      latest.current.fallback();
      return;
    }
    wake.current = frames.ask;
    const resize = new ResizeObserver(frames.resize);
    resize.observe(stage);
    const visible = () => frames.visible(!document.hidden);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', files.retry);
    motion.addEventListener('change', frames.ask);
    visible();
    return () => {
      frames.visible(false);
      files.dispose();
      resize.disconnect();
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', files.retry);
      motion.removeEventListener('change', frames.ask);
      wake.current = () => {};
      renderer.dispose();
    };
  }, [position, wake, read, load, reload]);
  useLayoutEffect(() => wake.current(), [settled]);
  return <canvas ref={canvas} class="flipper-preview" />;
}
