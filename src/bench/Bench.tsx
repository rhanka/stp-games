/**
 * The bench: one thing under the lamp, that is turned, opened, and put together with another. A finger turns it and touches it; the buttons do the same, with words for each face.
 * The state belongs to the page. When 3D does not start, the same things are seen in still pictures, one for each face.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { spoken } from '../core/i18n';
import type { Theme } from '../gl/types';
import { GLRenderer } from '../gl/renderer';
import { project } from '../gl3d/picking';
import type { SceneRenderer } from '../gl3d/renderer';
import type { Mood } from '../gl3d/moods';
import { createStageCamera, fitPose, type Pose } from '../gl3d/stage';
import type { Lamp, MutableVec3, Renderer3D, Vec3 } from '../gl3d/types';
import { faceAt, type Held, spotsOf, type Spot, type Thing, turned } from './bench';
import './bench.css';

export interface BenchLook<S> {
  readonly mood: Mood;
  /** Where each part is, from 0 to 1: it glides there. */
  places(state: S): readonly number[];
  draw(r3: Renderer3D, thing: string, places: readonly number[]): void;
  lamps(thing: string, places: readonly number[]): readonly Lamp[];
}
interface BenchProps<S> {
  readonly things: readonly Thing<S>[];
  readonly look: BenchLook<S>;
  readonly held: Held<S>;
  readonly theme: Theme;
  /** Undefined: no 3D. */
  readonly scene?: typeof SceneRenderer;
  /** What is in the hand, in words. */
  readonly hand: string;
  onHeld(held: Held<S>): void;
}

const texts = {
  left: { fr: 'Tourner à gauche', en: 'Turn left' }, right: { fr: 'Tourner à droite', en: 'Turn right' }, top: { fr: 'Dessus', en: 'Top' }, front: { fr: 'De face', en: 'Front' },
  bench: { fr: 'Sur l’établi', en: 'On the bench' }, touch: { fr: 'Ce qui se touche', en: 'What can be touched' },
};
const LENS = 0.085;
/** Seconds for the eye to go to a face, and for a part to come out. */
const [TURN, PART] = [0.45, 0.8];
const REACH = 40;
const ease = (t: number) => t * t * (3 - 2 * t);

