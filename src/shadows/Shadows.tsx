/**
 * A wall, a lamp and things to turn until their shadows draw a shape. By itself: it knows neither the story nor the rules around it.
 * The page keeps the pose and gives it back. A shape found puts the things at their place, and `onFound` comes once: when the hand lets go or a key is
 * pressed, never while a finger is moving.
 */
import type { TargetedPointerEvent } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import { spoken } from '../core/i18n';
import { foundFrom, match, pathOf, type Pose, seenFrom, shadowsOf, type Stage, type Thing, TURNS } from './shadow';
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
/** Where a thing is looked at from, in its own box. */
const EYE = [0, 150, 420] as const;
/** All of a thing, whatever its turn. */
function boxOf({ solids }: Thing) {
  const points = solids.flatMap((solid) => solid.points);
  const [wide, high] = [Math.max(...points.map(([x, , z]) => Math.hypot(x, z))) * 1.15 + 3, Math.max(...points.map(([, y]) => y)) * 1.1 + 8];
  return { wide, view: `${-wide} ${-high} ${wide * 2} ${high + wide * 0.42 + 2}` };
}
const shade = (tone: number) => `hsl(28 34% ${Math.round(24 + tone * 46)}%)`;

export function Shadows({ stage, pose, onPose, onFound }: ShadowsProps) {
  const { things, wall, lamp } = stage;
  /** Of the thing under the finger, in steps, not told yet. */
  const [slip, setSlip] = useState<{ index: number; by: number } | null>(null);
  const grip = useRef<{ x: number; moved: boolean } | null>(null);
  const shape = useMemo(() => pathOf(shadowsOf(stage, stage.goal)), [stage]);
  const boxes = useMemo(() => things.map(boxOf), [things]);
  const now = useMemo(() => match(stage, pose), [stage, pose]);
  const shown: Pose = slip ? { ...pose, turns: pose.turns.map((turn, i) => (i === slip.index ? turn + slip.by : turn)) } : pose;

  const go = (next: Pose) => {
    if (now.exact) return; // it stays on the wall
    const found = foundFrom(stage, next);
    onPose(found ?? next);
    if (found) onFound?.();
  };
  const turn = (index: number, by: number) => go({ ...pose, turns: pose.turns.map((old, i) => (i === index ? (old + by + TURNS * 8) % TURNS : old)) });
  const drop = (event: TargetedPointerEvent<HTMLElement>, index: number) => {
    const { current } = grip;
    grip.current = null;
    setSlip(null);
    if (!current) return;
    // A touch turns it by one step.
    const by = current.moved ? Math.round((current.x - event.clientX) / DRAG) : -1;
    if (by) turn(index, by);
  };

  return (
    <div class={now.exact ? 'g-shadows g-shadows-found' : 'g-shadows'}>
      <svg class="g-shadow-wall" viewBox={`${wall.left} ${-wall.bottom - wall.height} ${wall.width} ${wall.height}`} aria-hidden="true">
        <path class="g-shape-edge" d={shape} />
        <path class="g-shape" d={shape} />
        <path class="g-shadow" d={pathOf(shadowsOf(stage, shown))} />
      </svg>
      <p class="g-shadow-says" role="status">{now.exact ? texts.found(spoken(stage.shape)) : texts.fills(Math.round(now.share * 100), now.empty, now.beyond)}</p>
      <div class="g-shadow-things">
        {things.map((thing, index) => (
          <div
            key={thing.id}
            class="g-shadow-thing"
            role="slider"
            tabIndex={0}
            aria-label={spoken(thing.name)}
            aria-valuemin={0}
            aria-valuemax={TURNS - 1}
            aria-valuenow={pose.turns[index]}
            aria-valuetext={texts.thing(spoken(thing.faces[pose.turns[index]]), sizeOf(stage, pose), now.covers[index])}
            onKeyDown={(event) => {
              const by = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[event.key];
              if (!by) return;
              event.preventDefault();
              event.stopPropagation(); // the arrows of a game are not for it
              turn(index, by);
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
              if (current.moved) setSlip({ index, by });
            }}
            onPointerUp={(event) => drop(event, index)}
            onPointerCancel={() => {
              grip.current = null;
              setSlip(null);
            }}
          >
            <svg viewBox={boxes[index].view} aria-hidden="true">
              <ellipse class="g-shadow-table" cy={boxes[index].wide * 0.1} rx={boxes[index].wide} ry={boxes[index].wide * 0.32} />
              {seenFrom(EYE, { solids: thing.solids, at: [0, 0, 0] }, shown.turns[index]).map(({ outline, tone }, i) => <path key={i} d={pathOf([outline])} fill={shade(tone)} />)}
            </svg>
            <span aria-hidden="true">{spoken(thing.name)}</span>
          </div>
        ))}
      </div>
      <label class="g-shadow-lamp">
        <span>{texts.lamp}</span>
        <input
          type="range"
          min={0}
          max={lamp.far.length - 1}
          step={1}
          value={pose.lamp}
          aria-valuetext={texts.far(sizeOf(stage, pose))}
          onKeyDown={(event) => event.stopPropagation()}
          onInput={(event) => go({ ...pose, lamp: Number(event.currentTarget.value) })}
        />
        <span class="g-shadow-ends" aria-hidden="true"><span>{texts.near}</span><span>{texts.away}</span></span>
      </label>
    </div>
  );
}

/** From 0, the largest shadows, to the smallest. */
const sizeOf = ({ lamp }: Stage, pose: Pose) => pose.lamp / (lamp.far.length - 1);
