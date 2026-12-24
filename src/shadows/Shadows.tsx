/**
 * A wall, one or two lamps, and things to move until their shadows draw a shape. By itself: it knows neither the story nor the rules around it.
 * The page keeps the pose and gives it back. A shape found puts the things at their place, and `onFound` comes once: when the hand lets go or a key is
 * pressed, never while a finger is moving. After each gesture, words say what the shadow has become, whether it is nearer, and where some is missing.
 */
import type { TargetedPointerEvent } from 'preact';
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { spoken } from '../core/i18n';
import { type Control, foundFrom, match, moved, pathOf, type Pose, seenFrom, shadowsOf, type Solid, type Stage } from './shadow';
import './shadows.css';
import { texts } from './texts';

export interface ShadowsProps {
  readonly stage: Stage;
  readonly pose: Pose;
  onPose(pose: Pose): void;
  onFound?(): void;
}

/** Pixels of the finger for one step of a turn. */
const DRAG = 26;
/** Seconds for a shadow to go where a slide sends it. */
const GLIDE = 0.2;
/** Where a thing in the hand is looked at from. */
const EYE = [0, 150, 420] as const;
const shade = (tone: number) => `hsl(28 34% ${Math.round(24 + tone * 46)}%)`;
const percent = (share: number) => Math.round(share * 100);

/** A thing in the hand: all of it, whatever its turn. */
function Held({ solids, turn = 0 }: { solids: readonly Solid[]; turn?: number }) {
  const { wide, view } = useMemo(() => {
    const points = solids.flatMap((solid) => solid.points);
    const [wide, high, low] = [Math.max(...points.map(([x, , z]) => Math.hypot(x, z))) * 1.15 + 3, Math.max(...points.map(([, y]) => y)) * 1.1 + 8, Math.max(0, ...points.map(([, y]) => -y)) * 1.15];
    return { wide, view: `${-wide} ${-high} ${wide * 2} ${high + low + wide * 0.42 + 2}` };
  }, [solids]);
  return (
    <svg viewBox={view} aria-hidden="true">
      <ellipse class="g-shadow-table" cy={wide * 0.1} rx={wide} ry={wide * 0.32} />
      {seenFrom(EYE, { solids, at: [0, 0, 0], turn }).map(({ outline, tone }, i) => <path key={i} d={pathOf([outline])} fill={shade(tone)} />)}
    </svg>
  );
}

