/**
 * One thing under the lamp. A finger turns it and touches its parts; the page has the words and the buttons that do the same.
 * When 3D does not start, the same thing is seen in still pictures, one for each face.
 */
import { useEffect, useRef } from 'preact/hooks';
import { GLRenderer } from '../gl/renderer';
import { readTheme } from '../gl/theme';
import { project } from '../gl3d/picking';
import { SceneRenderer } from '../gl3d/renderer';
import { Scene } from '../gl3d/scene';
import { createStageCamera, fitPose, type Pose } from '../gl3d/stage';
import type { MutableVec3, Renderer3D, Vec3 } from '../gl3d/types';
import { type BenchLook, eyeAt, faceAt } from './bench';
import { drawFlat } from './flat';

export interface ViewProps {
  readonly look: BenchLook;
  readonly thing: string;
  readonly face: number;
  readonly has: (id: string) => boolean;
  /** The steps that can be touched on this face. */
  readonly spots: readonly string[];
  /** For who does not see it: how it is turned. */
  readonly label: string;
  /** By the finger, from the face in sight. */
  onFace(face: number): void;
  onSpot(step: string): void;
  /** By the arrows: 1 to the right, -1 to the left, and up to see the top. */
  onKey(by: 1 | -1 | 'up' | 'down'): void;
}

const LENS = 0.085;
/** Seconds for the eye to go to a face, and for a part to come out. */
const [TURN, PART] = [0.45, 0.8];
/** Pixels from a finger to what it touches. */
const REACH = 40;
/** Behind the things when the device is too slow for the light of the lamp: never the colour of the page, which may be a light one. */
const DARK = [0.055, 0.043, 0.037, 1] as const;
const KEYS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 'up', ArrowDown: 'down' } as const;
const ease = (t: number) => t * t * (3 - 2 * t);

