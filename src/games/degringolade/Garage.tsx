import { effect } from '@preact/signals';
import { KART_MODELS } from './ways';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GameOption } from '../../core/contract';
import { GLRenderer } from '../../gl/renderer';
import { readTheme } from '../../gl/theme';
import { createPerspectiveCamera, type CameraRig } from '../../gl3d/camera';
import { ScaledRenderer } from '../../gl3d/scaled';
import { showcaseFrames } from '../../shell/showcaseFrames';
import { drawWorkshopKart } from './kartMachines';
import { KARTS, type KartId, type PilotId } from './state';
import { texts } from './texts';
import './garage.css';

const rearQuarter = 0.62;
const stats = (['top', 'push', 'turn', 'mass', 'charge'] as const).map((id, index) => {
  const values = Object.values(KARTS).map(kart => kart[id]);
  return { id, label: texts.gauges[index], min: Math.min(...values), max: Math.max(...values) };
});

const profiles: Record<KartId, string> = {
  frelon: 'M4 5l7 10h10l7-10M16 15v9m-7-8H6m17 0h3',
  bulldog: 'M3 10h26M6 5v10m20-10v10M9 10v12h14V10',
  lame: 'M6 4h20v19H6zM11 14a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
  comete: 'M6 12h20a10 9 0 0 1-20 0Zm0-4 17-5m-9 18-3 5m7-5 3 5',
};

function Profile({ id }: { id: KartId }) {
  return <svg width="40" height="30" viewBox="0 0 32 28" aria-hidden="true">
    <path d={profiles[id]} fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
  </svg>;
}

export function Garage({ option, options, value, onChange, tick }: { option: GameOption; options: Readonly<Record<string, string>>; value: string; onChange(value: string): void; tick: ComponentChildren }) {
  const id = value as KartId;
  const canvas = useRef<HTMLCanvasElement>(null);
  const turn = useRef(rearQuarter);
  const pilot = options.pilote as PilotId;
  const selected = useRef({ id, pilot });
  const draw = useRef(() => {});
  const [flat, setFlat] = useState(false);
  const [motionPreference] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)'));
  const pointer = useRef(-1);
  const lastX = useRef(0);
  const label = texts.karts[id];

  useLayoutEffect(() => {
    selected.current = { id, pilot };
    turn.current = rearQuarter;
    draw.current();
  }, [id, pilot]);

  useLayoutEffect(() => {
    if (flat) return;
    const stage = canvas.current!;
    let renderer: GLRenderer;
    let camera: CameraRig;
    let last = 0;
    let first = true;
    const color = window.matchMedia('(prefers-color-scheme: dark)');
    let theme: ReturnType<typeof readTheme>;
    const frames = showcaseFrames(requestAnimationFrame, cancelAnimationFrame, () => {
      const view = { width: stage.clientWidth, height: stage.clientHeight };
      if (!view.width || !view.height) return false;
      renderer.setView(view);
      renderer.resize(view.width, view.height, Math.min(2, window.devicePixelRatio || 1));
      camera = createPerspectiveCamera(view, { target: [0, 0.81, 0], distance: Math.max(5.3, 6.4 * view.height / view.width), pitch: 0.31, fov: 0.59 });
      return true;
    }, now => {
      const reduced = motionPreference.matches;
      if (last && !reduced && !stage.hasPointerCapture(pointer.current)) turn.current += Math.min(now - last, 50) * 0.00035;
      last = now;
      renderer.theme = theme;
      renderer.reducedMotion = reduced;
      renderer.frame(() => {}, r => {
        const { id: kart, pilot } = selected.current;
        r.begin(camera, { whole: true, background: theme.surface });
        r.push();
        r.rotateY(turn.current);
        r.shadow(0, 0, 0, 2.7, 3.5);
        const models = first ? undefined : KART_MODELS.peek();
        models?.prepare(kart, r, pilot);
        if (!models?.garage(r, kart, pilot)) drawWorkshopKart(r, kart, pilot, { action: 'rest', age: 0, clock: 0 }, true, false);
        r.pop();
      });
      if (first) { first = false; return true; }
      return !reduced;
    }, () => setFlat(true));
    try {
      theme = readTheme(color.matches);
      renderer = new GLRenderer(stage, { theme, view: { width: 1, height: 1 }, reducedMotion: motionPreference.matches,
        scene: ScaledRenderer, onLost: frames.onLost, onRestore: frames.onRestore });
    } catch {
      setFlat(true);
      return;
    }
    draw.current = frames.ask;
    const stop = effect(() => {
      const models = KART_MODELS.value;
      frames.ask();
      return models?.watch(frames.ask);
    });
    const resize = new ResizeObserver(frames.resize);
    resize.observe(stage);
    const visible = new IntersectionObserver(([entry]) => frames.visible(entry.isIntersecting));
    visible.observe(stage);
    const recolor = () => { theme = readTheme(color.matches); frames.ask(); };
    const motion = () => { turn.current = rearQuarter; last = 0; frames.ask(); };
    color.addEventListener('change', recolor);
    motionPreference.addEventListener('change', motion);
    return () => {
      stop();
      draw.current = () => {};
      frames.visible(false);
      resize.disconnect();
      visible.disconnect();
      color.removeEventListener('change', recolor);
      motionPreference.removeEventListener('change', motion);
      renderer.dispose();
    };
  }, [flat, motionPreference]);

  return (
    <div class="kart-garage">
      <div class="kart-stage" role="img" aria-label={label}>
        {flat ? <Profile id={id} /> : <canvas ref={canvas} aria-hidden="true"
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            pointer.current = event.pointerId;
            lastX.current = event.clientX;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            // Not movementX: it is 0 or in device pixels in some browsers.
            turn.current += (event.clientX - lastX.current) * 0.014;
            lastX.current = event.clientX;
            draw.current();
          }}
        />}
      </div>
      <div class="kart-details">
        <div role="status">
          <h2>{label} {id === 'frelon' && <small>{texts.easy}</small>}</h2>
          <p>{texts.handling[id]}</p>
        </div>
        {stats.map(({ id: stat, label, min, max }) => {
          const score = 1 + Math.round(4 * (KARTS[id][stat] - min) / (max - min));
          return <div class="kart-gauge" key={stat}>
            <span>{label}</span>
            <span role="meter" aria-label={label} aria-valuemin={1} aria-valuemax={5} aria-valuenow={score}>
              {Array.from({ length: 5 }, (_, i) => <i class={i < score ? 'filled' : undefined} key={i} />)}
            </span>
          </div>;
        })}
      </div>
      <fieldset class="kart-options">
        <legend class="visually-hidden">{option.label}</legend>
        {option.choices.map(choice => (
          <label class="g-choice g-pick" key={choice.value}>
            <input type="radio" name={option.id} value={choice.value} checked={choice.value === value} onChange={() => onChange(choice.value)} />
            <span class="g-chip">
              <Profile id={choice.value as KartId} />{choice.label}
              <span class="g-tick" aria-hidden="true">{tick}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </div>
  );
}