export function Bench<S>({ things, look, held, theme, scene, hand, onHeld }: BenchProps<S>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [says, setSays] = useState('');
  const thing = things[held.thing];
  const face = thing.faces[held.face];
  const spots = spotsOf(thing, held.face, held.state);
  const now = useRef({ held, spots });
  now.current = { held, spots };
  const eye = useRef<{ show(): void; touch(x: number, y: number): Spot<S> | null; drag(dx: number, dy: number): void } | null>(null);

  const act = (spot: Spot<S>) => {
    const { state, says: words } = spot.act(held.state);
    setSays(spoken(words));
    if (state !== held.state) onHeld({ ...held, state });
  };
  const show = (next: Partial<Held<S>>) => {
    setSays('');
    onHeld({ ...held, ...next });
  };

  useEffect(() => {
    const element = canvas.current!;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const size = { width: 1, height: 1 };
    const pose: Pose = { yaw: 0, pitch: 0, lens: LENS, scale: 1, x: 0, y: 0 };
    const from = { yaw: 0, pitch: 0, at: 1 };
    let camera = createStageCamera(size, pose);
    let places = look.places(now.current.held.state);
    let seen = -1;
    let turnedBy = '';
    let frame = 0;
    let last = 0;
    let flat: ((draw: (r3: Renderer3D) => void) => void) | null = null;
    let renderer: GLRenderer | null = null;
    const point: MutableVec3 = [0, 0, 0];
    const current = () => things[now.current.held.thing];

    const corners = ([w, h, d]: Vec3): Vec3[] => [-w, w].flatMap((x) => [0, h].flatMap((y) => [-d, d].map((z): Vec3 => [x, y, z])));
    const draw3d = (r3: Renderer3D) => {
      const { id } = current();
      r3.begin(camera, { mood: look.mood, follows: true, stage: { min: [-4, -0.4, -4], max: [4, 3.4, 4] }, lamps: look.lamps(id, places) });
      look.draw(r3, id, places);
    };
    const place = (spot: Spot<S>) => project(camera, ...spot.at, point) && point;
    const paint = () => {
      const [w, , d] = current().size;
      const round = Math.hypot(w, d) * 0.9;
      // The same size at every turn: it does not breathe.
      fitPose(pose, corners([round, current().size[1], round * 0.6]), { x: 12, y: 14, width: size.width - 24, height: size.height - 34 });
      camera = createStageCamera(size, pose);
      if (flat) return flat(draw3d);
      renderer?.frame((r) => {
        if (from.at < 1) return;
        for (const spot of now.current.spots) if (place(spot)) {
          r.circle(point[0], point[1], 7, [0, 0, 0, 0.4]);
          r.circle(point[0], point[1], 4.5, [1, 0.8, 0.45, 1]);
        }
      }, draw3d);
    };
    const step = (time: number) => {
      const dt = still.matches || flat ? 9 : Math.min(0.05, (time - (last || time)) / 1000);
      last = time;
      const { faces } = current();
      const goal = faces[now.current.held.face];
      if (from.at < 1) {
        from.at = Math.min(1, from.at + dt / TURN);
        const t = ease(from.at);
        // The short way around.
        const way = Math.atan2(Math.sin(goal.yaw - from.yaw), Math.cos(goal.yaw - from.yaw));
        pose.yaw = from.yaw + way * t;
        pose.pitch = from.pitch + (goal.pitch - from.pitch) * t;
      }
      const to = look.places(now.current.held.state);
      places = places.map((value, i) => (value < to[i] ? Math.min(to[i], value + dt / PART) : to[i]));
      paint();
      const moving = from.at < 1 || places.some((value, i) => value !== to[i]);
      frame = moving ? requestAnimationFrame(step) : 0;
      if (!moving) last = 0;
    };
    const wake = () => {
      frame ||= requestAnimationFrame(step);
    };
    const goTo = () => {
      from.yaw = pose.yaw;
      from.pitch = pose.pitch;
      from.at = 0;
    };
    eye.current = {
      show() {
        const { thing: at, face: side } = now.current.held;
        const key = `${at}:${side}`;
        if (at !== seen) { // another thing comes under the lamp: nothing glides
          seen = at;
          const goal = current().faces[side];
          Object.assign(pose, { yaw: goal.yaw, pitch: goal.pitch });
          from.at = 1;
        } else if (key !== turnedBy) goTo();
        turnedBy = key;
        wake();
      },
      touch(x, y) {
        let best: Spot<S> | null = null;
        let nearest = REACH;
        for (const spot of now.current.spots) if (place(spot)) {
          const far = Math.hypot(point[0] - x, point[1] - y);
          if (far < nearest) [best, nearest] = [spot, far];
        }
        return best;
      },
      drag(dx, dy) {
        if (flat) return;
        from.at = 1;
        pose.yaw -= dx * 0.011;
        pose.pitch = Math.min(1.3, Math.max(0.1, pose.pitch + dy * 0.008));
        const side = faceAt(current(), pose.yaw, pose.pitch);
        if (side !== now.current.held.face) {
          turnedBy = `${now.current.held.thing}:${side}`;
          setSays('');
          onHeld({ ...now.current.held, face: side });
        }
        wake();
      },
    };
    const start = async () => {
      if (scene) try {
        renderer = new GLRenderer(element, { view: size, theme, reducedMotion: still.matches, scene, onLost() {}, onRestore: wake });
      } catch (error) {
        console.error(error);
      }
      if (!renderer) {
        const [{ drawFlat }, { Scene }] = await Promise.all([import('./flat'), import('../gl3d/scene')]);
        // The first canvas may already belong to WebGL.
        const page = element.cloneNode() as HTMLCanvasElement;
        element.after(page);
        element.hidden = true;
        flat = (draw) => {
          const ratio = 1.5;
          [page.width, page.height] = [Math.round(size.width * ratio), Math.round(size.height * ratio)];
          const all = new Scene({ view: size, theme, reducedMotion: true });
          draw(all);
          const pen = page.getContext('2d')!;
          drawFlat(all, pen, ratio, pose.yaw);
          pen.lineWidth = 4;
          pen.fillStyle = '#ffcc73';
          pen.strokeStyle = 'rgb(0 0 0 / .5)';
          for (const spot of now.current.spots) if (place(spot)) {
            pen.beginPath();
            pen.arc(point[0] * ratio, point[1] * ratio, 4.5 * ratio, 0, 7);
            pen.stroke();
            pen.fill();
          }
        };
        from.at = 1;
      }
      fit();
    };
    const fit = () => {
      const box = element.parentElement!.getBoundingClientRect();
      Object.assign(size, { width: Math.round(box.width), height: Math.round(box.height) });
      renderer?.setView(size);
      renderer?.resize(size.width, size.height, Math.min(devicePixelRatio, 2));
      wake();
    };
    const watch = new ResizeObserver(fit);
    eye.current.show();
    void start().then(() => watch.observe(element.parentElement!));
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
      renderer?.dispose();
    };
  }, []);
  useEffect(() => eye.current?.show(), [held]);

  const grip = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const turn = (by: number) => show({ face: turned(thing, held.face, by) });
  const above = thing.faces.length - 1;
  const up = () => show({ face: held.face === above ? 0 : above });
  return (
    <section
      class="g-bench"
      aria-label={spoken(texts.bench)}
      onKeyDown={(event) => {
        const run = { ArrowLeft: () => turn(-1), ArrowRight: () => turn(1), ArrowUp: () => held.face !== above && up(), ArrowDown: () => held.face === above && up() }[event.key];
        if (!run) return;
        event.preventDefault();
        run();
      }}
    >
      <div
        class="g-bench-view"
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
          if (spot) act(spot);
        }}
        onPointerCancel={() => {
          grip.current = null;
        }}
      >
        <canvas ref={canvas} aria-hidden="true" />
      </div>
      <div class="g-bench-words">
        <div class="g-bench-turn">
          <button type="button" aria-label={spoken(texts.left)} onClick={() => turn(-1)}>‹</button>
          <strong>{spoken(face.name)}</strong>
          <button type="button" aria-label={spoken(texts.right)} onClick={() => turn(1)}>›</button>
          <button type="button" onClick={up}>{spoken(held.face === above ? texts.front : texts.top)}</button>
        </div>
        <p role="status">{says || <><span class="g-bench-hidden">{spoken(face.name)}. </span>{spoken(face.tells(held.state))}</>}</p>
        <div class="g-bench-spots" role="group" aria-label={spoken(texts.touch)}>
          {spots.map((spot) => <button key={spot.id} type="button" onClick={() => act(spot)}>{spoken(spot.name)}</button>)}
        </div>
        <div class="g-bench-things" role="group" aria-label={spoken(texts.bench)}>
          {things.map((one, i) => <button key={one.id} type="button" aria-pressed={i === held.thing} onClick={() => i !== held.thing && show({ thing: i, face: 0 })}>{spoken(one.name)}</button>)}
          {hand && <span class="g-bench-hand">{hand}</span>}
        </div>
      </div>
    </section>
  );
}