export function View(props: ViewProps) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef(props);
  now.current = props;
  const eye = useRef<{ show(): void; touch(x: number, y: number): string | null; drag(dx: number, dy: number): void } | null>(null);

  useEffect(() => {
    const element = canvas.current!;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const size = { width: 1, height: 1 };
    const free = { x: 0, y: 0, width: 1, height: 1 };
    const pose: Pose = { yaw: 0, pitch: 0, lens: LENS, scale: 1, x: 0, y: 0 };
    const from = { yaw: 0, pitch: 0, at: 1 };
    let camera = createStageCamera(size, pose);
    let places = now.current.look.places(now.current.has);
    let [seen, side, frame, last] = ['', -1, 0, 0];
    let gone = false;
    let flat: ((draw: (r3: Renderer3D) => void) => void) | null = null;
    let renderer: GLRenderer | null = null;
    const point: MutableVec3 = [0, 0, 0];
    const current = () => now.current.look.things[now.current.thing];

    const corners = ([w, h, d]: Vec3): Vec3[] => [-w, w].flatMap((x) => [0, h].flatMap((y) => [-d, d].map((z): Vec3 => [x, y, z])));
    const draw3d = (r3: Renderer3D) => {
      const { look, thing } = now.current;
      r3.begin(camera, { mood: look.mood, follows: true, background: DARK, stage: { min: [-4, -0.4, -4], max: [4, 3.4, 4] }, lamps: look.lamps(thing, places) });
      look.draw(r3, thing, places);
    };
    const placed = (step: string) => {
      const at = current().at[step];
      return at !== undefined && project(camera, ...at, point);
    };
    const paint = () => {
      const [w, h, d] = current().size;
      const round = Math.hypot(w, d) * 0.9;
      // The same size at every turn: it does not breathe.
      fitPose(pose, corners([round, h, round * 0.6]), free);
      camera = createStageCamera(size, pose);
      if (flat) return flat(draw3d);
      renderer?.frame((r) => {
        if (from.at < 1) return;
        for (const step of now.current.spots) if (placed(step)) {
          r.circle(point[0], point[1], 7, [0, 0, 0, 0.4]);
          r.circle(point[0], point[1], 4.5, [1, 0.8, 0.45, 1]);
        }
      }, draw3d);
    };
    const step = (time: number) => {
      const dt = still.matches || flat ? 9 : Math.min(0.05, (time - (last || time)) / 1000);
      last = time;
      if (from.at < 1) {
        const goal = eyeAt(current(), side);
        from.at = Math.min(1, from.at + dt / TURN);
        const t = ease(from.at);
        // The short way around.
        pose.yaw = from.yaw + Math.atan2(Math.sin(goal.yaw - from.yaw), Math.cos(goal.yaw - from.yaw)) * t;
        pose.pitch = from.pitch + (goal.pitch - from.pitch) * t;
      }
      const to = now.current.look.places(now.current.has);
      places = places.map((value, i) => (value < to[i] ? Math.min(to[i], value + dt / PART) : to[i]));
      paint();
      const moving = from.at < 1 || places.some((value, i) => value !== to[i]);
      frame = moving ? requestAnimationFrame(step) : 0;
      if (!moving) last = 0;
    };
    const wake = () => {
      if (!gone) frame ||= requestAnimationFrame(step);
    };
    eye.current = {
      show() {
        const { thing, face } = now.current;
        if (thing !== seen) { // another thing comes under the lamp: the eye does not glide
          seen = thing;
          Object.assign(pose, eyeAt(current(), face));
          from.at = 1;
        } else if (face !== side) Object.assign(from, { yaw: pose.yaw, pitch: pose.pitch, at: 0 });
        side = face;
        wake();
      },
      touch(x, y) {
        let best: string | null = null;
        let nearest = REACH;
        for (const one of now.current.spots) if (placed(one)) {
          const far = Math.hypot(point[0] - x, point[1] - y);
          if (far < nearest) [best, nearest] = [one, far];
        }
        return best;
      },
      drag(dx, dy) {
        if (flat) return;
        from.at = 1;
        pose.yaw -= dx * 0.011;
        pose.pitch = Math.min(1.3, Math.max(0.1, pose.pitch + dy * 0.008));
        const next = faceAt(pose.yaw, pose.pitch);
        if (next !== side) {
          side = next;
          now.current.onFace(next);
        }
        wake();
      },
    };
    const fit = () => {
      const box = root.current!.getBoundingClientRect();
      const inner = root.current!.querySelector('.g-bench-free')!.getBoundingClientRect();
      Object.assign(size, { width: Math.round(box.width), height: Math.round(box.height) });
      Object.assign(free, { x: inner.left - box.left, y: inner.top - box.top, width: inner.width, height: inner.height });
      renderer?.setView(size);
      renderer?.resize(size.width, size.height, Math.min(devicePixelRatio, 2));
      wake();
    };
    const watch = new ResizeObserver(fit);
    const theme = readTheme(true);
    const start = () => {
      try {
        renderer = new GLRenderer(element, { view: size, theme, reducedMotion: still.matches, scene: SceneRenderer, onLost() {}, onRestore: wake });
      } catch (error) {
        console.error(error);
      }
      if (!renderer) {
        // The first canvas may already belong to WebGL.
        const page = element.cloneNode() as HTMLCanvasElement;
        element.after(page);
        element.hidden = true;
        const pen = page.getContext('2d')!;
        flat = (draw) => {
          const ratio = 1.5;
          [page.width, page.height] = [Math.round(size.width * ratio), Math.round(size.height * ratio)];
          const all = new Scene({ view: size, theme, reducedMotion: true });
          draw(all);
          drawFlat(all, pen, ratio, pose.yaw);
          Object.assign(pen, { lineWidth: 4, fillStyle: '#ffcc73', strokeStyle: 'rgb(0 0 0 / .5)' });
          for (const one of now.current.spots) if (placed(one)) {
            pen.beginPath();
            pen.arc(point[0] * ratio, point[1] * ratio, 4.5 * ratio, 0, 7);
            pen.stroke();
            pen.fill();
          }
        };
      }
      watch.observe(root.current!);
      watch.observe(root.current!.querySelector('.g-bench-free')!);
    };
    start();
    return () => {
      gone = true;
      watch.disconnect();
      cancelAnimationFrame(frame);
      renderer?.dispose();
      // The browser keeps a few of them only, and would take back that of the page.
      element.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);
  useEffect(() => eye.current?.show());

  const grip = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  return (
    <div
      ref={root}
      class="g-bench-view"
      role="group"
      aria-label={props.label}
      tabIndex={0}
      onKeyDown={(event) => {
        const by = KEYS[event.key as keyof typeof KEYS];
        if (!by) return;
        event.preventDefault();
        event.stopPropagation();
        props.onKey(by);
      }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        grip.current = { x: event.clientX, y: event.clientY, moved: false };
      }}
      onPointerMove={({ clientX, clientY }) => {
        const { current } = grip;
        if (!current || (!current.moved && Math.hypot(clientX - current.x, clientY - current.y) < 8)) return;
        eye.current?.drag(clientX - current.x, clientY - current.y);
        grip.current = { x: clientX, y: clientY, moved: true };
      }}
      onPointerUp={(event) => {
        const { current } = grip;
        grip.current = null;
        if (!current || current.moved) return;
        const box = event.currentTarget.getBoundingClientRect();
        const spot = eye.current?.touch(event.clientX - box.left, event.clientY - box.top);
        if (spot) props.onSpot(spot);
      }}
      onPointerCancel={() => {
        grip.current = null;
      }}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <div class="g-bench-free" />
    </div>
  );
}
