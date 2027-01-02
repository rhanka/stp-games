import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import type { Age } from '../core/ages';
import type { GameModule, GameOption } from '../core/contract';
import { optionApplies } from '../core/options';
import { GLRenderer } from '../gl/renderer';
import { readTheme } from '../gl/theme';
import { TurntableRig } from '../gl3d/turntable';
import { dressed, lightOf } from './ageLook';
import { showcaseFrames } from './showcaseFrames';
import { showcaseMotion } from './showcaseMotion';
import { dark } from './colorMode';
import { FlatCanvas } from './FlatCanvas';
import { failed3D } from './openView';
import { texts } from './startTexts';
import { isLevel, planStart } from './startPlan';
import { Icon, StarIcon } from './theme/Icon';
import './theme/showcase.css';

export { FlatCanvas };

interface Props {
  module: GameModule;
  age: Age;
  options: Readonly<Record<string, string>>;
  choose(id: string, value: string): void;
}

/** One native radio per picture. The page owns both the form and the single submit button. */
export function Showcase({ module, age, options, choose }: Props) {
  const spec = module.meta.showcase!;
  const view = useMemo(() => module.createShowcase!(), [module]);
  const rig = useMemo(() => new TurntableRig(spec), [spec]);
  const all = module.meta.options!;
  const plan = planStart(module.meta, options);
  const inspector = all.filter(o => spec.rows?.includes(o.id) && (optionApplies(o, options) || (plan.waiting && plan.level === o)));
  const rows = inspector.map(o => o.id).join(',');
  const item = all.find((o) => o.id === spec.option)!;
  const { value: selected, credits } = view.describe(options, age);
  const index = item.choices.findIndex((c) => c.value === selected);
  const next = (step: number) => item.choices[(index + step + item.choices.length) % item.choices.length];
  const change = (step: number) => choose(item.id, next(step).value);
  const current = useRef({ index, options });
  current.current = { index, options };
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLCanvasElement>(null);
  const solid = !!module.scene && options.vue !== '2d' && !failed3D.value;
  const theme = useMemo(() => dressed(readTheme(dark.peek())), [lightOf()]);
  const light = useRef(theme);
  light.current = theme;
  const redraw = useRef(() => {});
  const cancelTurn = (e: PointerEvent) => {
    rig.cancel(e.pointerId);
    redraw.current();
  };

  useLayoutEffect(() => () => view.dispose?.(), [view]);
  useLayoutEffect(() => {
    const canvas = stage.current!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const fallback = () => {
      failed3D.value = true;
    };
    let renderer: GLRenderer | FlatCanvas;
    let last = 0;
    let direction = 1;
    let shown = current.current;
    const advance = showcaseMotion(shown.index, item.choices.length);
    const fit = () => {
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return false;
      direction = getComputedStyle(canvas).direction === 'rtl' ? -1 : 1;
      renderer.setView({ width, height });
      renderer.resize(width, height, Math.min(2, window.devicePixelRatio || 1));
      return true;
    };
    const draw = (now: number) => {
      renderer.theme = light.current;
      const reduced = motion.matches;
      renderer.reducedMotion = reduced;
      if (solid) rig.step(last ? Math.min((now - last) / 1000, 0.08) : 0, reduced);
      last = now;
      const frame = advance(current.current.index, now, reduced || !solid, direction);
      if (frame.index === current.current.index) shown = current.current;
      const pose = { ...frame.pose, angle: rig.angle + frame.pose.angle };
      if (renderer instanceof FlatCanvas) renderer.frame(r => view.draw2d(r, shown.options, pose.angle));
      else renderer.frame(() => {}, r => view.draw3d(r, shown.options, pose));
      return !reduced && solid && (rig.moving || frame.moving);
    };
    const frames = showcaseFrames(requestAnimationFrame, cancelAnimationFrame, fit, draw, fallback);
    const init = { theme: light.current, view: { width: 1, height: 1 }, reducedMotion: motion.matches };
    if (solid) {
      try {
        renderer = new GLRenderer(canvas, { ...init, scene: module.scene, onLost: frames.onLost, onRestore: frames.onRestore });
      } catch {
        fallback();
        return;
      }
    } else renderer = new FlatCanvas(canvas, init);
    redraw.current = frames.ask;
    const stopChanges = view.changed?.subscribe(frames.ask);
    let onScreen = false;
    const visibility = () => frames.visible(onScreen && !document.hidden);
    const intersection = new IntersectionObserver(entries => {
      onScreen = entries[entries.length - 1].isIntersecting;
      visibility();
    });
    intersection.observe(canvas);
    const observer = new ResizeObserver(frames.resize);
    observer.observe(canvas);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('resize', frames.resize);
    motion.addEventListener('change', frames.ask);
    return () => {
      redraw.current = () => {};
      stopChanges?.();
      observer.disconnect();
      intersection.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('resize', frames.resize);
      motion.removeEventListener('change', frames.ask);
      frames.visible(false);
      renderer.dispose();
    };
  }, [solid, module, rig, view, item.choices.length]);

  useLayoutEffect(() => redraw.current(), [options, theme]);

  useLayoutEffect(() => {
    const pictures = root.current!.querySelectorAll<HTMLCanvasElement>('canvas[data-row]');
    const paint = () => {
      for (const canvas of pictures) {
        const width = canvas.clientWidth,
          height = canvas.clientHeight;
        if (!width || !height) continue;
        const flat = new FlatCanvas(canvas, { view: { width, height }, theme, reducedMotion: true });
        flat.resize(width, height, 2);
        view.drawChoice?.(flat, canvas.dataset.row!, canvas.dataset.value!);
      }
    };
    const observer = new ResizeObserver(paint);
    pictures.forEach((canvas) => observer.observe(canvas));
    return () => observer.disconnect();
  }, [view, theme, rows]);

  useLayoutEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey ||
        e.target instanceof Element && e.target.closest('input, .g-model-credits')) return;
      const form = root.current!.closest('form')!;
      const bare = e.target === document.body;
      if (!bare && !root.current!.contains(e.target as Node)) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        change(e.key === 'ArrowLeft' ? -1 : 1);
      } else if (bare && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        form.requestSubmit();
      }
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [index, choose]);

  const row = (option: GameOption, kind: string, waiting = false, labelled = false) => (
    <fieldset class={kind} disabled={waiting} key={option.id}>
      <legend class={labelled ? 'g-row-label' : 'visually-hidden'}>{waiting ? texts.eachInTurn : option.label}</legend>
      {option.choices.map(({ value, label }, i) => (
        <label class="g-choice" key={value}>
          <input
            type="radio"
            name={option.id}
            aria-label={label}
            value={value}
            checked={options[option.id] === value}
            onChange={() => choose(option.id, value)}
          />
          <span class="g-chip">
            {isLevel(option) ? (
              Array.from({ length: i + 1 }, (_, j) => <StarIcon key={j} />)
            ) : view.drawChoice ? (
              <canvas aria-hidden="true" data-row={option.id} data-value={value} />
            ) : (
              label
            )}
            <span class="g-tick" aria-hidden="true">
              <Icon name="check" />
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
  const paint = all.find((o) => o.id === spec.paintOption);
  const color = paint?.choices.find(c => c.value === options[paint.id])?.label;
  return (
    <div class="g-showcase" ref={root}>
      <div class="g-stand">
        <canvas
          key={String(solid)}
          ref={stage}
          role="img"
          aria-label={[item.choices[index].label, color].filter(Boolean).join(', ')}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            rig.down(e.clientX, e.timeStamp, e.clientY, e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            rig.move(e.clientX, e.timeStamp, e.clientY, e.pointerId);
            redraw.current();
          }}
          onPointerUp={(e) => {
            if (!e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const step = rig.release(e.clientX, e.timeStamp, e.clientY, e.pointerId);
            if (step) change(step);
            redraw.current();
          }}
          onPointerCancel={cancelTurn}
          onLostPointerCapture={cancelTurn}
        />
        {[-1, 1].map((step) => (
          <button key={step} type="button" class="g-round g-pick" aria-label={`${step < 0 ? texts.previous : texts.next} · ${next(step).label}`} onClick={() => change(step)}>
            <Icon name={step < 0 ? 'back' : 'next'} />
          </button>
        ))}
      </div>
      {credits && <details class="g-model-credits">
        <summary>{texts.modelCredits}</summary>
        <div class="g-model-credit-list">
          {credits.map(({ role, title, by, source, author, licence, changes }) => (
            <p key={role}>
              <strong>{role}</strong> · “{title}” {by} <a href={source} target="_blank" rel="noreferrer">{author}</a>
              {', '}<a href={licence} target="_blank" rel="noreferrer">CC BY 4.0</a> · {changes}
            </p>
          ))}
        </div>
      </details>}
      {row(item, 'g-items')}
      {paint && row(paint, 'g-paints')}
      <div class="g-inspect">
        {inspector.map(o => row(o, isLevel(o) ? 'g-pace' : 'g-places', plan.waiting && plan.level === o, spec.labelRows))}
      </div>
    </div>
  );
}