/** The pose that is drawn: a slide takes a moment to arrive, unless motion is reduced. */
function useGlide({ controls }: Stage, pose: Pose): Pose {
  const [shown, setShown] = useState(pose);
  const last = useRef(pose);
  useEffect(() => {
    const from = last.current;
    if (from === pose) return;
    const show = (next: Pose) => setShown(last.current = next);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !controls.some(({ kind }, i) => kind === 'slide' && from[i] !== pose[i])) return show(pose);
    let frame = 0;
    let begin = 0;
    const step = (now: number) => {
      begin ||= now;
      const at = Math.min(1, (now - begin) / 1000 / GLIDE);
      if (at === 1) return show(pose);
      show(pose.map((to, i) => (controls[i].kind === 'slide' ? from[i] + (to - from[i]) * at : to)));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [pose]);
  return shown;
}

export function Shadows({ stage, pose, onPose, onFound }: ShadowsProps) {
  const { controls, wall } = stage;
  /** Of the thing under the finger, in steps, not told yet. */
  const [slip, setSlip] = useState<{ index: number; by: number } | null>(null);
  const [told, setTold] = useState<{ words: string; turn: number }>({ words: '', turn: 0 });
  const id = useId();
  const shape = useMemo(() => {
    const { painted = [], ...scene } = stage.scene(stage.goal);
    const lamps = shadowsOf(scene).map(pathOf);
    return { lamps, painted: pathOf(painted) };
  }, [stage]);
  const now = useMemo(() => match(stage, pose), [stage, pose]);
  const glide = useGlide(stage, pose);
  const shown = slip ? pose.map((place, i) => (i === slip.index ? place + slip.by : place)) : glide;
  const scene = stage.scene(shown);
  const lamps = shadowsOf(scene).map(pathOf);
  const tell = (...words: string[]) => setTold(({ turn }) => ({ words: words.filter(Boolean).join(' '), turn: turn + 1 }));
  const rest = ({ empty, beyond } = now) => [empty ? texts.empty(empty) : '', beyond && beyond !== empty ? texts.beyond(beyond) : ''];

  const go = (next: Pose | null, index: number) => {
    if (now.exact || !next) return; // the shape stays on the wall
    const found = foundFrom(stage, next);
    onPose(found ?? next);
    if (found) {
      tell(texts.found(spoken(stage.shape)));
      onFound?.();
      return;
    }
    const then = match(stage, next);
    const by = percent(then.share) - percent(now.share);
    tell(spoken(stage.shade(next, index)), by > 0 ? texts.better : by < 0 ? texts.worse : texts.same, ...rest(then));
  };
  const place = (index: number, to: number) => {
    if (to !== pose[index]) go(moved(stage, pose, index, to - pose[index]), index);
  };
  /** One lamp: all of its shadow. Two: each one by itself, and what both cover. */
  const cast = (paths: readonly string[], kind: string, clip: string) => (paths.length < 2
    ? <path class={kind} d={paths[0]} />
    : (
      <>
        <clipPath id={clip}><path d={paths[1]} /></clipPath>
        <path class={kind} d={paths[0]} clip-path={`url(#${clip})`} />
      </>
    ));

  return (
    <div class={now.exact ? 'g-shadows g-shadows-found' : 'g-shadows'}>
      <svg class="g-shadow-wall" viewBox={`${wall.left} ${-wall.bottom - wall.height} ${wall.width} ${wall.height}`} aria-hidden="true">
        <defs>
          <pattern id={`${id}a`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><path class="g-shadow-first" d="M0 1.5H5" /></pattern>
          <pattern id={`${id}b`} width="6" height="6" patternUnits="userSpaceOnUse"><circle class="g-shadow-second" cx="3" cy="3" r="1.4" /></pattern>
          {shape.lamps.length > 1 && <filter id={`${id}e`} x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.8" /><feComposite in2="SourceAlpha" operator="out" result="edge" /><feFlood class="g-shape-flood" /><feComposite in2="edge" operator="in" /><feMerge><feMergeNode in="SourceGraphic" /><feMergeNode /></feMerge></filter>}
        </defs>
        {shape.lamps.length < 2 && <path class="g-shape-edge" d={shape.lamps[0] + shape.painted} />}
        <g filter={shape.lamps.length > 1 ? `url(#${id}e)` : undefined}>{cast(shape.lamps, 'g-shape', `${id}s`)}</g>
        {shape.painted && <path class="g-shadow-painted" d={shape.painted} />}
        {lamps.length > 1 && lamps.map((path, i) => <path key={i} d={path} fill={`url(#${id}${'ab'[i]})`} />)}
        {cast(lamps, 'g-shadow', `${id}d`)}
      </svg>
      <div class="g-shadow-words">
        <p class="g-shadow-part"><meter min={0} max={100} value={percent(now.share)} aria-hidden="true" /><span>{texts.filled(now.exact ? 100 : percent(now.share))}</span></p>
        <p class="g-shadow-says" role="status"><span key={told.turn}>{told.words || rest().join(' ')}</span></p>
        <div class="g-shadow-tells">
          <button type="button" onClick={() => tell(spoken(stage.outline))}>{texts.outline}</button>
          <button type="button" onClick={() => tell(...controls.map((_, i) => spoken(stage.shade(pose, i))).filter((words, i, all) => all.indexOf(words) === i), ...rest())}>{texts.shadow}</button>
        </div>
      </div>
      <div class="g-shadow-hands">
        {controls.map((control, index) => <Hand key={index} control={control} place={pose[index]} shown={shown[index]} under={slip?.index === index ? pose[index] + slip.by : null} go={(to) => place(index, to)} slip={(by) => setSlip(by === null ? null : { index, by })} />)}
      </div>
    </div>
  );
}

interface HandProps { control: Control; place: number; shown: number; under: number | null; go(place: number): void; slip(by: number | null): void }

function Hand(props: HandProps) {
  const { control: { kind, name, says, ends, draws = [] }, place, under, go, slip } = props;
  if (kind === 'turn') return <Turned {...props} />;
  if (kind === 'switch') return <button type="button" class="g-shadow-switch" onClick={() => go(1 - place)}>{draws[place] && <Held solids={draws[place]} />}<span>{spoken(says[place])}</span></button>;
  if (kind === 'pick') {
    return (
      <div class="g-shadow-picks" role="group" aria-label={spoken(name)}>
        {draws.map((solids, i) => <button key={i} type="button" class="g-shadow-thing" aria-pressed={place === i + 1} onClick={() => go(i + 1)}><Held solids={solids} /><span>{spoken(says[i + 1])}</span></button>)}
      </div>
    );
  }
  return (
    <label class="g-shadow-slide">
      {draws[0] && <Held solids={draws[0]} />}
      <span>{spoken(name)}</span>
      <input
        type="range"
        min={0}
        max={says.length - 1}
        step={1}
        value={under ?? place}
        aria-valuetext={spoken(says[place])}
        onKeyDown={(event) => event.stopPropagation()}
        onInput={(event) => slip(Number(event.currentTarget.value) - place)}
        onChange={(event) => {
          slip(null);
          go(Number(event.currentTarget.value));
        }}
        onPointerCancel={() => slip(null)}
      />
      {ends && <span class="g-shadow-ends" aria-hidden="true"><span>{spoken(ends[0])}</span><span>{spoken(ends[1])}</span></span>}
    </label>
  );
}

/** A thing that the finger turns, like a potter's wheel; a touch turns it by one step. */
function Turned({ control: { name, says, draws }, place, shown, go, slip }: HandProps) {
  const grip = useRef<{ x: number; moved: boolean } | null>(null);
  const drop = (event: TargetedPointerEvent<HTMLElement>) => {
    const { current } = grip;
    grip.current = null;
    slip(null);
    if (!current) return;
    const by = current.moved ? Math.round((current.x - event.clientX) / DRAG) : -1;
    if (by % says.length) go(place + by);
  };
  return (
    <div
      class="g-shadow-thing"
      role="slider"
      tabIndex={0}
      aria-label={spoken(name)}
      aria-valuemin={0}
      aria-valuemax={says.length - 1}
      aria-valuenow={place}
      aria-valuetext={spoken(says[place])}
      onKeyDown={(event) => {
        const by = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[event.key];
        if (!by) return;
        event.preventDefault();
        event.stopPropagation(); // the arrows of a game are not for it
        go(place + by);
      }}
      onPointerDown={(event) => {
        grip.current = { x: event.clientX, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const { current } = grip;
        if (!current) return;
        const by = (current.x - event.clientX) / DRAG;
        if (Math.abs(by) > 0.3) current.moved = true;
        if (current.moved) slip(by);
      }}
      onPointerUp={drop}
      onPointerCancel={() => {
        grip.current = null;
        slip(null);
      }}
    >
      <Held solids={draws![0]} turn={shown} />
      <span aria-hidden="true">{spoken(name)}</span>
    </div>
  );
}
