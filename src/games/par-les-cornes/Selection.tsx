import type { ComponentProps, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Carousel } from '../../carousel/Carousel';
import type { CarouselController } from '../../carousel/core';
import { previewTravel } from '../../carousel/pose';
import type { GameSelection } from '../../core/contract';
import { GLRenderer } from '../../gl/renderer';
import { readTheme } from '../../gl/theme';
import { FlatCanvas } from '../../shell/FlatCanvas';
import { showcaseFrames } from '../../shell/showcaseFrames';
import { Chips } from '../../shell/StartScene';
import { Icon } from '../../shell/theme/Icon';
import { coverPicture } from './picture';
import { RunRenderer } from './descent/render';
import { rigLoadFailed } from './descent/rigs';
import { courses, firstCourse, isCourse, levelOption, type Course } from './index';
import { isRider, RIDER_IDS, type RiderId } from './riders';
import { createShow } from './show';
import { texts } from './texts';
import './selection.css';

const riders = RIDER_IDS.map(id => ({ id, label: texts.riders[id] }));
const slopes = (Object.keys(courses) as Course[]).map(id => ({ id, label: texts.courses[id] }));

function RiderStage({ index, position, redraw, onFallback }: {
  index: number;
  position: RefObject<number>;
  redraw: RefObject<(() => void) | null>;
  onFallback: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const active = useRef(index);
  active.current = index;
  useLayoutEffect(() => {
    const stage = canvas.current!;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const travel = previewTravel();
    const show = createShow(undefined, true);
    let renderer: GLRenderer;
    const frames = showcaseFrames(requestAnimationFrame, cancelAnimationFrame, () => {
      const { clientWidth: width, clientHeight: height } = stage;
      if (!width || !height) return false;
      renderer.setView({ width, height });
      renderer.resize(width, height, Math.min(devicePixelRatio, Math.sqrt(165_000 / (width * height))));
      return true;
    }, now => {
      const calm = motion.matches;
      const { place, moving } = travel(calm ? active.current : position.current!, now, calm);
      const id = Math.round(place);
      const direction = getComputedStyle(stage).direction === 'rtl' ? -1 : 1;
      renderer.reducedMotion = calm;
      renderer.frame(() => {}, r => show.draw3d(r, { qui: RIDER_IDS[id] }, { angle: 0, place: (id - place) * direction, size: 1 }));
      return moving;
    }, onFallback);
    try {
      renderer = new GLRenderer(stage, {
        theme: readTheme(true), view: { width: 1, height: 1 }, reducedMotion: motion.matches, scene: RunRenderer,
        onSimple: onFallback, onLost: frames.onLost, onRestore: frames.onRestore,
      });
    } catch {
      show.dispose?.();
      onFallback();
      return;
    }
    redraw.current = frames.ask;
    const resize = new ResizeObserver(frames.resize);
    resize.observe(stage);
    const visible = () => frames.visible(!document.hidden);
    visible();
    document.addEventListener('visibilitychange', visible);
    motion.addEventListener('change', frames.ask);
    const stop = show.changed?.subscribe(frames.ask);
    return () => {
      redraw.current = null;
      frames.visible(false);
      resize.disconnect();
      stop?.();
      document.removeEventListener('visibilitychange', visible);
      motion.removeEventListener('change', frames.ask);
      show.dispose?.();
      renderer.dispose();
    };
  }, [position, redraw, onFallback]);
  useLayoutEffect(() => redraw.current?.(), [index, redraw]);
  return <canvas ref={canvas} class="cornes-stage" />;
}

function RiderPicture({ rider }: { rider: RiderId }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const r = new FlatCanvas(canvas.current!, { theme: readTheme(true), view: { width: 390, height: 620 }, reducedMotion: true });
    r.resize(390, 390, 1, { x: 0, y: -130, width: 390 });
    r.frame(picture => coverPicture(picture, rider));
  }, [rider]);
  return <canvas ref={canvas} class="cornes-picture" />;
}

export function Selection({ options, age, onClose, onStart }: ComponentProps<GameSelection['Panel']>) {
  const initial = RIDER_IDS.indexOf(isRider(options.qui) ? options.qui : 'sacha');
  const [index, setIndex] = useState(initial);
  const [course, setCourse] = useState(isCourse(options.piste) ? options.piste : firstCourse);
  const [level, setLevel] = useState(age === '7-10' ? levelOption.default : options.niveau ?? levelOption.default);
  const [flat, setFlat] = useState(options.vue === '2d');
  const riderCarousel = useRef<CarouselController | null>(null);
  const courseCarousel = useRef<CarouselController | null>(null);
  const position = useRef(initial);
  const redraw = useRef<(() => void) | null>(null);
  const fallback = useRef(() => setFlat(true)).current;
  const heading = useRef<HTMLHeadingElement>(null);
  const rider = RIDER_IDS[index];
  const usePicture = flat || rigLoadFailed.value;

  const confirm = () => {
    // Confirm the item whose name is announced, even if the track is still settling.
    const who = riderCarousel.current?.index ?? index;
    const where = courseCarousel.current?.index;
    riderCarousel.current?.go(who, 'instant');
    if (where !== undefined) courseCarousel.current?.go(where, 'instant');
    onStart({ ...options, qui: RIDER_IDS[who] ?? rider, piste: where === undefined ? course : slopes[where]?.id ?? course, niveau: level });
  };

  useLayoutEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [onClose]);

  return <main class="g-theme cornes-selection" aria-labelledby="cornes-choose">
    <header class="cornes-selection-head">
      <button type="button" class="g-round" onClick={onClose} aria-label={texts.back}><Icon name="back" /></button>
      <h1 id="cornes-choose" ref={heading} tabIndex={-1}>{texts.selection}</h1>
    </header>
    <section class="cornes-rider">
      <Carousel label={texts.rider} labels={texts.carousel} items={riders} dots index={initial} instant={usePicture} control={riderCarousel}
        onSettle={setIndex}
        onPosition={value => { position.current = value; redraw.current?.(); }}
        background={usePicture ? <RiderPicture rider={rider} /> : <RiderStage index={index} position={position} redraw={redraw} onFallback={fallback} />}
        details={<div class="cornes-rider-line"><h2>{texts.riders[rider]}</h2><p>{texts.riderLines[rider]}</p></div>}
      />
    </section>
    <section class="cornes-options">
      {slopes.length > 1 && <Carousel label={texts.course} labels={texts.carousel} index={slopes.findIndex(item => item.id === course)}
        control={courseCarousel}
        items={slopes.map(item => ({ ...item, content: <p>{item.label}</p> }))}
        onSettle={value => setCourse(slopes[value].id)} />}
      <Chips option={levelOption} value={level} onChange={setLevel} />
      <button type="button" class="g-play" data-round-confirm onClick={confirm}><Icon name="play" />{texts.play}</button>
    </section>
  </main>;
}
