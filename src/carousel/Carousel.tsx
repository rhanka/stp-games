import type { ComponentChildren, RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { createCarousel } from './core';
import type { CarouselController, CarouselOptions } from './core';
import './carousel.css';

export interface CarouselItem {
  id: string;
  label: string;
  content?: ComponentChildren;
  lockedReason?: string;
}

export interface CarouselProps extends CarouselOptions {
  label: string;
  items: readonly CarouselItem[];
  background?: ComponentChildren;
  details?: ComponentChildren;
  /** Starts at index again when the host switches to a different list. */
  listKey?: string;
  dots?: boolean;
  /** Lets the host snap the announced item before confirming it. */
  control?: RefObject<CarouselController | null>;
  labels?: {
    carousel: string;
    item: string;
    previous: string;
    next: string;
    position: (number: number, total: number) => string;
  };
}

const french = {
  carousel: 'carrousel',
  item: 'diapositive',
  previous: 'Précédent',
  next: 'Suivant',
  position: (number: number, total: number) => `${number} sur ${total}`,
};

export function Carousel(props: CarouselProps) {
  const { label, items, background, details, labels = french, loop } = props;
  const track = useRef<HTMLDivElement>(null);
  const local = useRef<CarouselController>(null);
  const controller = props.control ?? local;
  const latest = useRef(props);
  latest.current = props;
  const [active, setActive] = useState(-1);
  const disabled = (index: number) => Boolean(latest.current.items[index]?.lockedReason || latest.current.disabled?.(index));
  const layout = JSON.stringify(items.map((item, index) => [item.id, disabled(index)]));

  useLayoutEffect(() => {
    const element = track.current!;
    const core = createCarousel(element, {
      index: latest.current.index,
      get loop() { return latest.current.loop; },
      disabled,
      get instant() { return latest.current.instant; },
      onPosition: (position, wrapped) => latest.current.onPosition?.(position, wrapped),
      onSettle: (index) => {
        const focus = element.ownerDocument.activeElement;
        if (focus !== element && element.contains(focus) && !element.children[index]?.contains(focus)) {
          element.focus({ preventScroll: true });
        }
        setActive(index);
        latest.current.onSettle?.(index);
      },
    });
    controller.current = core;
    let width = element.getBoundingClientRect().width;
    const resize = new ResizeObserver(() => {
      const nextWidth = element.getBoundingClientRect().width;
      if (nextWidth === width) return;
      width = nextWidth;
      core.refresh();
    });
    resize.observe(element);
    return () => {
      resize.disconnect();
      core.destroy();
      controller.current = null;
    };
  }, []);

  useLayoutEffect(() => controller.current?.refresh(), [layout]);
  useLayoutEffect(() => controller.current?.go(latest.current.index ?? 0, 'instant'), [props.listKey]);

  const wraps = loop && items.length > 1;
  const hasPrevious = wraps || active > 0;
  const hasNext = wraps || active < items.length - 1;
  const name = (index: number) => `${items[index].label}, ${labels.position(index + 1, items.length)}`;

  return (
    <div class="carousel" role="group" aria-roledescription={labels.carousel} aria-label={label}>
      <div class="carousel__stage">
        {background != null && <div class="carousel__background" aria-hidden="true">{background}</div>}
        <div class="carousel__track" ref={track} tabIndex={0} role="group" aria-label={label}>
          {items.map((item, index) => (
            <div
              class="carousel__item"
              key={item.id}
              role="group"
              aria-roledescription={labels.item}
              aria-label={name(index)}
              inert={index !== active}
            >
              {item.content}
              {item.lockedReason && <p>{item.lockedReason}</p>}
            </div>
          ))}
        </div>
      </div>
      {details}
      <div class="carousel__controls">
        <button type="button" aria-label={labels.previous} disabled={!hasPrevious} onClick={() => controller.current?.previous()}>
          <span aria-hidden="true">←</span>
        </button>
        {props.dots || items.length <= 5 ? (
          <CarouselDots items={items.map(item => item.id)} active={active} label={name} onChoose={index => controller.current?.go(index)} />
        ) : (
          <span aria-hidden="true">{active + 1} / {items.length}</span>
        )}
        <button type="button" aria-label={labels.next} disabled={!hasNext} onClick={() => controller.current?.next()}>
          <span aria-hidden="true">→</span>
        </button>
      </div>
      <div class="carousel__announcement" aria-live="polite" aria-atomic="true">
        {items[active] ? name(active) : ''}
      </div>
    </div>
  );
}

export function CarouselDots({ items, active, label, onChoose }: {
  items: readonly string[];
  active: number;
  label(index: number): string;
  onChoose(index: number): void;
}) {
  return <div class="carousel__dots" style={{ '--dot-count': items.length }}>
    <div>{items.map((id, index) => <button key={id} type="button" aria-label={label(index)}
      aria-current={index === active ? 'true' : undefined} onClick={() => onChoose(index)} />)}</div>
  </div>;
}
